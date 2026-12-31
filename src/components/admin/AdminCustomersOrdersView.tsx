import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Loader2,
  Mail,
  Search,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { formatInr } from '../../services/paymentAdapter';
import { CustomerUser, Order, OrderPaymentStatus } from '../../types/noteorbit';

export const AdminCustomersView: React.FC = () => {
  const { customers, ebooks, toggleCustomerStatus, pushToast } = useNoteOrbit();
  const [selected, setSelected] = useState<CustomerUser | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const handleToggleStatus = async (customerId: string) => {
    if (togglingId) return;
    setTogglingId(customerId);
    try {
      await toggleCustomerStatus(customerId);
    } catch (err) {
      pushToast('Status update failed', err instanceof Error ? err.message : 'Try again', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1C172B]">Customer Management</h1>
        <p className="text-sm text-[#554E63]">
          Inspect reader profiles, purchase history, and account status.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
            <tr>
              <th className="px-5 py-3">Customer</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3 text-right">Orders</th>
              <th className="px-4 py-3 text-right">Total Spent</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D4C2]">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-[#FAF6F0]/60">
                <td className="px-5 py-3.5">
                  <p className="font-bold text-[#1C172B]">{c.name}</p>
                  <p className="text-xs text-[#787085]">{c.email}</p>
                </td>
                <td className="px-4 py-3.5 text-xs text-[#554E63]">
                  {c.city}, {c.state}
                </td>
                <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                  {c.ordersCount}
                </td>
                <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                  {formatInr(c.totalSpentInr)}
                </td>
                <td className="px-4 py-3.5">
                  <button
                    type="button"
                    disabled={togglingId === c.id}
                    onClick={() => handleToggleStatus(c.id)}
                    className={`text-xs font-semibold capitalize disabled:opacity-50 ${
                      c.status === 'active' ? 'text-[#1FAA7F]' : 'text-rose-700'
                    }`}
                  >
                    {togglingId === c.id ? 'Saving…' : c.status}
                  </button>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => setSelected(c)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5D4C2] px-3 py-1 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Details</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => setSelected(null)} />
          <div className="relative w-full max-w-md rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#1C172B]">{selected.name}</h2>
                <p className="text-xs text-[#787085]">
                  {selected.email} · {selected.phone}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1 text-[#787085]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 border-t border-[#E5D4C2] pt-4">
              <p className="text-xs font-semibold text-[#554E63]">Purchased Editions</p>
              {selected.purchasedEbookIds.length === 0 ? (
                <p className="mt-2 text-sm text-[#787085]">No verified purchases yet.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-sm text-[#1C172B]">
                  {selected.purchasedEbookIds.map((id) => {
                    const b = ebooks.find((item) => item.id === id);
                    return <li key={id}>• {b?.title ?? id}</li>;
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminOrdersView: React.FC = () => {
  const { orders, reconcileOrderPayment, resendOrderConfirmationEmail, pushToast } = useNoteOrbit();
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [refInput, setRefInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderPaymentStatus>('all');
  const [resendingOrderId, setResendingOrderId] = useState<string | null>(null);
  const [reconcilingStatus, setReconcilingStatus] = useState<OrderPaymentStatus | null>(null);

  const handleReconcileModal = async (orderId: string, status: OrderPaymentStatus) => {
    if (reconcilingStatus) return;
    setReconcilingStatus(status);
    try {
      await reconcileOrderPayment(orderId, status, refInput);
      setSelectedOrder(null);
    } catch (err) {
      pushToast('Reconciliation failed', err instanceof Error ? err.message : 'Try again', 'error');
    } finally {
      setReconcilingStatus(null);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      const itemTitles = o.items.map((i) => i.title.toLowerCase()).join(' ');
      return (
        o.orderRef.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        o.transactionRef.toLowerCase().includes(q) ||
        itemTitles.includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter]);

  const handleResend = async (orderId: string) => {
    setResendingOrderId(orderId);
    try {
      await resendOrderConfirmationEmail(orderId);
    } finally {
      setResendingOrderId(null);
    }
  };

  const renderEmailStatus = (order: Order) => {
    const status = order.emailDeliveryStatus || (order.confirmationEmailSent ? 'sent' : 'not_sent');
    if (status === 'sent') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#E2F6EF] px-2.5 py-0.5 text-[11px] font-bold text-[#18916C]">
          <Mail className="h-3 w-3" />
          <span>Sent</span>
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
          <Mail className="h-3 w-3" />
          <span>Failed</span>
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
          <Mail className="h-3 w-3" />
          <span>Pending</span>
        </span>
      );
    }
    return <span className="text-[11px] text-[#787085]">Not Sent</span>;
  };

  const currentModalOrder = selectedOrder
    ? orders.find((o) => o.id === selectedOrder.id) ?? selectedOrder
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1C172B]">Purchases &amp; Orders</h1>
          <p className="text-sm text-[#554E63]">
            Verify payments, deliver Google Drive links, inspect email status, and resend confirmations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#787085]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order, email, txn, eBook…"
              className="h-9 w-64 rounded-lg border border-[#E5D4C2] bg-white pr-3 pl-9 text-xs text-[#1C172B] focus:border-[#5D4B8A] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderPaymentStatus)}
            className="h-9 rounded-lg border border-[#E5D4C2] bg-white px-3 text-xs font-semibold text-[#1C172B] focus:border-[#5D4B8A] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="verified">Verified</option>
            <option value="pending_verification">Pending Verification</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
            <tr>
              <th className="px-5 py-3">Order &amp; Date</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Purchased eBook(s)</th>
              <th className="px-4 py-3">Transaction ID</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D4C2]">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-10 text-center text-sm text-[#787085]">
                  No orders match your current search or filter.
                </td>
              </tr>
            ) : (
              filteredOrders.map((o) => {
                const resending = resendingOrderId === o.id;
                return (
                  <tr key={o.id} className="hover:bg-[#FAF6F0]/60">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-bold text-[#1C172B]">{o.orderRef}</p>
                      <p className="font-mono text-[11px] text-[#787085]">{o.createdAt}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-semibold text-[#1C172B]">{o.customerName}</p>
                      <p className="text-[11px] text-[#787085]">{o.customerEmail}</p>
                    </td>
                    <td className="max-w-[200px] px-4 py-3.5 text-xs text-[#1C172B]">
                      <p className="truncate" title={o.items.map((i) => i.title).join(', ')}>
                        {o.items.map((i) => i.title).join(', ')}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-[#554E63]">
                      {o.transactionRef}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-bold tabular-nums">
                      {formatInr(o.totalInr)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize">
                      <span
                        className={
                          o.paymentStatus === 'verified'
                            ? 'text-[#1FAA7F]'
                            : o.paymentStatus === 'pending_verification'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }
                      >
                        {o.paymentStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">{renderEmailStatus(o)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {o.paymentStatus === 'verified' && (
                          <button
                            type="button"
                            disabled={resending}
                            onClick={() => handleResend(o.id)}
                            title="Resend confirmation email"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#1FAA7F]/40 bg-[#E2F6EF]/60 px-2.5 py-1 text-[11px] font-semibold text-[#18916C] hover:bg-[#E2F6EF] disabled:opacity-60"
                          >
                            {resending ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Send className="h-3 w-3" />
                            )}
                            <span>Resend</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(o);
                            setRefInput(o.transactionRef);
                          }}
                          className="rounded-lg border border-[#E5D4C2] px-3 py-1 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
                        >
                          Manage
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {currentModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => setSelectedOrder(null)} />
          <div className="relative w-full max-w-lg rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#E5D4C2] pb-3">
              <div>
                <h2 className="font-mono text-lg font-extrabold text-[#1C172B]">
                  {currentModalOrder.orderRef}
                </h2>
                <p className="text-xs text-[#787085]">
                  {currentModalOrder.customerName} · {currentModalOrder.customerEmail} ·{' '}
                  {currentModalOrder.gatewayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-[#787085]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-sm">
              {currentModalOrder.items.map((it) => (
                <div key={it.ebookId} className="flex justify-between">
                  <span className="text-[#1C172B]">{it.title}</span>
                  <span className="font-mono font-semibold">{formatInr(it.priceInr)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-[#E5D4C2] pt-2 font-extrabold">
                <span>Total (INR)</span>
                <span className="font-mono">{formatInr(currentModalOrder.totalInr)}</span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] px-4 py-2.5 text-xs">
              <span className="font-semibold text-[#554E63]">Confirmation Email</span>
              <div className="flex items-center gap-2">
                {renderEmailStatus(currentModalOrder)}
                {currentModalOrder.confirmationEmailSentAt && (
                  <span className="font-mono text-[11px] text-[#787085]">
                    {currentModalOrder.confirmationEmailSentAt}
                  </span>
                )}
              </div>
            </div>

            <label className="mt-4 block text-xs font-semibold text-[#554E63]">
              Reconciled Transaction / UTR Reference
              <input
                value={refInput}
                onChange={(e) => setRefInput(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs text-[#1C172B]"
              />
            </label>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={Boolean(reconcilingStatus)}
                onClick={() => handleReconcileModal(currentModalOrder.id, 'verified')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1FAA7F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#18916C] disabled:opacity-60"
              >
                {reconcilingStatus === 'verified' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>
                  {reconcilingStatus === 'verified' ? 'Verifying…' : 'Verify Payment & Deliver'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(reconcilingStatus)}
                onClick={() => handleReconcileModal(currentModalOrder.id, 'failed')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 disabled:opacity-60"
              >
                {reconcilingStatus === 'failed' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                <span>{reconcilingStatus === 'failed' ? 'Saving…' : 'Mark Failed'}</span>
              </button>
              <button
                type="button"
                disabled={Boolean(reconcilingStatus)}
                onClick={() => handleReconcileModal(currentModalOrder.id, 'refunded')}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2.5 text-xs font-semibold text-[#1C172B] disabled:opacity-60"
              >
                {reconcilingStatus === 'refunded' ? 'Saving…' : 'Refund'}
              </button>
            </div>

            {currentModalOrder.paymentStatus === 'verified' && (
              <button
                type="button"
                disabled={resendingOrderId === currentModalOrder.id}
                onClick={() => handleResend(currentModalOrder.id)}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#5D4B8A]/30 bg-[#EDE9F6]/60 px-4 py-2 text-xs font-semibold text-[#5D4B8A] hover:bg-[#EDE9F6] disabled:opacity-60"
              >
                {resendingOrderId === currentModalOrder.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Resend Confirmation Email</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
