"use client";

import Image from "next/image";
import { useState } from "react";
import { audioEngine } from "@/lib/audio-engine";
import { formatReadingTime, getCoverProxyUrl } from "@/lib/catalog-utils";
import type { CatalogBook } from "@/types/catalog";
import type { DeliverResponse } from "@/types/deliver";
import type { LibraryState, SentBookRecord } from "@/types/state";

interface BookDetailModalProps {
  book: CatalogBook | null;
  inTbr: boolean;
  sentRecord?: SentBookRecord;
  kindleConfigured: boolean;
  driveFolderName?: string;
  onClose: () => void;
  onToggleTbr: (slug: string) => void;
  onOpenSettings: () => void;
  onStateUpdated: (nextState: LibraryState) => void;
}

export function BookDetailModal({
  book,
  inTbr,
  sentRecord,
  kindleConfigured,
  driveFolderName,
  onClose,
  onToggleTbr,
  onOpenSettings,
  onStateUpdated,
}: BookDetailModalProps) {
  const [delivering, setDelivering] = useState<
    "kindle" | "drive" | "both" | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
    needsSettings?: boolean;
  } | null>(null);

  if (!book) return null;

  const folderLabel = driveFolderName ? `/${driveFolderName}` : "/Standard Ebooks";

  const handleDeliver = async (mode: "kindle" | "drive" | "both") => {
    setStatusMessage(null);
    const sendToKindle = mode === "kindle" || mode === "both";
    const saveToDrive = mode === "drive" || mode === "both";

    if (sendToKindle && !kindleConfigured) {
      setStatusMessage({
        type: "error",
        text: "Configure your @kindle.com address first to send to Kindle, or use Save to Drive.",
        needsSettings: true,
      });
      return;
    }

    setDelivering(mode);
    audioEngine.playClick();

    try {
      const res = await fetch("/api/v1/deliver", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          books: [
            {
              slug: book.slug,
              title: book.title,
              author: book.author,
              epubUrl: book.epubUrl,
            },
          ],
          sendToKindle,
          saveToDrive,
        }),
      });

      const body = (await res.json().catch(() => null)) as
        | DeliverResponse
        | { error?: { code?: string; message?: string } }
        | null;

      if (!res.ok) {
        const errCode =
          body && "error" in body ? body.error?.code : undefined;
        const errMsg =
          (body && "error" in body ? body.error?.message : undefined) ??
          "Delivery failed.";
        setStatusMessage({
          type: "error",
          text: errMsg,
          needsSettings: errCode === "KINDLE_EMAIL_MISSING",
        });
        return;
      }

      if (body && "state" in body) {
        onStateUpdated(body.state);
      }

      audioEngine.playSuccess();
      setStatusMessage({
        type: "success",
        text:
          mode === "both"
            ? `Delivered to your Kindle and saved to Google Drive ${folderLabel}!`
            : mode === "drive"
              ? `Saved to Google Drive ${folderLabel}!`
              : "Delivered to your Kindle!",
      });
    } catch {
      setStatusMessage({
        type: "error",
        text: "Network error while delivering book. Please try again.",
      });
    } finally {
      setDelivering(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={book.title}
      onClick={onClose}
    >
      <div
        className="pixel-panel relative max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="pixel-btn absolute right-4 top-4 bg-[#2A1B12] px-2.5 py-1 font-pixel text-[9px] text-[#B8A88A] hover:text-[#F5EBD6]"
        >
          ESC
        </button>

        <div className="flex flex-col gap-5 sm:flex-row">
          {/* Cover */}
          <div className="relative mx-auto aspect-[2/3] w-40 shrink-0 overflow-hidden border-2 border-[#9C7828] bg-[#1C120B] sm:mx-0 sm:w-44">
            <Image
              src={getCoverProxyUrl(book.coverUrl)}
              alt={`Cover of ${book.title}`}
              fill
              unoptimized
              sizes="176px"
              className="object-cover"
            />
          </div>

          {/* Info */}
          <div className="flex flex-1 flex-col pr-0 sm:pr-12">
            <h2 className="font-pixel text-xs leading-relaxed text-[#F4C44E] sm:text-sm">
              {book.title}
            </h2>
            <p className="mt-1.5 text-sm text-[#F5EBD6]">{book.author}</p>

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="border border-[#472E1E] bg-[#120D0A] px-2 py-1 text-[#F5EBD6]">
                ~{book.estimatedPages} pages
              </span>
              <span className="border border-[#472E1E] bg-[#120D0A] px-2 py-1 text-[#F4C44E]">
                {formatReadingTime(book.readingTimeMinutes)}
              </span>
              <span className="border border-[#472E1E] bg-[#120D0A] px-2 py-1 text-[#B8A88A]">
                {book.wordCount.toLocaleString()} words
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {book.subjects.map((subj) => (
                <span
                  key={subj}
                  className="border border-[#9C7828]/60 bg-[#2A1B12] px-2 py-0.5 text-[11px] text-[#F5EBD6]"
                >
                  {subj}
                </span>
              ))}
              {book.moods.map((mood) => (
                <span
                  key={mood}
                  className="border border-[#472E1E] bg-[#18110D] px-2 py-0.5 text-[11px] text-[#F4C44E]"
                >
                  {mood}
                </span>
              ))}
            </div>

            {sentRecord && (
              <p className="mt-3 text-xs text-[#74C69D]">
                ✓ Last delivered{" "}
                {new Date(sentRecord.sentAt).toLocaleDateString()} (
                {sentRecord.destinations.join(" + ")})
              </p>
            )}

            <button
              type="button"
              onClick={() => onToggleTbr(book.slug)}
              className="mt-3 w-fit border border-[#9C7828] bg-[#1C120B] px-3 py-1.5 text-xs text-[#F4C44E] hover:bg-[#2A1B12]"
            >
              {inTbr ? "★ Saved in TBR" : "☆ Add to TBR"}
            </button>
          </div>
        </div>

        {/* Synopsis */}
        <div className="mt-5 border-t border-[#472E1E] pt-4">
          <p className="font-pixel text-[9px] text-[#B8A88A]">SYNOPSIS</p>
          <p className="mt-2 text-sm leading-relaxed text-[#F5EBD6]/90">
            {book.description || "No synopsis available for this edition."}
          </p>
        </div>

        {/* Status banner */}
        {statusMessage && (
          <div
            className={`mt-4 border px-3 py-2.5 text-xs ${
              statusMessage.type === "success"
                ? "border-[#2D6A4F] bg-[#163628]/90 text-[#B7E4C7]"
                : "border-[#9E2A2B] bg-[#3B1212]/90 text-[#F5EBD6]"
            }`}
          >
            <p>{statusMessage.text}</p>
            {statusMessage.needsSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="mt-2 underline underline-offset-4 text-[#F4C44E]"
              >
                Open Kindle / Drive Settings →
              </button>
            )}
          </div>
        )}

        {/* Primary delivery buttons */}
        <div className="mt-5 border-t border-[#472E1E] pt-4">
          <div className="mb-3 flex items-center justify-between text-xs text-[#B8A88A]">
            <span>
              Drive folder: <code className="text-[#74C69D]">{folderLabel}</code>
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="underline underline-offset-4 text-[#F4C44E] hover:text-[#F5EBD6]"
            >
              Change folder
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              disabled={delivering !== null}
              onClick={() => void handleDeliver("drive")}
              className="pixel-btn bg-[#2D6A4F] px-3 py-3 font-pixel text-[10px] text-[#F5EBD6]"
            >
              {delivering === "drive" ? "SAVING..." : "SAVE TO DRIVE"}
            </button>
            <button
              type="button"
              disabled={delivering !== null}
              onClick={() => void handleDeliver("kindle")}
              className="pixel-btn bg-[#9E2A2B] px-3 py-3 font-pixel text-[10px] text-[#F5EBD6]"
            >
              {delivering === "kindle" ? "SENDING..." : "SEND TO KINDLE"}
            </button>
            <button
              type="button"
              disabled={delivering !== null}
              onClick={() => void handleDeliver("both")}
              className="pixel-btn bg-[#5A3E1B] px-3 py-3 font-pixel text-[10px] text-[#F5EBD6]"
            >
              {delivering === "both" ? "SENDING..." : "KINDLE + DRIVE"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
