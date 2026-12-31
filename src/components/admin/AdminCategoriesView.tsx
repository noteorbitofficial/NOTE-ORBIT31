import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { GENERATED_ASSETS } from '../../data/seedData';
import { Category } from '../../types/noteorbit';
import { compressImageToDataUrl, isSafeHttpOrRelativeUrl } from '../../utils/imageCompress';

function slugifyCategory(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const COVER_VARIANTS: Category['coverVariant'][] = [
  'linen',
  'obsidian',
  'bauhaus',
  'midnight',
  'terracotta',
  'emerald',
  'indigo',
  'ochre',
];

export const AdminCategoriesView: React.FC = () => {
  const {
    categories,
    ebooks,
    upsertCategory,
    deleteCategorySafe,
    pushToast,
  } = useNoteOrbit();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Add / Edit modal state
  const [editing, setEditing] = useState<Category | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  // Delete / Reassign modal state
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [reassignToId, setReassignToId] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories.filter((c) => {
      const catStatus = c.status ?? 'active';
      if (statusFilter !== 'all' && catStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
      );
    });
  }, [categories, searchQuery, statusFilter]);

  const getEbookCount = (categoryId: string) =>
    ebooks.filter((b) => b.categoryId === categoryId).length;

  const openCreate = () => {
    setFormError('');
    setIsNew(true);
    setEditing({
      id: `cat-${Date.now()}`,
      name: '',
      shortName: '',
      slug: '',
      description: '',
      thumbnail: GENERATED_ASSETS.coverSystems,
      displayOrder: categories.length + 1,
      coverVariant: 'linen',
      status: 'active',
      createdAt: new Date().toISOString().slice(0, 10),
    });
  };

  const openEdit = (cat: Category) => {
    setFormError('');
    setIsNew(false);
    setEditing({
      ...cat,
      status: cat.status ?? 'active',
      createdAt: cat.createdAt ?? '—',
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setFormError('');
    setUploadingImg(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 480, 0.78);
      setEditing((prev) => (prev ? { ...prev, thumbnail: dataUrl } : prev));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    setFormError('');

    const trimmedName = editing.name.trim();
    const trimmedShort = editing.shortName.trim() || trimmedName.slice(0, 60);
    if (!trimmedName) {
      setFormError('Category name is required.');
      return;
    }

    const duplicateName = categories.some(
      (c) => c.id !== editing.id && c.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateName) {
      setFormError(`A category named "${trimmedName}" already exists.`);
      return;
    }

    const baseSlug = slugifyCategory(editing.slug || trimmedName) || `category-${Date.now()}`;
    let finalSlug = baseSlug;
    let suffix = 2;
    while (
      categories.some((c) => c.id !== editing.id && c.slug.toLowerCase() === finalSlug.toLowerCase())
    ) {
      finalSlug = `${baseSlug}-${suffix++}`;
    }

    const thumb = editing.thumbnail.trim() || GENERATED_ASSETS.coverSystems;
    if (!isSafeHttpOrRelativeUrl(thumb)) {
      setFormError('Thumbnail must be a valid HTTPS URL, relative path, or uploaded image.');
      return;
    }

    setSaving(true);
    try {
      const nowDate = new Date().toISOString().slice(0, 10);
      await upsertCategory({
        ...editing,
        name: trimmedName.slice(0, 120),
        shortName: trimmedShort.slice(0, 60),
        slug: finalSlug.slice(0, 120),
        description: (editing.description || '').trim().slice(0, 600),
        thumbnail: thumb,
        status: editing.status ?? 'active',
        createdAt: isNew ? nowDate : editing.createdAt && editing.createdAt !== '—' ? editing.createdAt : nowDate,
        updatedAt: nowDate,
      });
      setEditing(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save category to database.');
    } finally {
      setSaving(false);
    }
  };

  const openDelete = (cat: Category) => {
    setDeleteError('');
    setDeleteTarget(cat);
    const replacement = categories.find((c) => c.id !== cat.id);
    setReassignToId(replacement?.id ?? '');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleteError('');
    const linkedCount = getEbookCount(deleteTarget.id);
    if (linkedCount > 0 && !reassignToId) {
      setDeleteError('Create another category first or select a replacement category to reassign eBooks.');
      return;
    }
    setDeleting(true);
    try {
      await deleteCategorySafe(deleteTarget.id, linkedCount > 0 ? reassignToId : undefined);
      setDeleteTarget(null);
      setReassignToId('');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete category.');
    } finally {
      setDeleting(false);
    }
  };

  const toggleStatusQuick = async (cat: Category) => {
    const nextStatus = (cat.status ?? 'active') === 'active' ? 'inactive' : 'active';
    try {
      await upsertCategory({
        ...cat,
        status: nextStatus,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      pushToast('Status update failed', err instanceof Error ? err.message : 'Check permissions', 'error');
    }
  };

  const targetLinkedCount = deleteTarget ? getEbookCount(deleteTarget.id) : 0;
  const replacementOptions = deleteTarget
    ? categories.filter((c) => c.id !== deleteTarget.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1C172B]">Category Management</h1>
          <p className="text-sm text-[#554E63]">
            Create, edit, activate, or safely reorganize categories linked to your NoteOrbit eBooks.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#5D4B8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4E3D7A]"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Category</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#787085]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search categories by name or slug…"
            className="h-10 w-full rounded-lg border border-[#E5D4C2] bg-white pr-3 pl-9 text-sm text-[#1C172B] focus:border-[#5D4B8A] focus:outline-none"
          />
        </div>
        <div className="flex gap-2">
          {(['all', 'active', 'inactive'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize ${
                statusFilter === st
                  ? 'bg-[#5D4B8A] text-white'
                  : 'border border-[#E5D4C2] bg-white text-[#1C172B] hover:border-[#5D4B8A]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
            <tr>
              <th className="px-5 py-3">Category</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3 text-center">eBooks</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D4C2]">
            {filteredCategories.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#787085]">
                  <FolderOpen className="mx-auto mb-2 h-8 w-8 text-[#C6B5A4]" />
                  No categories match your current search or filter.
                </td>
              </tr>
            ) : (
              filteredCategories.map((cat) => {
                const count = getEbookCount(cat.id);
                const active = (cat.status ?? 'active') === 'active';
                return (
                  <tr key={cat.id} className="hover:bg-[#FAF6F0]/60">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={cat.thumbnail || GENERATED_ASSETS.coverSystems}
                          alt={cat.name}
                          className="h-11 w-11 shrink-0 rounded-full border-2 border-[#5D4B8A] object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#1C172B]">{cat.name}</p>
                          <p className="truncate font-mono text-[11px] text-[#787085]">
                            /{cat.slug} · {cat.shortName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-xs px-4 py-3.5 text-xs text-[#554E63]">
                      <p className="line-clamp-2">{cat.description || '—'}</p>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span className="inline-flex min-w-[2rem] items-center justify-center rounded-md bg-[#EDE9F6] px-2 py-0.5 font-mono text-xs font-bold text-[#5D4B8A]">
                        {count}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleStatusQuick(cat)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                          active
                            ? 'bg-[#E2F6EF] text-[#18916C] hover:bg-[#c8ede0]'
                            : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        {active && <CheckCircle2 className="h-3 w-3" />}
                        <span>{active ? 'Active' : 'Inactive'}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#787085]">
                      {cat.createdAt || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(cat)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5D4C2] px-2.5 py-1.5 text-xs font-semibold text-[#5D4B8A] hover:border-[#5D4B8A] hover:bg-[#EDE9F6]/60"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openDelete(cat)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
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

      {/* Add / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#1C172B]/55"
            onClick={() => !saving && setEditing(null)}
          />
          <form
            onSubmit={handleSave}
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5D4C2] pb-3">
              <h2 className="text-lg font-extrabold text-[#1C172B]">
                {isNew ? 'Add New Category' : 'Edit Category'}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-[#787085] hover:bg-[#F5E8D9]"
              >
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
                Category Name *
                <input
                  required
                  value={editing.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setEditing((prev) =>
                      prev
                        ? {
                            ...prev,
                            name: nextName,
                            slug: isNew ? slugifyCategory(nextName) : prev.slug,
                            shortName: isNew ? nextName.slice(0, 40) : prev.shortName,
                          }
                        : prev
                    );
                  }}
                  placeholder="e.g. Prompt Engineering"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B] focus:border-[#5D4B8A] focus:outline-none"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#554E63]">
                  Short Label
                  <input
                    required
                    value={editing.shortName}
                    onChange={(e) => setEditing({ ...editing, shortName: e.target.value })}
                    placeholder="e.g. Prompts"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                  />
                </label>
                <label className="block text-xs font-semibold text-[#554E63]">
                  URL Slug (Auto-unique)
                  <input
                    value={editing.slug}
                    onChange={(e) =>
                      setEditing({ ...editing, slug: slugifyCategory(e.target.value) })
                    }
                    placeholder="prompt-engineering"
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#554E63]">
                Description
                <textarea
                  rows={3}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  placeholder="Brief description displayed on the customer-facing Categories page…"
                  className="mt-1 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] p-3 text-sm font-normal text-[#1C172B]"
                />
              </label>

              {/* Image Upload or URL */}
              <div className="rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-3.5">
                <p className="text-xs font-semibold text-[#554E63]">Category Image / Icon</p>
                <div className="mt-2.5 flex items-center gap-3">
                  <img
                    src={editing.thumbnail || GENERATED_ASSETS.coverSystems}
                    alt="Preview"
                    className="h-14 w-14 shrink-0 rounded-full border-2 border-[#5D4B8A] bg-white object-cover"
                  />
                  <div className="flex-1 space-y-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5D4C2] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]">
                      {uploadingImg ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5D4B8A]" />
                      ) : (
                        <Upload className="h-3.5 w-3.5 text-[#5D4B8A]" />
                      )}
                      <span>{uploadingImg ? 'Compressing…' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      value={editing.thumbnail}
                      onChange={(e) => setEditing({ ...editing, thumbnail: e.target.value })}
                      placeholder="Or paste HTTPS image URL"
                      className="h-8 w-full rounded-lg border border-[#E5D4C2] bg-white px-2.5 font-mono text-[11px] text-[#1C172B]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-[#554E63]">
                  Status
                  <select
                    value={editing.status ?? 'active'}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        status: e.target.value as 'active' | 'inactive',
                      })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs font-semibold text-[#1C172B]"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-[#554E63]">
                  Display Order
                  <input
                    type="number"
                    min={1}
                    value={editing.displayOrder}
                    onChange={(e) =>
                      setEditing({ ...editing, displayOrder: Number(e.target.value) || 1 })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs text-[#1C172B]"
                  />
                </label>
                <label className="block text-xs font-semibold text-[#554E63]">
                  Accent Variant
                  <select
                    value={editing.coverVariant}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        coverVariant: e.target.value as Category['coverVariant'],
                      })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs capitalize text-[#1C172B]"
                  >
                    {COVER_VARIANTS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-[#E5D4C2] pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold text-[#1C172B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploadingImg}
                className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{saving ? 'Saving…' : 'Save Category'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Delete + Reassign Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#1C172B]/55"
            onClick={() => !deleting && setDeleteTarget(null)}
          />
          <div className="relative w-full max-w-md rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-[#1C172B]">Delete Category</h2>
                <p className="mt-1 text-xs text-[#554E63]">
                  Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
                </p>
              </div>
            </div>

            {targetLinkedCount > 0 && (
              <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <p className="font-bold">
                  {targetLinkedCount} {targetLinkedCount === 1 ? 'eBook is' : 'eBooks are'} currently assigned to this category.
                </p>
                <p>Select a category below to safely reassign them before deletion:</p>
                <select
                  value={reassignToId}
                  onChange={(e) => setReassignToId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-semibold text-[#1C172B]"
                >
                  {replacementOptions.length === 0 ? (
                    <option value="">No other categories available</option>
                  ) : (
                    replacementOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {deleteError && (
              <p className="mt-3 text-xs font-semibold text-rose-700">{deleteError}</p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold text-[#1C172B]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting || (targetLinkedCount > 0 && !reassignToId)}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{deleting ? 'Deleting…' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
