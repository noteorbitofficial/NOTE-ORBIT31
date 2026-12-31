import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  INITIAL_CATEGORIES,
  INITIAL_COUPONS,
  INITIAL_CUSTOMERS,
  INITIAL_DOWNLOADS,
  INITIAL_EBOOKS,
  INITIAL_EMAIL_LOGS,
  INITIAL_EMAIL_SETTINGS,
  INITIAL_EMAIL_TEMPLATES,
  INITIAL_GATEWAYS,
  INITIAL_ORDERS,
  INITIAL_QR_SETTINGS,
  INITIAL_TESTIMONIALS,
  INITIAL_TRANSACTIONS,
  INITIAL_WEBSITE_SETTINGS,
} from '../data/seedData';
import {
  auth,
  authFetch,
  INITIAL_ADMIN_EMAIL,
  signInWithGoogle,
  signOutFirebase,
  testFirestoreConnection,
} from '../lib/firebase';
import { firestoreRepository } from '../services/firestoreRepository';
import { storageAdapter } from '../services/storageAdapter';
import {
  AdminSection,
  AiGenerationRecord,
  CartItem,
  Category,
  Coupon,
  CouponUsage,
  CustomerPage,
  CustomerUser,
  DownloadRecord,
  Ebook,
  EmailLog,
  EmailSettings,
  EmailTemplate,
  Order,
  OrderPaymentStatus,
  PaymentGateway,
  PaymentTransaction,
  PopupBanner,
  QrPaymentSettings,
  ToastMessage,
  WebsiteSettings,
} from '../types/noteorbit';

interface PlaceOrderPayload {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  billingAddress: string;
  billingCity: string;
  billingState: string;
  billingPincode: string;
  gatewayId: string;
  gatewayName: string;
  paymentMethodType: 'gateway' | 'upi_qr';
  transactionRef: string;
  couponCode?: string;
  discountInr: number;
}

interface NoteOrbitContextValue {
  // Navigation
  isAdminRoute: boolean;
  customerPage: CustomerPage;
  selectedEbookId: string | null;
  selectedCategoryId: string;
  catalogCollectionFilter: 'all' | 'featured' | 'best-selling' | 'recommended' | 'offers';
  activeOrderId: string | null;
  accountTab: 'purchases' | 'library' | 'orders' | 'downloads' | 'profile';
  setAccountTab: (tab: 'purchases' | 'library' | 'orders' | 'downloads' | 'profile') => void;
  adminSection: AdminSection;
  navigateCustomer: (
    page: CustomerPage,
    options?: {
      ebookId?: string;
      categoryId?: string;
      scrollToCatalog?: boolean;
      orderId?: string;
      accountTab?: 'purchases' | 'library' | 'orders' | 'downloads' | 'profile';
    }
  ) => void;
  navigateAdmin: (section?: AdminSection) => void;
  setSelectedCategoryId: (id: string) => void;
  setCatalogCollectionFilter: (
    f: 'all' | 'featured' | 'best-selling' | 'recommended' | 'offers'
  ) => void;
  setAdminSection: (section: AdminSection) => void;

  // Storefront UI
  isBagOpen: boolean;
  setIsBagOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  pushToast: (title: string, description?: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;

  // Auth (Firebase Google Auth + verified admin role)
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  currentCustomer: CustomerUser | null;
  isAdminAuthenticated: boolean;
  signInWithGoogleAccount: () => Promise<void>;
  logoutCustomer: () => Promise<void>;
  logoutAdmin: () => Promise<void>;
  seedCloudDatabase: () => Promise<void>;
  cloudSynced: boolean;
  syncStatus: 'idle' | 'saving' | 'saved' | 'error';

  // Entities
  categories: Category[];
  ebooks: Ebook[];
  customers: CustomerUser[];
  orders: Order[];
  downloads: DownloadRecord[];
  gateways: PaymentGateway[];
  transactions: PaymentTransaction[];
  qrSettings: QrPaymentSettings;
  emailSettings: EmailSettings;
  emailTemplates: EmailTemplate[];
  emailLogs: EmailLog[];
  coupons: Coupon[];
  couponUsages: CouponUsage[];
  popups: PopupBanner[];
  websiteSettings: WebsiteSettings;
  testimonials: typeof INITIAL_TESTIMONIALS;
  aiHistory: AiGenerationRecord[];
  cart: CartItem[];

  // Cart Actions
  addToCart: (ebookId: string, openDrawer?: boolean) => void;
  removeFromCart: (ebookId: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;

  // Checkout / Orders
  placePendingOrder: (payload: PlaceOrderPayload) => Order;
  reconcileOrderPayment: (orderId: string, nextStatus: OrderPaymentStatus, reference?: string) => void;
  resendOrderConfirmationEmail: (orderId: string) => Promise<void>;
  getPurchasedEbookUrl: (ebookId: string, orderId?: string) => Promise<string | null>;
  recordDownload: (ebook: Ebook) => Promise<void>;

  // Admin Mutations (await Firestore confirmation before updating saved state)
  upsertEbook: (ebook: Ebook) => Promise<void>;
  deleteEbook: (id: string) => Promise<void>;
  toggleEbookStatus: (id: string) => Promise<void>;
  toggleCustomerStatus: (id: string) => void;
  upsertCategory: (cat: Category) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  deleteCategorySafe: (id: string, reassignToCategoryId?: string) => Promise<void>;
  upsertCoupon: (coupon: Coupon) => Promise<void>;
  deleteCoupon: (id: string) => Promise<void>;
  upsertPopup: (popup: PopupBanner) => Promise<void>;
  deletePopup: (id: string) => Promise<void>;
  upsertGateway: (gw: PaymentGateway) => Promise<void>;
  deleteGateway: (id: string) => Promise<void>;
  toggleGatewayEnabled: (id: string) => Promise<void>;
  setDefaultGateway: (id: string) => Promise<void>;
  moveGatewayOrder: (id: string, direction: 'up' | 'down') => Promise<void>;
  updateQrSettings: (settings: QrPaymentSettings) => Promise<void>;
  updateEmailSettings: (settings: EmailSettings) => Promise<void>;
  updateEmailTemplate: (template: EmailTemplate) => Promise<void>;
  appendEmailLog: (log: EmailLog) => Promise<void>;
  sendDemoTestEmail: (recipient: string, templateName: string) => void;
  updateWebsiteSettings: (settings: WebsiteSettings) => Promise<void>;
  addAiHistory: (record: AiGenerationRecord) => void;
  resetDemoData: () => void;
}

const isAdminPath = (pathname: string): boolean => {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '');
  return normalized === '/admin' || normalized.startsWith('/admin/');
};

const NoteOrbitContext = createContext<NoteOrbitContextValue | null>(null);

export const NoteOrbitProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    isAdminPath(window.location.pathname)
  );
  const [customerPage, setCustomerPage] = useState<CustomerPage>(() => {
    try {
      const page = new URLSearchParams(window.location.search).get('page');
      const allowed: CustomerPage[] = [
        'home',
        'shop',
        'categories',
        'product',
        'cart',
        'checkout',
        'confirmation',
        'account',
        'about',
        'policies',
      ];
      if (page && allowed.includes(page as CustomerPage)) {
        return page as CustomerPage;
      }
    } catch {
      // ignore URL parse error
    }
    return 'home';
  });
  const [selectedEbookId, setSelectedEbookId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [catalogCollectionFilter, setCatalogCollectionFilter] = useState<
    'all' | 'featured' | 'best-selling' | 'recommended' | 'offers'
  >('all');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('orderId');
    } catch {
      return null;
    }
  });
  const [accountTab, setAccountTab] = useState<
    'purchases' | 'library' | 'orders' | 'downloads' | 'profile'
  >(() => {
    try {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'purchases' || tab === 'library' || tab === 'orders' || tab === 'downloads' || tab === 'profile') {
        return tab;
      }
    } catch {
      // ignore URL parse error
    }
    return 'purchases';
  });
  const [adminSection, setAdminSection] = useState<AdminSection>('dashboard');
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const syncTimerRef = useRef<number | null>(null);

  // Domain State (hydrated initially from seed / local cache, overwritten by live Firestore when available)
  const [categories, setCategories] = useState<Category[]>(() =>
    storageAdapter.read('categories', INITIAL_CATEGORIES)
  );
  const [ebooks, setEbooks] = useState<Ebook[]>(() =>
    storageAdapter.read('ebooks', INITIAL_EBOOKS)
  );
  const [customers, setCustomers] = useState<CustomerUser[]>(() =>
    storageAdapter.read('customers', INITIAL_CUSTOMERS)
  );
  const [orders, setOrders] = useState<Order[]>(() =>
    storageAdapter.read('orders', INITIAL_ORDERS)
  );
  const [downloads, setDownloads] = useState<DownloadRecord[]>(() =>
    storageAdapter.read('downloads', INITIAL_DOWNLOADS)
  );
  const [gateways, setGateways] = useState<PaymentGateway[]>(() =>
    storageAdapter.read('gateways', INITIAL_GATEWAYS)
  );
  const [transactions, setTransactions] = useState<PaymentTransaction[]>(() =>
    storageAdapter.read('transactions', INITIAL_TRANSACTIONS)
  );
  const [qrSettings, setQrSettings] = useState<QrPaymentSettings>(() =>
    storageAdapter.read('qr_settings', INITIAL_QR_SETTINGS)
  );
  const [emailSettings, setEmailSettings] = useState<EmailSettings>(() =>
    storageAdapter.read('email_settings', INITIAL_EMAIL_SETTINGS)
  );
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>(() =>
    storageAdapter.read('email_templates', INITIAL_EMAIL_TEMPLATES)
  );
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>(() =>
    storageAdapter.read('email_logs', INITIAL_EMAIL_LOGS)
  );
  const [coupons, setCoupons] = useState<Coupon[]>(() =>
    storageAdapter.read('coupons', INITIAL_COUPONS)
  );
  const [couponUsages, setCouponUsages] = useState<CouponUsage[]>([]);
  const [popups, setPopups] = useState<PopupBanner[]>([]);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings>(() =>
    storageAdapter.read('website_settings', INITIAL_WEBSITE_SETTINGS)
  );
  const [aiHistory, setAiHistory] = useState<AiGenerationRecord[]>(() =>
    storageAdapter.read('ai_history', [])
  );
  const [cart, setCart] = useState<CartItem[]>(() =>
    storageAdapter.read('cart', [])
  );
  const [currentCustomer, setCurrentCustomer] = useState<CustomerUser | null>(null);

  const isAdminAuthenticated = useMemo(() => {
    if (!firebaseUser) return false;
    return (
      firebaseUser.emailVerified &&
      (firebaseUser.email || '').toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()
    );
  }, [firebaseUser]);

  // Keep lightweight offline/cart cache synced
  useEffect(() => storageAdapter.write('cart', cart), [cart]);

  // Toast helper
  const pushToast = useCallback(
    (title: string, description?: string, variant: ToastMessage['variant'] = 'success') => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  // Startup Firestore connectivity probe + public catalog sync
  useEffect(() => {
    let active = true;
    (async () => {
      await testFirestoreConnection();
      try {
        const pub = await firestoreRepository.fetchPublicCatalog();
        if (!active) return;
        if (pub.categories.length > 0) {
          setCategories(pub.categories.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)));
          setCloudSynced(true);
        }
        if (pub.ebooks.length > 0) setEbooks(pub.ebooks);
        if (pub.gateways.length > 0) setGateways(pub.gateways);
        if (pub.coupons.length > 0) setCoupons(pub.coupons);
        if (pub.popups.length > 0) setPopups(pub.popups);
        if (pub.websiteSettings) setWebsiteSettings(pub.websiteSettings);
        if (pub.qrSettings) setQrSettings(pub.qrSettings);
      } catch {
        // Storefront stays usable with seed defaults until admin initializes cloud catalog
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Real-time Firestore listener so storefront reflects Admin edits immediately without redeploy.
  // In authenticated Admin mode we skip filtered public listeners for ebooks/gateways/coupons/popups
  // so draft/disabled items stay visible in the Admin dashboard.
  useEffect(() => {
    const unsubscribe = firestoreRepository.subscribePublicCatalog({
      onCategories: (items) => {
        setCategories(items);
        setCloudSynced(true);
      },
      onWebsiteSettings: (settings) => {
        setWebsiteSettings(settings);
        setCloudSynced(true);
      },
      onQrSettings: (settings) => {
        setQrSettings(settings);
      },
      ...(isAdminAuthenticated
        ? {}
        : {
            onEbooks: (items: Ebook[]) => setEbooks(items),
            onGateways: (items: PaymentGateway[]) => setGateways(items),
            onCoupons: (items: Coupon[]) => setCoupons(items),
            onPopups: (items: PopupBanner[]) => setPopups(items),
          }),
    });
    return unsubscribe;
  }, [isAdminAuthenticated]);

  // Firebase Auth listener + scoped data fetch
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setCurrentCustomer(null);
        return;
      }

      try {
        const profile = await firestoreRepository.getOrCreateUserProfile(
          user.uid,
          user.email || '',
          user.displayName || ''
        );
        setCurrentCustomer(profile);

        const isVerifiedAdmin =
          user.emailVerified &&
          (user.email || '').toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();

        if (isVerifiedAdmin) {
          await firestoreRepository.seedAdminRecord(
            user.uid,
            user.email || INITIAL_ADMIN_EMAIL,
            user.displayName || 'NoteOrbit Admin'
          );
          const adminData = await firestoreRepository.fetchAdminWorkspace();
          if (adminData.categories.length > 0) {
            setCategories(adminData.categories);
            setCloudSynced(true);
          }
          if (adminData.ebooks.length > 0) setEbooks(adminData.ebooks);
          if (adminData.customers.length > 0) setCustomers(adminData.customers);
          if (adminData.orders.length > 0) setOrders(adminData.orders);
          if (adminData.gateways.length > 0) setGateways(adminData.gateways);
          if (adminData.transactions.length > 0) setTransactions(adminData.transactions);
          if (adminData.coupons.length > 0) setCoupons(adminData.coupons);
          setCouponUsages(adminData.couponUsages);
          setPopups(adminData.popups);
          if (adminData.emailSettings) setEmailSettings(adminData.emailSettings);
          if (adminData.emailTemplates.length > 0) setEmailTemplates(adminData.emailTemplates);
          if (adminData.emailLogs.length > 0) setEmailLogs(adminData.emailLogs);
          if (adminData.aiHistory.length > 0) setAiHistory(adminData.aiHistory);
        } else {
          const scoped = await firestoreRepository.fetchUserScopedData(user.uid);
          if (scoped.orders.length > 0) setOrders(scoped.orders);
          if (scoped.downloads.length > 0) setDownloads(scoped.downloads);
        }
      } catch (error) {
        console.error('Auth/Firestore sync error:', error);
      }
    });

    return unsubscribe;
  }, []);

  // Listen for browser back/forward
  useEffect(() => {
    const onPop = () => {
      setIsAdminRoute(isAdminPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigateCustomer = useCallback(
    (
      page: CustomerPage,
      options?: {
        ebookId?: string;
        categoryId?: string;
        scrollToCatalog?: boolean;
        orderId?: string;
        accountTab?: 'purchases' | 'library' | 'orders' | 'downloads' | 'profile';
      }
    ) => {
      if (isAdminRoute) {
        window.history.pushState({}, '', '/');
        setIsAdminRoute(false);
      }
      if (options?.ebookId) setSelectedEbookId(options.ebookId);
      if (options?.categoryId) setSelectedCategoryId(options.categoryId);
      if (options?.orderId) setActiveOrderId(options.orderId);
      if (options?.accountTab) setAccountTab(options.accountTab);
      setCustomerPage(page);
      if (options?.scrollToCatalog && page === 'home') {
        window.setTimeout(() => {
          document.getElementById('digital-catalog')?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [isAdminRoute]
  );

  const navigateAdmin = useCallback((section?: AdminSection) => {
    if (!isAdminPath(window.location.pathname)) {
      window.history.pushState({}, '', '/admin');
    }
    setIsAdminRoute(true);
    if (section) setAdminSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const signInWithGoogleAccount = useCallback(async () => {
    try {
      const cred = await signInWithGoogle();
      pushToast('Signed in with Google', cred.user.email || undefined, 'success');
    } catch (error) {
      pushToast(
        'Sign-in failed',
        error instanceof Error ? error.message : 'Popup closed or blocked',
        'error'
      );
    }
  }, [pushToast]);

  const logoutCustomer = useCallback(async () => {
    await signOutFirebase();
    setCurrentCustomer(null);
    pushToast('Signed out', 'Firebase session cleared', 'info');
  }, [pushToast]);

  const logoutAdmin = useCallback(async () => {
    await signOutFirebase();
    pushToast('Signed out of Admin', 'Session closed', 'info');
  }, [pushToast]);

  const seedCloudDatabase = useCallback(async () => {
    if (!isAdminAuthenticated) {
      pushToast('Admin sign-in required', `Sign in as ${INITIAL_ADMIN_EMAIL}`, 'warning');
      return;
    }
    try {
      await firestoreRepository.seedInitialData({
        categories: INITIAL_CATEGORIES,
        ebooks: INITIAL_EBOOKS,
        gateways: INITIAL_GATEWAYS,
        coupons: INITIAL_COUPONS,
        qrSettings: INITIAL_QR_SETTINGS,
        websiteSettings: INITIAL_WEBSITE_SETTINGS,
        emailSettings: INITIAL_EMAIL_SETTINGS,
        emailTemplates: INITIAL_EMAIL_TEMPLATES,
      });
      setCloudSynced(true);
      pushToast('Firestore catalog initialized', 'All initial NoteOrbit records synced to cloud', 'success');
    } catch (error) {
      pushToast('Cloud sync failed', error instanceof Error ? error.message.slice(0, 120) : 'Check rules', 'error');
    }
  }, [isAdminAuthenticated, pushToast]);

  // Cart
  const addToCart = useCallback(
    (ebookId: string, openDrawer = false) => {
      const target = ebooks.find((b) => b.id === ebookId);
      if (!target) return;
      setCart((prev) => {
        if (prev.some((item) => item.ebookId === ebookId)) {
          pushToast('Already in your bag', target.title, 'info');
          return prev;
        }
        pushToast('Added to Bag', target.title, 'success');
        return [...prev, { ebookId, quantity: 1 }];
      });
      if (openDrawer) setIsBagOpen(true);
    },
    [ebooks, pushToast]
  );

  const removeFromCart = useCallback((ebookId: string) => {
    setCart((prev) => prev.filter((item) => item.ebookId !== ebookId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const cartSubtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const book = ebooks.find((b) => b.id === item.ebookId);
        if (!book) return sum;
        return sum + (book.discountPriceInr ?? book.priceInr) * item.quantity;
      }, 0),
    [cart, ebooks]
  );

  // Orders (ALWAYS pending_verification on create!)
  const placePendingOrder = useCallback(
    (payload: PlaceOrderPayload): Order => {
      const orderItems = cart
        .map((c) => {
          const book = ebooks.find((b) => b.id === c.ebookId);
          if (!book) return null;
          return {
            ebookId: book.id,
            title: book.title,
            author: book.author,
            priceInr: book.discountPriceInr ?? book.priceInr,
            quantity: c.quantity,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const subtotal = orderItems.reduce((sum, it) => sum + it.priceInr * it.quantity, 0);
      const total = Math.max(0, subtotal - payload.discountInr);
      const orderNumber = 1045 + orders.length;
      const orderRef = `NO-2026-${orderNumber}`;
      const nowLabel = new Date().toISOString().replace('T', ' ').slice(0, 16);
      const uid = firebaseUser?.uid || currentCustomer?.id || `guest-${Date.now()}`;

      const newOrder: Order = {
        id: `ord-${Date.now()}`,
        orderRef,
        userId: uid,
        customerId: uid,
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        customerPhone: payload.customerPhone,
        billingAddress: payload.billingAddress,
        billingCity: payload.billingCity,
        billingState: payload.billingState,
        billingPincode: payload.billingPincode,
        items: orderItems,
        subtotalInr: subtotal,
        discountInr: payload.discountInr,
        totalInr: total,
        currency: 'INR',
        couponCode: payload.couponCode,
        gatewayId: payload.gatewayId,
        gatewayName: payload.gatewayName,
        paymentMethodType: payload.paymentMethodType,
        transactionRef: payload.transactionRef.trim() || `PENDING-${orderNumber}`,
        paymentStatus: 'pending_verification',
        deliveryStatus: 'awaiting_payment',
        refundStatus: 'none',
        emailDeliveryStatus: 'not_sent',
        confirmationEmailSent: false,
        notes: 'Awaiting independent webhook signature check or admin reconciliation.',
        createdAt: nowLabel,
      };

      const newTxn: PaymentTransaction = {
        id: `txn-${Date.now()}`,
        userId: uid,
        orderId: newOrder.id,
        orderRef,
        gatewayId: payload.gatewayId,
        gatewayName: payload.gatewayName,
        amountInr: total,
        currency: 'INR',
        status: 'pending_verification',
        providerRef: newOrder.transactionRef,
        signatureVerified: false,
        webhookReceived: false,
        createdAt: nowLabel,
      };

      setOrders((prev) => [newOrder, ...prev]);
      setTransactions((prev) => [newTxn, ...prev]);
      setActiveOrderId(newOrder.id);
      setCart([]);

      if (firebaseUser) {
        firestoreRepository
          .createPendingOrderAtomic(newOrder, newTxn)
          .catch((err) => console.error('Order persist failed:', err));
      }

      pushToast('Order Submitted (Pending Verification)', orderRef, 'warning');
      return newOrder;
    },
    [cart, currentCustomer, ebooks, firebaseUser, orders.length, pushToast]
  );

  const resolveAdminDeliveryUrl = useCallback(async (ebookId: string): Promise<string | null> => {
    try {
      const fromDb = await firestoreRepository.getDeliveryLink(ebookId);
      if (fromDb) return fromDb;
    } catch {
      // Fallback to server vault
    }
    try {
      const resp = await authFetch(`/api/admin/ebooks/${encodeURIComponent(ebookId)}/delivery-link`);
      if (resp.ok) {
        const data = (await resp.json()) as { googleDriveUrl?: string | null };
        return data.googleDriveUrl || null;
      }
    } catch {
      // ignore
    }
    return null;
  }, []);

  const dispatchOrderConfirmationEmail = useCallback(
    async (
      order: Order,
      forceResend: boolean,
      resolvedUrls?: Record<string, string>
    ): Promise<'sent' | 'failed' | 'skipped'> => {
      if (order.paymentStatus !== 'verified') {
        return 'failed';
      }
      try {
        const resp = await authFetch(
          `/api/admin/orders/${encodeURIComponent(order.id)}/send-confirmation`,
          {
            method: 'POST',
            body: JSON.stringify({
              paymentStatus: 'verified',
              forceResend,
              orderRef: order.orderRef,
              transactionRef: order.transactionRef,
              createdAt: order.createdAt,
              totalInr: order.totalInr,
              gatewayName: order.gatewayName,
              customerName: order.customerName,
              customerEmail: order.customerEmail,
              supportEmail: websiteSettings.supportEmail || INITIAL_ADMIN_EMAIL,
              items: order.items.map((it) => ({
                ebookId: it.ebookId,
                title: it.title,
                priceInr: it.priceInr,
                driveUrl: resolvedUrls?.[it.ebookId],
              })),
            }),
          }
        );
        const result = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          skipped?: boolean;
          status?: 'accepted' | 'delivered' | 'failed';
          messageId?: string;
          sentAt?: string;
          provider?: string;
          subject?: string;
          error?: string;
        };

        if (result.skipped) {
          return 'skipped';
        }

        const sentAt = result.sentAt || new Date().toISOString().replace('T', ' ').slice(0, 16);
        const delivered = resp.ok && Boolean(result.ok);
        const nextStatus: Order['emailDeliveryStatus'] = delivered ? 'sent' : 'failed';

        const updatedWithEmail: Order = {
          ...order,
          emailDeliveryStatus: nextStatus,
          confirmationEmailSent: delivered || Boolean(order.confirmationEmailSent),
          confirmationEmailSentAt: delivered ? sentAt : order.confirmationEmailSentAt,
        };
        setOrders((prev) => prev.map((o) => (o.id === order.id ? updatedWithEmail : o)));
        if (isAdminAuthenticated) {
          firestoreRepository.saveOrder(updatedWithEmail).catch(() => {});
        }

        const logEntry: EmailLog = {
          id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          recipient: order.customerEmail,
          templateName: forceResend
            ? 'Purchase Confirmation (Resent)'
            : 'Purchase Confirmation & Drive Access',
          subject: result.subject || `Your Purchase Was Successful! — ${order.orderRef}`,
          emailType: 'purchase_confirmation',
          orderId: order.id,
          orderRef: order.orderRef,
          status: delivered ? (result.status || 'accepted') : 'failed',
          provider: result.provider || emailSettings.provider.toUpperCase(),
          providerMessageId: result.messageId,
          failureReason: !delivered ? result.error || `HTTP ${resp.status}` : undefined,
          sentAt,
        };
        setEmailLogs((prev) => [logEntry, ...prev]);
        if (isAdminAuthenticated) {
          firestoreRepository.saveEmailLog(logEntry).catch(() => {});
        }
        return delivered ? 'sent' : 'failed';
      } catch (err) {
        const failedOrder: Order = { ...order, emailDeliveryStatus: 'failed' };
        setOrders((prev) => prev.map((o) => (o.id === order.id ? failedOrder : o)));
        const failedLog: EmailLog = {
          id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          recipient: order.customerEmail,
          templateName: forceResend
            ? 'Purchase Confirmation (Resent)'
            : 'Purchase Confirmation & Drive Access',
          subject: `Your Purchase Was Successful! — ${order.orderRef}`,
          emailType: 'purchase_confirmation',
          orderId: order.id,
          orderRef: order.orderRef,
          status: 'failed',
          provider: emailSettings.provider.toUpperCase(),
          failureReason: err instanceof Error ? err.message : 'Network error sending email',
          sentAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        };
        setEmailLogs((prev) => [failedLog, ...prev]);
        if (isAdminAuthenticated) {
          firestoreRepository.saveOrder(failedOrder).catch(() => {});
          firestoreRepository.saveEmailLog(failedLog).catch(() => {});
        }
        return 'failed';
      }
    },
    [emailSettings.provider, isAdminAuthenticated, websiteSettings.supportEmail]
  );

  const reconcileOrderPayment = useCallback(
    (orderId: string, nextStatus: OrderPaymentStatus, reference?: string) => {
      const targetOrder = orders.find((o) => o.id === orderId);
      if (!targetOrder) return;
      const nowLabel = new Date().toISOString().replace('T', ' ').slice(0, 16);

      const updatedOrder: Order = {
        ...targetOrder,
        paymentStatus: nextStatus,
        transactionRef: reference?.trim() || targetOrder.transactionRef,
        deliveryStatus:
          nextStatus === 'verified'
            ? 'delivered'
            : nextStatus === 'refunded'
            ? 'revoked'
            : 'awaiting_payment',
        refundStatus: nextStatus === 'refunded' ? 'refunded' : targetOrder.refundStatus,
        verifiedAt: nextStatus === 'verified' ? nowLabel : targetOrder.verifiedAt,
        emailDeliveryStatus:
          nextStatus === 'verified'
            ? targetOrder.confirmationEmailSent
              ? 'sent'
              : 'pending'
            : targetOrder.emailDeliveryStatus || 'not_sent',
      };

      setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
      if (isAdminAuthenticated) {
        firestoreRepository.saveOrder(updatedOrder).catch(() => {});
      }

      setTransactions((prev) =>
        prev.map((t) => {
          if (t.orderId !== orderId) return t;
          const nextTxn: PaymentTransaction = {
            ...t,
            status: nextStatus,
            providerRef: reference?.trim() || t.providerRef,
            signatureVerified: nextStatus === 'verified',
          };
          if (isAdminAuthenticated) {
            firestoreRepository.saveTransaction(nextTxn).catch(() => {});
          }
          return nextTxn;
        })
      );

      if (nextStatus === 'verified') {
        const bookIds = targetOrder.items.map((i) => i.ebookId);
        const targetCustomer = customers.find(
          (c) =>
            c.id === targetOrder.customerId ||
            c.email.toLowerCase() === targetOrder.customerEmail.toLowerCase()
        );
        const updatedPurchasedIds = Array.from(
          new Set([...(targetCustomer?.purchasedEbookIds ?? []), ...bookIds])
        );
        const nextSpent = (targetCustomer?.totalSpentInr ?? 0) + targetOrder.totalInr;
        const nextOrdersCount = (targetCustomer?.ordersCount ?? 0) + 1;

        setCustomers((prev) =>
          prev.map((c) => {
            if (
              c.id !== targetOrder.customerId &&
              c.email.toLowerCase() !== targetOrder.customerEmail.toLowerCase()
            ) {
              return c;
            }
            return {
              ...c,
              purchasedEbookIds: updatedPurchasedIds,
              totalSpentInr: nextSpent,
              ordersCount: nextOrdersCount,
            };
          })
        );

        const buyerUid = targetOrder.userId || targetOrder.customerId;
        if (isAdminAuthenticated && buyerUid && !buyerUid.startsWith('guest-')) {
          firestoreRepository
            .updateUserEntitlements(buyerUid, {
              name: targetCustomer?.name || targetOrder.customerName,
              email: targetCustomer?.email || targetOrder.customerEmail,
              status: targetCustomer?.status || 'active',
              purchasedEbookIds: updatedPurchasedIds,
              totalSpentInr: nextSpent,
              ordersCount: nextOrdersCount,
            })
            .catch(() => {});
        }

        if (isAdminAuthenticated) {
          (async () => {
            // 1. Grant private Google Drive delivery URLs onto the verified order subcollection
            const resolvedUrls: Record<string, string> = {};
            const deliveryItems: { ebookId: string; title: string; googleDriveUrl: string }[] = [];
            for (const item of targetOrder.items) {
              const url = await resolveAdminDeliveryUrl(item.ebookId);
              if (url) {
                resolvedUrls[item.ebookId] = url;
                deliveryItems.push({ ebookId: item.ebookId, title: item.title, googleDriveUrl: url });
              }
            }
            if (deliveryItems.length > 0 && buyerUid) {
              await firestoreRepository
                .grantOrderDeliveryLinks({
                  orderId: targetOrder.id,
                  userId: buyerUid,
                  items: deliveryItems,
                })
                .catch(() => {});
            }

            // 1b. Track coupon redemption once order is verified
            if (targetOrder.couponCode) {
              const matchedCoupon = coupons.find(
                (c) => c.code.toUpperCase() === targetOrder.couponCode!.toUpperCase()
              );
              if (matchedCoupon) {
                const usageRecord: CouponUsage = {
                  id: `cu-${targetOrder.id}`,
                  couponId: matchedCoupon.id,
                  couponCode: matchedCoupon.code,
                  orderId: targetOrder.id,
                  orderRef: targetOrder.orderRef,
                  userId: buyerUid || undefined,
                  customerEmail: targetOrder.customerEmail,
                  discountInr: targetOrder.discountInr,
                  usedAt: new Date().toISOString(),
                };
                const updatedCoupon: Coupon = {
                  ...matchedCoupon,
                  usedCount: (matchedCoupon.usedCount ?? 0) + 1,
                  updatedAt: new Date().toISOString(),
                };
                await Promise.all([
                  firestoreRepository.saveCouponUsage(usageRecord).catch(() => {}),
                  firestoreRepository.saveCoupon(updatedCoupon).catch(() => {}),
                ]);
                setCouponUsages((prev) =>
                  prev.some((u) => u.id === usageRecord.id) ? prev : [usageRecord, ...prev]
                );
                setCoupons((prev) =>
                  prev.map((c) => (c.id === updatedCoupon.id ? updatedCoupon : c))
                );
              }
            }

            // 2. Send idempotent HTML purchase confirmation email ONLY when verified
            if (emailSettings.automaticEmailsEnabled) {
              const outcome = await dispatchOrderConfirmationEmail(updatedOrder, false, resolvedUrls);
              if (outcome === 'failed') {
                pushToast(
                  'Payment verified · Email pending',
                  'Configure sender credentials in Admin → Email Configuration to resend.',
                  'warning'
                );
              }
            } else {
              const notSentOrder: Order = { ...updatedOrder, emailDeliveryStatus: 'pending' };
              setOrders((prev) => prev.map((o) => (o.id === orderId ? notSentOrder : o)));
              firestoreRepository.saveOrder(notSentOrder).catch(() => {});
              const logEntry: EmailLog = {
                id: `el-${Date.now()}`,
                recipient: targetOrder.customerEmail,
                templateName: 'Purchase Confirmation & Drive Access',
                subject: `Your Purchase Was Successful! — ${targetOrder.orderRef}`,
                emailType: 'purchase_confirmation',
                orderId: targetOrder.id,
                orderRef: targetOrder.orderRef,
                status: 'pending',
                provider: `${emailSettings.provider.toUpperCase()} (Auto-email off)`,
                sentAt: nowLabel,
              };
              setEmailLogs((prev) => [logEntry, ...prev]);
              firestoreRepository.saveEmailLog(logEntry).catch(() => {});
            }
          })().catch(() => {});
        }
      }

      pushToast(
        `Order marked ${nextStatus.replace('_', ' ')}`,
        targetOrder.orderRef,
        nextStatus === 'verified' ? 'success' : 'info'
      );
    },
    [
      coupons,
      customers,
      dispatchOrderConfirmationEmail,
      emailSettings.automaticEmailsEnabled,
      emailSettings.provider,
      isAdminAuthenticated,
      orders,
      pushToast,
      resolveAdminDeliveryUrl,
    ]
  );

  const resendOrderConfirmationEmail = useCallback(
    async (orderId: string) => {
      const targetOrder = orders.find((o) => o.id === orderId);
      if (!targetOrder) return;
      if (targetOrder.paymentStatus !== 'verified') {
        pushToast(
          'Cannot send confirmation',
          'Only verified orders can receive a purchase confirmation email.',
          'warning'
        );
        return;
      }
      if (!isAdminAuthenticated) {
        pushToast('Admin sign-in required', undefined, 'error');
        return;
      }

      const resolvedUrls: Record<string, string> = {};
      const deliveryItems: { ebookId: string; title: string; googleDriveUrl: string }[] = [];
      for (const item of targetOrder.items) {
        const url = await resolveAdminDeliveryUrl(item.ebookId);
        if (url) {
          resolvedUrls[item.ebookId] = url;
          deliveryItems.push({ ebookId: item.ebookId, title: item.title, googleDriveUrl: url });
        }
      }
      const buyerUid = targetOrder.userId || targetOrder.customerId;
      if (deliveryItems.length > 0 && buyerUid) {
        await firestoreRepository
          .grantOrderDeliveryLinks({ orderId: targetOrder.id, userId: buyerUid, items: deliveryItems })
          .catch(() => {});
      }

      const outcome = await dispatchOrderConfirmationEmail(targetOrder, true, resolvedUrls);
      if (outcome === 'sent') {
        pushToast('Confirmation email resent', targetOrder.customerEmail, 'success');
      } else {
        pushToast(
          'Email delivery failed',
          'Verify your SMTP/Resend settings in Admin → Email Settings.',
          'error'
        );
      }
    },
    [dispatchOrderConfirmationEmail, isAdminAuthenticated, orders, pushToast, resolveAdminDeliveryUrl]
  );

  const getPurchasedEbookUrl = useCallback(
    async (ebookId: string, orderId?: string): Promise<string | null> => {
      if (!firebaseUser) return null;
      if (orderId) {
        const links = await firestoreRepository.getOrderDeliveryLinks(orderId);
        if (links[ebookId]) return links[ebookId];
      }
      try {
        const resp = await authFetch(`/api/purchases/${encodeURIComponent(ebookId)}/access`);
        if (!resp.ok) return null;
        const data = (await resp.json()) as { googleDriveUrl?: string | null };
        return data.googleDriveUrl || null;
      } catch {
        return null;
      }
    },
    [firebaseUser]
  );

  // Real Express PDF Download when pdfStorageKey exists + user authenticated
  const recordDownload = useCallback(
    async (ebook: Ebook) => {
      const nowLabel = new Date().toISOString().replace('T', ' ').slice(0, 16);
      const record: DownloadRecord = {
        id: `dl-${Date.now()}`,
        userId: firebaseUser?.uid || currentCustomer?.id || 'guest',
        ebookId: ebook.id,
        ebookTitle: ebook.title,
        orderId: 'LIBRARY',
        downloadedAt: nowLabel,
        format: `PDF (${ebook.pdfSizeMb} MB)`,
        deviceLabel: 'Browser Download',
      };
      setDownloads((prev) => [record, ...prev]);

      if (firebaseUser) {
        firestoreRepository.saveDownload(record).catch(() => {});
      }

      if (ebook.pdfStorageKey && firebaseUser) {
        try {
          const resp = await authFetch(`/api/downloads/${encodeURIComponent(ebook.pdfStorageKey)}`);
          if (!resp.ok) {
            const errBody = (await resp.json().catch(() => ({}))) as { error?: string };
            throw new Error(errBody.error || `Download denied (${resp.status})`);
          }
          const blob = await resp.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = ebook.pdfFileName || `${ebook.slug}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          pushToast('Download started', ebook.pdfFileName, 'success');
          return;
        } catch (err) {
          pushToast(
            'Download unavailable',
            err instanceof Error ? err.message : 'Verify purchase or upload PDF in Admin → eBooks',
            'error'
          );
          return;
        }
      }

      pushToast(
        'Download logged',
        `Upload ${ebook.pdfFileName} in Admin → eBooks to enable real file streaming`,
        'info'
      );
    },
    [currentCustomer, firebaseUser, pushToast]
  );

  // Shared helper that guarantees Admin mutations await Firestore confirmation
  // before updating saved UI state or showing success confirmation.
  const runSave = useCallback(
    async <T,>(
      operation: () => Promise<T>,
      successTitle?: string,
      successDescription?: string
    ): Promise<T> => {
      if (!isAdminAuthenticated) {
        const err = new Error('Admin sign-in is required to persist changes.');
        pushToast('Admin sign-in required', err.message, 'error');
        throw err;
      }
      setSyncStatus('saving');
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      try {
        const result = await operation();
        setSyncStatus('saved');
        setCloudSynced(true);
        if (successTitle) pushToast(successTitle, successDescription, 'success');
        syncTimerRef.current = window.setTimeout(() => {
          setSyncStatus((prev) => (prev === 'saved' ? 'idle' : prev));
        }, 3500);
        return result;
      } catch (error) {
        setSyncStatus('error');
        const msg = error instanceof Error ? error.message.slice(0, 140) : 'Database write failed';
        pushToast('Save failed — not synced', msg, 'error');
        throw error;
      }
    },
    [isAdminAuthenticated, pushToast]
  );

  // Admin Mutations (awaited Firestore persistence — zero silent failures)
  const upsertEbook = useCallback(
    async (ebook: Ebook) => {
      await runSave(
        () => firestoreRepository.saveEbook(ebook),
        'eBook saved',
        ebook.title
      );
      setEbooks((prev) => {
        const exists = prev.some((item) => item.id === ebook.id);
        return exists ? prev.map((item) => (item.id === ebook.id ? ebook : item)) : [ebook, ...prev];
      });
    },
    [runSave]
  );

  const deleteEbook = useCallback(
    async (id: string) => {
      await runSave(() => firestoreRepository.removeEbook(id), 'eBook deleted');
      setEbooks((prev) => prev.filter((b) => b.id !== id));
      setCart((prev) => prev.filter((c) => c.ebookId !== id));
    },
    [runSave]
  );

  const toggleEbookStatus = useCallback(
    async (id: string) => {
      const target = ebooks.find((b) => b.id === id);
      if (!target) return;
      const next: Ebook = { ...target, status: target.status === 'published' ? 'draft' : 'published' };
      await runSave(
        () => firestoreRepository.saveEbook(next),
        `eBook set to ${next.status}`,
        next.title
      );
      setEbooks((prev) => prev.map((b) => (b.id === id ? next : b)));
    },
    [ebooks, runSave]
  );

  const toggleCustomerStatus = useCallback((id: string) => {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, status: c.status === 'active' ? 'suspended' : 'active' } : c
      )
    );
  }, []);

  const upsertCategory = useCallback(
    async (cat: Category) => {
      await runSave(
        () => firestoreRepository.saveCategory(cat),
        'Category saved',
        cat.name
      );
      setCategories((prev) => {
        const exists = prev.some((item) => item.id === cat.id);
        const next = exists ? prev.map((item) => (item.id === cat.id ? cat : item)) : [...prev, cat];
        return next.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
      });
    },
    [runSave]
  );

  const deleteCategorySafe = useCallback(
    async (id: string, reassignToCategoryId?: string) => {
      const linkedEbooks = ebooks.filter((b) => b.categoryId === id);
      if (linkedEbooks.length > 0 && !reassignToCategoryId) {
        const err = new Error(
          `This category still contains ${linkedEbooks.length} eBook(s). Reassign them before deleting.`
        );
        pushToast('Reassignment required', err.message, 'warning');
        throw err;
      }
      await runSave(
        () =>
          firestoreRepository.reassignAndDeleteCategory({
            categoryId: id,
            reassignToCategoryId,
            linkedEbooks,
          }),
        'Category deleted',
        linkedEbooks.length > 0
          ? `${linkedEbooks.length} eBook(s) safely reassigned.`
          : undefined
      );
      if (linkedEbooks.length > 0 && reassignToCategoryId) {
        setEbooks((prev) =>
          prev.map((b) => (b.categoryId === id ? { ...b, categoryId: reassignToCategoryId } : b))
        );
      }
      setCategories((prev) => prev.filter((c) => c.id !== id));
    },
    [ebooks, pushToast, runSave]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      await deleteCategorySafe(id);
    },
    [deleteCategorySafe]
  );

  const upsertCoupon = useCallback(
    async (coupon: Coupon) => {
      await runSave(
        () => firestoreRepository.saveCoupon(coupon),
        'Coupon saved',
        coupon.code
      );
      setCoupons((prev) => {
        const exists = prev.some((c) => c.id === coupon.id);
        return exists ? prev.map((c) => (c.id === coupon.id ? coupon : c)) : [coupon, ...prev];
      });
    },
    [runSave]
  );

  const deleteCoupon = useCallback(
    async (id: string) => {
      await runSave(() => firestoreRepository.removeCoupon(id), 'Coupon deleted');
      setCoupons((prev) => prev.filter((c) => c.id !== id));
    },
    [runSave]
  );

  const upsertPopup = useCallback(
    async (popup: PopupBanner) => {
      await runSave(
        () => firestoreRepository.savePopup(popup),
        'Popup saved',
        popup.title
      );
      setPopups((prev) => {
        const exists = prev.some((p) => p.id === popup.id);
        return exists ? prev.map((p) => (p.id === popup.id ? popup : p)) : [popup, ...prev];
      });
    },
    [runSave]
  );

  const deletePopup = useCallback(
    async (id: string) => {
      await runSave(() => firestoreRepository.removePopup(id), 'Popup deleted');
      setPopups((prev) => prev.filter((p) => p.id !== id));
    },
    [runSave]
  );

  const upsertGateway = useCallback(
    async (gw: PaymentGateway) => {
      const exists = gateways.some((item) => item.id === gw.id);
      let next = exists ? gateways.map((item) => (item.id === gw.id ? gw : item)) : [...gateways, gw];
      if (gw.isDefault) {
        next = next.map((item) => ({ ...item, isDefault: item.id === gw.id }));
      }
      await runSave(
        async () => {
          await Promise.all(next.map((item) => firestoreRepository.saveGateway(item)));
        },
        'Gateway saved',
        `${gw.displayName} synced to checkout`
      );
      setGateways(next);
    },
    [gateways, runSave]
  );

  const deleteGateway = useCallback(
    async (id: string) => {
      await runSave(() => firestoreRepository.removeGateway(id), 'Gateway deleted');
      setGateways((prev) => prev.filter((g) => g.id !== id));
    },
    [runSave]
  );

  const toggleGatewayEnabled = useCallback(
    async (id: string) => {
      const target = gateways.find((g) => g.id === id);
      if (!target) return;
      const next = { ...target, enabled: !target.enabled };
      await runSave(
        () => firestoreRepository.saveGateway(next),
        'Gateway availability updated',
        'Checkout reflects this change immediately'
      );
      setGateways((prev) => prev.map((g) => (g.id === id ? next : g)));
    },
    [gateways, runSave]
  );

  const setDefaultGateway = useCallback(
    async (id: string) => {
      const next = gateways.map((g) => ({ ...g, isDefault: g.id === id }));
      await runSave(
        async () => {
          await Promise.all(next.map((g) => firestoreRepository.saveGateway(g)));
        },
        'Default payment gateway updated'
      );
      setGateways(next);
    },
    [gateways, runSave]
  );

  const moveGatewayOrder = useCallback(
    async (id: string, direction: 'up' | 'down') => {
      const sorted = [...gateways].sort((a, b) => a.displayOrder - b.displayOrder);
      const index = sorted.findIndex((g) => g.id === id);
      if (index === -1) return;
      const swapIndex = direction === 'up' ? index - 1 : index + 1;
      if (swapIndex < 0 || swapIndex >= sorted.length) return;
      const temp = sorted[index];
      sorted[index] = sorted[swapIndex];
      sorted[swapIndex] = temp;
      const next = sorted.map((item, idx) => ({ ...item, displayOrder: idx + 1 }));
      await runSave(async () => {
        await Promise.all(next.map((g) => firestoreRepository.saveGateway(g)));
      });
      setGateways(next);
    },
    [gateways, runSave]
  );

  const updateQrSettings = useCallback(
    async (settings: QrPaymentSettings) => {
      await runSave(
        () => firestoreRepository.saveQrSettings(settings),
        'QR Payment settings saved',
        'Synced with customer checkout'
      );
      setQrSettings(settings);
    },
    [runSave]
  );

  const updateEmailSettings = useCallback(
    async (settings: EmailSettings) => {
      await runSave(
        () => firestoreRepository.saveEmailSettings(settings),
        'Email provider settings saved',
        'Store real secrets in server vault'
      );
      setEmailSettings(settings);
    },
    [runSave]
  );

  const updateEmailTemplate = useCallback(
    async (template: EmailTemplate) => {
      await runSave(
        () => firestoreRepository.saveEmailTemplate(template),
        'Email template updated',
        template.name
      );
      setEmailTemplates((prev) => prev.map((t) => (t.id === template.id ? template : t)));
    },
    [runSave]
  );

  const appendEmailLog = useCallback(
    async (log: EmailLog) => {
      setEmailLogs((prev) => [log, ...prev]);
      setEmailSettings((prev) => ({ ...prev, lastActivityAt: log.sentAt }));
      if (isAdminAuthenticated) {
        await firestoreRepository.saveEmailLog(log).catch(() => {});
      }
    },
    [isAdminAuthenticated]
  );

  const sendDemoTestEmail = useCallback(
    (recipient: string, templateName: string) => {
      const nowLabel = new Date().toISOString().replace('T', ' ').slice(0, 16);
      const logEntry: EmailLog = {
        id: `el-${Date.now()}`,
        recipient,
        templateName,
        subject: `[Test Log] ${templateName}`,
        emailType: 'test',
        status: 'demo_simulated',
        provider: `${emailSettings.provider.toUpperCase()} (Simulated)`,
        sentAt: nowLabel,
      };
      setEmailLogs((prev) => [logEntry, ...prev]);
      setEmailSettings((prev) => ({ ...prev, lastActivityAt: nowLabel }));
      if (isAdminAuthenticated) {
        firestoreRepository.saveEmailLog(logEntry).catch(() => {});
      }
      pushToast('Test message logged', 'Use Admin → Email Configuration for real sends', 'info');
    },
    [emailSettings.provider, isAdminAuthenticated, pushToast]
  );

  const updateWebsiteSettings = useCallback(
    async (settings: WebsiteSettings) => {
      await runSave(
        () => firestoreRepository.saveWebsiteSettings(settings),
        'Website settings updated',
        'Live storefront refreshed'
      );
      setWebsiteSettings(settings);
    },
    [runSave]
  );

  const addAiHistory = useCallback(
    (record: AiGenerationRecord) => {
      setAiHistory((prev) => [record, ...prev.slice(0, 19)]);
      if (isAdminAuthenticated) {
        firestoreRepository.saveAiGeneration(record).catch(() => {});
      }
    },
    [isAdminAuthenticated]
  );

  const resetDemoData = useCallback(() => {
    storageAdapter.clearAll();
    setCategories(INITIAL_CATEGORIES);
    setEbooks(INITIAL_EBOOKS);
    setCustomers(INITIAL_CUSTOMERS);
    setOrders(INITIAL_ORDERS);
    setDownloads(INITIAL_DOWNLOADS);
    setGateways(INITIAL_GATEWAYS);
    setTransactions(INITIAL_TRANSACTIONS);
    setQrSettings(INITIAL_QR_SETTINGS);
    setEmailSettings(INITIAL_EMAIL_SETTINGS);
    setEmailTemplates(INITIAL_EMAIL_TEMPLATES);
    setEmailLogs(INITIAL_EMAIL_LOGS);
    setCoupons(INITIAL_COUPONS);
    setCouponUsages([]);
    setPopups([]);
    setWebsiteSettings(INITIAL_WEBSITE_SETTINGS);
    setAiHistory([]);
    setCart([]);
    pushToast('Local preview reset', 'Firestore database records were NOT deleted', 'info');
  }, [pushToast]);

  const value: NoteOrbitContextValue = {
    isAdminRoute,
    customerPage,
    selectedEbookId,
    selectedCategoryId,
    catalogCollectionFilter,
    activeOrderId,
    accountTab,
    setAccountTab,
    adminSection,
    navigateCustomer,
    navigateAdmin,
    setSelectedCategoryId,
    setCatalogCollectionFilter,
    setAdminSection,
    isBagOpen,
    setIsBagOpen,
    toasts,
    pushToast,
    dismissToast,
    authReady,
    firebaseUser,
    currentCustomer,
    isAdminAuthenticated,
    signInWithGoogleAccount,
    logoutCustomer,
    logoutAdmin,
    seedCloudDatabase,
    cloudSynced,
    syncStatus,
    categories,
    ebooks,
    customers,
    orders,
    downloads,
    gateways,
    transactions,
    qrSettings,
    emailSettings,
    emailTemplates,
    emailLogs,
    coupons,
    couponUsages,
    popups,
    websiteSettings,
    testimonials: INITIAL_TESTIMONIALS,
    aiHistory,
    cart,
    addToCart,
    removeFromCart,
    clearCart,
    cartCount,
    cartSubtotal,
    placePendingOrder,
    reconcileOrderPayment,
    resendOrderConfirmationEmail,
    getPurchasedEbookUrl,
    recordDownload,
    upsertEbook,
    deleteEbook,
    toggleEbookStatus,
    toggleCustomerStatus,
    upsertCategory,
    deleteCategory,
    deleteCategorySafe,
    upsertCoupon,
    deleteCoupon,
    upsertPopup,
    deletePopup,
    upsertGateway,
    deleteGateway,
    toggleGatewayEnabled,
    setDefaultGateway,
    moveGatewayOrder,
    updateQrSettings,
    updateEmailSettings,
    updateEmailTemplate,
    appendEmailLog,
    sendDemoTestEmail,
    updateWebsiteSettings,
    addAiHistory,
    resetDemoData,
  };

  return <NoteOrbitContext.Provider value={value}>{children}</NoteOrbitContext.Provider>;
};

export function useNoteOrbit(): NoteOrbitContextValue {
  const ctx = useContext(NoteOrbitContext);
  if (!ctx) throw new Error('useNoteOrbit must be used inside NoteOrbitProvider');
  return ctx;
}
