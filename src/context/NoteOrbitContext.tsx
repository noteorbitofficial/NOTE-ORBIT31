import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  INITIAL_CATEGORIES,
  INITIAL_COUPONS,
  INITIAL_EBOOKS,
  INITIAL_EMAIL_SETTINGS,
  INITIAL_EMAIL_TEMPLATES,
  INITIAL_GATEWAYS,
  INITIAL_QR_SETTINGS,
  INITIAL_TESTIMONIALS,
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
  refreshFromDatabase: () => Promise<void>;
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
  reconcileOrderPayment: (orderId: string, nextStatus: OrderPaymentStatus, reference?: string) => Promise<void>;
  resendOrderConfirmationEmail: (orderId: string) => Promise<void>;
  getPurchasedEbookUrl: (ebookId: string, orderId?: string) => Promise<string | null>;
  recordDownload: (ebook: Ebook) => Promise<void>;

  // Admin Mutations (await Firestore confirmation before updating saved state)
  upsertEbook: (ebook: Ebook) => Promise<void>;
  deleteEbook: (id: string) => Promise<void>;
  toggleEbookStatus: (id: string) => Promise<void>;
  toggleCustomerStatus: (id: string) => Promise<void>;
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
  resetDemoData: () => Promise<void>;
}

const isAdminPath = (pathname: string): boolean => {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '');
  return normalized === '/admin' || normalized.startsWith('/admin/');
};

const ALLOWED_CUSTOMER_PAGES: CustomerPage[] = [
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

const ALLOWED_ACCOUNT_TABS = ['purchases', 'library', 'orders', 'downloads', 'profile'] as const;
type AccountTab = (typeof ALLOWED_ACCOUNT_TABS)[number];

const ALLOWED_ADMIN_SECTIONS: AdminSection[] = [
  'dashboard',
  'categories',
  'ebooks',
  'orders',
  'customers',
  'coupons',
  'popups',
  'gateways',
  'qr_payments',
  'email',
  'email_history',
  'website',
  'ai_tools',
];

function parseRouteFromLocation() {
  const admin = isAdminPath(window.location.pathname);
  let page: CustomerPage = 'home';
  let ebookId: string | null = null;
  let categoryId = 'all';
  let orderId: string | null = null;
  let tab: AccountTab = 'purchases';
  let section: AdminSection = 'dashboard';

  try {
    const params = new URLSearchParams(window.location.search);
    const rawPage = params.get('page');
    if (rawPage && ALLOWED_CUSTOMER_PAGES.includes(rawPage as CustomerPage)) {
      page = rawPage as CustomerPage;
    }
    ebookId = params.get('ebookId') || null;
    categoryId = params.get('categoryId') || 'all';
    orderId = params.get('orderId') || null;
    const rawTab = params.get('tab');
    if (rawTab && (ALLOWED_ACCOUNT_TABS as readonly string[]).includes(rawTab)) {
      tab = rawTab as AccountTab;
    }
    const rawSection = params.get('section');
    if (rawSection && ALLOWED_ADMIN_SECTIONS.includes(rawSection as AdminSection)) {
      section = rawSection as AdminSection;
    }
  } catch {
    // ignore URL parse error
  }

  return { admin, page, ebookId, categoryId, orderId, tab, section };
}

function buildCustomerUrl(
  page: CustomerPage,
  opts?: {
    ebookId?: string | null;
    categoryId?: string;
    orderId?: string | null;
    accountTab?: AccountTab;
  }
): string {
  const params = new URLSearchParams();
  if (page !== 'home') params.set('page', page);
  if (page === 'product' && opts?.ebookId) params.set('ebookId', opts.ebookId);
  if (page === 'shop' && opts?.categoryId && opts.categoryId !== 'all') {
    params.set('categoryId', opts.categoryId);
  }
  if (page === 'confirmation' && opts?.orderId) params.set('orderId', opts.orderId);
  if (page === 'account' && opts?.accountTab && opts.accountTab !== 'purchases') {
    params.set('tab', opts.accountTab);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

function buildAdminUrl(section: AdminSection): string {
  return section === 'dashboard' ? '/admin' : `/admin?section=${encodeURIComponent(section)}`;
}

const NoteOrbitContext = createContext<NoteOrbitContextValue | null>(null);

export const NoteOrbitProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialRoute = useMemo(() => parseRouteFromLocation(), []);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(initialRoute.admin);
  const [customerPage, setCustomerPage] = useState<CustomerPage>(initialRoute.page);
  const [selectedEbookId, setSelectedEbookId] = useState<string | null>(initialRoute.ebookId);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(initialRoute.categoryId);
  const [catalogCollectionFilter, setCatalogCollectionFilter] = useState<
    'all' | 'featured' | 'best-selling' | 'recommended' | 'offers'
  >('all');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(initialRoute.orderId);
  const [accountTab, setAccountTabState] = useState<AccountTab>(initialRoute.tab);
  const [adminSection, setAdminSectionState] = useState<AdminSection>(initialRoute.section);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [catalogInitialized, setCatalogInitialized] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const syncTimerRef = useRef<number | null>(null);
  const liveSnapshotActiveRef = useRef(false);
  const fetchEpochRef = useRef(0);

  // Domain State: NEVER hydrate catalog/categories/settings from stale localStorage!
  // Only the customer shopping cart uses localStorage. Firestore is the single source of truth.
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [ebooks, setEbooks] = useState<Ebook[]>(INITIAL_EBOOKS);
  const [customers, setCustomers] = useState<CustomerUser[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [gateways, setGateways] = useState<PaymentGateway[]>(INITIAL_GATEWAYS);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [qrSettings, setQrSettings] = useState<QrPaymentSettings>(INITIAL_QR_SETTINGS);
  const [emailSettings, setEmailSettings] = useState<EmailSettings>(INITIAL_EMAIL_SETTINGS);
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>(INITIAL_EMAIL_TEMPLATES);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>(INITIAL_COUPONS);
  const [couponUsages, setCouponUsages] = useState<CouponUsage[]>([]);
  const [popups, setPopups] = useState<PopupBanner[]>([]);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings>(INITIAL_WEBSITE_SETTINGS);
  const [aiHistory, setAiHistory] = useState<AiGenerationRecord[]>([]);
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

  // Purge any legacy Phase 1 catalog/category/settings cache from localStorage once on startup
  useEffect(() => {
    storageAdapter.clearLegacyCatalogCache();
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  // Keep browser document title & SEO meta description synced live with Website Settings
  useEffect(() => {
    if (websiteSettings.seoTitle) {
      document.title = websiteSettings.seoTitle;
    }
    if (websiteSettings.seoDescription) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', websiteSettings.seoDescription);
    }
  }, [websiteSettings.seoTitle, websiteSettings.seoDescription]);

  // Startup Firestore connectivity probe + authoritative public catalog fetch
  useEffect(() => {
    let active = true;
    const reqEpoch = ++fetchEpochRef.current;
    (async () => {
      await testFirestoreConnection();
      try {
        const pub = await firestoreRepository.fetchPublicCatalog();
        // Guard against race conditions: never overwrite newer live snapshots or admin fetches
        if (!active || liveSnapshotActiveRef.current || reqEpoch < fetchEpochRef.current) return;
        if (pub.initialized) {
          setCatalogInitialized(true);
          setCloudSynced(true);
          // Authoritative: apply Firestore results even if empty (so deleted records never return!)
          setCategories(pub.categories);
          setEbooks(pub.ebooks);
          setGateways(pub.gateways);
          setCoupons(pub.coupons);
          setPopups(pub.popups);
          if (pub.websiteSettings) setWebsiteSettings(pub.websiteSettings);
          if (pub.qrSettings) setQrSettings(pub.qrSettings);
        }
      } catch (err) {
        console.error('Initial catalog fetch failed:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Real-time Firestore synchronization:
  // - Storefront (!isAdminAuthenticated): live public catalog (accepts empty snapshots once initialized).
  // - Admin (isAdminAuthenticated): live full workspace across ALL 15 collections (drafts, disabled, orders, customers, logs, etc.).
  useEffect(() => {
    if (isAdminAuthenticated) {
      liveSnapshotActiveRef.current = true;
      fetchEpochRef.current += 1;
      const unsubscribe = firestoreRepository.subscribeAdminWorkspace({
        onCategories: (items) => {
          setCategories(items);
          setCloudSynced(true);
          setCatalogInitialized(true);
        },
        onEbooks: (items) => setEbooks(items),
        onCustomers: (items) => setCustomers(items),
        onOrders: (items) => setOrders(items),
        onGateways: (items) => setGateways(items),
        onTransactions: (items) => setTransactions(items),
        onCoupons: (items) => setCoupons(items),
        onCouponUsages: (items) => setCouponUsages(items),
        onPopups: (items) => setPopups(items),
        onWebsiteSettings: (settings) => {
          setWebsiteSettings(settings);
          setCatalogInitialized(true);
          setCloudSynced(true);
        },
        onQrSettings: (settings) => setQrSettings(settings),
        onEmailSettings: (settings) => setEmailSettings(settings),
        onEmailTemplates: (items) => {
          if (items.length > 0) setEmailTemplates(items);
        },
        onEmailLogs: (items) => setEmailLogs(items),
        onAiHistory: (items) => setAiHistory(items),
        onError: () => {
          setSyncStatus('error');
        },
      });
      return () => {
        liveSnapshotActiveRef.current = false;
        unsubscribe();
      };
    }

    if (!catalogInitialized) return;

    liveSnapshotActiveRef.current = true;
    fetchEpochRef.current += 1;
    const unsubscribe = firestoreRepository.subscribePublicCatalog({
      onCategories: (items) => {
        setCategories(items);
        setCloudSynced(true);
      },
      onEbooks: (items) => setEbooks(items),
      onGateways: (items) => setGateways(items),
      onCoupons: (items) => setCoupons(items),
      onPopups: (items) => setPopups(items),
      onWebsiteSettings: (settings) => {
        setWebsiteSettings(settings);
        setCloudSynced(true);
      },
      onQrSettings: (settings) => setQrSettings(settings),
      onError: () => {
        setSyncStatus('error');
      },
    });
    return () => {
      liveSnapshotActiveRef.current = false;
      unsubscribe();
    };
  }, [isAdminAuthenticated, catalogInitialized]);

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
          const [initialized, adminData] = await Promise.all([
            firestoreRepository.isCatalogInitialized(),
            firestoreRepository.fetchAdminWorkspace(),
          ]);
          if (initialized) {
            setCatalogInitialized(true);
            setCloudSynced(true);
            setCategories(adminData.categories);
            setEbooks(adminData.ebooks);
            setGateways(adminData.gateways);
            setCoupons(adminData.coupons);
          } else {
            if (adminData.categories.length > 0) setCategories(adminData.categories);
            if (adminData.ebooks.length > 0) setEbooks(adminData.ebooks);
            if (adminData.gateways.length > 0) setGateways(adminData.gateways);
            if (adminData.coupons.length > 0) setCoupons(adminData.coupons);
          }
          setCustomers(adminData.customers);
          setOrders(adminData.orders);
          setTransactions(adminData.transactions);
          setCouponUsages(adminData.couponUsages);
          setPopups(adminData.popups);
          if (adminData.emailSettings) setEmailSettings(adminData.emailSettings);
          if (adminData.emailTemplates.length > 0) setEmailTemplates(adminData.emailTemplates);
          setEmailLogs(adminData.emailLogs);
          setAiHistory(adminData.aiHistory);
        } else {
          const scoped = await firestoreRepository.fetchUserScopedData(user.uid);
          setOrders(scoped.orders);
          setDownloads(scoped.downloads);
        }
      } catch (error) {
        console.error('Auth/Firestore sync error:', error);
      }
    });

    return unsubscribe;
  }, []);

  // Sync complete route state from window.location on browser Back/Forward AND bfcache restore
  useEffect(() => {
    const syncFromUrl = () => {
      const parsed = parseRouteFromLocation();
      setIsAdminRoute(parsed.admin);
      setCustomerPage(parsed.page);
      setSelectedEbookId(parsed.ebookId);
      setSelectedCategoryId(parsed.categoryId);
      setActiveOrderId(parsed.orderId);
      setAccountTabState(parsed.tab);
      setAdminSectionState(parsed.section);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        syncFromUrl();
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  const setAccountTab = useCallback((tab: AccountTab) => {
    setAccountTabState(tab);
    if (!isAdminPath(window.location.pathname)) {
      const nextUrl = buildCustomerUrl('account', { accountTab: tab });
      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.replaceState({}, '', nextUrl);
      }
    }
  }, []);

  const setAdminSection = useCallback((section: AdminSection) => {
    setAdminSectionState(section);
    const nextUrl = buildAdminUrl(section);
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.pushState({}, '', nextUrl);
    }
  }, []);

  const navigateCustomer = useCallback(
    (
      page: CustomerPage,
      options?: {
        ebookId?: string;
        categoryId?: string;
        scrollToCatalog?: boolean;
        orderId?: string;
        accountTab?: AccountTab;
      }
    ) => {
      const nextEbookId = options?.ebookId !== undefined ? options.ebookId : selectedEbookId;
      const nextCategoryId = options?.categoryId !== undefined ? options.categoryId : selectedCategoryId;
      const nextOrderId = options?.orderId !== undefined ? options.orderId : activeOrderId;
      const nextTab = options?.accountTab !== undefined ? options.accountTab : accountTab;

      const nextUrl = buildCustomerUrl(page, {
        ebookId: nextEbookId,
        categoryId: nextCategoryId,
        orderId: nextOrderId,
        accountTab: nextTab,
      });

      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.pushState({}, '', nextUrl);
      }

      if (isAdminRoute) setIsAdminRoute(false);
      if (options?.ebookId !== undefined) setSelectedEbookId(options.ebookId);
      if (options?.categoryId !== undefined) setSelectedCategoryId(options.categoryId);
      if (options?.orderId !== undefined) setActiveOrderId(options.orderId);
      if (options?.accountTab !== undefined) setAccountTabState(options.accountTab);
      setCustomerPage(page);

      if (options?.scrollToCatalog && page === 'home') {
        window.setTimeout(() => {
          document.getElementById('digital-catalog')?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [accountTab, activeOrderId, isAdminRoute, selectedCategoryId, selectedEbookId]
  );

  const navigateAdmin = useCallback((section?: AdminSection) => {
    const targetSection = section ?? 'dashboard';
    const nextUrl = buildAdminUrl(targetSection);
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.pushState({}, '', nextUrl);
    }
    setIsAdminRoute(true);
    setAdminSectionState(targetSection);
    window.scrollTo({ top: 0, behavior: 'auto' });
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

  const refreshFromDatabase = useCallback(async () => {
    const reqEpoch = ++fetchEpochRef.current;
    setSyncStatus('saving');
    try {
      storageAdapter.clearLegacyCatalogCache();
      if (isAdminAuthenticated) {
        const [adminData, pub] = await Promise.all([
          firestoreRepository.fetchAdminWorkspace(),
          firestoreRepository.fetchPublicCatalog(),
        ]);
        if (reqEpoch < fetchEpochRef.current) return;
        if (pub.initialized) {
          setCatalogInitialized(true);
          setCloudSynced(true);
          setCategories(adminData.categories);
          setEbooks(adminData.ebooks);
          setGateways(adminData.gateways);
          setCoupons(adminData.coupons);
          if (pub.websiteSettings) setWebsiteSettings(pub.websiteSettings);
          if (pub.qrSettings) setQrSettings(pub.qrSettings);
        }
        setCustomers(adminData.customers);
        setOrders(adminData.orders);
        setTransactions(adminData.transactions);
        setCouponUsages(adminData.couponUsages);
        setPopups(adminData.popups);
        if (adminData.emailSettings) setEmailSettings(adminData.emailSettings);
        if (adminData.emailTemplates.length > 0) setEmailTemplates(adminData.emailTemplates);
        setEmailLogs(adminData.emailLogs);
        setAiHistory(adminData.aiHistory);
      } else {
        const pub = await firestoreRepository.fetchPublicCatalog();
        if (reqEpoch < fetchEpochRef.current) return;
        if (pub.initialized) {
          setCatalogInitialized(true);
          setCloudSynced(true);
          setCategories(pub.categories);
          setEbooks(pub.ebooks);
          setGateways(pub.gateways);
          setCoupons(pub.coupons);
          setPopups(pub.popups);
          if (pub.websiteSettings) setWebsiteSettings(pub.websiteSettings);
          if (pub.qrSettings) setQrSettings(pub.qrSettings);
        }
      }
      setSyncStatus('saved');
      pushToast('Database refreshed', 'Loaded latest saved records from Firestore', 'success');
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(() => {
        setSyncStatus((prev) => (prev === 'saved' ? 'idle' : prev));
      }, 3000);
    } catch (error) {
      if (reqEpoch < fetchEpochRef.current) return;
      setSyncStatus('error');
      pushToast(
        'Refresh failed',
        error instanceof Error ? error.message.slice(0, 120) : 'Unable to reach Firestore',
        'error'
      );
    }
  }, [isAdminAuthenticated, pushToast]);

  const seedCloudDatabase = useCallback(async () => {
    if (!isAdminAuthenticated) {
      pushToast('Admin sign-in required', `Sign in as ${INITIAL_ADMIN_EMAIL}`, 'warning');
      return;
    }
    try {
      const result = await firestoreRepository.seedInitialData({
        categories: INITIAL_CATEGORIES,
        ebooks: INITIAL_EBOOKS,
        gateways: INITIAL_GATEWAYS,
        coupons: INITIAL_COUPONS,
        qrSettings: INITIAL_QR_SETTINGS,
        websiteSettings: INITIAL_WEBSITE_SETTINGS,
        emailSettings: INITIAL_EMAIL_SETTINGS,
        emailTemplates: INITIAL_EMAIL_TEMPLATES,
      });
      if (result.alreadyInitialized) {
        pushToast(
          'Already initialized',
          'Existing database records and deletions are protected from being overwritten.',
          'info'
        );
        await refreshFromDatabase();
        return;
      }
      setCatalogInitialized(true);
      setCloudSynced(true);
      pushToast('Firestore catalog initialized', 'One-time setup complete. Future edits & deletions are permanent.', 'success');
    } catch (error) {
      pushToast('Cloud init failed', error instanceof Error ? error.message.slice(0, 120) : 'Check rules', 'error');
    }
  }, [isAdminAuthenticated, pushToast, refreshFromDatabase]);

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
    async (orderId: string, nextStatus: OrderPaymentStatus, reference?: string) => {
      const targetOrder = orders.find((o) => o.id === orderId);
      if (!targetOrder) return;
      if (!isAdminAuthenticated) {
        pushToast('Admin sign-in required', 'Only authorized admins can reconcile orders.', 'error');
        throw new Error('Admin sign-in required');
      }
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

      const matchingTxns = transactions
        .filter((t) => t.orderId === orderId)
        .map((t) => ({
          ...t,
          status: nextStatus,
          providerRef: reference?.trim() || t.providerRef,
          signatureVerified: nextStatus === 'verified',
        }));

      const targetCustomer = customers.find(
        (c) =>
          c.id === targetOrder.customerId ||
          c.email.toLowerCase() === targetOrder.customerEmail.toLowerCase()
      );
      const bookIds = targetOrder.items.map((i) => i.ebookId);
      const updatedPurchasedIds = Array.from(
        new Set([...(targetCustomer?.purchasedEbookIds ?? []), ...bookIds])
      );
      const nextSpent = (targetCustomer?.totalSpentInr ?? 0) + targetOrder.totalInr;
      const nextOrdersCount = (targetCustomer?.ordersCount ?? 0) + 1;
      const buyerUid = targetOrder.userId || targetOrder.customerId;

      setSyncStatus('saving');
      try {
        await Promise.all([
          firestoreRepository.saveOrder(updatedOrder),
          ...matchingTxns.map((txn) => firestoreRepository.saveTransaction(txn)),
          ...(nextStatus === 'verified' && buyerUid && !buyerUid.startsWith('guest-')
            ? [
                firestoreRepository.updateUserEntitlements(buyerUid, {
                  name: targetCustomer?.name || targetOrder.customerName,
                  email: targetCustomer?.email || targetOrder.customerEmail,
                  status: targetCustomer?.status || 'active',
                  purchasedEbookIds: updatedPurchasedIds,
                  totalSpentInr: nextSpent,
                  ordersCount: nextOrdersCount,
                }),
              ]
            : []),
        ]);

        setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
        setTransactions((prev) =>
          prev.map((t) => matchingTxns.find((mt) => mt.id === t.id) ?? t)
        );
        if (nextStatus === 'verified') {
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
            await firestoreRepository.grantOrderDeliveryLinks({
              orderId: targetOrder.id,
              userId: buyerUid,
              items: deliveryItems,
            });
          }

          // 1b. Track coupon redemption once order is verified (deduped by order id)
          if (targetOrder.couponCode && !couponUsages.some((u) => u.id === `cu-${targetOrder.id}`)) {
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
                firestoreRepository.saveCouponUsage(usageRecord),
                firestoreRepository.saveCoupon(updatedCoupon),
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
            await firestoreRepository.saveOrder(notSentOrder);
            setOrders((prev) => prev.map((o) => (o.id === orderId ? notSentOrder : o)));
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
            await firestoreRepository.saveEmailLog(logEntry);
            setEmailLogs((prev) => [logEntry, ...prev]);
          }
        }

        setSyncStatus('saved');
        pushToast(
          `Order marked ${nextStatus.replace('_', ' ')}`,
          targetOrder.orderRef,
          nextStatus === 'verified' ? 'success' : 'info'
        );
      } catch (error) {
        setSyncStatus('error');
        pushToast(
          'Order update failed — not saved',
          error instanceof Error ? error.message.slice(0, 140) : 'Firestore write rejected',
          'error'
        );
        throw error;
      }
    },
    [
      couponUsages,
      coupons,
      customers,
      dispatchOrderConfirmationEmail,
      emailSettings.automaticEmailsEnabled,
      emailSettings.provider,
      isAdminAuthenticated,
      orders,
      pushToast,
      resolveAdminDeliveryUrl,
      transactions,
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
      const nextStatus: Ebook['status'] = target.status === 'published' ? 'draft' : 'published';
      await runSave(
        () => firestoreRepository.updateEbookStatus(id, nextStatus),
        `eBook set to ${nextStatus}`,
        target.title
      );
      setEbooks((prev) => prev.map((b) => (b.id === id ? { ...b, status: nextStatus } : b)));
    },
    [ebooks, runSave]
  );

  const toggleCustomerStatus = useCallback(
    async (id: string) => {
      const target = customers.find((c) => c.id === id);
      if (!target) return;
      const nextStatus: CustomerUser['status'] =
        target.status === 'active' ? 'suspended' : 'active';
      await runSave(
        () => firestoreRepository.updateCustomerStatus(id, nextStatus),
        `Customer ${nextStatus}`,
        target.email
      );
      setCustomers((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status: nextStatus } : c))
      );
    },
    [customers, runSave]
  );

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
      const nextEnabled = !target.enabled;
      await runSave(
        () => firestoreRepository.updateGatewayEnabled(id, nextEnabled),
        'Gateway availability updated',
        'Checkout reflects this change immediately'
      );
      setGateways((prev) => prev.map((g) => (g.id === id ? { ...g, enabled: nextEnabled } : g)));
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
      if (isAdminAuthenticated) {
        await runSave(() => firestoreRepository.saveEmailLog(log));
      }
      setEmailLogs((prev) => (prev.some((l) => l.id === log.id) ? prev : [log, ...prev]));
      setEmailSettings((prev) => ({ ...prev, lastActivityAt: log.sentAt }));
    },
    [isAdminAuthenticated, runSave]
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

  const resetDemoData = useCallback(async () => {
    // NEVER restore stale factory INITIAL_* seed arrays over real Firestore data.
    // Simply purge local browser cache and pull the latest saved records from Firestore.
    storageAdapter.clearLegacyCatalogCache();
    await refreshFromDatabase();
  }, [refreshFromDatabase]);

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
    refreshFromDatabase,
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
