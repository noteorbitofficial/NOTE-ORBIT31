import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Upload, XCircle } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { formatInr } from '../../services/paymentAdapter';
import { QrCodeGraphic } from '../shared/QrCodeGraphic';

export const AdminQrPaymentsView: React.FC = () => {
  const { qrSettings, updateQrSettings, orders, reconcileOrderPayment } = useNoteOrbit();
  const [draft, setDraft] = useState(qrSettings);

  const qrOrders = orders.filter((o) => o.paymentMethodType === 'upi_qr');

  const handleQrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setDraft((prev) => ({ ...prev, customQrImageUrl: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1C172B]">QR Code Payment System</h1>
        <p className="text-sm text-[#554E63]">
          Configure merchant UPI QR settings and reconcile pending customer UTR submissions.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <p>
          <strong>Verification Rule:</strong> A QR scan or customer clicking &ldquo;I have paid&rdquo; never auto-confirms an order. Verify incoming funds against your merchant bank statement or UPI webhook before clicking Reconcile &amp; Unlock PDF.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateQrSettings(draft);
          }}
          className="space-y-4 rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-[#E5D4C2] pb-3">
            <h2 className="text-base font-extrabold text-[#1C172B]">UPI QR Configuration</h2>
            <label className="flex items-center gap-2 text-xs font-bold text-[#1C172B]">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              />
              Enable at Checkout
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[#554E63]">
              Merchant UPI ID
              <input
                required
                value={draft.merchantUpiId}
                onChange={(e) => setDraft({ ...draft, merchantUpiId: e.target.value })}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
              />
            </label>
            <label className="text-xs font-semibold text-[#554E63]">
              Merchant Display Name
              <input
                required
                value={draft.merchantDisplayName}
                onChange={(e) => setDraft({ ...draft, merchantDisplayName: e.target.value })}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#554E63]">
            Checkout Display Instructions
            <textarea
              rows={3}
              value={draft.instructions}
              onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] p-3 text-sm font-normal text-[#1C172B]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3.5 py-2 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]">
              <Upload className="h-3.5 w-3.5 text-[#5D4B8A]" />
              <span>Upload Custom QR Image</span>
              <input type="file" accept="image/*" onChange={handleQrUpload} className="hidden" />
            </label>
            {draft.customQrImageUrl && (
              <button
                type="button"
                onClick={() => setDraft({ ...draft, customQrImageUrl: '' })}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Remove Custom Image
              </button>
            )}
            <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-[#1C172B]">
              <input
                type="checkbox"
                checked={draft.requireUtrInput}
                onChange={(e) => setDraft({ ...draft, requireUtrInput: e.target.checked })}
              />
              Require 12-digit UTR input
            </label>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-[#5D4B8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
          >
            Save QR Settings
          </button>
        </form>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5D4C2] bg-white p-6 text-center lg:col-span-5">
          <p className="text-xs font-bold tracking-wider text-[#5D4B8A] uppercase">
            Live Checkout Preview
          </p>
          <div className="mt-4">
            {draft.customQrImageUrl ? (
              <img
                src={draft.customQrImageUrl}
                alt="Custom UPI QR Preview"
                className="h-48 w-48 rounded-xl border border-[#E5D4C2] object-contain p-2"
              />
            ) : (
              <QrCodeGraphic seed={draft.merchantUpiId} size={172} />
            )}
          </div>
          <p className="mt-3 text-sm font-bold text-[#1C172B]">{draft.merchantDisplayName}</p>
          <p className="font-mono text-xs text-[#554E63]">{draft.merchantUpiId}</p>
        </div>
      </div>

      {/* Pending QR Orders Queue */}
      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <div className="border-b border-[#E5D4C2] px-6 py-4">
          <h2 className="text-base font-extrabold text-[#1C172B]">
            QR Payment Orders Queue ({qrOrders.length})
          </h2>
        </div>
        {qrOrders.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#787085]">No UPI QR orders yet.</p>
        ) : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
              <tr>
                <th className="px-5 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">UTR Reference</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Reconcile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5D4C2]">
              {qrOrders.map((o) => (
                <tr key={o.id}>
                  <td className="px-5 py-3.5 font-mono text-xs font-bold">{o.orderRef}</td>
                  <td className="px-4 py-3.5 text-xs">{o.customerName}</td>
                  <td className="px-4 py-3.5 font-mono text-xs text-[#554E63]">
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
                  <td className="px-5 py-3.5 text-right">
                    {o.paymentStatus === 'pending_verification' && (
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => reconcileOrderPayment(o.id, 'verified', o.transactionRef)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1FAA7F] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#18916C]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Verify &amp; Deliver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => reconcileOrderPayment(o.id, 'failed', o.transactionRef)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
