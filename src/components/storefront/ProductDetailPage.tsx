import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  FileText,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { formatInr } from '../../services/paymentAdapter';
import { BookCover } from '../shared/BookCover';
import { EbookCard } from './EbookCard';

export const ProductDetailPage: React.FC = () => {
  const {
    ebooks,
    categories,
    selectedEbookId,
    navigateCustomer,
    addToCart,
  } = useNoteOrbit();
  const [previewOpen, setPreviewOpen] = useState(false);

  const ebook = ebooks.find((b) => b.id === selectedEbookId) ?? ebooks.find((b) => b.status === 'published');
  if (!ebook) return null;

  const category = categories.find((c) => c.id === ebook.categoryId);
  const effectivePrice = ebook.discountPriceInr ?? ebook.priceInr;
  const hasDiscount = ebook.discountPriceInr !== null && ebook.discountPriceInr < ebook.priceInr;
  const related = ebooks
    .filter((b) => b.status === 'published' && b.id !== ebook.id)
    .slice(0, 3);

  const handleBuyNow = () => {
    addToCart(ebook.id, false);
    navigateCustomer('checkout');
  };

  return (
    <div className="bg-[#F5E8D9] py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => navigateCustomer('shop')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#5D4B8A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Catalog</span>
        </button>

        {/* Contiguous 2-column PDP */}
        <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left Cover Showcase */}
          <div className="lg:col-span-5">
            <div className="rounded-[26px] bg-[#5D4B8A] p-4 shadow-md">
              <BookCover ebook={ebook} className="aspect-[3/3.8] w-full rounded-[18px]" />
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5D4C2] bg-white px-5 py-3 text-sm font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
            >
              <BookOpen className="h-4 w-4 text-[#5D4B8A]" />
              <span>Read Sample Chapter Preview</span>
            </button>
          </div>

          {/* Right Purchase Module */}
          <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 sm:p-8 lg:col-span-7">
            <p className="text-xs font-semibold text-[#5D4B8A]">
              {category?.name ?? 'Curated Shelf'} · {ebook.editionYear} Edition
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#1C172B] sm:text-4xl">
              {ebook.title}
            </h1>
            <p className="mt-2 text-base font-medium text-[#554E63]">
              {ebook.subtitle} — by <span className="text-[#1C172B]">{ebook.author}</span>
            </p>

            {/* Rating row */}
            <div className="mt-4 flex items-center gap-2 text-sm text-[#554E63]">
              <div className="flex items-center gap-0.5 text-[#5D4B8A]">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Star key={idx} className="h-4 w-4 fill-[#5D4B8A]" />
                ))}
              </div>
              <span className="font-mono font-semibold tabular-nums text-[#1C172B]">
                {ebook.rating.toFixed(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{ebook.reviewCount} reader reviews</span>
            </div>

            {/* Pricing */}
            <div className="mt-6 flex items-baseline gap-3 border-y border-[#E5D4C2] py-5">
              <span className="font-mono text-3xl font-bold tabular-nums text-[#1C172B]">
                {formatInr(effectivePrice)}
              </span>
              {hasDiscount && (
                <>
                  <span className="font-mono text-lg tabular-nums text-[#787085] line-through">
                    {formatInr(ebook.priceInr)}
                  </span>
                  <span className="text-sm font-semibold text-[#1FAA7F]">
                    Save {formatInr(ebook.priceInr - effectivePrice)}
                  </span>
                </>
              )}
              <span className="ml-auto text-xs font-medium text-[#787085]">Inclusive of taxes</span>
            </div>

            <p className="mt-5 text-[15px] leading-relaxed text-[#554E63]">{ebook.description}</p>

            {/* Specs line */}
            <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-[#FAF6F0] p-4 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-[#787085]">Format</p>
                <p className="mt-0.5 font-semibold text-[#1C172B]">{ebook.format}</p>
              </div>
              <div>
                <p className="text-xs text-[#787085]">Length</p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#1C172B]">
                  {ebook.pageCount > 0 ? `${ebook.pageCount} Pages` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#787085]">File Size</p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#1C172B]">
                  {ebook.pdfSizeMb} MB
                </p>
              </div>
              <div>
                <p className="text-xs text-[#787085]">Language</p>
                <p className="mt-0.5 font-semibold text-[#1C172B]">{ebook.language}</p>
              </div>
            </div>

            {/* CTAs */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleBuyNow}
                className="flex-1 rounded-lg bg-[#5D4B8A] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#4E3D7A]"
              >
                Buy Now — {formatInr(effectivePrice)}
              </button>
              <button
                type="button"
                onClick={() => addToCart(ebook.id, true)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#1FAA7F] bg-[#1FAA7F] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#18916C]"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Add to Bag</span>
              </button>
            </div>
            <p className="mt-3 text-xs text-[#787085]">
              Delivered automatically to your email & My Library after verified payment.
            </p>
          </div>
        </div>

        {/* Table of Contents & Reviews */}
        <div className="mt-12 grid gap-8 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 sm:p-8 lg:col-span-7">
            <h2 className="text-xl font-extrabold text-[#1C172B]">Table of Contents</h2>
            <div className="mt-5 divide-y divide-[#E5D4C2]">
              {ebook.tableOfContents.map((ch) => (
                <div key={ch.number} className="flex items-center justify-between py-3.5 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-[#5D4B8A]">
                      {ch.number}.
                    </span>
                    <span className="font-semibold text-[#1C172B]">{ch.title}</span>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#787085]">
                    pp. {ch.pages}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 sm:p-8 lg:col-span-5">
            <h2 className="text-xl font-extrabold text-[#1C172B]">Customer Reviews</h2>
            {ebook.reviews.length === 0 ? (
              <p className="mt-4 text-sm text-[#554E63]">
                Verified reader reviews will appear here after Phase 3 backend integration.
              </p>
            ) : (
              <div className="mt-5 space-y-5">
                {ebook.reviews.map((rv) => (
                  <div key={rv.id} className="border-b border-[#E5D4C2]/70 pb-4 last:border-b-0">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#1C172B]">{rv.author}</span>
                      <span className="text-xs text-[#787085]">{rv.date}</span>
                    </div>
                    <p className="text-xs text-[#554E63]">{rv.role}</p>
                    <p className="mt-2 text-sm leading-relaxed text-[#1C172B]/85">{rv.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Related eBooks */}
        <div className="mt-14">
          <h2 className="text-2xl font-extrabold text-[#1C172B]">Related Editions</h2>
          <div className="mt-6 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((book) => (
              <EbookCard key={book.id} ebook={book} />
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Book Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#1C172B]/60 backdrop-blur-[2px]"
            onClick={() => setPreviewOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Book Sample Preview"
            className="relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5D4C2] bg-[#FAF6F0] p-6 shadow-2xl sm:p-10"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E5D4C2] pb-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5D4B8A]">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Sample Excerpt · Chapter 01</span>
                </p>
                <h3 className="mt-1 text-xl font-extrabold text-[#1C172B]">{ebook.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded-lg p-1.5 text-[#554E63] hover:bg-[#EDDcc7]"
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-6 space-y-4 font-serif text-[16px] leading-[1.8] text-[#1C172B]">
              {ebook.previewExcerpt.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-[#E5D4C2] pt-4">
              <span className="text-xs text-[#787085]">
                {ebook.pageCount > 0
                  ? `End of free sample · Full edition has ${ebook.pageCount} Pages.`
                  : 'End of free sample.'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPreviewOpen(false);
                  handleBuyNow();
                }}
                className="rounded-lg bg-[#5D4B8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4E3D7A]"
              >
                Buy Full PDF ({formatInr(effectivePrice)})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
