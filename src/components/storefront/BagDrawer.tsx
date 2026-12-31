import React from 'react';
import { ArrowRight, ShoppingBag, Trash2, X } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { formatInr } from '../../services/paymentAdapter';
import { BookCover } from '../shared/BookCover';

export const BagDrawer: React.FC = () => {
  const {
    isBagOpen,
    setIsBagOpen,
    cart,
    ebooks,
    removeFromCart,
    cartSubtotal,
    navigateCustomer,
  } = useNoteOrbit();

  if (!isBagOpen) return null;

  const items = cart
    .map((item) => {
      const book = ebooks.find((b) => b.id === item.ebookId);
      return book ? { book, quantity: item.quantity } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#1C172B]/50 backdrop-blur-[2px]"
        onClick={() => setIsBagOpen(false)}
        aria-hidden="true"
      />
      <aside
        className="relative flex h-full w-full max-w-md flex-col bg-[#F5E8D9] shadow-2xl"
        role="dialog"
        aria-label="Shopping Bag"
      >
        <div className="flex items-center justify-between border-b border-[#E5D4C2] px-6 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#5D4B8A]" />
            <h2 className="text-base font-bold text-[#1C172B]">
              Your Bag ({items.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsBagOpen(false)}
            className="rounded-lg p-1.5 text-[#554E63] hover:bg-[#EDDcc7] hover:text-[#1C172B]"
            aria-label="Close bag drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDE9F6] text-[#5D4B8A]">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-[#1C172B]">Your bag is empty</h3>
              <p className="mt-1 max-w-xs text-sm text-[#554E63]">
                Add any DRM-free PDF edition from the catalog to proceed to checkout.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsBagOpen(false);
                  navigateCustomer('shop');
                }}
                className="mt-5 rounded-lg bg-[#5D4B8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
              >
                Browse Catalog
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map(({ book }) => {
                const unitPrice = book.discountPriceInr ?? book.priceInr;
                return (
                  <div
                    key={book.id}
                    className="flex gap-4 rounded-xl border border-[#E5D4C2] bg-white p-3"
                  >
                    <BookCover
                      ebook={book}
                      compact
                      className="h-24 w-20 shrink-0 rounded-lg border-2 border-[#5D4B8A]"
                    />
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <p className="truncate text-sm font-bold text-[#1C172B]">{book.title}</p>
                        <p className="text-xs text-[#554E63]">{book.author}</p>
                        <p className="mt-1 text-[11px] text-[#787085]">
                          {book.format}{book.pageCount > 0 ? ` · ${book.pageCount} Pages` : ''}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2">
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#1C172B]">
                          {formatInr(unitPrice)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFromCart(book.id)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#787085] hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[#E5D4C2] bg-white px-6 py-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#554E63]">Subtotal (INR)</span>
              <span className="font-mono text-lg font-bold tabular-nums text-[#1C172B]">
                {formatInr(cartSubtotal)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#787085]">
              Instant digital delivery once payment is verified.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsBagOpen(false);
                  navigateCustomer('checkout');
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#4E3D7A]"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsBagOpen(false);
                  navigateCustomer('cart');
                }}
                className="w-full rounded-lg border border-[#E5D4C2] bg-[#F5E8D9]/50 px-5 py-2.5 text-sm font-semibold text-[#1C172B] hover:bg-[#EDDcc7]"
              >
                View Full Bag
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
