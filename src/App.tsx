import React, { Suspense, lazy } from 'react';
import { ToastViewport } from './components/shared/ToastViewport';
import { BagDrawer } from './components/storefront/BagDrawer';
import { Footer } from './components/storefront/Footer';
import { Header } from './components/storefront/Header';
import { HomePage } from './components/storefront/HomePage';
import { PopupOverlay } from './components/storefront/PopupOverlay';
import { NoteOrbitProvider, useNoteOrbit } from './context/NoteOrbitContext';

// Route-level code splitting: Admin panel & Recharts never load on the customer storefront
const AdminLayout = lazy(() =>
  import('./components/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminLoginGate = lazy(() =>
  import('./components/admin/AdminLoginGate').then((m) => ({ default: m.AdminLoginGate }))
);
const AdminDashboardHome = lazy(() =>
  import('./components/admin/AdminDashboardHome').then((m) => ({ default: m.AdminDashboardHome }))
);
const AdminCategoriesView = lazy(() =>
  import('./components/admin/AdminCategoriesView').then((m) => ({ default: m.AdminCategoriesView }))
);
const AdminEbooksView = lazy(() =>
  import('./components/admin/AdminEbooksView').then((m) => ({ default: m.AdminEbooksView }))
);
const AdminOrdersView = lazy(() =>
  import('./components/admin/AdminCustomersOrdersView').then((m) => ({ default: m.AdminOrdersView }))
);
const AdminCustomersView = lazy(() =>
  import('./components/admin/AdminCustomersOrdersView').then((m) => ({ default: m.AdminCustomersView }))
);
const AdminCouponsView = lazy(() =>
  import('./components/admin/AdminCouponsView').then((m) => ({ default: m.AdminCouponsView }))
);
const AdminPopupsView = lazy(() =>
  import('./components/admin/AdminPopupsView').then((m) => ({ default: m.AdminPopupsView }))
);
const AdminPaymentGatewaysView = lazy(() =>
  import('./components/admin/AdminPaymentGatewaysView').then((m) => ({ default: m.AdminPaymentGatewaysView }))
);
const AdminQrPaymentsView = lazy(() =>
  import('./components/admin/AdminQrPaymentsView').then((m) => ({ default: m.AdminQrPaymentsView }))
);
const AdminEmailView = lazy(() =>
  import('./components/admin/AdminEmailView').then((m) => ({ default: m.AdminEmailView }))
);
const AdminEmailHistoryView = lazy(() =>
  import('./components/admin/AdminEmailHistoryView').then((m) => ({ default: m.AdminEmailHistoryView }))
);
const AdminWebsiteView = lazy(() =>
  import('./components/admin/AdminWebsiteView').then((m) => ({ default: m.AdminWebsiteView }))
);
const AdminAiToolsView = lazy(() =>
  import('./components/admin/AdminAiToolsView').then((m) => ({ default: m.AdminAiToolsView }))
);

// Lazy-load secondary storefront routes so `/` renders immediately
const ShopPage = lazy(() =>
  import('./components/storefront/ShopPage').then((m) => ({ default: m.ShopPage }))
);
const CategoriesPage = lazy(() =>
  import('./components/storefront/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const ProductDetailPage = lazy(() =>
  import('./components/storefront/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const CartPage = lazy(() =>
  import('./components/storefront/CartAndCheckoutPages').then((m) => ({ default: m.CartPage }))
);
const CheckoutPage = lazy(() =>
  import('./components/storefront/CartAndCheckoutPages').then((m) => ({ default: m.CheckoutPage }))
);
const OrderConfirmationPage = lazy(() =>
  import('./components/storefront/CartAndCheckoutPages').then((m) => ({ default: m.OrderConfirmationPage }))
);
const AccountPage = lazy(() =>
  import('./components/storefront/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const AboutPage = lazy(() =>
  import('./components/storefront/AboutAndPoliciesPages').then((m) => ({ default: m.AboutPage }))
);
const PoliciesPage = lazy(() =>
  import('./components/storefront/AboutAndPoliciesPages').then((m) => ({ default: m.PoliciesPage }))
);

const PageFallback: React.FC = () => (
  <div className="min-h-[60vh] bg-[#F5E8D9]" aria-busy="true" />
);

const AdminFallback: React.FC = () => (
  <div className="min-h-screen bg-[#F5E8D9]" aria-busy="true" />
);

const AppShell: React.FC = () => {
  const { isAdminRoute, isAdminAuthenticated, adminSection, customerPage } = useNoteOrbit();

  if (isAdminRoute) {
    if (!isAdminAuthenticated) {
      return (
        <>
          <Suspense fallback={<AdminFallback />}>
            <AdminLoginGate />
          </Suspense>
          <ToastViewport />
        </>
      );
    }

    return (
      <>
        <Suspense fallback={<AdminFallback />}>
          <AdminLayout>
            <Suspense fallback={<PageFallback />}>
              {adminSection === 'dashboard' && <AdminDashboardHome />}
              {adminSection === 'categories' && <AdminCategoriesView />}
              {adminSection === 'ebooks' && <AdminEbooksView />}
              {adminSection === 'orders' && <AdminOrdersView />}
              {adminSection === 'customers' && <AdminCustomersView />}
              {adminSection === 'coupons' && <AdminCouponsView />}
              {adminSection === 'popups' && <AdminPopupsView />}
              {adminSection === 'gateways' && <AdminPaymentGatewaysView />}
              {adminSection === 'qr_payments' && <AdminQrPaymentsView />}
              {adminSection === 'email' && <AdminEmailView />}
              {adminSection === 'email_history' && <AdminEmailHistoryView />}
              {adminSection === 'website' && <AdminWebsiteView />}
              {adminSection === 'ai_tools' && <AdminAiToolsView />}
            </Suspense>
          </AdminLayout>
        </Suspense>
        <ToastViewport />
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5E8D9] text-[#1C172B]">
      <Header />
      <main className="flex-1">
        {customerPage === 'home' ? (
          <HomePage />
        ) : (
          <Suspense fallback={<PageFallback />}>
            {customerPage === 'shop' && <ShopPage />}
            {customerPage === 'categories' && <CategoriesPage />}
            {customerPage === 'product' && <ProductDetailPage />}
            {customerPage === 'cart' && <CartPage />}
            {customerPage === 'checkout' && <CheckoutPage />}
            {customerPage === 'confirmation' && <OrderConfirmationPage />}
            {customerPage === 'account' && <AccountPage />}
            {customerPage === 'about' && <AboutPage />}
            {customerPage === 'policies' && <PoliciesPage />}
          </Suspense>
        )}
      </main>
      <Footer />
      <BagDrawer />
      <PopupOverlay />
      <ToastViewport />
    </div>
  );
};

export default function App() {
  return (
    <NoteOrbitProvider>
      <AppShell />
    </NoteOrbitProvider>
  );
}
