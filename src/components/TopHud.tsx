"use client";

import { signOut } from "next-auth/react";

export type ActiveWing = "lobby" | "literature" | "art" | "music" | "search";

const WING_OPTIONS: Array<{ id: ActiveWing; label: string; shortLabel: string }> = [
  { id: "lobby", label: "🏛️ LOBBY", shortLabel: "🏛️ Lobby" },
  { id: "literature", label: "📖 READING", shortLabel: "📖 Reading Room" },
  { id: "art", label: "🖼️ GALLERY", shortLabel: "🖼️ Gallery" },
  { id: "music", label: "🎼 CONSERVATORY", shortLabel: "🎼 Conservatory" },
  { id: "search", label: "✦ SEARCH", shortLabel: "✦ Grand Search" },
];

interface TopHudProps {
  activeWing: ActiveWing;
  onChangeWing: (wing: ActiveWing) => void;
  isAuthenticated: boolean;
  isAllowed: boolean;
  userEmail?: string | null;
  kindleConfigured: boolean;
  tbrCount: number;
  sentCount: number;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onOpenSettings: () => void;
  onLogoClick: () => void;
}

export function TopHud({
  activeWing,
  onChangeWing,
  isAuthenticated,
  isAllowed,
  userEmail,
  kindleConfigured,
  tbrCount,
  sentCount,
  audioEnabled,
  onToggleAudio,
  onOpenSettings,
  onLogoClick,
}: TopHudProps) {
  return (
    <header className="sticky top-0 z-30 border-b-[3px] border-[#9C7828] bg-[#18110D]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <button
          type="button"
          onClick={onLogoClick}
          className="group flex items-center gap-2.5 text-left focus:outline-none"
          title="Return to Alexandria console"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center overflow-hidden border-2 border-[#F4C44E] bg-[#120D0A] shadow-[0_0_12px_rgba(244,196,78,0.4)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/alexandria-logo.png"
              alt="Alexandria Lighthouse Logo"
              width={32}
              height={32}
              className="h-full w-full object-cover"
            />
          </span>
          <span className="font-pixel text-xs tracking-widest text-[#F4C44E] group-hover:text-[#FFF1B8] sm:text-sm">
            ALEXANDRIA
          </span>
        </button>

        {isAuthenticated && isAllowed && (
          <>
            {/* Desktop compact wing pills */}
            <nav
              aria-label="Library Wings"
              className="hidden items-center gap-1 border border-[#9C7828]/75 bg-[#120D0A] p-0.5 md:flex"
            >
              {WING_OPTIONS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onChangeWing(w.id)}
                  className={`px-2 py-1 font-pixel text-[8px] transition-colors ${
                    activeWing === w.id
                      ? "bg-[#9C7828] text-[#120D0A]"
                      : "text-[#B8A88A] hover:text-[#F4C44E]"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </nav>

            {/* Mobile single-row wing dropdown */}
            <select
              aria-label="Switch Library Wing"
              value={activeWing}
              onChange={(e) => onChangeWing(e.target.value as ActiveWing)}
              className="border border-[#9C7828] bg-[#120D0A] px-2 py-1 text-xs text-[#F4C44E] focus:border-[#F4C44E] focus:outline-none md:hidden"
            >
              {WING_OPTIONS.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.shortLabel}
                </option>
              ))}
            </select>
          </>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {isAuthenticated && isAllowed && (
            <div className="hidden items-center gap-3 border border-[#472E1E] bg-[#120D0A]/80 px-2.5 py-1 text-xs text-[#B8A88A] md:flex">
              <span>
                TBR:{" "}
                <strong className="text-[#F4C44E]">{tbrCount}</strong>
              </span>
              <span className="text-[#472E1E]">|</span>
              <span>
                SENT:{" "}
                <strong className="text-[#F5EBD6]">{sentCount}</strong>
              </span>
            </div>
          )}

          {isAuthenticated && isAllowed && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="pixel-btn relative bg-[#2A1B12] px-2.5 py-1.5 font-pixel text-[9px] text-[#F5EBD6] sm:text-[10px]"
            >
              ⚙ KINDLE / DRIVE
              {!kindleConfigured && (
                <span
                  title="Kindle email not configured yet"
                  className="ml-1.5 inline-block h-2 w-2 rounded-full bg-[#F4C44E]"
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAudio}
            className={`pixel-btn px-2.5 py-1.5 font-pixel text-[9px] sm:text-[10px] ${
              audioEnabled
                ? "bg-[#2D6A4F] text-[#F5EBD6]"
                : "bg-[#2A1B12] text-[#B8A88A]"
            }`}
            aria-pressed={audioEnabled}
          >
            ♪ AUDIO: {audioEnabled ? "ON" : "OFF"}
          </button>

          {isAuthenticated && (
            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/" })}
              title={userEmail ? `Sign out (${userEmail})` : "Sign out"}
              className="pixel-btn bg-[#1C120B] px-2 py-1.5 font-pixel text-[9px] text-[#B8A88A] hover:text-[#F5EBD6]"
            >
              EXIT
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
