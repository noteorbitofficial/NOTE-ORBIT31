import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { PopupBanner } from '../../types/noteorbit';
import { compressImageToDataUrl, isSafeHttpOrRelativeUrl } from '../../utils/imageCompress';

const PAGE_OPTIONS = [
  { id: 'all', label: 'All Pages' },
  { id: 'home', label: 'Homepage' },
  { id: 'shop', label: 'Shop Catalog' },
  { id: 'categories', label: 'Categories' },
  { id: 'product', label: 'Product Pages' },
];

export const AdminPopupsView: React.FC = () => {
  const { popups, upsertPopup, deletePopup, pushToast } = useNoteOrbit();

  const [editing, setEditing] = useState<PopupBanner | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [previewPopup, setPreviewPopup] = useState<PopupBanner | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PopupBanner | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreate = () => {
    setFormError('');
    setIsNew(true);
    setEditing({
      id: `pop-${Date.now()}`,
      title: '',
      description: '',
      imageUrl: '',
      ctaLabel: 'Explore Editions',
      ctaUrl: '/?page=shop',
      enabled: false,
      startDate: new Date().toISOString().slice(0, 10),
      expiryDate: '',
      frequency: 'once_per_day',
      targetPages: ['home'],
      createdAt: new Date().toISOString().slice(0, 10),
    });
  };

  const openEdit = (p: PopupBanner) => {
    setFormError('');
    setIsNew(false);
    setEditing({ ...p, targetPages: [...(p.targetPages || ['home'])] });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setFormError('');
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 900, 0.78);
      setEditing((prev) => (prev ? { ...prev, imageUrl: dataUrl } : prev));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const toggleTargetPage = (pageId: string) => {
    if (!editing) return;
    if (pageId === 'all') {
      setEditing({ ...editing, targetPages: ['all'] });
      return;
    }
    const base = editing.targetPages.filter((p) => p !== 'all');
    const next = base.includes(pageId) ? base.filter((p) => p !== pageId) : [...base, pageId];
    setEditing({ ...editing, targetPages: next.length ? next : ['home'] });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    setFormError('');

    if (!editing.title.trim()) {
      setFormError('Popup title is required.');
      return;
    }
    if (editing.ctaUrl && !isSafeHttpOrRelativeUrl(editing.ctaUrl)) {
      setFormError('Destination link must be a relative path (e.g. /?page=shop) or HTTPS URL.');
      return;
    }
    if (editing.imageUrl && !isSafeHttpOrRelativeUrl(editing.imageUrl)) {
      setFormError('Banner image must be an uploaded image or valid HTTPS URL.');
      return;
    }
    if (editing.startDate && editing.expiryDate && editing.expiryDate < editing.startDate) {
      setFormError('Expiry date cannot be earlier than the start date.');
      return;
    }

    setSaving(true);
    try {
      const nowDate = new Date().toISOString().slice(0, 10);
      await upsertPopup({
        ...editing,
        title: editing.title.trim(),
        description: editing.description.trim(),
        ctaLabel: editing.ctaLabel.trim() || 'Learn More',
        ctaUrl: editing.ctaUrl.trim() || '/?page=shop',
        createdAt: isNew ? nowDate : editing.createdAt || nowDate,
        updatedAt: nowDate,
      });
      setEditing(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save popup.');
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (p: PopupBanner) => {
    try {
      await upsertPopup({
        ...p,
        enabled: !p.enabled,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      pushToast('Update failed', err instanceof Error ? err.message : 'Try again', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1C172B]">Popup Management</h1>
          <p className="text-sm text-[#554E63]">
            Create promotional storefront popups with banners, schedules, page targeting, frequency limits, and live preview.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#5D4B8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
        >
          <Plus className="h-4 w-4" />
          <span>Create Popup</span>
        </button>
      </div>

      {popups.length === 0 ? (
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-12 text-center">
          <Megaphone className="mx-auto mb-3 h-8 w-8 text-[#C6B5A4]" />
          <p className="font-bold text-[#1C172B]">No promotional popups yet</p>
          <p className="mt-1 text-sm text-[#554E63]">
            Announce launches, coupon codes, or seasonal bundles across selected pages.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {popups.map((p) => (
            <div
              key={p.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-[#E5D4C2] bg-white"
            >
              {p.imageUrl && (
                <img
                  src={p.imageUrl}
                  alt={p.title}
                  className="h-36 w-full border-b border-[#E5D4C2] object-cover"
                />
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-extrabold text-[#1C172B]">{p.title}</h2>
                  <button
                    type="button"
                    onClick={() => toggleEnabled(p)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      p.enabled ? 'bg-[#E2F6EF] text-[#18916C]' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {p.enabled && <CheckCircle2 className="h-3 w-3" />}
                    <span>{p.enabled ? 'Live' : 'Draft'}</span>
                  </button>
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-[#554E63]">{p.description}</p>
                <div className="mt-3 space-y-1 text-[11px] text-[#787085]">
                  <p>
                    Pages: <strong className="text-[#1C172B]">{p.targetPages.join(', ')}</strong> · Frequency:{' '}
                    <strong className="text-[#1C172B]">{p.frequency.replace(/_/g, ' ')}</strong>
                  </p>
                  <p className="font-mono">
                    Schedule: {p.startDate || 'Immediate'} → {p.expiryDate || 'No expiry'}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E5D4C2] pt-3">
                  <button
                    type="button"
                    onClick={() => setPreviewPopup(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5D4C2] px-3 py-1.5 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5D4C2] px-3 py-1.5 text-xs font-semibold text-[#5D4B8A] hover:border-[#5D4B8A]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => !saving && setEditing(null)} />
          <form
            onSubmit={handleSave}
            className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5D4C2] pb-3">
              <h2 className="text-lg font-extrabold text-[#1C172B]">
                {isNew ? 'Create Popup' : 'Edit Popup'}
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

            <div className="mt-4 space-y-4">
              <label className="block text-xs font-semibold text-[#554E63]">
                Popup Title *
                <input
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="Save 15% on Your First Edition"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm text-[#1C172B]"
                />
              </label>

              <label className="block text-xs font-semibold text-[#554E63]">
                Description
                <textarea
                  rows={3}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  placeholder="Use code ORBIT15 at checkout for instant savings on curated eBooks."
                  className="mt-1 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] p-3 text-sm text-[#1C172B]"
                />
              </label>

              {/* Banner Upload */}
              <div className="rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-3.5">
                <p className="text-xs font-semibold text-[#554E63]">Popup Banner Image</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5D4C2] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C172B]">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-[#5D4B8A]" />
                    )}
                    <span>{uploading ? 'Compressing…' : 'Upload Banner'}</span>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                  <input
                    value={editing.imageUrl ?? ''}
                    onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                    placeholder="Or paste HTTPS banner URL"
                    className="h-9 flex-1 rounded-lg border border-[#E5D4C2] bg-white px-3 font-mono text-xs text-[#1C172B] min-w-[200px]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-[#554E63]">
                  CTA Button Label
                  <input
                    value={editing.ctaLabel}
                    onChange={(e) => setEditing({ ...editing, ctaLabel: e.target.value })}
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm text-[#1C172B]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#554E63]">
                  Destination Link
                  <input
                    value={editing.ctaUrl}
                    onChange={(e) => setEditing({ ...editing, ctaUrl: e.target.value })}
                    placeholder="/?page=shop"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs text-[#1C172B]"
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
              </div>

              <label className="block text-xs font-semibold text-[#554E63]">
                Display Frequency
                <select
                  value={editing.frequency}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      frequency: e.target.value as PopupBanner['frequency'],
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs text-[#1C172B]"
                >
                  <option value="once_per_day">Once per day</option>
                  <option value="once_per_session">Once per session</option>
                  <option value="once_ever">Once per visitor</option>
                  <option value="always">Every page load</option>
                </select>
              </label>

              <div>
                <p className="text-xs font-semibold text-[#554E63]">Show on Pages</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PAGE_OPTIONS.map((opt) => {
                    const checked = editing.targetPages.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleTargetPage(opt.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          checked
                            ? 'border-[#5D4B8A] bg-[#5D4B8A] text-white'
                            : 'border-[#E5D4C2] bg-[#FAF6F0] text-[#1C172B]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#1C172B]">
                <input
                  type="checkbox"
                  checked={editing.enabled}
                  onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                />
                Publish popup live immediately
              </label>
            </div>

            <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-[#E5D4C2] pt-4">
              <button
                type="button"
                onClick={() => setPreviewPopup(editing)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold text-[#1C172B]"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Preview</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold text-[#1C172B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{saving ? 'Saving…' : 'Save Popup'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Live Preview Modal */}
      {previewPopup && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/65" onClick={() => setPreviewPopup(null)} />
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#E5D4C2] bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setPreviewPopup(null)}
              className="absolute top-3 right-3 z-10 rounded-full bg-white/90 p-1.5 text-[#1C172B] shadow-sm hover:bg-white"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
            {previewPopup.imageUrl && (
              <img
                src={previewPopup.imageUrl}
                alt={previewPopup.title}
                className="h-48 w-full object-cover"
              />
            )}
            <div className="p-6 text-center">
              <p className="text-[11px] font-bold tracking-wider text-[#18916C] uppercase">
                Live Preview
              </p>
              <h3 className="mt-1 text-xl font-extrabold text-[#1C172B]">{previewPopup.title}</h3>
              <p className="mt-2 text-sm text-[#554E63]">{previewPopup.description}</p>
              <button
                type="button"
                onClick={() => setPreviewPopup(null)}
                className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-[#5D4B8A] px-5 py-3 text-sm font-bold text-white"
              >
                {previewPopup.ctaLabel || 'Explore'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => !deleting && setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-extrabold text-[#1C172B]">Delete Popup?</h2>
            <p className="mt-2 text-xs text-[#554E63]">
              Delete <strong>{deleteTarget.title}</strong> permanently?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  if (deleting) return;
                  setDeleting(true);
                  try {
                    await deletePopup(deleteTarget.id);
                    setDeleteTarget(null);
                  } catch (err) {
                    pushToast('Delete failed', err instanceof Error ? err.message : 'Try again', 'error');
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{deleting ? 'Deleting…' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
