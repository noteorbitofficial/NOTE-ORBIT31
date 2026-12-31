export interface ParsedGoogleDriveUrl {
  url: string;
  fileId: string;
  kind: 'file' | 'folder' | 'doc' | 'open' | 'uc' | 'published';
}

export class GoogleDriveValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleDriveValidationError';
  }
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

function extractIdFromPath(pathname: string): { fileId: string; kind: ParsedGoogleDriveUrl['kind'] } | null {
  // https://drive.google.com/file/d/<ID>/view
  // https://drive.google.com/file/u/0/d/<ID>/view
  const fileMatch = pathname.match(/\/file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/);
  if (fileMatch) {
    return { fileId: fileMatch[1], kind: 'file' };
  }

  // https://drive.google.com/drive/folders/<ID>
  // https://drive.google.com/drive/u/0/folders/<ID>
  // https://drive.google.com/drive/mobile/folders/<ID>
  const folderMatch = pathname.match(/\/drive\/(?:(?:u\/\d+|mobile)\/)?folders\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/);
  if (folderMatch) {
    return { fileId: folderMatch[1], kind: 'folder' };
  }

  // https://docs.google.com/document/d/e/<PUB_ID>/pub
  const pubMatch = pathname.match(/\/(?:document|spreadsheets|presentation|forms)\/d\/e\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/);
  if (pubMatch) {
    return { fileId: pubMatch[1], kind: 'published' };
  }

  // https://docs.google.com/(document|spreadsheets|presentation|forms)/d/<ID>/...
  const docMatch = pathname.match(/\/(?:document|spreadsheets|presentation|forms)\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/);
  if (docMatch) {
    return { fileId: docMatch[1], kind: 'doc' };
  }

  // Generic /d/<ID> fallback on drive.google.com or docs.google.com
  const genericMatch = pathname.match(/\/d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/);
  if (genericMatch) {
    return { fileId: genericMatch[1], kind: 'file' };
  }

  return null;
}

/**
 * Validates an HTTPS Google Drive or Google Docs URL and extracts its file/folder/document ID.
 * Keeps length and scheme bounds aligned with firestore.rules (isValidGoogleDriveUrl).
 */
export function parseAndValidateGoogleDriveUrl(rawUrl: string): ParsedGoogleDriveUrl {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new GoogleDriveValidationError('Google Drive URL cannot be empty.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new GoogleDriveValidationError(
      'Enter a valid HTTPS Google Drive URL (for example: https://drive.google.com/file/d/FILE_ID/view).'
    );
  }

  if (parsed.protocol !== 'https:') {
    throw new GoogleDriveValidationError('Google Drive URL must start with https://');
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'drive.google.com' && host !== 'docs.google.com') {
    throw new GoogleDriveValidationError(
      'URL must be hosted on drive.google.com or docs.google.com.'
    );
  }

  if (trimmed.length < 20) {
    throw new GoogleDriveValidationError('Google Drive URL is incomplete.');
  }

  if (trimmed.length > 600) {
    throw new GoogleDriveValidationError('Google Drive URL must be 600 characters or fewer.');
  }

  // Check path-based IDs first
  const fromPath = extractIdFromPath(parsed.pathname);
  if (fromPath) {
    return { url: trimmed, fileId: fromPath.fileId, kind: fromPath.kind };
  }

  // Check query-parameter IDs (/open?id=<ID>, /uc?id=<ID>&export=download, etc.)
  const queryId = parsed.searchParams.get('id')?.trim() || '';
  if (queryId && VALID_ID_RE.test(queryId)) {
    const kind: ParsedGoogleDriveUrl['kind'] = parsed.pathname.includes('/uc') ? 'uc' : 'open';
    return { url: trimmed, fileId: queryId, kind };
  }

  throw new GoogleDriveValidationError(
    'Could not find a valid Google Drive file or folder ID in this URL. Paste a direct file share link (e.g. https://drive.google.com/file/d/.../view).'
  );
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  try {
    return parseAndValidateGoogleDriveUrl(rawUrl).fileId;
  } catch {
    return null;
  }
}

export function isValidGoogleDriveUrlString(rawUrl: string): boolean {
  return extractGoogleDriveFileId(rawUrl) !== null;
}

/**
 * Converts Firestore JSON error payloads, auth errors, network errors, and validation errors
 * into clear, actionable messages without exposing internal stack traces or raw JSON.
 */
export function formatDriveSaveError(err: unknown, fallback = 'Unable to save Google Drive URL.'): string {
  if (err instanceof GoogleDriveValidationError) {
    return err.message;
  }

  let rawMessage = err instanceof Error ? err.message : String(err || '');
  let parsedPath = '';
  let emailVerified: boolean | null | undefined;
  let userEmail: string | null | undefined;

  if (rawMessage.startsWith('{') && rawMessage.includes('"error"')) {
    try {
      const info = JSON.parse(rawMessage) as {
        error?: string;
        path?: string | null;
        authInfo?: { email?: string | null; emailVerified?: boolean | null };
      };
      if (info.error) rawMessage = info.error;
      if (info.path) parsedPath = info.path;
      if (info.authInfo) {
        emailVerified = info.authInfo.emailVerified;
        userEmail = info.authInfo.email;
      }
    } catch {
      // Keep original message if not valid JSON
    }
  }

  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission_denied') ||
    lower.includes('permission-denied')
  ) {
    if (emailVerified === false) {
      return 'Admin authentication error: your email address is not verified. Verify your admin account email and sign in again.';
    }
    const acct = userEmail ? ` (${userEmail})` : '';
    const target = parsedPath ? ` at ${parsedPath}` : '';
    return `Database permission denied${target}${acct}. Sign in with the authorized verified admin account and try again.`;
  }

  if (lower.includes('unauthenticated') || lower.includes('sign in first') || lower.includes('expired')) {
    return 'Authentication required: your admin session expired. Please sign in again and retry.';
  }

  if (lower.includes('quota exceeded')) {
    return 'Database daily quota exceeded. Please try again after the quota resets or upgrade your Firebase plan.';
  }

  if (
    lower.includes('client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  ) {
    return 'Network error: unable to reach the database. Check your internet connection and retry.';
  }

  return rawMessage || fallback;
}
