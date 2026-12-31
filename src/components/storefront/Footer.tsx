import React from 'react';
import { BookOpen, ShieldCheck } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';

export const Footer: React.FC = () => {
  const { categories, navigateCustomer, navigateAdmin, websiteSettings } = useNoteOrbit();

  return (
    <footer className="border-t border-[#E5D4C2] bg-[#1C172B] text-[#F5E8D9]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-[#9CDAC3]" strokeWidth={2.2} />
              <span className="text-lg font-extrabold tracking-tight text-white">
                {websiteSettings.brandName}
              </span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#C7BED8]">
              {websiteSettings.tagline}. DRM-free PDF editions priced in INR (₹) with transparent payment verification.
            </p>
            <p className="mt-4 text-xs text-[#9E94B3]">{websiteSettings.supportEmail}</p>
            <p className="text-xs text-[#9E94B3]">{websiteSettings.supportPhone}</p>
          </div>

          {/* Storefront */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-white uppercase">
              Marketplace
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#C7BED8]">
              <li>
                <button
                  type="button"
                  onClick={() => navigateCustomer('home')}
                  className="hover:text-[#9CDAC3]"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateCustomer('shop')}
                  className="hover:text-[#9CDAC3]"
                >
                  Digital Library Catalog
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateCustomer('categories')}
                  className="hover:text-[#9CDAC3]"
                >
                  All 8 Categories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateCustomer('account')}
                  className="hover:text-[#9CDAC3]"
                >
                  My Library & Orders
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateCustomer('about')}
                  className="hover:text-[#9CDAC3]"
                >
                  About NoteOrbit
                </button>
              </li>
            </ul>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-white uppercase">
              Curated Shelves
            </h3>
            <ul className="mt-4 space-y-2 text-sm text-[#C7BED8]">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() =>
                      navigateCustomer('shop', { categoryId: cat.id })
                    }
                    className="text-left hover:text-[#9CDAC3]"
                  >
                    {cat.shortName}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Policies & Admin Access */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-white uppercase">
              Policies & Operations
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#C7BED8]">
              <li>
                <button
                  type="button"
                  onClick={() => navigateCustomer('policies')}
                  className="hover:text-[#9CDAC3]"
                >
                  Terms & Licensing
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateCustomer('policies')}
                  className="hover:text-[#9CDAC3]"
                >
                  Privacy & Security
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateCustomer('policies')}
                  className="hover:text-[#9CDAC3]"
                >
                  Refund & Delivery Policy
                </button>
              </li>
              <li className="pt-2">
                <button
                  type="button"
                  onClick={() => navigateAdmin('dashboard')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#5D4B8A] bg-[#5D4B8A]/25 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#5D4B8A]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#9CDAC3]" />
                  <span>Admin Dashboard</span>
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#9E94B3] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {websiteSettings.brandName}. All rights reserved.</p>
          <p>Phase 1 UI Preview · Payments, emails & backend persistence ready for Phases 2–6.</p>
        </div>
      </div>
    </footer>
  );
};
