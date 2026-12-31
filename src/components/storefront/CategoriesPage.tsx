import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';

export const CategoriesPage: React.FC = () => {
  const { categories, ebooks, navigateCustomer } = useNoteOrbit();
  const activeCategories = categories.filter((c) => (c.status ?? 'active') === 'active');

  return (
    <div className="bg-[#F5E8D9]">
      <section className="bg-[#5D4B8A] py-14 text-center text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.12em] text-[#9CDAC3] uppercase">
            Curated Disciplines
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Browse All {activeCategories.length} Categories
          </h1>
          <p className="mt-3 text-sm text-[#E3DDF0]">
            Every shelf is edited for practical depth—zero filler titles, clear INR pricing, and verified PDF access.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {activeCategories.map((cat) => {
            const count = ebooks.filter(
              (b) => b.categoryId === cat.id && b.status === 'published'
            ).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigateCustomer('shop', { categoryId: cat.id })}
                className="group flex flex-col justify-between rounded-2xl border border-[#E5D4C2] bg-white p-6 text-left transition-all hover:-translate-y-1 hover:border-[#5D4B8A] hover:shadow-md"
              >
                <div>
                  <div className="h-16 w-16 overflow-hidden rounded-full border-[3px] border-[#5D4B8A] p-0.5">
                    <img
                      src={cat.thumbnail}
                      alt={cat.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full rounded-full object-cover transition-transform duration-300 group-hover:scale-110"
                    />
                  </div>
                  <h2 className="mt-4 text-base font-extrabold leading-snug text-[#1C172B] group-hover:text-[#5D4B8A]">
                    {cat.name}
                  </h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-[#554E63]">
                    {cat.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#E5D4C2]/70 pt-3.5 text-xs font-semibold">
                  <span className="font-mono tabular-nums text-[#787085]">
                    {count} {count === 1 ? 'edition' : 'editions'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#1FAA7F] group-hover:translate-x-0.5 transition-transform">
                    <span>Explore</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
