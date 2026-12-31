import firebaseConfig from '../../firebase-applet-config.json';

interface FirestoreFieldValue {
  stringValue?: string;
  arrayValue?: { values?: FirestoreFieldValue[] };
  mapValue?: { fields?: Record<string, FirestoreFieldValue> };
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreFieldValue>;
}

interface RunQueryRow {
  document?: FirestoreDocument;
}

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

async function runUserQuery(
  idToken: string,
  structuredQuery: Record<string, unknown>
): Promise<FirestoreDocument[]> {
  const response = await fetch(`${FIRESTORE_BASE}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ structuredQuery }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Firestore query denied (${response.status}): ${errText.slice(0, 140)}`);
  }

  const rows = (await response.json()) as RunQueryRow[];
  return rows.map((r) => r.document).filter((d): d is FirestoreDocument => Boolean(d));
}

async function getUserDocument(idToken: string, docPath: string): Promise<FirestoreDocument | null> {
  const response = await fetch(`${FIRESTORE_BASE}/${docPath}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (response.status === 404) return null;
  if (!response.ok) return null;
  return (await response.json()) as FirestoreDocument;
}

export interface EntitlementCheckResult {
  allowed: boolean;
  reason?: string;
  ebookId?: string;
  ebookTitle?: string;
}

/**
 * Verifies PDF purchase entitlement strictly using the caller's own verified
 * Firebase ID token so Firestore Security Rules remain authoritative.
 */
export async function verifyPdfEntitlement(params: {
  idToken: string;
  uid: string;
  storageKey: string;
}): Promise<EntitlementCheckResult> {
  try {
    // 1. Find the published eBook referencing this storageKey
    const matchingEbooks = await runUserQuery(params.idToken, {
      from: [{ collectionId: 'ebooks' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'pdfStorageKey' },
                op: 'EQUAL',
                value: { stringValue: params.storageKey },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'published' },
              },
            },
          ],
        },
      },
      limit: 1,
    });

    if (matchingEbooks.length === 0) {
      return {
        allowed: false,
        reason: 'This PDF is not linked to an active published edition.',
      };
    }

    const ebookDoc = matchingEbooks[0];
    const ebookId =
      ebookDoc.fields?.id?.stringValue ||
      (ebookDoc.name ? ebookDoc.name.split('/').pop() || '' : '');
    const ebookTitle = ebookDoc.fields?.title?.stringValue || 'NoteOrbit Edition';

    if (!ebookId) {
      return { allowed: false, reason: 'Edition identifier could not be resolved.' };
    }

    // 2. Check user profile purchasedEbookIds
    const userDoc = await getUserDocument(params.idToken, `users/${params.uid}`);
    const purchasedList =
      userDoc?.fields?.purchasedEbookIds?.arrayValue?.values
        ?.map((v) => v.stringValue)
        .filter((v): v is string => Boolean(v)) || [];

    if (purchasedList.includes(ebookId)) {
      return { allowed: true, ebookId, ebookTitle };
    }

    // 3. Also check verified orders owned by this user
    const userOrders = await runUserQuery(params.idToken, {
      from: [{ collectionId: 'orders' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'userId' },
                op: 'EQUAL',
                value: { stringValue: params.uid },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'paymentStatus' },
                op: 'EQUAL',
                value: { stringValue: 'verified' },
              },
            },
          ],
        },
      },
      limit: 50,
    });

    const ownsViaOrder = userOrders.some((orderDoc) => {
      const items = orderDoc.fields?.items?.arrayValue?.values || [];
      return items.some(
        (item) => item.mapValue?.fields?.ebookId?.stringValue === ebookId
      );
    });

    if (ownsViaOrder) {
      return { allowed: true, ebookId, ebookTitle };
    }

    return {
      allowed: false,
      reason: 'A verified purchase for this edition is required before downloading.',
      ebookId,
      ebookTitle,
    };
  } catch (error) {
    console.error('Entitlement check error:', error instanceof Error ? error.message : 'unknown');
    return {
      allowed: false,
      reason: 'Unable to verify purchase entitlement right now.',
    };
  }
}

export async function verifyEbookEntitlementById(params: {
  idToken: string;
  uid: string;
  ebookId: string;
}): Promise<EntitlementCheckResult> {
  try {
    // 1. Check user profile purchasedEbookIds
    const userDoc = await getUserDocument(params.idToken, `users/${params.uid}`);
    const purchasedList =
      userDoc?.fields?.purchasedEbookIds?.arrayValue?.values
        ?.map((v) => v.stringValue)
        .filter((v): v is string => Boolean(v)) || [];

    if (purchasedList.includes(params.ebookId)) {
      return { allowed: true, ebookId: params.ebookId };
    }

    // 2. Check verified orders owned by this user
    const userOrders = await runUserQuery(params.idToken, {
      from: [{ collectionId: 'orders' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'userId' },
                op: 'EQUAL',
                value: { stringValue: params.uid },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'paymentStatus' },
                op: 'EQUAL',
                value: { stringValue: 'verified' },
              },
            },
          ],
        },
      },
      limit: 50,
    });

    const ownsViaOrder = userOrders.some((orderDoc) => {
      const items = orderDoc.fields?.items?.arrayValue?.values || [];
      return items.some(
        (item) => item.mapValue?.fields?.ebookId?.stringValue === params.ebookId
      );
    });

    if (ownsViaOrder) {
      return { allowed: true, ebookId: params.ebookId };
    }

    return {
      allowed: false,
      reason: 'A verified purchase is required to access this eBook link.',
      ebookId: params.ebookId,
    };
  } catch (error) {
    console.error('Entitlement check error:', error instanceof Error ? error.message : 'unknown');
    return {
      allowed: false,
      reason: 'Unable to verify purchase entitlement right now.',
    };
  }
}

