"use client";

import Image from "next/image";
import { formatReadingTime, getCoverProxyUrl } from "@/lib/catalog-utils";
import type { CatalogBook } from "@/types/catalog";
import type { SentBookRecord } from "@/types/state";

interface BookCardProps {
  book: CatalogBook;
  index: number;
  inTbr: boolean;
  sentRecord?: SentBookRecord;
  hasAudiobook?: boolean;
  recessing: boolean;
  onSelect: (book: CatalogBook) => void;
  onToggleTbr: (slug: string) => void;
}

export function BookCard({
  book,
  index,
  inTbr,
  sentRecord,
  hasAudiobook = false,
  recessing,
  onSelect,
  onToggleTbr,
}: BookCardProps) {
  const staggerMs = Math.min(index, 18) * 32;

  return (
    <article
      className={`pixel-panel group relative flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-[#F4C44E] ${
        recessing
          ? "translate-y-4 scale-95 opacity-0"
          : "animate-shelf-emerge"
      }`}
      style={{
        animationDelay: recessing ? "0ms" : `${staggerMs}ms`,
      }}
    >
      <button
        type="button"
        onClick={() => onSelect(book)}
        className="flex flex-1 flex-col text-left focus:outline-none"
      >
        {/* 2:3 Book Cover */}
        <div className="relative aspect-[2/3] w-full overflow-hidden border-b-2 border-[#472E1E] bg-[#1C120B]">
          <Image
            src={getCoverProxyUrl(book.coverUrl)}
            alt={`Cover of ${book.title} by ${book.author}`}
            fill
            unoptimized
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 200px"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />

          {sentRecord && (
            <span className="absolute left-2 top-2 border border-[#F4C44E] bg-[#18110D]/90 px-1.5 py-0.5 font-pixel text-[8px] text-[#F4C44E]">
              {sentRecord.destinations.includes("drive") ? "SENT+DRIVE" : "SENT"}
            </span>
          )}

          {hasAudiobook && (
            <span
              title="Public-domain LibriVox audiobook available"
              className="absolute bottom-2 left-2 border border-[#F4C44E] bg-[#18110D]/92 px-1.5 py-0.5 font-pixel text-[7px] text-[#F4C44E] shadow-[0_0_10px_rgba(244,196,78,0.45)]"
            >
              🎧 AUDIOBOOK
            </span>
          )}
        </div>

        {/* Metadata */}
        <div className="flex flex-1 flex-col p-3">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-[#F5EBD6] group-hover:text-[#F4C44E]">
            {book.title}
          </h3>
          <p className="mt-1 line-clamp-1 text-xs text-[#B8A88A]">
            {book.author}
          </p>

          <div className="mt-auto pt-3 text-[11px] text-[#B8A88A]">
            <div className="flex items-center justify-between gap-2 border-t border-[#472E1E]/80 pt-2">
              <span>~{book.estimatedPages} pages</span>
              <span className="text-[#F4C44E]">
                {formatReadingTime(book.readingTimeMinutes)}
              </span>
            </div>
          </div>
        </div>
      </button>

      {/* TBR Bookmark Toggle */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleTbr(book.slug);
        }}
        aria-label={inTbr ? "Remove from TBR list" : "Add to TBR list"}
        aria-pressed={inTbr}
        className={`absolute right-2 top-2 border px-2 py-1 font-pixel text-[9px] transition-colors ${
          inTbr
            ? "border-[#F4C44E] bg-[#472E1E]/95 text-[#F4C44E]"
            : "border-[#9C7828]/80 bg-[#18110D]/85 text-[#B8A88A] hover:border-[#F4C44E] hover:text-[#F4C44E]"
        }`}
        title={inTbr ? "Saved in TBR" : "Save to TBR"}
      >
        {inTbr ? "★" : "☆"}
      </button>
    </article>
  );
}
