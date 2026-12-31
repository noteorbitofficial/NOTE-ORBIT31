import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  LogOut,
  Package,
  Receipt,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { formatInr } from '../../services/paymentAdapter';
import { BookCover } from '../shared/BookCover';

export const AccountPage: React.FC = () => {
  const {
    authReady,
    firebaseUser,
    currentCustomer,
    signInWithGoogleAccount,
    logoutCustomer,
    orders,
    ebooks,
    downloads,
    getPurchasedEbookUrl,
    recordDownload,
    navigateCustomer,
    accountTab,
    setAccountTab,
  } = useNoteOrbit();

  const [signingIn, setSigningIn] = useState(false);
  const [driveUrls, setDriveUrls] = useState<Record<string, string | null>>({});
  const [loadingUrls, setLoadingUrls] = useState(false);

  const myOrders = useMemo(() => {
    if (!firebaseUser || !currentCustomer) return [];
    return orders.filter(
      (o) =>
        o.userId === firebaseUser.uid ||
        o.customerId === currentCustomer.id ||
        o.customerEmail.toLowerCase() === currentCustomer.email.toLowerCase()
    );
  }, [currentCustomer, firebaseUser, orders]);

  const verifiedPurchases = useMemo(() => {
    return myOrders
      .filter((o) => o.paymentStatus === 'verified')
      .flatMap((order) =>
        order.items.map((item) => ({
          key: `${order.id}-${item.ebookId}`,
          orderId: order.id,
          orderRef: order.orderRef,
          transactionRef: order.transactionRef,
          purchaseDate: order.verifiedAt || order.createdAt,
          amountInr: item.priceInr,
          paymentStatus: order.paymentStatus,
          ebookId: item.ebookId,
          title: item.title,
          author: item.author,
        }))
      );
  }, [myOrders]);

  const libraryBooks = useMemo(() => {
    if (!currentCustomer) return [];
    const verifiedIds = new Set(verifiedPurchases.map((p) => p.ebookId));
    return ebooks.filter(
      (b) => currentCustomer.purchasedEbookIds.includes(b.id) || verifiedIds.has(b.id)
    );
  }, [currentCustomer, ebooks, verifiedPurchases]);

  useEffect(() => {
    if (!firebaseUser || (verifiedPurchases.length === 0 && libraryBooks.length === 0)) {
      setDriveUrls({});
      return;
    }
    let cancelled = false;
    setLoadingUrls(true);
    (async () => {
      const nextMap: Record<string, string | null> = {};
      for (const p of verifiedPurchases) {
        nextMap[p.key] = await getPurchasedEbookUrl(p.ebookId, p.orderId);
        if (nextMap[p.key] && !nextMap[p.ebookId]) {
          nextMap[p.ebookId] = nextMap[p.key];
        }
      }
      for (const b of libraryBooks) {
        if (nextMap[b.id] === undefined) {
          nextMap[b.id] = await getPurchasedEbookUrl(b.id);
        }
      }
      if (!cancelled) {
        setDriveUrls(nextMap);
        setLoadingUrls(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, getPurchasedEbookUrl, libraryBooks, verifiedPurchases]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogleAccount();
    } finally {
      setSigningIn(false);
    }
  };

  if (!authReady) {
    return (
      <div className="bg-[#F5E8D9] py-20">
        <div className="mx-auto flex max-w-md items-center justify-center gap-2 rounded-2xl border border-[#E5D4C2] bg-white p-8 text-sm text-[#554E63] shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#5D4B8A]" />
          <span>Loading your reader account…</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !currentCustomer) {
    return (
      <div className="bg-[#F5E8D9] py-16">
        <div className="mx-auto max-w-md px-4">
          <div className="rounded-2xl border border-[#E5D4C2] bg-white p-8 shadow-sm">
            <p className="text-xs font-bold tracking-wider text-[#5D4B8A] uppercase">
              Reader Account
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#1C172B]">
              Sign in to NoteOrbit
            </h1>
            <p className="mt-2 text-sm text-[#554E63]">
              Access your purchased eBooks, Google Drive links, order history, and receipts from any device.
            </p>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="mt-6 inline-flex w-full items-center justify-center gap-2.5 rounded-lg bg-[#5D4B8A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#4E3D7A] disabled:opacity-60"
            >
              {signingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in with Google…</span>
                </>
              ) : (
                <span>Continue with Google</span>
              )}
            </button>

            <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-3 text-xs text-[#554E63]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#18916C]" />
              <p>
                Only verified purchases show Google Drive access links. Your purchase history persists securely across devices.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F5E8D9] py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5D4C2] bg-white p-6">
          <div>
            <p className="text-xs font-semibold text-[#18916C]">Verified Reader Account</p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#1C172B]">
              {currentCustomer.name}
            </h1>
            <p className="text-sm text-[#554E63]">{currentCustomer.email}</p>
          </div>
          <button
            type="button"
            onClick={logoutCustomer}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {(
            [
              { id: 'purchases', label: 'My Purchases', icon: CheckCircle2 },
              { id: 'library', label: 'My Library', icon: BookOpen },
              { id: 'orders', label: 'My Orders', icon: Package },
              { id: 'downloads', label: 'Download History', icon: Download },
              { id: 'profile', label: 'Profile', icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = accountTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAccountTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#5D4B8A] text-white'
                    : 'border border-[#E5D4C2] bg-white text-[#1C172B] hover:border-[#5D4B8A]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          {accountTab === 'purchases' && (
            <div className="space-y-4">
              {loadingUrls && verifiedPurchases.length > 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-[#E5D4C2] bg-white px-4 py-2.5 text-xs text-[#554E63]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1FAA7F]" />
                  <span>Loading your secure Google Drive access links…</span>
                </div>
              )}

              {verifiedPurchases.length === 0 ? (
                <div className="rounded-2xl border border-[#E5D4C2] bg-white p-10 text-center">
                  <p className="font-bold text-[#1C172B]">No verified purchases yet</p>
                  <p className="mt-1 text-sm text-[#554E63]">
                    Once your payment is verified, your eBooks and Google Drive access links appear permanently here.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateCustomer('shop')}
                    className="mt-4 rounded-lg bg-[#5D4B8A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
                  >
                    Browse eBooks
                  </button>
                </div>
              ) : (
                verifiedPurchases.map((purchase) => {
                  const book = ebooks.find((b) => b.id === purchase.ebookId);
                  const accessUrl = driveUrls[purchase.key] ?? driveUrls[purchase.ebookId];
                  return (
                    <div
                      key={purchase.key}
                      className="flex flex-col gap-5 rounded-2xl border border-[#E5D4C2] bg-white p-5 sm:flex-row sm:items-center"
                    >
                      {book ? (
                        <BookCover
                          ebook={book}
                          compact
                          className="h-28 w-24 shrink-0 rounded-xl border-2 border-[#5D4B8A]"
                        />
                      ) : (
                        <div className="flex h-28 w-24 shrink-0 items-center justify-center rounded-xl border-2 border-[#5D4B8A] bg-[#5D4B8A]/10 text-xs font-bold text-[#5D4B8A]">
                          eBook
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-extrabold text-[#1C172B]">
                            {purchase.title}
                          </h3>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E2F6EF] px-2.5 py-0.5 text-[11px] font-bold text-[#18916C]">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Verified</span>
                          </span>
                        </div>
                        <dl className="grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <dt className="text-[#787085]">Purchase Date</dt>
                            <dd className="font-mono font-semibold text-[#1C172B]">
                              {purchase.purchaseDate}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#787085]">Order ID</dt>
                            <dd className="font-mono font-semibold text-[#1C172B]">
                              {purchase.orderRef}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#787085]">Transaction ID</dt>
                            <dd className="truncate font-mono font-semibold text-[#1C172B]">
                              {purchase.transactionRef}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#787085]">Amount Paid</dt>
                            <dd className="font-mono font-bold tabular-nums text-[#1C172B]">
                              {formatInr(purchase.amountInr)}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                        {accessUrl ? (
                          <a
                            href={accessUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (book) recordDownload(book);
                            }}
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1FAA7F] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#18916C]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Access Your eBook</span>
                          </a>
                        ) : (
                          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                            {loadingUrls ? 'Loading link…' : 'Drive link pending admin setup'}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            navigateCustomer('confirmation', { orderId: purchase.orderId })
                          }
                          className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#5D4B8A] hover:underline"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span>View Receipt</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {accountTab === 'library' && (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {libraryBooks.length === 0 ? (
                <div className="col-span-full rounded-2xl border border-[#E5D4C2] bg-white p-10 text-center">
                  <p className="font-bold text-[#1C172B]">No unlocked editions yet</p>
                  <p className="mt-1 text-sm text-[#554E63]">
                    Verified purchases automatically appear here for lifetime access.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateCustomer('shop')}
                    className="mt-4 rounded-lg bg-[#5D4B8A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
                  >
                    Explore Editions
                  </button>
                </div>
              ) : (
                libraryBooks.map((book) => {
                  const accessUrl = driveUrls[book.id];
                  return (
                    <div
                      key={book.id}
                      className="flex flex-col rounded-2xl border border-[#E5D4C2] bg-white p-4"
                    >
                      <BookCover
                        ebook={book}
                        className="aspect-[4/3] w-full rounded-xl border-2 border-[#5D4B8A]"
                      />
                      <h3 className="mt-3 text-base font-bold text-[#1C172B]">{book.title}</h3>
                      <p className="text-xs text-[#554E63]">
                        {book.author} · {book.format}
                      </p>
                      {accessUrl ? (
                        <a
                          href={accessUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => recordDownload(book)}
                          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1FAA7F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#18916C]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Access Your eBook</span>
                        </a>
                      ) : (
                        <span className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-4 py-2.5 text-xs font-semibold text-[#787085]">
                          {loadingUrls ? 'Checking access…' : 'Drive link pending admin setup'}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {accountTab === 'orders' && (
            <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
              {myOrders.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#554E63]">
                  No orders recorded for this account yet.
                </div>
              ) : (
                <table className="w-full min-w-[740px] text-left text-sm">
                  <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
                    <tr>
                      <th className="px-5 py-3">Order ID</th>
                      <th className="px-4 py-3">eBook(s)</th>
                      <th className="px-4 py-3">Transaction ID</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5D4C2]">
                    {myOrders.map((o) => (
                      <tr key={o.id}>
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold">{o.orderRef}</td>
                        <td className="px-4 py-3.5 text-xs text-[#1C172B]">
                          {o.items.map((i) => i.title).join(', ')}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#554E63]">
                          {o.transactionRef}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#554E63]">{o.createdAt}</td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">
                          {formatInr(o.totalInr)}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold capitalize">
                          <span
                            className={
                              o.paymentStatus === 'verified'
                                ? 'text-[#18916C]'
                                : o.paymentStatus === 'pending_verification'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            }
                          >
                            {o.paymentStatus.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => navigateCustomer('confirmation', { orderId: o.id })}
                            className="text-xs font-semibold text-[#5D4B8A] hover:underline"
                          >
                            {o.paymentStatus === 'verified' ? 'View Receipt' : 'Status'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {accountTab === 'downloads' && (
            <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
              {downloads.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#554E63]">
                  No downloads or Drive opens recorded yet.
                </div>
              ) : (
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
                    <tr>
                      <th className="px-5 py-3">Edition</th>
                      <th className="px-5 py-3">Order</th>
                      <th className="px-5 py-3">Format</th>
                      <th className="px-5 py-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5D4C2]">
                    {downloads.map((dl) => (
                      <tr key={dl.id}>
                        <td className="px-5 py-3.5 font-semibold text-[#1C172B]">{dl.ebookTitle}</td>
                        <td className="px-5 py-3.5 font-mono text-xs">{dl.orderId}</td>
                        <td className="px-5 py-3.5 text-xs text-[#554E63]">{dl.format}</td>
                        <td className="px-5 py-3.5 font-mono text-xs text-[#554E63]">
                          {dl.downloadedAt}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {accountTab === 'profile' && (
            <div className="max-w-xl rounded-2xl border border-[#E5D4C2] bg-white p-6">
              <dl className="space-y-4 text-sm">
                <div className="flex justify-between border-b border-[#E5D4C2] pb-3">
                  <dt className="text-[#554E63]">Name</dt>
                  <dd className="font-semibold text-[#1C172B]">{currentCustomer.name}</dd>
                </div>
                <div className="flex justify-between border-b border-[#E5D4C2] pb-3">
                  <dt className="text-[#554E63]">Email</dt>
                  <dd className="font-semibold text-[#1C172B]">{currentCustomer.email}</dd>
                </div>
                <div className="flex justify-between border-b border-[#E5D4C2] pb-3">
                  <dt className="text-[#554E63]">Location</dt>
                  <dd className="font-semibold text-[#1C172B]">
                    {currentCustomer.city || '—'}, {currentCustomer.state || '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#554E63]">Member Since</dt>
                  <dd className="font-mono text-xs font-semibold text-[#1C172B]">
                    {currentCustomer.joinedAt}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
