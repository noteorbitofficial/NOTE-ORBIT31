import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { formatInr } from '../../services/paymentAdapter';
import { Ebook } from '../../types/noteorbit';
import { BookCover } from '../shared/BookCover';

interface EbookCardProps {
  ebook: Ebook;
  onEmeraldSurface?: boolean;
}

export const EbookCard: React.FC<EbookCardProps> = ({ ebook, onEmeraldSurface = false }) => {
  const { categories, navigateCustomer, addToCart } = useNoteOrbit();
  const category = categories.find((c) => c.id === ebook.categoryId);
  const effectivePrice = ebook.discountPriceInr ?? ebook.priceInr;
  const hasDiscount = ebook.discountPriceInr !== null && ebook.discountPriceInr < ebook.priceInr;
  const discountPct = hasDiscount
    ? Math.round(((ebook.priceInr - effectivePrice) / ebook.priceInr) * 100)
    : 0;

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-[22px] bg-[#5D4B8A] p-3 transition-transform duration-200 hover:-translate-y-1 ${
        onEmeraldSurface ? 'shadow-md' : 'border border-[#5D4B8A]'
      }`}
    >
      {/* Tactile Book Cover Image matching Screenshot 3 */}
      <button
        type="button"
        onClick={() => navigateCustomer('product', { ebookId: ebook.id })}
        className="block w-full overflow-hidden rounded-[14px] text-left"
        aria-label={`Open ${ebook.title}`}
      >
        <BookCover ebook={ebook} className="aspect-[4/4.35] w-full" />
      </button>

      {/* Clean Editorial Footer */}
      <div className="mt-3 flex flex-1 flex-col justify-between rounded-[14px] bg-white p-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#787085]">
            <span className="truncate">{category?.shortName ?? 'Editorial'}</span>
            {ebook.pageCount > 0 && (
              <span className="shrink-0 tabular-nums">{ebook.pageCount} Pages</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigateCustomer('product', { ebookId: ebook.id })}
            className="mt-1.5 block text-left"
          >
            <h3 className="line-clamp-1 text-[16px] font-bold text-[#1C172B] transition-colors group-hover:text-[#5D4B8A]">
              {ebook.title}
            </h3>
          </button>
          <p className="mt-0.5 line-clamp-1 text-[13px] text-[#554E63]">{ebook.author}</p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E5D4C2]/80 pt-3">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[15px] font-bold tabular-nums text-[#1C172B]">
              {formatInr(effectivePrice)}
            </span>
            {hasDiscount && (
              <>
                <span className="font-mono text-xs tabular-nums text-[#787085] line-through">
                  {formatInr(ebook.priceInr)}
                </span>
                <span className="text-[11px] font-semibold text-[#1FAA7F]">
                  {discountPct}% off
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => addToCart(ebook.id)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#5D4B8A] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#4E3D7A]"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
      </div>
    </article>
  );
};
