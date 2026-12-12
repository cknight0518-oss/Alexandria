"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { audioEngine } from "@/lib/audio-engine";
import type { ArtworkItem } from "@/types/art";
import type { LibraryState, PatchStateInput } from "@/types/state";

interface ArtworkDetailModalProps {
  artwork: ArtworkItem | null;
  state: LibraryState;
  onClose: () => void;
  onPatchState: (patch: PatchStateInput) => Promise<LibraryState>;
}

const ZOOM_STEPS = [1, 1.75, 2.5, 3.5] as const;

export function ArtworkDetailModal({
  artwork,
  state,
  onClose,
  onPatchState,
}: ArtworkDetailModalProps) {
  const [zoomIdx, setZoomIdx] = useState(0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showPlacard, setShowPlacard] = useState(true);
  const [savingDrive, setSavingDrive] = useState(false);
  const [driveStatus, setDriveStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [newExhibitName, setNewExhibitName] = useState("");
  const [savingExhibit, setSavingExhibit] = useState(false);

  const draggingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  // Reset zoom/pan whenever switching artworks and listen for Escape key
  useEffect(() => {
    setZoomIdx(0);
    setPan({ x: 0, y: 0 });
    setDriveStatus(null);
  }, [artwork?.id]);

  useEffect(() => {
    if (!artwork) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "+" || e.key === "=") {
        setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1));
      } else if (e.key === "-") {
        setZoomIdx((i) => {
          const next = Math.max(0, i - 1);
          if (next === 0) setPan({ x: 0, y: 0 });
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [artwork, onClose]);

  if (!artwork || typeof document === "undefined") return null;

  const zoom = ZOOM_STEPS[zoomIdx];
  const isFavorited = state.savedArt.some((item) => item.id === artwork.id);
  const exhibitEntries = Object.entries(state.exhibits);

  const buildSnapshot = () => ({
    id: artwork.id,
    title: artwork.title,
    creator: artwork.artist,
    thumbUrl: artwork.thumbUrl,
    sourceUrl: artwork.museumUrl || artwork.imageUrl,
  });

  const handleToggleFavorite = async () => {
    audioEngine.playClick();
    await onPatchState({
      savedMediaAction: {
        collection: "art",
        action: isFavorited ? "remove" : "add",
        id: artwork.id,
        snapshot: isFavorited ? undefined : buildSnapshot(),
      },
    });
  };

  const handleAddToExhibit = async (exhibitId: string, exhibitName: string) => {
    setSavingExhibit(true);
    audioEngine.playClick();
    try {
      const existing = state.exhibits[exhibitId];
      const alreadyIn = existing?.items.some((i) => i.id === artwork.id);
      await onPatchState({
        exhibitAction: alreadyIn
          ? {
              exhibitId,
              action: "remove_item",
              itemId: artwork.id,
            }
          : {
              exhibitId,
              name: exhibitName,
              action: "add_item",
              snapshot: buildSnapshot(),
            },
      });
    } finally {
      setSavingExhibit(false);
    }
  };

  const handleCreateExhibit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newExhibitName.trim();
    if (!trimmed) return;
    const exhibitId = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || `exhibit-${Date.now()}`;
    setNewExhibitName("");
    await handleAddToExhibit(exhibitId, trimmed);
  };

  const handleSaveToDrive = async () => {
    setSavingDrive(true);
    setDriveStatus(null);
    audioEngine.playClick();

    try {
      const filename = `${artwork.artist} - ${artwork.title}.jpg`;
      const res = await fetch("/api/v2/drive/save", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: artwork.downloadUrl,
          filename,
          wing: "art",
          mimeType: "image/jpeg",
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { folderName?: string; alreadyExisted?: boolean; error?: { message?: string } }
        | null;

      if (!res.ok) {
        setDriveStatus({
          type: "error",
          text:
            body?.error?.message ??
            "Could not save to Drive. Use Direct Download instead.",
        });
        return;
      }

      audioEngine.playSuccess();
      setDriveStatus({
        type: "success",
        text: body?.alreadyExisted
          ? `Already saved in Google Drive /${body.folderName || "Art"}!`
          : `Saved high-res artwork to Google Drive /${body?.folderName || "Art"}!`,
      });
    } catch {
      setDriveStatus({
        type: "error",
        text: "Network error while saving to Drive. Try Direct Download.",
      });
    } finally {
      setSavingDrive(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current.active) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    setPan({
      x: draggingRef.current.origX + dx,
      y: draggingRef.current.origY + dy,
    });
  };

  const handlePointerUp = () => {
    draggingRef.current.active = false;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-[#0D0407]/96 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={artwork.title}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#4A1C26] bg-[#16070B] px-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              onClose();
            }}
            className="pixel-btn shrink-0 bg-[#4A1C26] px-3 py-1.5 font-pixel text-[8px] text-[#F4C44E] sm:text-[9px]"
          >
            ← BACK
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-pixel text-[9px] text-[#F4C44E] sm:text-[10px]">
              {artwork.title}
            </p>
            <p className="truncate text-xs text-[#B8A88A]">
              {artwork.artist}
              {artwork.dateDisplay ? ` · ${artwork.dateDisplay}` : ""} ·{" "}
              {artwork.museum}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Zoom Controls */}
          <div className="flex items-center border border-[#9C7828]/80 bg-[#120609]">
            <button
              type="button"
              disabled={zoomIdx === 0}
              onClick={() => {
                const next = Math.max(0, zoomIdx - 1);
                setZoomIdx(next);
                if (next === 0) setPan({ x: 0, y: 0 });
              }}
              className="px-2.5 py-1 font-pixel text-[9px] text-[#F5EBD6] disabled:opacity-35"
              title="Zoom out"
            >
              −
            </button>
            <span className="px-2 font-mono text-[11px] text-[#F4C44E]">
              {zoom}×
            </span>
            <button
              type="button"
              disabled={zoomIdx === ZOOM_STEPS.length - 1}
              onClick={() =>
                setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))
              }
              className="px-2.5 py-1 font-pixel text-[9px] text-[#F5EBD6] disabled:opacity-35"
              title="Zoom in"
            >
              +
            </button>
          </div>

          {zoom > 1 && (
            <button
              type="button"
              onClick={() => {
                setZoomIdx(0);
                setPan({ x: 0, y: 0 });
              }}
              className="pixel-btn bg-[#2A141A] px-2.5 py-1 font-pixel text-[8px] text-[#F4C44E]"
            >
              RESET
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPlacard((v) => !v)}
            className="pixel-btn bg-[#2A141A] px-2.5 py-1 font-pixel text-[8px] text-[#F5EBD6]"
          >
            {showPlacard ? "HIDE PLACARD" : "SHOW PLACARD"}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="pixel-btn bg-[#4A1C26] px-3 py-1 font-pixel text-[9px] text-[#F4C44E]"
          >
            ESC
          </button>
        </div>
      </div>

      {/* Main Split: Deep Zoom Canvas + Curator Placard */}
      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Interactive Deep Zoom Viewport */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={() => {
            const next = (zoomIdx + 1) % ZOOM_STEPS.length;
            setZoomIdx(next);
            if (next === 0) setPan({ x: 0, y: 0 });
          }}
          className={`relative flex flex-1 items-center justify-center overflow-hidden bg-[#090305] p-4 select-none ${
            zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={artwork.imageUrl}
            alt={`${artwork.title} by ${artwork.artist}`}
            referrerPolicy="no-referrer"
            draggable={false}
            className="max-h-full max-w-full border-4 border-[#9C7828]/85 object-contain shadow-[0_14px_48px_rgba(0,0,0,0.9)] transition-transform duration-150"
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
          />

          <p className="pointer-events-none absolute bottom-3 left-3 bg-[#120609]/80 px-2 py-1 text-[10px] text-[#B8A88A]">
            {zoom > 1
              ? "Drag to pan · Double-click to cycle zoom"
              : "Double-click or use + to Deep Zoom"}
          </p>
        </div>

        {/* Museum Curator Placard & Actions */}
        {showPlacard && (
          <aside className="w-full shrink-0 overflow-y-auto border-t-2 border-[#4A1C26] bg-[#16070B] p-4 lg:w-96 lg:border-t-0 lg:border-l-2">
            <span className="border border-[#9C7828] bg-[#2A141A] px-2 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
              {artwork.mediumCategory.toUpperCase()} · CC0 PUBLIC DOMAIN
            </span>

            <h2 className="mt-2.5 font-pixel text-xs leading-relaxed text-[#F4C44E]">
              {artwork.title}
            </h2>
            <p className="mt-1 text-sm font-medium text-[#F5EBD6]">
              {artwork.artist}
            </p>
            {artwork.dateDisplay && (
              <p className="mt-0.5 text-xs text-[#B8A88A]">
                {artwork.dateDisplay}
              </p>
            )}

            <dl className="mt-4 space-y-2 border-t border-[#4A1C26] pt-3 text-xs">
              <div>
                <dt className="font-pixel text-[7px] text-[#B8A88A]">MUSEUM</dt>
                <dd className="mt-0.5 text-[#F5EBD6]">{artwork.museum}</dd>
              </div>
              <div>
                <dt className="font-pixel text-[7px] text-[#B8A88A]">MEDIUM</dt>
                <dd className="mt-0.5 text-[#F5EBD6]">{artwork.mediumDetail}</dd>
              </div>
              {artwork.dimensions && (
                <div>
                  <dt className="font-pixel text-[7px] text-[#B8A88A]">
                    DIMENSIONS
                  </dt>
                  <dd className="mt-0.5 text-[#B8A88A]">{artwork.dimensions}</dd>
                </div>
              )}
              {artwork.creditLine && (
                <div>
                  <dt className="font-pixel text-[7px] text-[#B8A88A]">
                    CREDIT LINE
                  </dt>
                  <dd className="mt-0.5 text-[#B8A88A]">{artwork.creditLine}</dd>
                </div>
              )}
            </dl>

            {artwork.description && (
              <p className="mt-3 border-t border-[#4A1C26] pt-3 text-xs leading-relaxed text-[#F5EBD6]/85">
                {artwork.description}
              </p>
            )}

            {/* Save & Download Actions */}
            <div className="mt-4 space-y-2.5 border-t border-[#4A1C26] pt-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={savingDrive}
                  onClick={() => void handleSaveToDrive()}
                  className="pixel-btn bg-[#2D6A4F] px-3 py-2.5 font-pixel text-[8px] text-[#F5EBD6]"
                >
                  {savingDrive ? "SAVING..." : "SAVE TO DRIVE"}
                </button>
                <a
                  href={artwork.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="pixel-btn flex items-center justify-center bg-[#5A3E1B] px-3 py-2.5 text-center font-pixel text-[8px] text-[#F5EBD6]"
                >
                  ⬇ DIRECT FILE
                </a>
              </div>

              {driveStatus && (
                <p
                  className={`border px-2.5 py-2 text-xs ${
                    driveStatus.type === "success"
                      ? "border-[#2D6A4F] bg-[#163628]/90 text-[#B7E4C7]"
                      : "border-[#9E2A2B] bg-[#3B1212]/90 text-[#F5EBD6]"
                  }`}
                >
                  {driveStatus.text}
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleToggleFavorite()}
                className="w-full border border-[#9C7828] bg-[#240D14] px-3 py-2 text-xs text-[#F4C44E] hover:bg-[#3A1620]"
              >
                {isFavorited ? "★ Saved in Art Favorites" : "☆ Save to Art Favorites"}
              </button>
            </div>

            {/* Personal Exhibits */}
            <div className="mt-4 border-t border-[#4A1C26] pt-4">
              <p className="font-pixel text-[8px] text-[#B8A88A]">
                PERSONAL EXHIBITS
              </p>
              {exhibitEntries.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {exhibitEntries.map(([exId, ex]) => {
                    const included = ex.items.some((i) => i.id === artwork.id);
                    return (
                      <button
                        key={exId}
                        type="button"
                        disabled={savingExhibit}
                        onClick={() => void handleAddToExhibit(exId, ex.name)}
                        className={`border px-2 py-1 text-xs transition-colors ${
                          included
                            ? "border-[#F4C44E] bg-[#4A1C26] text-[#F4C44E]"
                            : "border-[#4A1C26] bg-[#120609] text-[#B8A88A] hover:border-[#F4C44E]"
                        }`}
                      >
                        {included ? `✓ ${ex.name}` : `+ ${ex.name}`}
                      </button>
                    );
                  })}
                </div>
              )}

              <form onSubmit={handleCreateExhibit} className="mt-2.5 flex gap-1.5">
                <input
                  type="text"
                  value={newExhibitName}
                  onChange={(e) => setNewExhibitName(e.target.value)}
                  placeholder="New exhibit name (e.g. Nocturnes)..."
                  className="flex-1 border border-[#4A1C26] bg-[#0E0407] px-2.5 py-1.5 text-xs text-[#F5EBD6] placeholder-[#B8A88A]/50 focus:border-[#F4C44E] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingExhibit || !newExhibitName.trim()}
                  className="pixel-btn bg-[#4A1C26] px-2.5 py-1.5 font-pixel text-[8px] text-[#F4C44E]"
                >
                  ADD
                </button>
              </form>
            </div>

            {artwork.museumUrl && (
              <a
                href={artwork.museumUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-block text-xs text-[#F4C44E] underline underline-offset-4 hover:text-[#F5EBD6]"
              >
                View museum catalog record ↗
              </a>
            )}
          </aside>
        )}
      </div>
    </div>,
    document.body
  );
}
