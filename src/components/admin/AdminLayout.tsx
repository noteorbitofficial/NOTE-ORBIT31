import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FolderOpen,
  Globe,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Package,
  QrCode,
  Sparkles,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { AdminSection } from '../../types/noteorbit';

interface AdminLayoutProps {
  children: React.ReactNode;
}

const NAV_ITEMS: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'categories', label: 'Categories', icon: FolderOpen },
  { id: 'ebooks', label: 'eBooks', icon: BookOpen },
  { id: 'orders', label: 'Orders', icon: Package },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'coupons', label: 'Discount Coupons', icon: Tag },
  { id: 'popups', label: 'Popups', icon: Megaphone },
  { id: 'gateways', label: 'Payment Gateways', icon: CreditCard },
  { id: 'qr_payments', label: 'QR Payments', icon: QrCode },
  { id: 'email', label: 'Email Configuration', icon: Mail },
  { id: 'email_history', label: 'Email History', icon: History },
  { id: 'website', label: 'Website Settings', icon: Globe },
  { id: 'ai_tools', label: 'AI Tools', icon: Sparkles },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  const {
    adminSection,
    setAdminSection,
    navigateCustomer,
    logoutAdmin,
    orders,
    syncStatus,
    cloudSynced,
  } = useNoteOrbit();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const pendingCount = orders.filter((o) => o.paymentStatus === 'pending_verification').length;
  const activeLabel = NAV_ITEMS.find((n) => n.id === adminSection)?.label ?? 'Dashboard';

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between overflow-y-auto">
      <div>
        <div className="flex h-16 items-center gap-2 border-b border-[#E5D4C2] px-5">
          <BookOpen className="h-5 w-5 text-[#5D4B8A]" strokeWidth={2.2} />
          <span className="text-lg font-extrabold tracking-tight text-[#1C172B]">
            NoteOrbit
          </span>
          <span className="ml-auto text-[10px] font-bold tracking-wider text-[#5D4B8A] uppercase">
            Admin
          </span>
        </div>

        <nav className="space-y-1 px-3 py-4" aria-label="Admin Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = adminSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setAdminSection(item.id);
                  setDrawerOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-[13px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#5D4B8A] text-white shadow-sm'
                    : 'text-[#1C172B]/80 hover:bg-[#EDE9F6] hover:text-[#5D4B8A]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.id === 'qr_payments' && pendingCount > 0 && (
                  <span
                    className={`ml-auto font-mono text-[11px] font-bold tabular-nums ${
                      active ? 'text-[#9CDAC3]' : 'text-amber-700'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-[#E5D4C2] p-4">
        <button
          type="button"
          onClick={() => navigateCustomer('home')}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E5D4C2] bg-white px-3 py-2 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
        >
          <ExternalLink className="h-3.5 w-3.5 text-[#5D4B8A]" />
          <span>View Storefront</span>
        </button>
        <button
          type="button"
          onClick={logoutAdmin}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#554E63] hover:bg-[#EDDcc7] hover:text-[#1C172B]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5E8D9] text-[#1C172B]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[256px] shrink-0 border-r border-[#E5D4C2] bg-[#FAF6F0] lg:block">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1C172B]/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative h-full w-64 border-r border-[#E5D4C2] bg-[#FAF6F0] shadow-xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute top-4 right-3 rounded-lg p-1.5 text-[#554E63] hover:bg-[#EDDcc7]"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5D4C2] bg-[#F5E8D9]/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5D4C2] bg-white text-[#1C172B] lg:hidden"
              aria-label="Open admin navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-sm">
              <span className="text-[#787085]">Admin</span>
              <span className="mx-2 text-[#787085]">/</span>
              <span className="font-bold text-[#1C172B]">{activeLabel}</span>
            </div>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            {syncStatus === 'saving' && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#5D4B8A]/30 bg-white px-3 py-1 text-xs font-semibold text-[#5D4B8A]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Saving to database…</span>
              </span>
            )}
            {syncStatus === 'saved' && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#9CDAC3] bg-[#E2F6EF] px-3 py-1 text-xs font-semibold text-[#18916C]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Saved &amp; synced live</span>
              </span>
            )}
            {syncStatus === 'error' && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Database save failed</span>
              </span>
            )}
            {syncStatus === 'idle' && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D4C2] bg-white px-3 py-1 text-xs font-semibold text-[#554E63]">
                <span className={`h-2 w-2 rounded-full ${cloudSynced ? 'bg-[#1FAA7F]' : 'bg-amber-500'}`} />
                <span>{cloudSynced ? 'Cloud Sync Active' : 'Connecting to Cloud'}</span>
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
