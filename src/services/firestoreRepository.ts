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
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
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
  // ---- Public Storefront Reads (bounded, quota-efficient) ----
  async fetchPublicCatalog(): Promise<{
    categories: Category[];
    ebooks: Ebook[];
    gateways: PaymentGateway[];
    coupons: Coupon[];
    popups: PopupBanner[];
    websiteSettings: WebsiteSettings | null;
    qrSettings: QrPaymentSettings | null;
  }> {
    try {
      const [catSnap, ebookSnap, gwSnap, couponSnap, popupSnap, webSnap, qrSnap] = await Promise.all([
        getDocs(query(collection(db, 'categories'), limit(100))),
        getDocs(query(collection(db, 'ebooks'), where('status', '==', 'published'), limit(150))),
        getDocs(query(collection(db, 'payment_gateways'), where('enabled', '==', true), limit(25))),
        getDocs(query(collection(db, 'coupons'), where('active', '==', true), limit(50))),
        getDocs(query(collection(db, 'popups'), where('enabled', '==', true), limit(25))),
        getDoc(doc(db, 'website_settings', 'default')),
        getDoc(doc(db, 'qr_settings', 'default')),
      ]);

      return {
        categories: catSnap.docs.map((d) => d.data() as Category),
        ebooks: ebookSnap.docs.map((d) => d.data() as Ebook),
        gateways: gwSnap.docs.map((d) => d.data() as PaymentGateway),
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
  }): Unsubscribe {
    const unsubs: Unsubscribe[] = [];
    if (callbacks.onCategories) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'categories'), limit(100)),
          (snap) => {
            if (!snap.empty) {
              callbacks.onCategories?.(
                snap.docs
                  .map((d) => d.data() as Category)
                  .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
              );
            }
          },
          () => {}
        )
      );
    }
    if (callbacks.onEbooks) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'ebooks'), where('status', '==', 'published'), limit(150)),
          (snap) => {
            if (!snap.empty) {
              callbacks.onEbooks?.(snap.docs.map((d) => d.data() as Ebook));
            }
          },
          () => {}
        )
      );
    }
    if (callbacks.onGateways) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'payment_gateways'), where('enabled', '==', true), limit(25)),
          (snap) => {
            if (!snap.empty) {
              callbacks.onGateways?.(snap.docs.map((d) => d.data() as PaymentGateway));
            }
          },
          () => {}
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
          () => {}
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
          () => {}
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
          () => {}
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
          () => {}
        )
      );
    }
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

  async saveDeliveryLink(ebookId: string, googleDriveUrl: string): Promise<void> {
    try {
      await setDoc(doc(db, 'ebook_delivery_links', ebookId), {
        ebookId,
        googleDriveUrl: googleDriveUrl.trim(),
        updatedAt: new Date().toISOString(),
      });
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

  // Explicit admin-triggered seeding (never auto-runs on mount)
  async seedInitialData(params: {
    categories: Category[];
    ebooks: Ebook[];
    gateways: PaymentGateway[];
    coupons: Coupon[];
    qrSettings: QrPaymentSettings;
    websiteSettings: WebsiteSettings;
    emailSettings: EmailSettings;
    emailTemplates: EmailTemplate[];
  }): Promise<void> {
    try {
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
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'seed_initial_data');
    }
  },
};
