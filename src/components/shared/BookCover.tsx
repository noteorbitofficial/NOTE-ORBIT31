import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { Ebook } from '../../types/noteorbit';

interface BookCoverProps {
  ebook: Pick<Ebook, 'title' | 'author' | 'coverImage' | 'coverVariant' | 'coverLabel'>;
  className?: string;
  compact?: boolean;
}

const VARIANT_STYLES: Record<
  Ebook['coverVariant'],
  { surface: string; bookBg: string; accent: string; ink: string; subtle: string }
> = {
  linen: {
    surface: '#E4DDD3',
    bookBg: '#C8BFAF',
    accent: '#B55B34',
    ink: '#1F1D1B',
    subtle: '#6A6156',
  },
  obsidian: {
    surface: '#2A3034',
    bookBg: '#191E21',
    accent: '#C9A45C',
    ink: '#F3EFE6',
    subtle: '#9EA6AC',
  },
  bauhaus: {
    surface: '#EAE6DF',
    bookBg: '#F6F3ED',
    accent: '#1547A8',
    ink: '#151515',
    subtle: '#58544E',
  },
  midnight: {
    surface: '#3B4249',
    bookBg: '#1E2A3A',
    accent: '#D1B378',
    ink: '#F4F2ED',
    subtle: '#9AA8BA',
  },
  terracotta: {
    surface: '#E7DACB',
    bookBg: '#B85A3A',
    accent: '#F5E8D9',
    ink: '#FDF7F1',
    subtle: '#EAD2C4',
  },
  emerald: {
    surface: '#DCE7E1',
    bookBg: '#1F5C4A',
    accent: '#E9D8A6',
    ink: '#F2F7F4',
    subtle: '#BDD4CA',
  },
  indigo: {
    surface: '#E3DFEC',
    bookBg: '#3E3361',
    accent: '#E6C27A',
    ink: '#F5F2FB',
    subtle: '#BEB4D8',
  },
  ochre: {
    surface: '#E8E0CF',
    bookBg: '#C99B42',
    accent: '#1C172B',
    ink: '#1C172B',
    subtle: '#4D3F20',
  },
};

export const BookCover: React.FC<BookCoverProps> = ({ ebook, className = '', compact = false }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const style = VARIANT_STYLES[ebook.coverVariant] ?? VARIANT_STYLES.linen;

  if (ebook.coverImage && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#E5D4C2]/40 ${className}`}>
        <img
          src={ebook.coverImage}
          alt={`${ebook.title} by ${ebook.author}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${className}`}
      style={{ backgroundColor: style.surface }}
    >
      <div
        className={`relative flex flex-col justify-between shadow-lg ${
          compact ? 'h-[78%] w-[68%] p-2.5' : 'h-[80%] w-[70%] p-5'
        }`}
        style={{ backgroundColor: style.bookBg, color: style.ink }}
      >
        <div className="absolute inset-y-0 left-0 w-1.5 bg-black/15" aria-hidden="true" />
        <div className="flex items-start justify-between pl-1.5">
          {!compact ? (
            <span
              className="text-[10px] font-medium tracking-wider uppercase"
              style={{ color: style.subtle }}
            >
              {ebook.coverLabel || 'NoteOrbit Edition'}
            </span>
          ) : (
            <BookOpen className="h-3 w-3 opacity-70" />
          )}
        </div>

        {/* Geometric Editorial Motif */}
        <svg
          viewBox="0 0 120 80"
          className={`mx-auto my-auto ${compact ? 'h-8 w-12' : 'h-24 w-36'}`}
          fill="none"
          aria-hidden="true"
        >
          {ebook.coverVariant === 'emerald' && (
            <>
              <circle cx="42" cy="40" r="22" fill={style.accent} fillOpacity="0.9" />
              <path d="M56 18 A22 22 0 0 1 56 62 Z" stroke={style.ink} strokeWidth="2.5" />
              <line x1="20" y1="68" x2="100" y2="68" stroke={style.ink} strokeOpacity="0.5" strokeWidth="1.5" />
            </>
          )}
          {ebook.coverVariant === 'terracotta' && (
            <>
              <rect x="26" y="14" width="32" height="52" stroke={style.accent} strokeWidth="2" />
              <circle cx="76" cy="40" r="18" fill={style.accent} />
            </>
          )}
          {ebook.coverVariant === 'obsidian' && (
            <>
              <polygon points="60,12 92,64 28,64" stroke={style.accent} strokeWidth="2" />
              <circle cx="60" cy="45" r="8" fill={style.accent} />
            </>
          )}
          {!['emerald', 'terracotta', 'obsidian'].includes(ebook.coverVariant) && (
            <>
              <rect x="20" y="16" width="80" height="48" stroke={style.accent} strokeWidth="1.5" />
              <circle cx="46" cy="40" r="12" fill={style.accent} />
              <line x1="68" y1="26" x2="88" y2="54" stroke={style.ink} strokeWidth="2" />
            </>
          )}
        </svg>

        {!compact && (
          <div className="pl-1.5">
            <p className="line-clamp-2 text-sm font-bold leading-tight">{ebook.title}</p>
            <p className="mt-1 text-[11px]" style={{ color: style.subtle }}>
              {ebook.author}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
