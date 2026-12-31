import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  CloudUpload,
  FolderOpen,
  Loader2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { compressImageToDataUrl, isSafeHttpOrRelativeUrl } from '../../utils/imageCompress';

export const AdminWebsiteView: React.FC = () => {
  const {
    websiteSettings,
    updateWebsiteSettings,
    categories,
    setAdminSection,
    refreshFromDatabase,
    seedCloudDatabase,
    cloudSynced,
    pushToast,
  } = useNoteOrbit();

  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [draft, setDraft] = useState(websiteSettings);
  const [dirty, setDirty] = useState(false);

  // Sync incoming Firestore updates when admin doesn't have unsaved edits
  useEffect(() => {
    if (!dirty) {
      setDraft(websiteSettings);
    }
  }, [dirty, websiteSettings]);

  const handleCloudSync = async () => {
    setSyncing(true);
    try {
      await seedCloudDatabase();
    } finally {
      setSyncing(false);
    }
  };

  const handleRefreshFromDb = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refreshFromDatabase();
      setDirty(false);
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 320, 0.85);
      setDraft((prev) => ({ ...prev, logoUrl: dataUrl }));
      setDirty(true);
    } catch (err) {
      pushToast('Logo upload failed', err instanceof Error ? err.message : 'Try another image', 'error');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.brandName.trim()) {
      pushToast('Brand name is required', undefined, 'error');
      return;
    }
    if (draft.logoUrl && !isSafeHttpOrRelativeUrl(draft.logoUrl)) {
      pushToast('Invalid logo URL', 'Use an HTTPS URL or uploaded image', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateWebsiteSettings(draft);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const activeCategoryCount = categories.filter((c) => (c.status ?? 'active') === 'active').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1C172B]">Website Management</h1>
          <p className="text-sm text-[#554E63]">
            Customize branding, logo, hero banners, SEO metadata, contact details, and policies with live storefront sync.
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={handleRefreshFromDb}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D4C2] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing…' : 'Refresh from Database'}</span>
        </button>
      </div>

      {/* Cloud Firestore Sync Panel */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#9CDAC3] bg-[#E2F6EF]/55 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#18916C] shadow-xs">
            <Cloud className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-[#1C172B]">
              Cloud Database Sync · {cloudSynced ? 'Connected & Real-Time Synced' : 'Ready to Initialize'}
            </h2>
            <p className="mt-0.5 text-xs text-[#554E63]">
              Changes save directly to Firebase Firestore and sync to the live storefront in real time. Initialization runs only once on an empty database and never restores deleted records or overwrites edits.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleCloudSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1FAA7F] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#18916C] disabled:opacity-60"
        >
          {syncing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Checking Cloud…</span>
            </>
          ) : (
            <>
              <CloudUpload className="h-4 w-4" />
              <span>Initialize Empty Cloud Catalog</span>
            </>
          )}
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-[#E5D4C2] bg-white p-6">
            <h2 className="text-base font-extrabold text-[#1C172B]">Branding &amp; SEO</h2>
            <label className="block text-xs font-semibold text-[#554E63]">
              Brand Name
              <input
                required
                value={draft.brandName}
                onChange={(e) => {
                  setDraft({ ...draft, brandName: e.target.value });
                  setDirty(true);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
              />
            </label>

            <div className="rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-3">
              <p className="text-xs font-semibold text-[#554E63]">Brand Logo (Optional)</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {draft.logoUrl && (
                  <img
                    src={draft.logoUrl}
                    alt="Brand logo preview"
                    className="h-9 w-auto max-w-[120px] rounded border border-[#E5D4C2] bg-white object-contain p-1"
                  />
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5D4C2] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C172B]">
                  {uploadingLogo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-[#5D4B8A]" />
                  )}
                  <span>{uploadingLogo ? 'Uploading…' : 'Upload Logo'}</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
                {draft.logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft({ ...draft, logoUrl: '' });
                      setDirty(true);
                    }}
                    className="text-xs font-semibold text-rose-700 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <label className="block text-xs font-semibold text-[#554E63]">
              Homepage Hero Headline (Slide 1)
              <input
                value={draft.heroSlides[0]?.headline ?? ''}
                onChange={(e) => {
                  const slides = [...draft.heroSlides];
                  slides[0] = { ...slides[0], headline: e.target.value };
                  setDraft({ ...draft, heroSlides: slides });
                  setDirty(true);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-[#554E63]">
              SEO Title
              <input
                value={draft.seoTitle}
                onChange={(e) => {
                  setDraft({ ...draft, seoTitle: e.target.value });
                  setDirty(true);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-[#554E63]">
              SEO Meta Description
              <textarea
                rows={2}
                value={draft.seoDescription}
                onChange={(e) => {
                  setDraft({ ...draft, seoDescription: e.target.value });
                  setDirty(true);
                }}
                className="mt-1 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] p-3 text-sm font-normal"
              />
            </label>
          </div>

          <div className="space-y-4 rounded-2xl border border-[#E5D4C2] bg-white p-6">
            <h2 className="text-base font-extrabold text-[#1C172B]">Contact &amp; Policies</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#554E63]">
                Support Email
                <input
                  value={draft.supportEmail}
                  onChange={(e) => {
                    setDraft({ ...draft, supportEmail: e.target.value });
                    setDirty(true);
                  }}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Support Phone
                <input
                  value={draft.supportPhone}
                  onChange={(e) => {
                    setDraft({ ...draft, supportPhone: e.target.value });
                    setDirty(true);
                  }}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
                />
              </label>
            </div>
            <label className="block text-xs font-semibold text-[#554E63]">
              Delivery Policy
              <textarea
                rows={2}
                value={draft.deliveryPolicy}
                onChange={(e) => {
                  setDraft({ ...draft, deliveryPolicy: e.target.value });
                  setDirty(true);
                }}
                className="mt-1 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] p-3 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-[#554E63]">
              Refund Policy
              <textarea
                rows={2}
                value={draft.refundPolicy}
                onChange={(e) => {
                  setDraft({ ...draft, refundPolicy: e.target.value });
                  setDirty(true);
                }}
                className="mt-1 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] p-3 text-sm font-normal"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving || uploadingLogo}
            className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{saving ? 'Saving to Database…' : 'Save Website Settings'}</span>
          </button>
          {dirty && (
            <span className="text-xs font-semibold text-amber-700">Unsaved changes</span>
          )}
        </div>
      </form>

      {/* Shortcut to Dedicated Category Management */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5D4C2] bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9F6] text-[#5D4B8A]">
            <FolderOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#1C172B]">Category Management</h2>
            <p className="text-xs text-[#554E63]">
              {categories.length} total categories ({activeCategoryCount} active). Manage descriptions, images, slugs, statuses, and safe eBook reassignment in the dedicated Categories console.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAdminSection('categories')}
          className="inline-flex items-center gap-2 rounded-lg border border-[#5D4B8A] px-4 py-2 text-xs font-semibold text-[#5D4B8A] hover:bg-[#EDE9F6]"
        >
          <span>Open Categories</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
