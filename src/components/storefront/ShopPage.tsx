import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { EbookCard } from './EbookCard';

export const ShopPage: React.FC = () => {
  const { ebooks, categories, selectedCategoryId, setSelectedCategoryId } = useNoteOrbit();
  const [search, setSearch] = useState('');
  const [priceBand, setPriceBand] = useState<'all' | 'under800' | '800to1200' | 'over1200'>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'price-asc' | 'price-desc' | 'bestselling'>('latest');
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);

  const filtered = useMemo(() => {
    let list = ebooks.filter((b) => b.status === 'published');

    if (selectedCategoryId !== 'all') {
      list = list.filter((b) => b.categoryId === selectedCategoryId);
    }

    if (onlyDiscounted) {
      list = list.filter((b) => b.discountPriceInr !== null && b.discountPriceInr < b.priceInr);
    }

    if (priceBand === 'under800') {
      list = list.filter((b) => (b.discountPriceInr ?? b.priceInr) < 800);
    } else if (priceBand === '800to1200') {
      list = list.filter((b) => {
        const p = b.discountPriceInr ?? b.priceInr;
        return p >= 800 && p <= 1200;
      });
    } else if (priceBand === 'over1200') {
      list = list.filter((b) => (b.discountPriceInr ?? b.priceInr) > 1200);
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q)
      );
    }

    if (sortBy === 'price-asc') {
      list.sort((a, b) => (a.discountPriceInr ?? a.priceInr) - (b.discountPriceInr ?? b.priceInr));
    } else if (sortBy === 'price-desc') {
      list.sort((a, b) => (b.discountPriceInr ?? b.priceInr) - (a.discountPriceInr ?? a.priceInr));
    } else if (sortBy === 'bestselling') {
      list.sort((a, b) => b.salesCount - a.salesCount);
    } else {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    return list;
  }, [ebooks, selectedCategoryId, onlyDiscounted, priceBand, search, sortBy]);

  return (
    <div className="min-h-screen bg-[#1FAA7F] py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center text-white">
          <p className="text-xs font-bold tracking-[0.12em] text-[#E6F9F2] uppercase">
            Complete Marketplace
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Digital Library Catalog
          </h1>
          <p className="mt-2 text-sm text-[#E6F9F2]">
            Filter by category, INR price range, or special discount offers.
          </p>
        </div>

        <div className="mt-8 rounded-2xl bg-white p-5 shadow-sm">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5D4B8A]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, author, or topic..."
                className="h-11 w-full rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] pr-4 pl-10 text-sm text-[#1C172B] focus:border-[#5D4B8A] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={priceBand}
              onChange={(e) => setPriceBand(e.target.value as typeof priceBand)}
              aria-label="Filter by price range"
              className="h-11 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] px-3.5 text-sm font-medium text-[#1C172B] md:col-span-3"
            >
              <option value="all">All INR Prices</option>
              <option value="under800">Under ₹800</option>
              <option value="800to1200">₹800 – ₹1,200</option>
              <option value="over1200">Above ₹1,200</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort catalog"
              className="h-11 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] px-3.5 text-sm font-medium text-[#1C172B] md:col-span-2"
            >
              <option value="latest">Latest Editions</option>
              <option value="bestselling">Best-Selling</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
            <button
              type="button"
              onClick={() => setOnlyDiscounted((prev) => !prev)}
              className={`h-11 rounded-xl border px-3.5 text-sm font-semibold transition-colors md:col-span-2 ${
                onlyDiscounted
                  ? 'border-[#5D4B8A] bg-[#5D4B8A] text-white'
                  : 'border-[#E5D4C2] bg-[#FAF6F0] text-[#1C172B] hover:border-[#5D4B8A]'
              }`}
            >
              Offers Only
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                selectedCategoryId === 'all'
                  ? 'border-[#1FAA7F] bg-[#1FAA7F] text-white'
                  : 'border-[#E5D4C2] bg-[#FAF6F0] text-[#1C172B] hover:border-[#5D4B8A]'
              }`}
            >
              All Categories
            </button>
            {categories.filter((c) => (c.status ?? 'active') === 'active').map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  selectedCategoryId === cat.id
                    ? 'border-[#1FAA7F] bg-[#1FAA7F] text-white'
                    : 'border-[#E5D4C2] bg-[#FAF6F0] text-[#1C172B] hover:border-[#5D4B8A]'
                }`}
              >
                {cat.shortName}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-6 text-sm font-medium text-white">
          Showing <span className="font-mono tabular-nums font-bold">{filtered.length}</span> published editions
        </p>

        {filtered.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-white p-12 text-center">
            <p className="text-lg font-bold text-[#1C172B]">No eBooks match these filters</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedCategoryId('all');
                setPriceBand('all');
                setOnlyDiscounted(false);
              }}
              className="mt-4 rounded-lg bg-[#5D4B8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((book) => (
              <EbookCard key={book.id} ebook={book} onEmeraldSurface />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
