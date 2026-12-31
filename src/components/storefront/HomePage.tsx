import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Search,
  Star,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { EbookCard } from './EbookCard';

export const HomePage: React.FC = () => {
  const {
    websiteSettings,
    categories,
    ebooks,
    testimonials,
    selectedCategoryId,
    setSelectedCategoryId,
    catalogCollectionFilter,
    setCatalogCollectionFilter,
    navigateCustomer,
    pushToast,
  } = useNoteOrbit();

  const [slideIndex, setSlideIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'price-asc' | 'price-desc' | 'bestselling'>('latest');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterDone, setNewsletterDone] = useState(false);

  const slides = websiteSettings.heroSlides;
  const activeSlide = slides[slideIndex % slides.length];

  const publishedEbooks = useMemo(
    () => ebooks.filter((b) => b.status === 'published'),
    [ebooks]
  );

  const featuredThumbs = useMemo(
    () => publishedEbooks.filter((b) => b.coverImage).slice(0, 4),
    [publishedEbooks]
  );

  const filteredBooks = useMemo(() => {
    let list = [...publishedEbooks];

    if (selectedCategoryId !== 'all') {
      list = list.filter((b) => b.categoryId === selectedCategoryId);
    }

    if (catalogCollectionFilter === 'featured') list = list.filter((b) => b.isFeatured);
    else if (catalogCollectionFilter === 'best-selling') list = list.filter((b) => b.isBestSeller);
    else if (catalogCollectionFilter === 'recommended') list = list.filter((b) => b.isRecommended);
    else if (catalogCollectionFilter === 'offers') {
      list = list.filter((b) => b.discountPriceInr !== null && b.discountPriceInr < b.priceInr);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.subtitle.toLowerCase().includes(q)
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
  }, [publishedEbooks, selectedCategoryId, catalogCollectionFilter, searchQuery, sortBy]);

  const handleCategoryPick = (catId: string) => {
    setSelectedCategoryId(catId);
    document.getElementById('digital-catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.includes('@')) {
      pushToast('Please enter a valid email', undefined, 'warning');
      return;
    }
    setNewsletterDone(true);
    setNewsletterEmail('');
    pushToast('Subscribed (Demo Mode)', 'Newsletter integration connects in Phase 5', 'success');
  };

  return (
    <div>
      {/* BAND 1: Editorial Hero strictly matching Screenshots 1 & 2 */}
      <section className="hero-backdrop overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
          {/* Left Hero Copy */}
          <div className="lg:col-span-6">
            <p className="text-[12px] font-bold tracking-[0.12em] text-[#5D4B8A] uppercase">
              {activeSlide.kicker}
            </p>
            <h1 className="mt-4 max-w-xl text-balance text-[clamp(2.5rem,5vw,3.75rem)] leading-[1.06] font-extrabold tracking-[-0.03em] text-[#1C172B]">
              {activeSlide.headline}
            </h1>
            <p className="mt-5 max-w-lg text-[16px] leading-[1.6] text-[#554E63]">
              {activeSlide.subtitle}
            </p>

            {/* Primary CTA, Secondary CTA, Carousel Controls (exact reference order) */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  document.getElementById('digital-catalog')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#5D4B8A] px-6 py-3 text-[14px] font-semibold whitespace-nowrap text-white shadow-sm transition-colors hover:bg-[#4E3D7A]"
              >
                <span>{activeSlide.primaryCtaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => navigateCustomer('shop')}
                className="inline-flex shrink-0 items-center rounded-lg border border-[#E5D4C2] bg-white px-6 py-3 text-[14px] font-semibold whitespace-nowrap text-[#1C172B] shadow-sm transition-colors hover:bg-[#FAF5EE]"
              >
                {activeSlide.secondaryCtaLabel}
              </button>

              <div className="flex items-center gap-2 pl-1">
                <button
                  type="button"
                  onClick={() => setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5D4C2] bg-white text-[#1C172B] shadow-sm transition-colors hover:border-[#5D4B8A]"
                  aria-label="Previous hero slide"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[36px] text-center font-mono text-xs font-medium tabular-nums text-[#554E63]">
                  {slideIndex + 1} / {slides.length}
                </span>
                <button
                  type="button"
                  onClick={() => setSlideIndex((prev) => (prev + 1) % slides.length)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5D4C2] bg-white text-[#1C172B] shadow-sm transition-colors hover:border-[#5D4B8A]"
                  aria-label="Next hero slide"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Reader Trust Strip matching reference */}
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <div className="flex -space-x-2.5">
                {featuredThumbs.map((book) => (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => navigateCustomer('product', { ebookId: book.id })}
                    className="h-10 w-10 overflow-hidden rounded-full border-2 border-white bg-[#EDE9F6] shadow-sm transition-transform hover:z-10 hover:scale-105"
                    aria-label={`View ${book.title}`}
                  >
                    {book.coverImage && (
                      <img
                        src={book.coverImage}
                        alt={book.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
              <div>
                <div className="flex items-center gap-0.5 text-[#5D4B8A]" aria-label="5 out of 5 stars">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star key={idx} className="h-4 w-4 fill-[#5D4B8A]" />
                  ))}
                </div>
                <p className="mt-0.5 text-[12px] font-medium text-[#554E63]">
                  Trusted by Digital Readers · Instant Verified PDF Access
                </p>
              </div>
            </div>
          </div>

          {/* Right Rounded Seafoam Showcase Card matching Screenshot 2 */}
          <div className="lg:col-span-6">
            <div className="rounded-[28px] bg-[#9CDAC3] p-4 sm:p-5">
              <div className="overflow-hidden rounded-[20px] bg-white shadow-sm">
                <img
                  src={activeSlide.image}
                  alt={activeSlide.imageAlt}
                  referrerPolicy="no-referrer"
                  className="aspect-[16/11] w-full object-cover transition-opacity duration-300"
                />
              </div>

              {/* 4 Circular Thumbnails below showcase */}
              <div className="mt-4 flex items-center justify-center gap-3">
                {featuredThumbs.map((book) => (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => navigateCustomer('product', { ebookId: book.id })}
                    className="h-11 w-11 overflow-hidden rounded-full border-2 border-white bg-white shadow-sm transition-transform hover:scale-110"
                    title={book.title}
                    aria-label={`Open ${book.title}`}
                  >
                    {book.coverImage && (
                      <img
                        src={book.coverImage}
                        alt={book.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 2: Popular Categories (Royal Indigo Band matching Screenshot 2) */}
      <section className="bg-[#5D4B8A] py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-[28px] font-extrabold tracking-tight sm:text-[32px]">
              Popular Categories
            </h2>
            <p className="mt-2 text-[14px] text-[#E3DDF0]">
              Select a curated shelf across all 8 disciplines to filter editions in the catalog below.
            </p>
          </div>

          <div className="no-scrollbar mt-10 flex items-start gap-6 overflow-x-auto pb-2 lg:justify-between">
            {/* Solid Emerald "All" Circle */}
            <button
              type="button"
              onClick={() => handleCategoryPick('all')}
              className="group flex w-24 shrink-0 flex-col items-center text-center"
            >
              <span
                className={`flex h-20 w-20 items-center justify-center rounded-full border-[3px] text-[15px] font-bold transition-transform group-hover:scale-105 ${
                  selectedCategoryId === 'all'
                    ? 'border-white bg-[#1FAA7F] text-white shadow-md'
                    : 'border-white/60 bg-[#1FAA7F]/85 text-white'
                }`}
              >
                All
              </span>
              <span
                className={`mt-2.5 text-[12px] font-semibold leading-tight ${
                  selectedCategoryId === 'all' ? 'text-[#9CDAC3]' : 'text-white/90'
                }`}
              >
                All Categories
              </span>
            </button>

            {categories.filter((c) => (c.status ?? 'active') === 'active').map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryPick(cat.id)}
                  className="group flex w-24 shrink-0 flex-col items-center text-center"
                >
                  <span
                    className={`h-20 w-20 overflow-hidden rounded-full border-[3px] bg-white p-0.5 transition-transform group-hover:scale-105 ${
                      active ? 'border-[#1FAA7F] shadow-md' : 'border-white'
                    }`}
                  >
                    <img
                      src={cat.thumbnail}
                      alt={cat.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full rounded-full object-cover"
                    />
                  </span>
                  <span
                    className={`mt-2.5 line-clamp-2 text-[12px] font-semibold leading-tight ${
                      active ? 'text-[#9CDAC3]' : 'text-white/90 group-hover:text-white'
                    }`}
                  >
                    {cat.shortName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* BAND 3: Digital Library Catalog (Emerald Band matching Screenshot 3) */}
      <section id="digital-catalog" className="bg-[#1FAA7F] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center text-white">
            <h2 className="text-[30px] font-extrabold tracking-tight sm:text-[34px]">
              Digital Library Catalog
            </h2>
            <p className="mt-2 text-[14px] text-[#E6F9F2]">
              Handpicked DRM-free PDF editions delivered automatically upon verified payment.
            </p>
          </div>

          {/* White Rounded Filter Toolbar strictly matching Screenshot 3 */}
          <div className="mt-8 rounded-2xl bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5D4B8A]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by title or author..."
                  className="h-11 w-full rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] pr-4 pl-10 text-sm text-[#1C172B] placeholder:text-[#787085] focus:border-[#5D4B8A] focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sort editions"
                className="h-11 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] px-4 text-sm font-medium text-[#1C172B] focus:border-[#5D4B8A] focus:outline-none sm:w-48"
              >
                <option value="latest">Latest Editions</option>
                <option value="bestselling">Best-Selling</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>

            {/* Row 1: Collection Segmented Buttons */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-1 w-fit max-w-full">
              {(
                [
                  { id: 'all', label: 'All Editions' },
                  { id: 'featured', label: 'Featured' },
                  { id: 'best-selling', label: 'Best-Selling' },
                  { id: 'recommended', label: 'Recommended' },
                  { id: 'offers', label: 'Discount Offers' },
                ] as const
              ).map((tab) => {
                const active = catalogCollectionFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCatalogCollectionFilter(tab.id)}
                    className={`rounded-lg px-3.5 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#5D4B8A] text-white shadow-sm'
                        : 'text-[#1C172B] hover:bg-[#EDE9F6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Row 2: All 8 Category Filter Buttons */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`rounded-lg border px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                  selectedCategoryId === 'all'
                    ? 'border-[#1FAA7F] bg-[#1FAA7F] text-white'
                    : 'border-[#E5D4C2] bg-[#FAF6F0] text-[#1C172B] hover:border-[#5D4B8A]'
                }`}
              >
                All Categories
              </button>
              {categories.filter((c) => (c.status ?? 'active') === 'active').map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`rounded-lg border px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-[#1FAA7F] bg-[#1FAA7F] text-white'
                        : 'border-[#E5D4C2] bg-[#FAF6F0] text-[#1C172B] hover:border-[#5D4B8A]'
                    }`}
                  >
                    {cat.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3-Column Product Grid */}
          {filteredBooks.length === 0 ? (
            <div className="mt-10 rounded-2xl bg-white/95 p-12 text-center">
              <p className="text-lg font-bold text-[#1C172B]">No matching editions found</p>
              <p className="mt-1 text-sm text-[#554E63]">
                Try clearing your search query or switching to All Categories.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategoryId('all');
                  setCatalogCollectionFilter('all');
                }}
                className="mt-5 rounded-lg bg-[#5D4B8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="mt-9 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {filteredBooks.map((book) => (
                <EbookCard key={book.id} ebook={book} onEmeraldSurface />
              ))}
            </div>
          )}

          <div className="mt-10 text-center">
            <button
              type="button"
              onClick={() => navigateCustomer('shop')}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[#1C172B] shadow-sm transition-colors hover:bg-[#F5E8D9]"
            >
              <span>Open Full Shop & Price Filters</span>
              <ArrowRight className="h-4 w-4 text-[#5D4B8A]" />
            </button>
          </div>
        </div>
      </section>

      {/* BAND 4: Reader Testimonials & Newsletter on Warm Sand Canvas */}
      <section className="bg-[#F5E8D9] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <p className="text-xs font-bold tracking-[0.1em] text-[#5D4B8A] uppercase">
                Reader Notes
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1C172B] sm:text-3xl">
                Built for readers who value depth over noise
              </h2>

              <div className="mt-7 grid gap-4 sm:grid-cols-3">
                {testimonials.map((item) => (
                  <blockquote
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#E5D4C2] bg-white p-5"
                  >
                    <p className="text-[13px] leading-relaxed text-[#554E63]">“{item.quote}”</p>
                    <footer className="mt-4 border-t border-[#E5D4C2]/70 pt-3">
                      <p className="text-[13px] font-bold text-[#1C172B]">{item.name}</p>
                      <p className="text-[11px] text-[#787085]">
                        {item.role} · {item.organization}
                      </p>
                    </footer>
                  </blockquote>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 sm:p-8">
                <p className="text-xs font-bold tracking-[0.1em] text-[#1FAA7F] uppercase">
                  Release Dispatches
                </p>
                <h3 className="mt-2 text-xl font-extrabold text-[#1C172B]">
                  Get notified when new monographs publish
                </h3>
                <p className="mt-2 text-sm text-[#554E63]">
                  Quiet monthly dispatches highlighting fresh PDF releases and launch pricing in INR.
                </p>
                {newsletterDone ? (
                  <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#E2F6EF] px-4 py-3 text-sm font-medium text-[#156E52]">
                    <Check className="h-4 w-4" />
                    <span>Subscribed in demo preview.</span>
                  </div>
                ) : (
                  <form onSubmit={handleNewsletterSubmit} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="email"
                      value={newsletterEmail}
                      onChange={(e) => setNewsletterEmail(e.target.value)}
                      placeholder="you@domain.com"
                      required
                      className="h-11 flex-1 rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3.5 text-sm text-[#1C172B] focus:border-[#5D4B8A] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="h-11 shrink-0 rounded-lg bg-[#5D4B8A] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#4E3D7A]"
                    >
                      Subscribe
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
