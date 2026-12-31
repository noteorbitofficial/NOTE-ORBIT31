import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import {
  buildUpiPaymentUri,
  formatInr,
  getActiveCheckoutOptions,
} from '../../services/paymentAdapter';
import { BookCover } from '../shared/BookCover';
import { QrCodeGraphic } from '../shared/QrCodeGraphic';

export const CartPage: React.FC = () => {
  const { cart, ebooks, removeFromCart, cartSubtotal, navigateCustomer } = useNoteOrbit();

  const items = cart
    .map((c) => {
      const book = ebooks.find((b) => b.id === c.ebookId);
      return book ? { book } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="bg-[#F5E8D9] py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold text-[#1C172B]">Shopping Bag</h1>
        {items.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#E5D4C2] bg-white p-12 text-center">
            <p className="text-lg font-bold text-[#1C172B]">No editions in your bag yet.</p>
            <button
              type="button"
              onClick={() => navigateCustomer('shop')}
              className="mt-5 rounded-lg bg-[#5D4B8A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
            >
              Browse Catalog
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              {items.map(({ book }) => (
                <div
                  key={book.id}
                  className="flex gap-4 rounded-2xl border border-[#E5D4C2] bg-white p-4"
                >
                  <BookCover
                    ebook={book}
                    compact
                    className="h-28 w-24 shrink-0 rounded-lg border-2 border-[#5D4B8A]"
                  />
                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <h2 className="text-base font-bold text-[#1C172B]">{book.title}</h2>
                      <p className="text-sm text-[#554E63]">{book.author}</p>
                      <p className="mt-1 text-xs text-[#787085]">
                        {book.format} · {book.pageCount} pages
                      </p>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-base font-bold tabular-nums text-[#1C172B]">
                        {formatInr(book.discountPriceInr ?? book.priceInr)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFromCart(book.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="h-fit rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-4">
              <h2 className="text-base font-bold text-[#1C172B]">Order Summary</h2>
              <div className="mt-4 flex justify-between border-b border-[#E5D4C2] pb-3 text-sm">
                <span className="text-[#554E63]">Items ({items.length})</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatInr(cartSubtotal)}
                </span>
              </div>
              <div className="mt-3 flex justify-between text-base font-extrabold text-[#1C172B]">
                <span>Total (INR)</span>
                <span className="font-mono tabular-nums">{formatInr(cartSubtotal)}</span>
              </div>
              <button
                type="button"
                onClick={() => navigateCustomer('checkout')}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    ebooks,
    gateways,
    qrSettings,
    coupons,
    currentCustomer,
    cartSubtotal,
    placePendingOrder,
    navigateCustomer,
    pushToast,
  } = useNoteOrbit();

  const paymentOptions = useMemo(
    () => getActiveCheckoutOptions(gateways, qrSettings),
    [gateways, qrSettings]
  );

  const defaultOptionId = useMemo(() => {
    const def = paymentOptions.find((o) => o.isDefault);
    return def?.id ?? paymentOptions[0]?.id ?? '';
  }, [paymentOptions]);

  const [selectedMethodId, setSelectedMethodId] = useState<string>(defaultOptionId);
  const effectiveSelectedId = paymentOptions.some((o) => o.id === selectedMethodId)
    ? selectedMethodId
    : defaultOptionId;

  const activeOption = paymentOptions.find((o) => o.id === effectiveSelectedId);

  const [name, setName] = useState(currentCustomer?.name ?? '');
  const [email, setEmail] = useState(currentCustomer?.email ?? '');
  const [phone, setPhone] = useState(currentCustomer?.phone ?? '');
  const [address, setAddress] = useState('12th Main, Indiranagar');
  const [city, setCity] = useState(currentCustomer?.city ?? 'Bengaluru');
  const [stateName, setStateName] = useState(currentCustomer?.state ?? 'Karnataka');
  const [pincode, setPincode] = useState('560038');
  const [utrInput, setUtrInput] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | undefined>(undefined);
  const [discountInr, setDiscountInr] = useState(0);

  const items = cart
    .map((c) => {
      const book = ebooks.find((b) => b.id === c.ebookId);
      return book ? { book } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const finalTotal = Math.max(0, cartSubtotal - discountInr);
  const draftOrderRef = `NO-PREVIEW-${items.length}${finalTotal}`;

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      pushToast('Enter a coupon code', undefined, 'warning');
      return;
    }
    try {
      const resp = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          orderAmountInr: cartSubtotal,
          customerEmail: email,
        }),
      });
      const result = (await resp.json().catch(() => ({}))) as {
        valid?: boolean;
        code?: string;
        discountInr?: number;
        error?: string;
      };
      if (!resp.ok || !result.valid) {
        setDiscountInr(0);
        setAppliedCouponCode(undefined);
        pushToast('Coupon not applied', result.error || 'Invalid or expired coupon code.', 'warning');
        return;
      }
      const amt = Number(result.discountInr || 0);
      setDiscountInr(amt);
      setAppliedCouponCode(result.code || code);
      pushToast(`Coupon ${result.code || code} applied`, `Saved ${formatInr(amt)} (verified)`, 'success');
    } catch {
      const match = coupons.find((c) => c.code.toUpperCase() === code && c.active);
      if (!match || cartSubtotal < match.minOrderInr) {
        pushToast('Coupon not valid', 'Check code or minimum order requirement.', 'warning');
        return;
      }
      const type = match.discountType ?? 'percent';
      const val = match.discountValue ?? match.discountPercent;
      let amt = type === 'fixed' ? Math.round(val) : Math.round((cartSubtotal * val) / 100);
      if (match.maxDiscountInr) amt = Math.min(amt, match.maxDiscountInr);
      amt = Math.min(amt, cartSubtotal);
      setDiscountInr(amt);
      setAppliedCouponCode(match.code);
      pushToast(`Coupon ${match.code} applied`, `Saved ${formatInr(amt)}`, 'success');
    }
  };

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(qrSettings.merchantUpiId);
    pushToast('UPI ID copied', qrSettings.merchantUpiId, 'info');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOption) {
      pushToast('No payment gateway enabled', 'Enable one in Admin > Payment Gateways', 'error');
      return;
    }
    if (activeOption.type === 'upi_qr' && qrSettings.requireUtrInput && !utrInput.trim()) {
      pushToast('Enter your UTR / Transaction Reference', 'Required for manual reconciliation', 'warning');
      return;
    }

    placePendingOrder({
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      billingAddress: address,
      billingCity: city,
      billingState: stateName,
      billingPincode: pincode,
      gatewayId: activeOption.id,
      gatewayName: activeOption.label,
      paymentMethodType: activeOption.type,
      transactionRef:
        activeOption.type === 'upi_qr'
          ? utrInput.trim()
          : `DEMO-${activeOption.logoBadge}-${Math.floor(100000 + Math.random() * 899999)}`,
      couponCode: appliedCouponCode,
      discountInr,
    });
    navigateCustomer('confirmation');
  };

  if (items.length === 0) {
    return (
      <div className="bg-[#F5E8D9] py-16">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#E5D4C2] bg-white p-10 text-center">
          <h1 className="text-2xl font-extrabold text-[#1C172B]">Checkout requires an item</h1>
          <p className="mt-2 text-sm text-[#554E63]">Add an eBook to your bag first.</p>
          <button
            type="button"
            onClick={() => navigateCustomer('shop')}
            className="mt-5 rounded-lg bg-[#5D4B8A] px-6 py-2.5 text-sm font-semibold text-white"
          >
            Go to Catalog
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F5E8D9] py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => navigateCustomer('cart')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#5D4B8A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Bag</span>
        </button>

        <div className="mt-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-extrabold text-[#1C172B]">Secure Checkout</h1>
            <p className="mt-1 text-sm text-[#554E63]">
              Payment options below load dynamically from Admin → Payment Gateways.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Pending Verification Flow · Webhook Secrets Required for Live Charges</span>
          </span>
        </div>

        {!currentCustomer && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5D4B8A]/30 bg-white px-4 py-3 text-xs text-[#554E63]">
            <span>
              Checking out as a guest logs this order in your current browser only. Sign in with Google to save your order and unlock downloads in Cloud Firestore.
            </span>
            <button
              type="button"
              onClick={() => navigateCustomer('account')}
              className="font-semibold text-[#5D4B8A] underline-offset-4 hover:underline"
            >
              Sign in with Google
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Left Forms */}
          <div className="space-y-6 lg:col-span-7">
            {/* Customer & Billing */}
            <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6">
              <h2 className="text-lg font-extrabold text-[#1C172B]">
                1. Customer & Billing Details
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-[#554E63]">
                  Full Name
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#554E63]">
                  Delivery Email (for PDF)
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#554E63]">
                  Phone Number
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#554E63]">
                  Street Address
                  <input
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#554E63]">
                  City
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-semibold text-[#554E63]">
                    State
                    <input
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                    />
                  </label>
                  <label className="text-xs font-semibold text-[#554E63]">
                    PIN Code
                    <input
                      required
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-mono font-normal text-[#1C172B]"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Dynamic Payment Gateway Selector */}
            <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-[#1C172B]">
                  2. Select Payment Method
                </h2>
                <span className="font-mono text-xs text-[#787085]">
                  {paymentOptions.length} active
                </span>
              </div>

              {paymentOptions.length === 0 ? (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                  No payment gateways are currently enabled and configured. Enable a provider in Admin → Payment Gateways.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {paymentOptions.map((option) => {
                    const checked = option.id === effectiveSelectedId;
                    return (
                      <label
                        key={option.id}
                        className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-colors ${
                          checked
                            ? 'border-[#5D4B8A] bg-[#EDE9F6]/50'
                            : 'border-[#E5D4C2] bg-[#FAF6F0]/60 hover:border-[#5D4B8A]/60'
                        }`}
                      >
                        <input
                          type="radio"
                          name="paymentGateway"
                          value={option.id}
                          checked={checked}
                          onChange={() => setSelectedMethodId(option.id)}
                          className="mt-1 accent-[#5D4B8A]"
                        />
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#5D4B8A] font-mono text-xs font-bold text-white">
                          {option.type === 'upi_qr' ? (
                            <QrCode className="h-4 w-4" />
                          ) : (
                            option.logoBadge
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#1C172B]">
                              {option.label}
                            </span>
                            {option.isDefault && (
                              <span className="text-[11px] font-semibold text-[#1FAA7F]">
                                · Default
                              </span>
                            )}
                            {option.mode && (
                              <span className="text-[11px] text-[#787085]">
                                · {option.mode === 'sandbox' ? 'Sandbox' : 'Production'}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#554E63]">{option.description}</p>
                          <p className="mt-1 text-[11px] text-[#787085]">
                            Supports: {option.methods.join(' · ')}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {/* Expanded UPI QR Panel */}
              {activeOption?.type === 'upi_qr' && (
                <div className="mt-5 rounded-xl border border-[#1FAA7F]/40 bg-[#E2F6EF]/40 p-5">
                  <div className="grid gap-5 sm:grid-cols-12 sm:items-center">
                    <div className="flex justify-center sm:col-span-5">
                      {qrSettings.customQrImageUrl ? (
                        <img
                          src={qrSettings.customQrImageUrl}
                          alt="Merchant UPI QR Code"
                          className="h-44 w-44 rounded-xl border border-[#E5D4C2] bg-white object-contain p-2"
                        />
                      ) : (
                        <QrCodeGraphic seed={draftOrderRef} size={148} />
                      )}
                    </div>
                    <div className="space-y-3 sm:col-span-7">
                      <div>
                        <p className="text-xs font-semibold text-[#554E63]">Merchant</p>
                        <p className="text-sm font-bold text-[#1C172B]">
                          {qrSettings.merchantDisplayName}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E5D4C2] bg-white px-3 py-2">
                        <span className="truncate font-mono text-xs font-semibold text-[#1C172B]">
                          {qrSettings.merchantUpiId}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#5D4B8A] hover:underline"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </button>
                      </div>
                      <p className="font-mono text-xs text-[#1C172B]">
                        Amount: <strong>{formatInr(finalTotal)}</strong> · Ref:{' '}
                        <strong>{draftOrderRef}</strong>
                      </p>
                      <p className="text-[11px] leading-relaxed text-[#554E63]">
                        {qrSettings.instructions}
                      </p>
                      <a
                        href={buildUpiPaymentUri(
                          qrSettings.merchantUpiId,
                          qrSettings.merchantDisplayName,
                          finalTotal,
                          draftOrderRef
                        )}
                        className="inline-block text-xs font-semibold text-[#5D4B8A] underline"
                      >
                        Open UPI App Intent URI (Preview)
                      </a>
                      <label className="block text-xs font-semibold text-[#1C172B]">
                        12-Digit UTR / Transaction Reference
                        <input
                          required={qrSettings.requireUtrInput}
                          value={utrInput}
                          onChange={(e) => setUtrInput(e.target.value)}
                          placeholder="e.g. 436108912345"
                          className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-white px-3 font-mono text-sm font-normal text-[#1C172B]"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-[#FAF6F0] p-3.5 text-xs text-[#554E63]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#5D4B8A]" />
                <p>
                  Security note: Clicking submit creates a <strong>Pending Verification</strong> order record only. NoteOrbit never auto-marks payments successful from the browser—webhook or admin reconciliation is required in production.
                </p>
              </div>
            </div>
          </div>

          {/* Right Order Summary */}
          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-2xl border border-[#E5D4C2] bg-white p-6">
              <h2 className="text-lg font-extrabold text-[#1C172B]">Order Summary</h2>
              <div className="mt-4 divide-y divide-[#E5D4C2]">
                {items.map(({ book }) => (
                  <div key={book.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1C172B]">{book.title}</p>
                      <p className="text-xs text-[#787085]">{book.author}</p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#1C172B]">
                      {formatInr(book.discountPriceInr ?? book.priceInr)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Coupon */}
              <div className="mt-4 flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon (ORBIT10)"
                  className="h-10 flex-1 rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs uppercase text-[#1C172B]"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="rounded-lg border border-[#E5D4C2] bg-white px-4 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
                >
                  Apply
                </button>
              </div>

              <div className="mt-5 space-y-2 border-t border-[#E5D4C2] pt-4 text-sm">
                <div className="flex justify-between text-[#554E63]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatInr(cartSubtotal)}</span>
                </div>
                {discountInr > 0 && (
                  <div className="flex justify-between text-[#1FAA7F]">
                    <span>Discount ({appliedCouponCode})</span>
                    <span className="font-mono tabular-nums">-{formatInr(discountInr)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 text-lg font-extrabold text-[#1C172B]">
                  <span>Payable (INR)</span>
                  <span className="font-mono tabular-nums">{formatInr(finalTotal)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={paymentOptions.length === 0}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#4E3D7A] disabled:opacity-50"
              >
                <CreditCard className="h-4 w-4" />
                <span>
                  {activeOption?.type === 'upi_qr'
                    ? 'Submit UTR for Verification'
                    : `Place Demo Order (${formatInr(finalTotal)})`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export const OrderConfirmationPage: React.FC = () => {
  const {
    orders,
    ebooks,
    activeOrderId,
    navigateCustomer,
    navigateAdmin,
    getPurchasedEbookUrl,
    websiteSettings,
  } = useNoteOrbit();
  const order = orders.find((o) => o.id === activeOrderId) ?? orders[0];

  const [driveLinks, setDriveLinks] = useState<Record<string, string | null>>({});
  const [loadingLinks, setLoadingLinks] = useState(false);

  useEffect(() => {
    if (!order || order.paymentStatus !== 'verified') {
      setDriveLinks({});
      return;
    }
    let cancelled = false;
    setLoadingLinks(true);
    (async () => {
      const resolved: Record<string, string | null> = {};
      for (const item of order.items) {
        resolved[item.ebookId] = await getPurchasedEbookUrl(item.ebookId, order.id);
      }
      if (!cancelled) {
        setDriveLinks(resolved);
        setLoadingLinks(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getPurchasedEbookUrl, order]);

  if (!order) return null;

  if (order.paymentStatus === 'verified') {
    const purchasedTitles = order.items.map((i) => i.title).join(', ');
    const summaryRows: { label: string; value: string; mono?: boolean; highlight?: boolean }[] = [
      { label: 'Unique Order ID', value: order.orderRef, mono: true },
      { label: 'Payment Transaction ID', value: order.transactionRef, mono: true },
      { label: 'Transaction Date & Time', value: order.verifiedAt || order.createdAt, mono: true },
      { label: 'Transaction Amount', value: `${formatInr(order.totalInr)} INR`, mono: true },
      { label: 'Payment Method', value: order.gatewayName },
      { label: 'Payment Status', value: 'Verified / Paid', highlight: true },
      { label: 'Customer Name', value: order.customerName },
      { label: 'Customer Email', value: order.customerEmail },
      { label: 'Purchased eBook(s)', value: purchasedTitles },
    ];

    return (
      <div className="bg-[#F5E8D9] py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="overflow-hidden rounded-2xl border border-[#E5D4C2] bg-white shadow-sm">
            {/* Green Success Header */}
            <div className="border-b border-[#E5D4C2] bg-white px-6 py-10 text-center sm:px-10">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E2F6EF] text-[#1FAA7F] ring-8 ring-[#E2F6EF]/50">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <h1 className="mt-5 text-2xl font-extrabold text-[#1C172B] sm:text-3xl">
                Your Purchase Was Successful!
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#554E63]">
                Thank you for purchasing from NoteOrbit. Your eBook is now available.
              </p>

              <button
                type="button"
                onClick={() => navigateCustomer('account', { accountTab: 'purchases' })}
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1FAA7F] px-7 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#18916C]"
              >
                <span>Access Your Purchase</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-8 p-6 sm:p-8">
              {/* Order Summary Table */}
              <section>
                <h2 className="text-sm font-extrabold tracking-wide text-[#1C172B] uppercase">
                  Order Summary
                </h2>
                <div className="mt-3 overflow-hidden rounded-xl border border-[#E5D4C2]">
                  <table className="w-full text-left text-sm">
                    <tbody className="divide-y divide-[#E5D4C2]">
                      {summaryRows.map((row) => (
                        <tr key={row.label} className="bg-white">
                          <th className="w-2/5 bg-[#FAF6F0] px-4 py-3 text-xs font-semibold text-[#554E63]">
                            {row.label}
                          </th>
                          <td
                            className={`px-4 py-3 text-xs sm:text-sm ${
                              row.highlight
                                ? 'font-bold text-[#18916C]'
                                : row.mono
                                ? 'font-mono font-semibold text-[#1C172B]'
                                : 'font-semibold text-[#1C172B]'
                            }`}
                          >
                            {row.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Purchased eBook Details */}
              <section>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold tracking-wide text-[#1C172B] uppercase">
                    Purchased eBook Details
                  </h2>
                  {loadingLinks && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#554E63]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1FAA7F]" />
                      <span>Preparing secure links…</span>
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-3">
                  {order.items.map((item) => {
                    const book = ebooks.find((b) => b.id === item.ebookId);
                    const url = driveLinks[item.ebookId];
                    return (
                      <div
                        key={item.ebookId}
                        className="flex flex-col gap-4 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0]/60 p-4 sm:flex-row sm:items-center"
                      >
                        {book ? (
                          <BookCover
                            ebook={book}
                            compact
                            className="h-24 w-20 shrink-0 rounded-lg border-2 border-[#5D4B8A]"
                          />
                        ) : (
                          <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded-lg border-2 border-[#5D4B8A] bg-[#5D4B8A]/10 text-xs font-bold text-[#5D4B8A]">
                            eBook
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold text-[#1C172B]">{item.title}</h3>
                          <p className="mt-0.5 text-xs text-[#554E63]">{item.author}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                            <span className="font-mono font-bold tabular-nums text-[#1C172B]">
                              {formatInr(item.priceInr)}
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#18916C]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Purchase Verified</span>
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0">
                          {url ? (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1FAA7F] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#18916C] sm:w-auto"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Access Your eBook</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => navigateCustomer('account', { accountTab: 'purchases' })}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5D4C2] bg-white px-4 py-2.5 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A] sm:w-auto"
                            >
                              <span>{loadingLinks ? 'Loading Link…' : 'Open in My Purchases'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <p className="border-t border-[#E5D4C2] pt-4 text-center text-xs text-[#554E63]">
                A confirmation email has been sent to <strong>{order.customerEmail}</strong>. Need help? Contact{' '}
                <a
                  href={`mailto:${websiteSettings.supportEmail}`}
                  className="font-semibold text-[#5D4B8A] hover:underline"
                >
                  {websiteSettings.supportEmail}
                </a>
                .
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F5E8D9] py-14">
      <div className="mx-auto max-w-2xl px-4 sm:px-6">
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-amber-700 uppercase">
                Pending Verification · Demo Mode
              </p>
              <h1 className="text-2xl font-extrabold text-[#1C172B]">
                Order Submitted ({order.orderRef})
              </h1>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#554E63]">
            Your order has been logged with status <strong>Pending Verification</strong>. No real payment has been charged, and your eBook access link is not unlocked automatically until a verified payment webhook or administrator confirms the transaction.
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-4 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-4 text-sm">
            <div>
              <dt className="text-xs text-[#787085]">Order Reference</dt>
              <dd className="mt-0.5 font-mono font-bold text-[#1C172B]">{order.orderRef}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#787085]">Amount</dt>
              <dd className="mt-0.5 font-mono font-bold tabular-nums text-[#1C172B]">
                {formatInr(order.totalInr)} INR
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#787085]">Payment Method</dt>
              <dd className="mt-0.5 font-semibold text-[#1C172B]">{order.gatewayName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#787085]">Transaction / UTR Ref</dt>
              <dd className="mt-0.5 font-mono text-xs font-semibold text-[#1C172B]">
                {order.transactionRef}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => navigateCustomer('account', { accountTab: 'orders' })}
              className="flex-1 rounded-lg bg-[#5D4B8A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
            >
              View in My Orders
            </button>
            <button
              type="button"
              onClick={() => navigateAdmin('orders')}
              className="flex-1 rounded-lg border border-[#E5D4C2] bg-white px-5 py-3 text-sm font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
            >
              Review in Admin Console
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
