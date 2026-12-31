import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { isSafeHttpOrRelativeUrl } from '../../utils/imageCompress';

const STORAGE_PREFIX = 'noteorbit_popup_seen_';

function hasSeenPopup(id: string, frequency: string): boolean {
  if (frequency === 'always') return false;
  const key = `${STORAGE_PREFIX}${id}`;
  try {
    if (frequency === 'once_per_session') {
      return sessionStorage.getItem(key) === '1';
    }
    const stored = localStorage.getItem(key);
    if (!stored) return false;
    if (frequency === 'once_ever') return true;
    if (frequency === 'once_per_day') {
      const today = new Date().toISOString().slice(0, 10);
      return stored === today;
    }
  } catch {
    return false;
  }
  return false;
}

function markPopupSeen(id: string, frequency: string): void {
  if (frequency === 'always') return;
  const key = `${STORAGE_PREFIX}${id}`;
  try {
    if (frequency === 'once_per_session') {
      sessionStorage.setItem(key, '1');
    } else if (frequency === 'once_per_day') {
      localStorage.setItem(key, new Date().toISOString().slice(0, 10));
    } else if (frequency === 'once_ever') {
      localStorage.setItem(key, '1');
    }
  } catch {
    // ignore storage quota errors
  }
}

export const PopupOverlay: React.FC = () => {
  const { popups, customerPage, navigateCustomer } = useNoteOrbit();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const activePopup = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return popups.find((p) => {
      if (!p.enabled) return false;
      if (dismissedIds.includes(p.id)) return false;
      if (p.startDate && today < p.startDate) return false;
      if (p.expiryDate && today > p.expiryDate) return false;
      const targets = p.targetPages || ['home'];
      if (!targets.includes('all') && !targets.includes(customerPage)) return false;
      if (hasSeenPopup(p.id, p.frequency)) return false;
      return true;
    });
  }, [customerPage, dismissedIds, popups]);

  useEffect(() => {
    if (!activePopup) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        markPopupSeen(activePopup.id, activePopup.frequency);
        setDismissedIds((prev) => [...prev, activePopup.id]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePopup]);

  if (!activePopup) return null;

  const dismiss = () => {
    markPopupSeen(activePopup.id, activePopup.frequency);
    setDismissedIds((prev) => [...prev, activePopup.id]);
  };

  const handleCta = () => {
    markPopupSeen(activePopup.id, activePopup.frequency);
    setDismissedIds((prev) => [...prev, activePopup.id]);
    const url = (activePopup.ctaUrl || '').trim();
    if (!url || !isSafeHttpOrRelativeUrl(url)) return;
    if (url.startsWith('/?page=')) {
      const page = new URLSearchParams(url.slice(1)).get('page');
      if (page === 'shop' || page === 'categories' || page === 'home' || page === 'account' || page === 'about') {
        navigateCustomer(page);
        return;
      }
    }
    if (url.startsWith('/')) {
      window.location.href = url;
    }
  };

  const isExternal = /^https?:\/\//i.test((activePopup.ctaUrl || '').trim());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-[#1C172B]/60 backdrop-blur-[1px]" onClick={dismiss} />
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#E5D4C2] bg-white shadow-2xl">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close announcement"
          className="absolute top-3 right-3 z-10 rounded-full bg-white/95 p-1.5 text-[#1C172B] shadow-sm hover:bg-[#FAF6F0]"
        >
          <X className="h-4 w-4" />
        </button>

        {activePopup.imageUrl && isSafeHttpOrRelativeUrl(activePopup.imageUrl) && (
          <img
            src={activePopup.imageUrl}
            alt={activePopup.title}
            className="h-48 w-full object-cover"
          />
        )}

        <div className="p-6 text-center">
          <h2 className="text-xl font-extrabold text-[#1C172B]">{activePopup.title}</h2>
          {activePopup.description && (
            <p className="mt-2 text-sm leading-relaxed text-[#554E63]">{activePopup.description}</p>
          )}
          <div className="mt-5 flex flex-col gap-2">
            {isExternal ? (
              <a
                href={activePopup.ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={dismiss}
                className="inline-flex w-full items-center justify-center rounded-lg bg-[#5D4B8A] px-5 py-3 text-sm font-bold text-white hover:bg-[#4E3D7A]"
              >
                {activePopup.ctaLabel || 'Learn More'}
              </a>
            ) : (
              <button
                type="button"
                onClick={handleCta}
                className="inline-flex w-full items-center justify-center rounded-lg bg-[#5D4B8A] px-5 py-3 text-sm font-bold text-white hover:bg-[#4E3D7A]"
              >
                {activePopup.ctaLabel || 'Explore Editions'}
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="py-1 text-xs font-semibold text-[#787085] hover:text-[#1C172B]"
            >
              No thanks
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
