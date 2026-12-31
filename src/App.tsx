import React from 'react';
import { AdminAiToolsView } from './components/admin/AdminAiToolsView';
import { AdminCategoriesView } from './components/admin/AdminCategoriesView';
import { AdminCouponsView } from './components/admin/AdminCouponsView';
import { AdminCustomersView, AdminOrdersView } from './components/admin/AdminCustomersOrdersView';
import { AdminDashboardHome } from './components/admin/AdminDashboardHome';
import { AdminEbooksView } from './components/admin/AdminEbooksView';
import { AdminEmailHistoryView } from './components/admin/AdminEmailHistoryView';
import { AdminEmailView } from './components/admin/AdminEmailView';
import { AdminLayout } from './components/admin/AdminLayout';
import { AdminLoginGate } from './components/admin/AdminLoginGate';
import { AdminPaymentGatewaysView } from './components/admin/AdminPaymentGatewaysView';
import { AdminPopupsView } from './components/admin/AdminPopupsView';
import { AdminQrPaymentsView } from './components/admin/AdminQrPaymentsView';
import { AdminWebsiteView } from './components/admin/AdminWebsiteView';
import { ToastViewport } from './components/shared/ToastViewport';
import { AboutPage, PoliciesPage } from './components/storefront/AboutAndPoliciesPages';
import { AccountPage } from './components/storefront/AccountPage';
import { BagDrawer } from './components/storefront/BagDrawer';
import {
  CartPage,
  CheckoutPage,
  OrderConfirmationPage,
} from './components/storefront/CartAndCheckoutPages';
import { CategoriesPage } from './components/storefront/CategoriesPage';
import { Footer } from './components/storefront/Footer';
import { Header } from './components/storefront/Header';
import { HomePage } from './components/storefront/HomePage';
import { PopupOverlay } from './components/storefront/PopupOverlay';
import { ProductDetailPage } from './components/storefront/ProductDetailPage';
import { ShopPage } from './components/storefront/ShopPage';
import { NoteOrbitProvider, useNoteOrbit } from './context/NoteOrbitContext';

const AppShell: React.FC = () => {
  const { isAdminRoute, isAdminAuthenticated, adminSection, customerPage } = useNoteOrbit();

  if (isAdminRoute) {
    if (!isAdminAuthenticated) {
      return (
        <>
          <AdminLoginGate />
          <ToastViewport />
        </>
      );
    }

    return (
      <>
        <AdminLayout>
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
        </AdminLayout>
        <ToastViewport />
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5E8D9] text-[#1C172B]">
      <Header />
      <main className="flex-1">
        {customerPage === 'home' && <HomePage />}
        {customerPage === 'shop' && <ShopPage />}
        {customerPage === 'categories' && <CategoriesPage />}
        {customerPage === 'product' && <ProductDetailPage />}
        {customerPage === 'cart' && <CartPage />}
        {customerPage === 'checkout' && <CheckoutPage />}
        {customerPage === 'confirmation' && <OrderConfirmationPage />}
        {customerPage === 'account' && <AccountPage />}
        {customerPage === 'about' && <AboutPage />}
        {customerPage === 'policies' && <PoliciesPage />}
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
