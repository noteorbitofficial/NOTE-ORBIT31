import React, { useState } from 'react';
import { BookOpen, Menu, ShoppingBag, X } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { CustomerPage } from '../../types/noteorbit';

export const Header: React.FC = () => {
  const { customerPage, navigateCustomer, cartCount, setIsBagOpen, websiteSettings } =
    useNoteOrbit();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; page: CustomerPage }[] = [
    { label: 'Catalog', page: 'shop' },
    { label: 'Categories', page: 'categories' },
    { label: 'Account', page: 'account' },
    { label: 'About', page: 'about' },
  ];

  const handleNav = (page: CustomerPage) => {
    setMobileOpen(false);
    navigateCustomer(page);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5D4C2] bg-[#F5E8D9]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Lockup (strict match to reference screenshots) */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex shrink-0 items-center gap-2 text-left whitespace-nowrap transition-opacity hover:opacity-80"
        >
          {websiteSettings.logoUrl ? (
            <img
              src={websiteSettings.logoUrl}
              alt={websiteSettings.brandName}
              className="h-7 w-7 rounded object-contain"
            />
          ) : (
            <BookOpen className="h-5 w-5 text-[#5D4B8A]" strokeWidth={2.2} />
          )}
          <span className="text-[19px] font-extrabold tracking-tight text-[#1C172B]">
            {websiteSettings.brandName}
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {navItems.map((item) => {
            const active = customerPage === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNav(item.page)}
                className={`shrink-0 whitespace-nowrap text-[14px] font-medium transition-colors ${
                  active
                    ? 'text-[#5D4B8A] underline decoration-2 underline-offset-8'
                    : 'text-[#1C172B]/85 hover:text-[#5D4B8A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action (Bag button matching reference screenshot) */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setIsBagOpen(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#5D4B8A] px-4 py-2 text-[13px] font-semibold whitespace-nowrap text-white shadow-sm transition-colors hover:bg-[#4E3D7A]"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5D4C2] bg-white text-[#1C172B] md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav
          className="border-t border-[#E5D4C2] bg-[#F5E8D9] px-4 py-3 md:hidden"
          aria-label="Mobile Navigation"
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNav(item.page)}
                className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                  customerPage === item.page
                    ? 'bg-[#5D4B8A] text-white'
                    : 'text-[#1C172B] hover:bg-[#EDDcc7]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
};
