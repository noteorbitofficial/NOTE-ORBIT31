import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Loader2,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { formatInr } from '../../services/paymentAdapter';
import { Coupon } from '../../types/noteorbit';

export const AdminCouponsView: React.FC = () => {
  const { coupons, couponUsages, upsertCoupon, deleteCoupon, pushToast } = useNoteOrbit();

  const [searchQuery, setSearchQuery] = useState('');
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [historyCoupon, setHistoryCoupon] = useState<Coupon | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter((c) => {
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q)
      );
    });
  }, [coupons, searchQuery]);

  const openCreate = () => {
    setFormError('');
    setIsNew(true);
    setEditing({
      id: `cpn-${Date.now()}`,
      code: '',
      description: '',
      discountType: 'percent',
      discountValue: 10,
      discountPercent: 10,
      minOrderInr: 0,
      maxDiscountInr: null,
      startDate: new Date().toISOString().slice(0, 10),
      expiryDate: '',
      usageLimitTotal: null,
      usageLimitPerCustomer: 1,
      usedCount: 0,
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
    });
  };

  const openEdit = (c: Coupon) => {
    setFormError('');
    setIsNew(false);
    setEditing({
      ...c,
      discountType: c.discountType ?? 'percent',
      discountValue: c.discountValue ?? c.discountPercent,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    setFormError('');

    const code = editing.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 2) {
      setFormError('Coupon code must be at least 2 alphanumeric characters.');
      return;
    }
    if (coupons.some((c) => c.id !== editing.id && c.code.toUpperCase() === code)) {
      setFormError(`Coupon code "${code}" already exists.`);
      return;
    }

    const type = editing.discountType ?? 'percent';
    const val = Number(editing.discountValue ?? editing.discountPercent);
    if (!Number.isFinite(val) || val <= 0) {
      setFormError('Enter a positive discount value.');
      return;
    }
    if (type === 'percent' && val > 90) {
      setFormError('Percentage discount cannot exceed 90%.');
      return;
    }
    if (editing.startDate && editing.expiryDate && editing.expiryDate < editing.startDate) {
      setFormError('Expiry date cannot be earlier than the start date.');
      return;
    }

    setSaving(true);
    try {
      const nowDate = new Date().toISOString().slice(0, 10);
      await upsertCoupon({
        ...editing,
        code,
        discountType: type,
        discountValue: val,
        discountPercent: type === 'percent' ? val : 0,
        minOrderInr: Math.max(0, Number(editing.minOrderInr) || 0),
        maxDiscountInr:
          editing.maxDiscountInr !== null && editing.maxDiscountInr !== undefined && Number(editing.maxDiscountInr) > 0
            ? Number(editing.maxDiscountInr)
            : null,
        usageLimitTotal:
          editing.usageLimitTotal !== null && editing.usageLimitTotal !== undefined && Number(editing.usageLimitTotal) > 0
            ? Number(editing.usageLimitTotal)
            : null,
        usageLimitPerCustomer:
          editing.usageLimitPerCustomer !== null &&
          editing.usageLimitPerCustomer !== undefined &&
          Number(editing.usageLimitPerCustomer) > 0
            ? Number(editing.usageLimitPerCustomer)
            : null,
        usedCount: editing.usedCount ?? 0,
        createdAt: isNew ? nowDate : editing.createdAt || nowDate,
        updatedAt: nowDate,
      });
      setEditing(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save coupon.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Coupon) => {
    try {
      await upsertCoupon({
        ...c,
        active: !c.active,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      pushToast('Update failed', err instanceof Error ? err.message : 'Try again', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteCoupon(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const selectedUsages = historyCoupon
    ? couponUsages.filter(
        (u) => u.couponId === historyCoupon.id || u.couponCode.toUpperCase() === historyCoupon.code.toUpperCase()
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1C172B]">Discount Coupons</h1>
          <p className="text-sm text-[#554E63]">
            Manage percentage and fixed INR promo codes validated directly on the backend at checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#5D4B8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
        >
          <Plus className="h-4 w-4" />
          <span>Create Coupon</span>
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#787085]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search coupon codes…"
          className="h-10 w-full rounded-lg border border-[#E5D4C2] bg-white pr-3 pl-9 text-sm text-[#1C172B]"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
            <tr>
              <th className="px-5 py-3">Code</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3">Min / Max Cap</th>
              <th className="px-4 py-3">Validity</th>
              <th className="px-4 py-3 text-center">Used</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D4C2]">
            {filteredCoupons.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-sm text-[#787085]">
                  <Tag className="mx-auto mb-2 h-7 w-7 text-[#C6B5A4]" />
                  No coupons found. Create your first promotional code above.
                </td>
              </tr>
            ) : (
              filteredCoupons.map((c) => {
                const type = c.discountType ?? 'percent';
                const val = c.discountValue ?? c.discountPercent;
                const usageCount =
                  c.usedCount ??
                  couponUsages.filter((u) => u.couponCode.toUpperCase() === c.code.toUpperCase()).length;
                return (
                  <tr key={c.id} className="hover:bg-[#FAF6F0]/60">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-extrabold text-[#5D4B8A]">{c.code}</p>
                      <p className="text-[11px] text-[#787085]">{c.description || 'Storewide promo'}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#1C172B]">
                      {type === 'fixed' ? `${formatInr(val)} OFF` : `${val}% OFF`}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#554E63]">
                      Min {formatInr(c.minOrderInr)}
                      {c.maxDiscountInr ? ` · Cap ${formatInr(c.maxDiscountInr)}` : ''}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-[#554E63]">
                      {c.startDate || 'Any'} → {c.expiryDate || 'No expiry'}
                    </td>
                    <td className="px-4 py-3.5 text-center font-mono text-xs font-bold">
                      {usageCount}
                      {c.usageLimitTotal ? ` / ${c.usageLimitTotal}` : ''}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleActive(c)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          c.active ? 'bg-[#E2F6EF] text-[#18916C]' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {c.active && <CheckCircle2 className="h-3 w-3" />}
                        <span>{c.active ? 'Active' : 'Disabled'}</span>
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setHistoryCoupon(c)}
                          title="Usage history"
                          className="rounded-lg p-1.5 text-[#554E63] hover:bg-[#FAF6F0]"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="rounded-lg p-1.5 text-[#5D4B8A] hover:bg-[#EDE9F6]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {/* Create / Edit Coupon Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => !saving && setEditing(null)} />
          <form
            onSubmit={handleSave}
            className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5D4C2] pb-3">
              <h2 className="text-lg font-extrabold text-[#1C172B]">
                {isNew ? 'Create Discount Coupon' : `Edit Coupon (${editing.code})`}
              </h2>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-[#787085]">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                {formError}
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#554E63]">
                Coupon Code *
                <input
                  required
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                  placeholder="ORBIT20"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm uppercase text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Discount Type
                <select
                  value={editing.discountType ?? 'percent'}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      discountType: e.target.value as 'percent' | 'fixed',
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm text-[#1C172B]"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (INR ₹)</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                {editing.discountType === 'fixed' ? 'Discount Amount (INR ₹)' : 'Discount Percentage (%)'}
                <input
                  required
                  type="number"
                  min={1}
                  max={editing.discountType === 'fixed' ? 50000 : 90}
                  value={editing.discountValue ?? editing.discountPercent}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setEditing({
                      ...editing,
                      discountValue: n,
                      discountPercent: editing.discountType === 'fixed' ? 0 : n,
                    });
                  }}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Minimum Order (INR ₹)
                <input
                  type="number"
                  min={0}
                  value={editing.minOrderInr}
                  onChange={(e) => setEditing({ ...editing, minOrderInr: Number(e.target.value) })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Max Discount Cap (INR ₹ — optional)
                <input
                  type="number"
                  min={0}
                  value={editing.maxDiscountInr ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      maxDiscountInr: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="No cap"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Description (optional)
                <input
                  value={editing.description ?? ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  placeholder="Festival reader offer"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Start Date
                <input
                  type="date"
                  value={editing.startDate ?? ''}
                  onChange={(e) => setEditing({ ...editing, startDate: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Expiry Date (optional)
                <input
                  type="date"
                  value={editing.expiryDate ?? ''}
                  onChange={(e) => setEditing({ ...editing, expiryDate: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Total Usage Limit (optional)
                <input
                  type="number"
                  min={1}
                  value={editing.usageLimitTotal ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      usageLimitTotal: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="Unlimited"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Per-Customer Limit (optional)
                <input
                  type="number"
                  min={1}
                  value={editing.usageLimitPerCustomer ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      usageLimitPerCustomer: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="Unlimited"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs text-[#1C172B]"
                />
              </label>
            </div>

            <label className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#1C172B]">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
              />
              Enable coupon immediately on checkout
            </label>

            <div className="mt-6 flex justify-end gap-2 border-t border-[#E5D4C2] pt-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold text-[#1C172B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{saving ? 'Saving…' : 'Save Coupon'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Coupon Usage History Modal */}
      {historyCoupon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => setHistoryCoupon(null)} />
          <div className="relative max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5D4C2] pb-3">
              <div>
                <h2 className="font-mono text-lg font-extrabold text-[#5D4B8A]">
                  {historyCoupon.code}
                </h2>
                <p className="text-xs text-[#787085]">
                  {selectedUsages.length} recorded redemptions
                </p>
              </div>
              <button type="button" onClick={() => setHistoryCoupon(null)} className="p-1 text-[#787085]">
                <X className="h-5 w-5" />
              </button>
            </div>
            {selectedUsages.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#787085]">
                No verified orders have redeemed this coupon yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#E5D4C2] text-xs">
                {selectedUsages.map((u) => (
                  <div key={u.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="font-semibold text-[#1C172B]">{u.customerEmail}</p>
                      <p className="font-mono text-[#787085]">
                        {u.orderRef} · {u.usedAt}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-[#18916C]">
                      -{formatInr(u.discountInr)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-extrabold text-[#1C172B]">Delete Coupon?</h2>
            <p className="mt-2 text-xs text-[#554E63]">
              Delete promo code <strong className="font-mono">{deleteTarget.code}</strong> permanently?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
