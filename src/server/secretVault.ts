import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface EmailVaultConfig {
  provider: 'resend' | 'smtp' | 'gmail_smtp' | 'custom_smtp';
  smtpHost: string;
  smtpPort: string;
  smtpUsername: string;
  senderEmail: string;
  senderName: string;
  encryption: 'TLS' | 'SSL' | 'NONE';
  secret?: string; // Resend API key OR SMTP password/app password
  updatedAt: string;
}

export interface GatewayVaultConfig {
  gatewayId: string;
  providerType: 'razorpay' | 'cashfree' | 'phonepe' | 'payu' | 'custom';
  displayName: string;
  mode: 'sandbox' | 'production';
  apiBaseUrl: string;
  apiEndpoint: string;
  merchantId?: string;
  apiKey?: string;
  apiSecret?: string;
  webhookSecret?: string;
  updatedAt: string;
}

export interface VerifiedWebhookEvent {
  id: string;
  provider: string;
  event: string;
  orderRef?: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  amountInr?: number;
  currency?: string;
  status: 'verified' | 'failed' | 'refunded' | 'unknown';
  receivedAt: string;
  applied: boolean;
}

interface VaultData {
  email?: EmailVaultConfig;
  gateways: Record<string, GatewayVaultConfig>;
  webhookEvents: VerifiedWebhookEvent[];
  ebookDeliveryLinks: Record<string, string>;
  sentConfirmationOrders: Record<string, string>;
  seenWebhookKeys: string[];
}

const VAULT_DIR = path.resolve(process.cwd(), 'storage', 'vault');
const KEY_FILE = path.join(VAULT_DIR, '.vault.key');
const DATA_FILE = path.join(VAULT_DIR, 'credentials.enc.json');

function ensureVaultDir(): void {
  fs.mkdirSync(VAULT_DIR, { recursive: true, mode: 0o700 });
}

function getMasterKey(): Buffer {
  const envKey = process.env.CREDENTIAL_VAULT_KEY?.trim();
  if (envKey) {
    return crypto.createHash('sha256').update(envKey).digest();
  }
  ensureVaultDir();
  if (fs.existsSync(KEY_FILE)) {
    const raw = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (/^[a-f0-9]{64}$/i.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, generated.toString('hex'), { mode: 0o600 });
  return generated;
}

function loadVault(): VaultData {
  ensureVaultDir();
  if (!fs.existsSync(DATA_FILE)) {
    return {
      gateways: {},
      webhookEvents: [],
      ebookDeliveryLinks: {},
      sentConfirmationOrders: {},
      seenWebhookKeys: [],
    };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as {
      iv: string;
      tag: string;
      data: string;
    };
    const key = getMasterKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(raw.iv, 'hex')
    );
    decipher.setAuthTag(Buffer.from(raw.tag, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(raw.data, 'hex')),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString('utf8')) as Partial<VaultData>;
    return {
      email: parsed.email,
      gateways: parsed.gateways || {},
      webhookEvents: Array.isArray(parsed.webhookEvents) ? parsed.webhookEvents : [],
      ebookDeliveryLinks: parsed.ebookDeliveryLinks || {},
      sentConfirmationOrders: parsed.sentConfirmationOrders || {},
      seenWebhookKeys: Array.isArray(parsed.seenWebhookKeys) ? parsed.seenWebhookKeys : [],
    };
  } catch (error) {
    console.error('Credential vault read failed:', error instanceof Error ? error.message : 'unknown');
    return {
      gateways: {},
      webhookEvents: [],
      ebookDeliveryLinks: {},
      sentConfirmationOrders: {},
      seenWebhookKeys: [],
    };
  }
}

function saveVault(vault: VaultData): void {
  ensureVaultDir();
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const serialized = Buffer.from(JSON.stringify(vault), 'utf8');
  const encrypted = Buffer.concat([cipher.update(serialized), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = {
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    data: encrypted.toString('hex'),
  };
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload), { mode: 0o600 });
  fs.renameSync(tmpFile, DATA_FILE);
}

export function maskHint(value?: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '••••';
  if (trimmed.length <= 10) return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  return `${trimmed.slice(0, 5)}••••••${trimmed.slice(-4)}`;
}

// ---- Email Vault Helpers ----
export function getEmailVaultConfig(): EmailVaultConfig | undefined {
  return loadVault().email;
}

export function saveEmailVaultConfig(
  incoming: Omit<EmailVaultConfig, 'updatedAt'> & { secret?: string }
): EmailVaultConfig {
  const vault = loadVault();
  const existingSecret = vault.email?.secret;
  const next: EmailVaultConfig = {
    provider: incoming.provider,
    smtpHost: incoming.smtpHost.trim(),
    smtpPort: String(incoming.smtpPort || '587').trim(),
    smtpUsername: incoming.smtpUsername.trim(),
    senderEmail: incoming.senderEmail.trim(),
    senderName: incoming.senderName.trim(),
    encryption: incoming.encryption,
    secret: incoming.secret && incoming.secret.trim().length > 0 ? incoming.secret.trim() : existingSecret,
    updatedAt: new Date().toISOString(),
  };
  vault.email = next;
  saveVault(vault);
  return next;
}

export function getEmailVaultStatus() {
  const cfg = loadVault().email;
  const envResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const envSmtp = Boolean(process.env.SMTP_PASSWORD?.trim());
  const hasVaultSecret = Boolean(cfg?.secret);
  return {
    provider: cfg?.provider || (envResend ? 'resend' : 'smtp'),
    configured: hasVaultSecret || envResend || envSmtp,
    source: hasVaultSecret ? 'admin_vault' : envResend || envSmtp ? 'env' : 'none',
    hasSecretStored: hasVaultSecret || envResend || envSmtp,
    smtpHost: cfg?.smtpHost || '',
    smtpPort: cfg?.smtpPort || '587',
    smtpUsername: cfg?.smtpUsername || '',
    senderEmail: cfg?.senderEmail || '',
    senderName: cfg?.senderName || '',
    encryption: cfg?.encryption || 'TLS',
    updatedAt: cfg?.updatedAt || null,
  };
}

// ---- Payment Gateway Vault Helpers ----
export function getGatewayVaultConfig(gatewayId: string): GatewayVaultConfig | undefined {
  return loadVault().gateways[gatewayId];
}

export function findGatewayByProviderType(provider: string): GatewayVaultConfig | undefined {
  const normalized = provider.toLowerCase();
  const gateways = Object.values(loadVault().gateways);
  return gateways.find((g) => g.providerType.toLowerCase() === normalized);
}

export function saveGatewayVaultConfig(
  incoming: Omit<GatewayVaultConfig, 'updatedAt'>
): GatewayVaultConfig {
  const vault = loadVault();
  const prev = vault.gateways[incoming.gatewayId];
  const next: GatewayVaultConfig = {
    gatewayId: incoming.gatewayId,
    providerType: incoming.providerType,
    displayName: incoming.displayName,
    mode: incoming.mode,
    apiBaseUrl: incoming.apiBaseUrl.trim(),
    apiEndpoint: incoming.apiEndpoint.trim(),
    merchantId: incoming.merchantId?.trim() || prev?.merchantId || '',
    apiKey: incoming.apiKey && incoming.apiKey.trim() ? incoming.apiKey.trim() : prev?.apiKey,
    apiSecret:
      incoming.apiSecret && incoming.apiSecret.trim() ? incoming.apiSecret.trim() : prev?.apiSecret,
    webhookSecret:
      incoming.webhookSecret && incoming.webhookSecret.trim()
        ? incoming.webhookSecret.trim()
        : prev?.webhookSecret,
    updatedAt: new Date().toISOString(),
  };
  vault.gateways[incoming.gatewayId] = next;
  saveVault(vault);
  return next;
}

export function getAllGatewayVaultStatuses() {
  const gateways = loadVault().gateways;
  const statusMap: Record<
    string,
    {
      hasApiKey: boolean;
      hasApiSecret: boolean;
      hasWebhookSecret: boolean;
      apiKeyHint: string;
      mode: 'sandbox' | 'production';
      updatedAt: string;
    }
  > = {};
  for (const [id, gw] of Object.entries(gateways)) {
    statusMap[id] = {
      hasApiKey: Boolean(gw.apiKey),
      hasApiSecret: Boolean(gw.apiSecret),
      hasWebhookSecret: Boolean(gw.webhookSecret),
      apiKeyHint: maskHint(gw.apiKey),
      mode: gw.mode,
      updatedAt: gw.updatedAt,
    };
  }
  return statusMap;
}

export function recordVerifiedWebhookEvent(
  event: Omit<VerifiedWebhookEvent, 'id' | 'receivedAt' | 'applied'>,
  dedupKey?: string
): { entry: VerifiedWebhookEvent; duplicate: boolean } {
  const vault = loadVault();
  if (dedupKey && vault.seenWebhookKeys.includes(dedupKey)) {
    const existing = vault.webhookEvents.find(
      (e) =>
        e.provider === event.provider &&
        e.providerPaymentId === event.providerPaymentId &&
        e.event === event.event
    );
    if (existing) return { entry: existing, duplicate: true };
  }
  const entry: VerifiedWebhookEvent = {
    ...event,
    id: `wh-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    receivedAt: new Date().toISOString(),
    applied: false,
  };
  vault.webhookEvents = [entry, ...vault.webhookEvents].slice(0, 300);
  if (dedupKey) {
    vault.seenWebhookKeys = [dedupKey, ...vault.seenWebhookKeys].slice(0, 600);
  }
  saveVault(vault);
  return { entry, duplicate: false };
}

export function validateGoogleDriveUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Please enter a valid Google Drive URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Google Drive URL must start with https://');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'drive.google.com' && host !== 'docs.google.com') {
    throw new Error('URL must be hosted on drive.google.com or docs.google.com.');
  }
  if (trimmed.length > 600) {
    throw new Error('Google Drive URL is too long.');
  }
  return trimmed;
}

export function saveEbookDriveUrl(ebookId: string, url: string): string {
  const safeUrl = validateGoogleDriveUrl(url);
  const vault = loadVault();
  vault.ebookDeliveryLinks[ebookId] = safeUrl;
  saveVault(vault);
  return safeUrl;
}

export function getEbookDriveUrl(ebookId: string): string | null {
  return loadVault().ebookDeliveryLinks[ebookId] || null;
}

export function deleteEbookDriveUrl(ebookId: string): void {
  const vault = loadVault();
  delete vault.ebookDeliveryLinks[ebookId];
  saveVault(vault);
}

export function getConfirmationEmailSentAt(orderId: string): string | null {
  return loadVault().sentConfirmationOrders[orderId] || null;
}

export function markConfirmationEmailSent(orderId: string, sentAt: string): void {
  const vault = loadVault();
  vault.sentConfirmationOrders[orderId] = sentAt;
  saveVault(vault);
}

export function listWebhookEvents(): VerifiedWebhookEvent[] {
  return loadVault().webhookEvents;
}

export function markWebhookEventApplied(eventId: string): boolean {
  const vault = loadVault();
  const idx = vault.webhookEvents.findIndex((e) => e.id === eventId);
  if (idx === -1) return false;
  vault.webhookEvents[idx] = { ...vault.webhookEvents[idx], applied: true };
  saveVault(vault);
  return true;
}

// ---- Signed Download Token (HMAC-SHA256) for email delivery links ----
export function createSignedDownloadToken(params: {
  storageKey: string;
  orderRef: string;
  email: string;
  ttlHours?: number;
}): string {
  const exp = Date.now() + (params.ttlHours ?? 72) * 3600 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ k: params.storageKey, o: params.orderRef, e: params.email, exp }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getMasterKey())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySignedDownloadToken(
  token: string
): { storageKey: string; orderRef: string; email: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getMasterKey())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      k?: string;
      o?: string;
      e?: string;
      exp?: number;
    };
    if (!decoded.k || !decoded.exp || Date.now() > decoded.exp) {
      return null;
    }
    if (!/^[a-zA-Z0-9_-]+\.pdf$/.test(decoded.k)) {
      return null;
    }
    return {
      storageKey: decoded.k,
      orderRef: decoded.o || '',
      email: decoded.e || '',
    };
  } catch {
    return null;
  }
}

// ---- SSRF Protection Helper ----
export function validateSafeExternalHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS endpoints are allowed for payment gateway requests.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Private or loopback hostnames are not permitted.');
  }
  return parsed;
}
