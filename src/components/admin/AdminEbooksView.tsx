import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { authFetch } from '../../lib/firebase';
import { firestoreRepository } from '../../services/firestoreRepository';
import { formatInr } from '../../services/paymentAdapter';
import { Ebook } from '../../types/noteorbit';
import { compressImageToDataUrl } from '../../utils/imageCompress';
import { BookCover } from '../shared/BookCover';

function isValidDriveUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return h === 'drive.google.com' || h === 'docs.google.com';
  } catch {
    return false;
  }
}

const BLANK_EBOOK: Ebook = {
  id: '',
  title: '',
  subtitle: '',
  author: '',
  slug: '',
  categoryId: 'cat-ai',
  priceInr: 999,
  discountPriceInr: null,
  coverVariant: 'linen',
  pdfFileName: 'google-drive-edition',
  pdfSizeMb: 0,
  hasDeliveryLink: false,
  pageCount: 0,
  editionYear: 2026,
  format: 'Google Drive Digital PDF',
  language: 'English',
  description: '',
  tableOfContents: [{ number: '01', title: 'Introduction', pages: '1 – 24' }],
  previewExcerpt: ['Sample excerpt available for catalog preview.'],
  reviews: [],
  rating: 4.8,
  reviewCount: 0,
  salesCount: 0,
  isFeatured: false,
  isBestSeller: false,
  isRecommended: false,
  status: 'draft',
  createdAt: new Date().toISOString().slice(0, 10),
};

export const AdminEbooksView: React.FC = () => {
  const {
    ebooks,
    categories,
    isAdminAuthenticated,
    upsertEbook,
    deleteEbook,
    toggleEbookStatus,
    pushToast,
  } = useNoteOrbit();

  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft'>('all');
  const [editing, setEditing] = useState<Ebook | null>(null);
  const [driveUrlDraft, setDriveUrlDraft] = useState('');
  const [loadingDriveLink, setLoadingDriveLink] = useState(false);
  const [savingBook, setSavingBook] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ebook | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [driveError, setDriveError] = useState('');

  const visible = ebooks.filter((b) =>
    filterStatus === 'all' ? true : b.status === filterStatus
  );

  const openCreate = () => {
    setDriveError('');
    setDriveUrlDraft('');
    setEditing({
      ...BLANK_EBOOK,
      id: `eb-${Date.now()}`,
      categoryId: categories[0]?.id ?? 'cat-ai',
      createdAt: new Date().toISOString().slice(0, 10),
    });
  };

  const openEdit = async (book: Ebook) => {
    setDriveError('');
    setDriveUrlDraft('');
    setEditing(book);
    if (!isAdminAuthenticated) return;
    setLoadingDriveLink(true);
    try {
      const firestoreUrl = await firestoreRepository.getDeliveryLink(book.id).catch(() => null);
      if (firestoreUrl) {
        setDriveUrlDraft(firestoreUrl);
      } else {
        const resp = await authFetch(`/api/admin/ebooks/${encodeURIComponent(book.id)}/delivery-link`);
        if (resp.ok) {
          const data = (await resp.json()) as { googleDriveUrl?: string | null };
          if (data.googleDriveUrl) setDriveUrlDraft(data.googleDriveUrl);
        }
      }
    } finally {
      setLoadingDriveLink(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploadingCover(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.8);
      setEditing((prev) => (prev ? { ...prev, coverImage: dataUrl } : prev));
    } catch (err) {
      pushToast('Cover upload failed', err instanceof Error ? err.message : 'Try another image', 'error');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleToggleStatus = async (bookId: string) => {
    if (togglingId) return;
    setTogglingId(bookId);
    try {
      await toggleEbookStatus(bookId);
    } catch (err) {
      pushToast('Status update failed', err instanceof Error ? err.message : 'Try again', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteEbook(deleteTarget.id);
      await firestoreRepository.deleteDeliveryLink(deleteTarget.id).catch(() => {});
      await authFetch(`/api/admin/ebooks/${encodeURIComponent(deleteTarget.id)}/delivery-link`, {
        method: 'DELETE',
      }).catch(() => {});
      setDeleteTarget(null);
    } catch (err) {
      pushToast('Delete failed', err instanceof Error ? err.message : 'Try again', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleRemoveDriveUrl = async () => {
    if (!editing) return;
    setDriveError('');
    setDriveUrlDraft('');
    if (!isAdminAuthenticated) return;
    try {
      await firestoreRepository.deleteDeliveryLink(editing.id).catch(() => {});
      await authFetch(`/api/admin/ebooks/${encodeURIComponent(editing.id)}/delivery-link`, {
        method: 'DELETE',
      }).catch(() => {});
      setEditing((prev) => (prev ? { ...prev, hasDeliveryLink: false } : prev));
      pushToast('Google Drive link removed', editing.title || undefined, 'info');
    } catch {
      pushToast('Could not remove link', 'Check your connection and retry', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || savingBook || uploadingCover) return;
    setDriveError('');

    if (!Number.isInteger(editing.pageCount) || editing.pageCount <= 0) {
      setDriveError('Enter a valid positive whole number for PDF Page Count (e.g. 75).');
      return;
    }

    const trimmedDriveUrl = driveUrlDraft.trim();
    if (trimmedDriveUrl && !isValidDriveUrl(trimmedDriveUrl)) {
      setDriveError(
        'Enter a valid HTTPS Google Drive URL (must start with https://drive.google.com/ or https://docs.google.com/).'
      );
      return;
    }

    setSavingBook(true);
    try {
      let hasLink = Boolean(trimmedDriveUrl);
      if (isAdminAuthenticated) {
        if (trimmedDriveUrl) {
          // Validate & store securely in server encrypted vault
          const resp = await authFetch(
            `/api/admin/ebooks/${encodeURIComponent(editing.id)}/delivery-link`,
            {
              method: 'PUT',
              body: JSON.stringify({ googleDriveUrl: trimmedDriveUrl }),
            }
          );
          if (!resp.ok) {
            const err = (await resp.json().catch(() => ({}))) as { error?: string };
            throw new Error(err.error || 'Failed to save Google Drive URL on server.');
          }
          // Permanently persist in admin-only Firestore collection (never public!)
          await firestoreRepository.saveDeliveryLink(editing.id, trimmedDriveUrl);
          hasLink = true;
        } else {
          await firestoreRepository.deleteDeliveryLink(editing.id).catch(() => {});
          await authFetch(`/api/admin/ebooks/${encodeURIComponent(editing.id)}/delivery-link`, {
            method: 'DELETE',
          }).catch(() => {});
          hasLink = false;
        }
      }

      await upsertEbook({
        ...editing,
        hasDeliveryLink: hasLink,
        slug:
          editing.slug ||
          editing.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      });
      setEditing(null);
      setDriveUrlDraft('');
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Unable to save Google Drive URL.');
    } finally {
      setSavingBook(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1C172B]">eBook Management</h1>
          <p className="text-sm text-[#554E63]">
            Add, edit, price in INR, attach private Google Drive delivery URLs, and publish or draft editions.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
        >
          <Plus className="h-4 w-4" />
          <span>Add eBook</span>
        </button>
      </div>

      {/* Status Filter */}
      <div className="flex gap-2">
        {(['all', 'published', 'draft'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilterStatus(st)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize ${
              filterStatus === st
                ? 'bg-[#5D4B8A] text-white'
                : 'border border-[#E5D4C2] bg-white text-[#1C172B]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
            <tr>
              <th className="px-5 py-3">Edition</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3">Delivery Link</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D4C2]">
            {visible.map((book) => {
              const cat = categories.find((c) => c.id === book.categoryId);
              return (
                <tr key={book.id} className="hover:bg-[#FAF6F0]/60">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <BookCover
                        ebook={book}
                        compact
                        className="h-12 w-10 shrink-0 rounded-md border border-[#5D4B8A]"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#1C172B]">{book.title}</p>
                        <p className="text-xs text-[#787085]">{book.author}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#554E63]">{cat?.shortName ?? '—'}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    <p className="font-bold text-[#1C172B]">
                      {formatInr(book.discountPriceInr ?? book.priceInr)}
                    </p>
                    {book.discountPriceInr !== null && (
                      <p className="text-[#787085] line-through">{formatInr(book.priceInr)}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {book.hasDeliveryLink ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#18916C]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Google Drive Set</span>
                      </span>
                    ) : (
                      <span className="text-amber-700">Missing URL</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={togglingId === book.id}
                      onClick={() => handleToggleStatus(book.id)}
                      className={`text-xs font-semibold capitalize underline-offset-4 hover:underline disabled:opacity-50 ${
                        book.status === 'published' ? 'text-[#1FAA7F]' : 'text-amber-700'
                      }`}
                    >
                      {togglingId === book.id
                        ? 'Updating…'
                        : book.status === 'published'
                        ? 'Published'
                        : 'Draft'}
                    </button>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(book)}
                        className="rounded-lg p-1.5 text-[#5D4B8A] hover:bg-[#EDE9F6]"
                        aria-label={`Edit ${book.title}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(book)}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                        aria-label={`Delete ${book.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => setEditing(null)} />
          <form
            onSubmit={handleSave}
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5D4C2] pb-3">
              <h2 className="text-lg font-extrabold text-[#1C172B]">
                {ebooks.some((b) => b.id === editing.id) ? 'Edit eBook' : 'Add New eBook'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-[#787085] hover:bg-[#F5E8D9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#554E63] sm:col-span-2">
                Title
                <input
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Author
                <input
                  required
                  value={editing.author}
                  onChange={(e) => setEditing({ ...editing, author: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Category
                <select
                  value={editing.categoryId}
                  onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{(c.status ?? 'active') === 'inactive' ? ' (Inactive)' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Price (INR ₹)
                <input
                  required
                  type="number"
                  min={0}
                  value={editing.priceInr}
                  onChange={(e) => setEditing({ ...editing, priceInr: Number(e.target.value) })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Discount Price (INR ₹ — optional)
                <input
                  type="number"
                  min={0}
                  value={editing.discountPriceInr ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      discountPriceInr: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63] sm:col-span-2">
                PDF Page Count
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  placeholder="e.g. 75"
                  value={editing.pageCount > 0 ? editing.pageCount : ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      setEditing({ ...editing, pageCount: 0 });
                      return;
                    }
                    const parsed = Math.floor(Number(raw));
                    setEditing({
                      ...editing,
                      pageCount: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
                    });
                  }}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63] sm:col-span-2">
                Subtitle
                <input
                  value={editing.subtitle}
                  onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63] sm:col-span-2">
                Description
                <textarea
                  rows={3}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] p-3 text-sm font-normal text-[#1C172B]"
                />
              </label>

              {/* Cover Upload */}
              <div className="rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-3 sm:col-span-2">
                <p className="text-xs font-semibold text-[#554E63]">Cover Image (Compressed for Database Storage)</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {editing.coverImage && (
                    <img
                      src={editing.coverImage}
                      alt="Cover preview"
                      className="h-14 w-11 rounded border border-[#E5D4C2] object-cover"
                    />
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5D4C2] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]">
                    {uploadingCover ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5D4B8A]" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-[#5D4B8A]" />
                    )}
                    <span>{uploadingCover ? 'Compressing…' : 'Upload Cover'}</span>
                    <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
                  </label>
                  {editing.coverImage && (
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, coverImage: undefined })}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove Cover
                    </button>
                  )}
                </div>
              </div>

              {/* Google Drive URL Input (Private — never exposed before verified purchase!) */}
              <div className="space-y-2 rounded-xl border border-[#9CDAC3] bg-[#E2F6EF]/40 p-4 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1C172B]">
                    <Link2 className="h-3.5 w-3.5 text-[#18916C]" />
                    <span>Google Drive eBook Delivery URL (Private)</span>
                  </span>
                  {loadingDriveLink && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#554E63]">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Loading saved URL…
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#554E63]">
                  Stored privately in the admin-only database &amp; encrypted server vault. Delivered only after verified payment.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={driveUrlDraft}
                    onChange={(e) => {
                      setDriveUrlDraft(e.target.value);
                      setDriveError('');
                    }}
                    placeholder="https://drive.google.com/file/d/.../view"
                    className="h-10 flex-1 min-w-[220px] rounded-lg border border-[#E5D4C2] bg-white px-3 font-mono text-xs text-[#1C172B] focus:border-[#1FAA7F] focus:outline-none"
                  />
                  {driveUrlDraft && isValidDriveUrl(driveUrlDraft) && (
                    <a
                      href={driveUrlDraft}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5D4C2] bg-white px-3 text-xs font-semibold text-[#5D4B8A] hover:border-[#5D4B8A]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Test</span>
                    </a>
                  )}
                  {driveUrlDraft && (
                    <button
                      type="button"
                      onClick={handleRemoveDriveUrl}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete URL</span>
                    </button>
                  )}
                </div>
                {driveError && (
                  <p className="text-xs font-semibold text-rose-700">{driveError}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#1C172B] sm:col-span-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.isFeatured}
                    onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })}
                  />
                  Featured
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.isBestSeller}
                    onChange={(e) => setEditing({ ...editing, isBestSeller: e.target.checked })}
                  />
                  Best-Selling
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.isRecommended}
                    onChange={(e) => setEditing({ ...editing, isRecommended: e.target.checked })}
                  />
                  Recommended
                </label>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value as Ebook['status'] })
                  }
                  className="ml-auto rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 py-1.5 text-xs"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>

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
                disabled={savingBook || uploadingCover}
                className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
              >
                {savingBook && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{savingBook ? 'Saving…' : 'Save eBook'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => !deleting && setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-extrabold text-[#1C172B]">Delete eBook?</h2>
            <p className="mt-2 text-xs text-[#554E63]">
              Permanently delete <strong>{deleteTarget.title}</strong> and remove its private Google Drive delivery URL? Existing customer orders are preserved.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold text-[#1C172B] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{deleting ? 'Deleting…' : 'Delete Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
