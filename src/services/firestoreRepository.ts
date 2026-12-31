import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { parseAndValidateGoogleDriveUrl } from '../utils/googleDrive';
import {
  AiGenerationRecord,
  Category,
  Coupon,
  CouponUsage,
  CustomerUser,
  DownloadRecord,
  Ebook,
  EmailLog,
  EmailSettings,
  EmailTemplate,
  Order,
  PaymentGateway,
  PaymentTransaction,
  PopupBanner,
  QrPaymentSettings,
  WebsiteSettings,
} from '../types/noteorbit';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
}

export const firestoreRepository = {
  async isCatalogInitialized(): Promise<boolean> {
    try {
      const [metaSnap, webSnap] = await Promise.all([
        getDoc(doc(db, 'system_meta', 'catalog_seeded')).catch(() => null),
        getDoc(doc(db, 'website_settings', 'default')).catch(() => null),
      ]);
      return Boolean((metaSnap && metaSnap.exists()) || (webSnap && webSnap.exists()));
    } catch {
      return false;
    }
  },

  // ---- Public Storefront Reads (bounded, quota-efficient) ----
  async fetchPublicCatalog(): Promise<{
    initialized: boolean;
    categories: Category[];
    ebooks: Ebook[];
    gateways: PaymentGateway[];
    coupons: Coupon[];
    popups: PopupBanner[];
    websiteSettings: WebsiteSettings | null;
    qrSettings: QrPaymentSettings | null;
  }> {
    try {
      const [metaSnap, catSnap, ebookSnap, gwSnap, couponSnap, popupSnap, webSnap, qrSnap] = await Promise.all([
        getDoc(doc(db, 'system_meta', 'catalog_seeded')).catch(() => null),
        getDocs(query(collection(db, 'categories'), limit(100))),
        getDocs(query(collection(db, 'ebooks'), where('status', '==', 'published'), limit(150))),
        getDocs(query(collection(db, 'payment_gateways'), where('enabled', '==', true), limit(25))),
        getDocs(query(collection(db, 'coupons'), where('active', '==', true), limit(50))),
        getDocs(query(collection(db, 'popups'), where('enabled', '==', true), limit(25))),
        getDoc(doc(db, 'website_settings', 'default')),
        getDoc(doc(db, 'qr_settings', 'default')),
      ]);

      const initialized = Boolean(
        (metaSnap && metaSnap.exists()) ||
          webSnap.exists() ||
          !catSnap.empty ||
          !ebookSnap.empty
      );

      return {
        initialized,
        categories: catSnap.docs
          .map((d) => d.data() as Category)
          .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
        ebooks: ebookSnap.docs.map((d) => d.data() as Ebook),
        gateways: gwSnap.docs
          .map((d) => d.data() as PaymentGateway)
          .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
        coupons: couponSnap.docs.map((d) => d.data() as Coupon),
        popups: popupSnap.docs.map((d) => d.data() as PopupBanner),
        websiteSettings: webSnap.exists() ? (webSnap.data() as WebsiteSettings) : null,
        qrSettings: qrSnap.exists() ? (qrSnap.data() as QrPaymentSettings) : null,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'public_catalog');
    }
  },

  subscribePublicCatalog(callbacks: {
    onCategories?: (items: Category[]) => void;
    onEbooks?: (items: Ebook[]) => void;
    onGateways?: (items: PaymentGateway[]) => void;
    onCoupons?: (items: Coupon[]) => void;
    onPopups?: (items: PopupBanner[]) => void;
    onWebsiteSettings?: (settings: WebsiteSettings) => void;
    onQrSettings?: (settings: QrPaymentSettings) => void;
    onError?: (path: string, error: unknown) => void;
  }): Unsubscribe {
    const unsubs: Unsubscribe[] = [];
    const report = (path: string) => (err: unknown) => {
      console.error(`[Firestore live sync error: ${path}]`, err);
      callbacks.onError?.(path, err);
    };
    if (callbacks.onCategories) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'categories'), limit(100)),
          (snap) => {
            callbacks.onCategories?.(
              snap.docs
                .map((d) => d.data() as Category)
                .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
            );
          },
          report('categories')
        )
      );
    }
    if (callbacks.onEbooks) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'ebooks'), where('status', '==', 'published'), limit(150)),
          (snap) => {
            callbacks.onEbooks?.(snap.docs.map((d) => d.data() as Ebook));
          },
          report('ebooks')
        )
      );
    }
    if (callbacks.onGateways) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'payment_gateways'), where('enabled', '==', true), limit(25)),
          (snap) => {
            callbacks.onGateways?.(
              snap.docs
                .map((d) => d.data() as PaymentGateway)
                .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
            );
          },
          report('payment_gateways')
        )
      );
    }
    if (callbacks.onCoupons) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'coupons'), where('active', '==', true), limit(50)),
          (snap) => {
            callbacks.onCoupons?.(snap.docs.map((d) => d.data() as Coupon));
          },
          report('coupons')
        )
      );
    }
    if (callbacks.onPopups) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'popups'), where('enabled', '==', true), limit(25)),
          (snap) => {
            callbacks.onPopups?.(snap.docs.map((d) => d.data() as PopupBanner));
          },
          report('popups')
        )
      );
    }
    if (callbacks.onWebsiteSettings) {
      unsubs.push(
        onSnapshot(
          doc(db, 'website_settings', 'default'),
          (snap) => {
            if (snap.exists()) {
              callbacks.onWebsiteSettings?.(snap.data() as WebsiteSettings);
            }
          },
          report('website_settings/default')
        )
      );
    }
    if (callbacks.onQrSettings) {
      unsubs.push(
        onSnapshot(
          doc(db, 'qr_settings', 'default'),
          (snap) => {
            if (snap.exists()) {
              callbacks.onQrSettings?.(snap.data() as QrPaymentSettings);
            }
          },
          report('qr_settings/default')
        )
      );
    }
    return () => {
      unsubs.forEach((fn) => fn());
    };
  },

  // Real-time listeners for the full Admin Workspace so edits/deletions stay synced across all tabs & devices
  subscribeAdminWorkspace(callbacks: {
    onCategories: (items: Category[]) => void;
    onEbooks: (items: Ebook[]) => void;
    onCustomers: (items: CustomerUser[]) => void;
    onOrders: (items: Order[]) => void;
    onGateways: (items: PaymentGateway[]) => void;
    onTransactions: (items: PaymentTransaction[]) => void;
    onCoupons: (items: Coupon[]) => void;
    onCouponUsages: (items: CouponUsage[]) => void;
    onPopups: (items: PopupBanner[]) => void;
    onWebsiteSettings: (settings: WebsiteSettings) => void;
    onQrSettings: (settings: QrPaymentSettings) => void;
    onEmailSettings: (settings: EmailSettings) => void;
    onEmailTemplates: (items: EmailTemplate[]) => void;
    onEmailLogs: (items: EmailLog[]) => void;
    onAiHistory: (items: AiGenerationRecord[]) => void;
    onError?: (path: string, error: unknown) => void;
  }): Unsubscribe {
    const report = (path: string) => (err: unknown) => {
      console.error(`[Firestore admin sync error: ${path}]`, err);
      callbacks.onError?.(path, err);
    };
    const unsubs: Unsubscribe[] = [
      onSnapshot(
        query(collection(db, 'categories'), limit(100)),
        (s) =>
          callbacks.onCategories(
            s.docs
              .map((d) => d.data() as Category)
              .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
          ),
        report('categories')
      ),
      onSnapshot(
        query(collection(db, 'ebooks'), limit(200)),
        (s) => callbacks.onEbooks(s.docs.map((d) => d.data() as Ebook)),
        report('ebooks')
      ),
      onSnapshot(
        query(collection(db, 'users'), limit(100)),
        (s) =>
          callbacks.onCustomers(
            s.docs.map((d) => {
              const raw = d.data() as CustomerUser & { uid?: string };
              return { ...raw, id: raw.id || raw.uid || d.id };
            })
          ),
        report('users')
      ),
      onSnapshot(
        query(collection(db, 'orders'), limit(100)),
        (s) =>
          callbacks.onOrders(
            s.docs
              .map((d) => d.data() as Order)
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          ),
        report('orders')
      ),
      onSnapshot(
        query(collection(db, 'payment_gateways'), limit(50)),
        (s) =>
          callbacks.onGateways(
            s.docs
              .map((d) => d.data() as PaymentGateway)
              .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
          ),
        report('payment_gateways')
      ),
      onSnapshot(
        query(collection(db, 'payment_transactions'), limit(100)),
        (s) =>
          callbacks.onTransactions(
            s.docs
              .map((d) => d.data() as PaymentTransaction)
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          ),
        report('payment_transactions')
      ),
      onSnapshot(
        query(collection(db, 'coupons'), limit(100)),
        (s) => callbacks.onCoupons(s.docs.map((d) => d.data() as Coupon)),
        report('coupons')
      ),
      onSnapshot(
        query(collection(db, 'coupon_usages'), limit(200)),
        (s) =>
          callbacks.onCouponUsages(
            s.docs
              .map((d) => d.data() as CouponUsage)
              .sort((a, b) => (b.usedAt || '').localeCompare(a.usedAt || ''))
          ),
        report('coupon_usages')
      ),
      onSnapshot(
        query(collection(db, 'popups'), limit(50)),
        (s) => callbacks.onPopups(s.docs.map((d) => d.data() as PopupBanner)),
        report('popups')
      ),
      onSnapshot(
        doc(db, 'website_settings', 'default'),
        (s) => {
          if (s.exists()) callbacks.onWebsiteSettings(s.data() as WebsiteSettings);
        },
        report('website_settings/default')
      ),
      onSnapshot(
        doc(db, 'qr_settings', 'default'),
        (s) => {
          if (s.exists()) callbacks.onQrSettings(s.data() as QrPaymentSettings);
        },
        report('qr_settings/default')
      ),
      onSnapshot(
        doc(db, 'email_settings', 'default'),
        (s) => {
          if (s.exists()) callbacks.onEmailSettings(s.data() as EmailSettings);
        },
        report('email_settings/default')
      ),
      onSnapshot(
        query(collection(db, 'email_templates'), limit(20)),
        (s) => callbacks.onEmailTemplates(s.docs.map((d) => d.data() as EmailTemplate)),
        report('email_templates')
      ),
      onSnapshot(
        query(collection(db, 'email_logs'), limit(200)),
        (s) =>
          callbacks.onEmailLogs(
            s.docs
              .map((d) => d.data() as EmailLog)
              .sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || ''))
          ),
        report('email_logs')
      ),
      onSnapshot(
        query(collection(db, 'ai_generations'), limit(50)),
        (s) =>
          callbacks.onAiHistory(
            s.docs
              .map((d) => d.data() as AiGenerationRecord)
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          ),
        report('ai_generations')
      ),
    ];
    return () => {
      unsubs.forEach((fn) => fn());
    };
  },

  // ---- Customer Profile Sync ----
  async getOrCreateUserProfile(uid: string, email: string, displayName: string): Promise<CustomerUser> {
    const path = `users/${uid}`;
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        return snap.data() as CustomerUser;
      }
      const created: CustomerUser & { uid: string } = {
        id: uid,
        uid,
        name: displayName || email.split('@')[0],
        email,
        phone: '',
        city: '',
        state: '',
        status: 'active',
        joinedAt: new Date().toISOString().slice(0, 10),
        purchasedEbookIds: [],
        totalSpentInr: 0,
        ordersCount: 0,
      };
      const payload = stripUndefined({
        uid: created.uid,
        name: created.name,
        email: created.email,
        phone: created.phone,
        city: created.city,
        state: created.state,
        status: created.status,
        joinedAt: created.joinedAt,
        purchasedEbookIds: [],
        totalSpentInr: 0,
        ordersCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, payload);
      return created;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async updateUserEntitlements(
    uid: string,
    updates: {
      name: string;
      email: string;
      status: 'active' | 'suspended';
      purchasedEbookIds: string[];
      totalSpentInr: number;
      ordersCount: number;
    }
  ): Promise<void> {
    const path = `users/${uid}`;
    try {
      await setDoc(
        doc(db, 'users', uid),
        stripUndefined({
          uid,
          name: updates.name,
          email: updates.email,
          status: updates.status,
          purchasedEbookIds: updates.purchasedEbookIds,
          totalSpentInr: updates.totalSpentInr,
          ordersCount: updates.ordersCount,
          updatedAt: new Date().toISOString(),
        }),
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async updateCustomerStatus(uid: string, status: 'active' | 'suspended'): Promise<void> {
    const path = `users/${uid}`;
    try {
      await updateDoc(doc(db, 'users', uid), {
        status,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async fetchUserScopedData(uid: string): Promise<{
    orders: Order[];
    downloads: DownloadRecord[];
  }> {
    try {
      const [ordSnap, dlSnap] = await Promise.all([
        getDocs(query(collection(db, 'orders'), where('userId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'downloads'), where('userId', '==', uid), limit(50))),
      ]);
      return {
        orders: ordSnap.docs.map((d) => d.data() as Order),
        downloads: dlSnap.docs.map((d) => d.data() as DownloadRecord),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `user_scoped/${uid}`);
    }
  },

  // ---- Admin Full Reads ----
  async fetchAdminWorkspace(): Promise<{
    categories: Category[];
    ebooks: Ebook[];
    customers: CustomerUser[];
    orders: Order[];
    gateways: PaymentGateway[];
    transactions: PaymentTransaction[];
    coupons: Coupon[];
    couponUsages: CouponUsage[];
    popups: PopupBanner[];
    emailSettings: EmailSettings | null;
    emailTemplates: EmailTemplate[];
    emailLogs: EmailLog[];
    aiHistory: AiGenerationRecord[];
  }> {
    try {
      const [cat, eb, cust, ord, gw, txn, cpn, cpnUse, pop, es, et, el, ai] = await Promise.all([
        getDocs(query(collection(db, 'categories'), limit(100))),
        getDocs(query(collection(db, 'ebooks'), limit(200))),
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'orders'), limit(100))),
        getDocs(query(collection(db, 'payment_gateways'), limit(50))),
        getDocs(query(collection(db, 'payment_transactions'), limit(100))),
        getDocs(query(collection(db, 'coupons'), limit(100))),
        getDocs(query(collection(db, 'coupon_usages'), limit(200))),
        getDocs(query(collection(db, 'popups'), limit(50))),
        getDoc(doc(db, 'email_settings', 'default')),
        getDocs(query(collection(db, 'email_templates'), limit(20))),
        getDocs(query(collection(db, 'email_logs'), limit(200))),
        getDocs(query(collection(db, 'ai_generations'), limit(50))),
      ]);
      return {
        categories: cat.docs
          .map((d) => d.data() as Category)
          .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
        ebooks: eb.docs.map((d) => d.data() as Ebook),
        customers: cust.docs.map((d) => {
          const raw = d.data() as CustomerUser & { uid?: string };
          return { ...raw, id: raw.id || raw.uid || d.id };
        }),
        orders: ord.docs.map((d) => d.data() as Order),
        gateways: gw.docs.map((d) => d.data() as PaymentGateway),
        transactions: txn.docs.map((d) => d.data() as PaymentTransaction),
        coupons: cpn.docs.map((d) => d.data() as Coupon),
        couponUsages: cpnUse.docs.map((d) => d.data() as CouponUsage),
        popups: pop.docs.map((d) => d.data() as PopupBanner),
        emailSettings: es.exists() ? (es.data() as EmailSettings) : null,
        emailTemplates: et.docs.map((d) => d.data() as EmailTemplate),
        emailLogs: el.docs.map((d) => d.data() as EmailLog),
        aiHistory: ai.docs.map((d) => d.data() as AiGenerationRecord),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin_workspace');
    }
  },

  // ---- Document Mutations ----
  async saveCategory(cat: Category): Promise<void> {
    try {
      await setDoc(doc(db, 'categories', cat.id), stripUndefined(cat as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `categories/${cat.id}`);
    }
  },

  async removeCategory(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'categories', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
    }
  },

  async reassignAndDeleteCategory(params: {
    categoryId: string;
    reassignToCategoryId?: string;
    linkedEbooks: Ebook[];
  }): Promise<void> {
    try {
      const batch = writeBatch(db);
      if (params.linkedEbooks.length > 0) {
        if (!params.reassignToCategoryId) {
          throw new Error('Select a target category to reassign linked eBooks before deleting.');
        }
        params.linkedEbooks.forEach((book) => {
          const updated: Ebook = { ...book, categoryId: params.reassignToCategoryId! };
          batch.set(
            doc(db, 'ebooks', book.id),
            stripUndefined(updated as unknown as Record<string, unknown>)
          );
        });
      }
      batch.delete(doc(db, 'categories', params.categoryId));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${params.categoryId}`);
    }
  },

  async saveCoupon(coupon: Coupon): Promise<void> {
    try {
      await setDoc(doc(db, 'coupons', coupon.id), stripUndefined(coupon as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `coupons/${coupon.id}`);
    }
  },

  async removeCoupon(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'coupons', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `coupons/${id}`);
    }
  },

  async saveCouponUsage(usage: CouponUsage): Promise<void> {
    try {
      await setDoc(doc(db, 'coupon_usages', usage.id), stripUndefined(usage as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `coupon_usages/${usage.id}`);
    }
  },

  async savePopup(popup: PopupBanner): Promise<void> {
    try {
      await setDoc(doc(db, 'popups', popup.id), stripUndefined(popup as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `popups/${popup.id}`);
    }
  },

  async removePopup(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'popups', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `popups/${id}`);
    }
  },

  async saveEbook(book: Ebook): Promise<void> {
    try {
      await setDoc(doc(db, 'ebooks', book.id), stripUndefined(book as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `ebooks/${book.id}`);
    }
  },

  async removeEbook(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'ebooks', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `ebooks/${id}`);
    }
  },

  async updateEbookStatus(id: string, status: 'published' | 'draft'): Promise<void> {
    try {
      await updateDoc(doc(db, 'ebooks', id), { status });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `ebooks/${id}`);
    }
  },

  async updateEbookHasDeliveryLink(id: string, hasDeliveryLink: boolean): Promise<void> {
    try {
      await updateDoc(doc(db, 'ebooks', id), { hasDeliveryLink });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `ebooks/${id}`);
    }
  },

  async saveDeliveryLink(ebookId: string, googleDriveUrl: string): Promise<string> {
    const validated = parseAndValidateGoogleDriveUrl(googleDriveUrl);
    try {
      await setDoc(doc(db, 'ebook_delivery_links', ebookId), {
        ebookId,
        googleDriveUrl: validated.url,
        updatedAt: new Date().toISOString(),
      });
      return validated.url;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `ebook_delivery_links/${ebookId}`);
    }
  },

  async getDeliveryLink(ebookId: string): Promise<string | null> {
    try {
      const snap = await getDoc(doc(db, 'ebook_delivery_links', ebookId));
      return snap.exists() ? String(snap.data().googleDriveUrl || '') || null : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `ebook_delivery_links/${ebookId}`);
    }
  },

  async deleteDeliveryLink(ebookId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'ebook_delivery_links', ebookId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `ebook_delivery_links/${ebookId}`);
    }
  },

  async grantOrderDeliveryLinks(params: {
    orderId: string;
    userId: string;
    items: { ebookId: string; title: string; googleDriveUrl: string }[];
  }): Promise<void> {
    try {
      const batch = writeBatch(db);
      const grantedAt = new Date().toISOString();
      params.items.forEach((it) => {
        batch.set(doc(db, 'orders', params.orderId, 'delivery', it.ebookId), {
          ebookId: it.ebookId,
          userId: params.userId,
          orderId: params.orderId,
          title: it.title.slice(0, 160),
          googleDriveUrl: it.googleDriveUrl,
          grantedAt,
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `orders/${params.orderId}/delivery`);
    }
  },

  async getOrderDeliveryLinks(orderId: string): Promise<Record<string, string>> {
    try {
      const snap = await getDocs(collection(db, 'orders', orderId, 'delivery'));
      const map: Record<string, string> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as { ebookId?: string; googleDriveUrl?: string };
        if (data.ebookId && data.googleDriveUrl) {
          map[data.ebookId] = data.googleDriveUrl;
        }
      });
      return map;
    } catch {
      return {};
    }
  },

  async saveGateway(gw: PaymentGateway): Promise<void> {
    try {
      await setDoc(doc(db, 'payment_gateways', gw.id), stripUndefined(gw as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `payment_gateways/${gw.id}`);
    }
  },

  async removeGateway(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'payment_gateways', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `payment_gateways/${id}`);
    }
  },

  async updateGatewayEnabled(id: string, enabled: boolean): Promise<void> {
    try {
      await updateDoc(doc(db, 'payment_gateways', id), { enabled });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `payment_gateways/${id}`);
    }
  },

  async saveQrSettings(settings: QrPaymentSettings): Promise<void> {
    try {
      await setDoc(doc(db, 'qr_settings', 'default'), stripUndefined(settings as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'qr_settings/default');
    }
  },

  async saveWebsiteSettings(settings: WebsiteSettings): Promise<void> {
    try {
      await setDoc(doc(db, 'website_settings', 'default'), stripUndefined(settings as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'website_settings/default');
    }
  },

  async saveEmailSettings(settings: EmailSettings): Promise<void> {
    try {
      await setDoc(doc(db, 'email_settings', 'default'), stripUndefined(settings as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'email_settings/default');
    }
  },

  async saveEmailTemplate(tpl: EmailTemplate): Promise<void> {
    try {
      await setDoc(doc(db, 'email_templates', tpl.id), stripUndefined(tpl as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `email_templates/${tpl.id}`);
    }
  },

  async saveEmailLog(log: EmailLog): Promise<void> {
    try {
      await setDoc(doc(db, 'email_logs', log.id), stripUndefined(log as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `email_logs/${log.id}`);
    }
  },

  async saveAiGeneration(rec: AiGenerationRecord): Promise<void> {
    try {
      await setDoc(doc(db, 'ai_generations', rec.id), stripUndefined(rec as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `ai_generations/${rec.id}`);
    }
  },

  async createPendingOrderAtomic(order: Order, txn: PaymentTransaction): Promise<void> {
    try {
      const batch = writeBatch(db);
      const orderRef = doc(db, 'orders', order.id);
      batch.set(orderRef, stripUndefined(order as unknown as Record<string, unknown>));
      order.items.forEach((it, idx) => {
        const itemRef = doc(db, 'orders', order.id, 'items', `item-${idx + 1}`);
        batch.set(itemRef, stripUndefined(it as unknown as Record<string, unknown>));
      });
      batch.set(doc(db, 'payment_transactions', txn.id), stripUndefined(txn as unknown as Record<string, unknown>));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `orders/${order.id}`);
    }
  },

  async saveOrder(order: Order): Promise<void> {
    try {
      await setDoc(doc(db, 'orders', order.id), stripUndefined(order as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  },

  async saveTransaction(txn: PaymentTransaction): Promise<void> {
    try {
      await setDoc(doc(db, 'payment_transactions', txn.id), stripUndefined(txn as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `payment_transactions/${txn.id}`);
    }
  },

  async saveDownload(dl: DownloadRecord): Promise<void> {
    try {
      await setDoc(doc(db, 'downloads', dl.id), stripUndefined(dl as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `downloads/${dl.id}`);
    }
  },

  async seedAdminRecord(uid: string, email: string, displayName: string): Promise<void> {
    try {
      await setDoc(doc(db, 'admin_users', uid), {
        uid,
        email,
        displayName,
        role: 'super_admin',
        createdAt: new Date().toISOString().slice(0, 10),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admin_users/${uid}`);
    }
  },

  // One-time safe initializer for brand-new empty Firestore databases.
  // NEVER overwrites existing edits and NEVER restores deleted categories/eBooks/gateways/coupons.
  async seedInitialData(params: {
    categories: Category[];
    ebooks: Ebook[];
    gateways: PaymentGateway[];
    coupons: Coupon[];
    qrSettings: QrPaymentSettings;
    websiteSettings: WebsiteSettings;
    emailSettings: EmailSettings;
    emailTemplates: EmailTemplate[];
  }): Promise<{ alreadyInitialized: boolean }> {
    try {
      const already = await this.isCatalogInitialized();
      if (already) {
        return { alreadyInitialized: true };
      }
      const batch = writeBatch(db);
      params.categories.forEach((c) =>
        batch.set(doc(db, 'categories', c.id), stripUndefined(c as unknown as Record<string, unknown>))
      );
      params.ebooks.forEach((b) =>
        batch.set(doc(db, 'ebooks', b.id), stripUndefined(b as unknown as Record<string, unknown>))
      );
      params.gateways.forEach((g) =>
        batch.set(doc(db, 'payment_gateways', g.id), stripUndefined(g as unknown as Record<string, unknown>))
      );
      params.coupons.forEach((c) =>
        batch.set(doc(db, 'coupons', c.id), stripUndefined(c as unknown as Record<string, unknown>))
      );
      batch.set(doc(db, 'qr_settings', 'default'), stripUndefined(params.qrSettings as unknown as Record<string, unknown>));
      batch.set(doc(db, 'website_settings', 'default'), stripUndefined(params.websiteSettings as unknown as Record<string, unknown>));
      batch.set(doc(db, 'email_settings', 'default'), stripUndefined(params.emailSettings as unknown as Record<string, unknown>));
      params.emailTemplates.forEach((t) =>
        batch.set(doc(db, 'email_templates', t.id), stripUndefined(t as unknown as Record<string, unknown>))
      );
      batch.set(doc(db, 'system_meta', 'catalog_seeded'), {
        seededAt: new Date().toISOString(),
        version: 1,
      });
      await batch.commit();
      return { alreadyInitialized: false };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'seed_initial_data');
    }
  },
};
