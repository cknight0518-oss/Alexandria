"use client";

import { useState } from "react";
import { audioEngine } from "@/lib/audio-engine";
import type { CatalogFacets, FacetItem } from "@/lib/catalog-utils";
import type { UserTastes } from "@/types/state";

type TasteTab = "broad" | "genres" | "moods";

interface TastePickerProps {
  facets: CatalogFacets;
  initialTastes: UserTastes;
  saving: boolean;
  onSave: (tastes: UserTastes) => Promise<void>;
  onSkip?: () => void;
}

export function TastePicker({
  facets,
  initialTastes,
  saving,
  onSave,
  onSkip,
}: TastePickerProps) {
  const [activeTab, setActiveTab] = useState<TasteTab>("broad");
  const [tastes, setTastes] = useState<UserTastes>({
    broad: [...initialTastes.broad],
    genres: [...initialTastes.genres],
    moods: [...initialTastes.moods],
  });
  const [error, setError] = useState<string | null>(null);

  const toggleItem = (tab: TasteTab, label: string) => {
    audioEngine.playClick();
    setTastes((prev) => {
      const list = prev[tab];
      const exists = list.includes(label);
      const max = tab === "broad" ? 10 : 20;
      if (exists) {
        return { ...prev, [tab]: list.filter((item) => item !== label) };
      }
      if (list.length >= max) {
        return prev;
      }
      return { ...prev, [tab]: [...list, label] };
    });
  };

  const currentItems: FacetItem[] =
    activeTab === "broad"
      ? facets.broad
      : activeTab === "genres"
        ? facets.genres
        : facets.moods;

  const totalSelected =
    tastes.broad.length + tastes.genres.length + tastes.moods.length;

  const handleSubmit = async () => {
    setError(null);
    try {
      audioEngine.playWhoosh();
      await onSave(tastes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save reading tastes."
      );
    }
  };

  return (
    <section className="pixel-panel mx-auto flex w-full max-w-2xl flex-col p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-pixel text-[9px] text-[#F4C44E]">
            CALIBRATE YOUR SHELVES
          </p>
          <h2 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
            CHOOSE YOUR READING TASTES
          </h2>
        </div>
        <span className="border border-[#472E1E] bg-[#120D0A] px-2.5 py-1 text-xs text-[#B8A88A]">
          Selected: <strong className="text-[#F4C44E]">{totalSelected}</strong>
        </span>
      </div>

      {/* 3-Tab Header */}
      <div className="mt-4 grid grid-cols-3 gap-2">
        {(
          [
            { key: "broad", label: "1. Broad", count: tastes.broad.length },
            { key: "genres", label: "2. Genres", count: tastes.genres.length },
            { key: "moods", label: "3. Moods", count: tastes.moods.length },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                audioEngine.playClick();
                setActiveTab(tab.key);
              }}
              className={`pixel-btn px-2 py-2 font-pixel text-[9px] sm:text-[10px] ${
                isActive
                  ? "border-[#F4C44E] bg-[#472E1E] text-[#F4C44E]"
                  : "bg-[#1C120B] text-[#B8A88A]"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      {/* Fixed-height chip viewport prevents layout shift */}
      <div className="mt-4 h-[230px] overflow-y-auto border-2 border-[#472E1E] bg-[#120D0A]/85 p-3 sm:h-[250px]">
        <p className="mb-3 text-xs text-[#B8A88A]">
          {activeTab === "broad" &&
            "Pick broad categories from the Standard Ebooks collection:"}
          {activeTab === "genres" &&
            "All real genres in the collection, ordered by volume:"}
          {activeTab === "moods" &&
            "Select the atmospheres you enjoy for Surprise Me picks:"}
        </p>

        <div className="flex flex-wrap gap-2">
          {currentItems.map((item) => {
            const selected = tastes[activeTab].includes(item.label);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => toggleItem(activeTab, item.label)}
                className={`border-2 px-3 py-1.5 text-xs transition-colors ${
                  selected
                    ? "border-[#F4C44E] bg-[#472E1E] text-[#F4C44E] shadow-[0_0_10px_rgba(244,196,78,0.25)]"
                    : "border-[#472E1E] bg-[#1F150E] text-[#F5EBD6] hover:border-[#9C7828]"
                }`}
              >
                <span>{item.label}</span>
                <span className="ml-1.5 text-[11px] text-[#B8A88A]">
                  · {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p className="mt-3 border border-[#9E2A2B] bg-[#3B1212]/80 px-3 py-2 text-xs text-[#F5EBD6]">
          {error}
        </p>
      )}

      {/* Pinned footer actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#472E1E] pt-4">
        {onSkip ? (
          <button
            type="button"
            onClick={onSkip}
            disabled={saving}
            className="text-xs text-[#B8A88A] underline underline-offset-4 hover:text-[#F5EBD6]"
          >
            Cancel / Return
          </button>
        ) : (
          <span className="text-xs text-[#B8A88A]">
            Synced privately to your Google Drive
          </span>
        )}

        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={saving}
          className="pixel-btn bg-[#2D6A4F] px-5 py-3 font-pixel text-[10px] text-[#F5EBD6] sm:text-[11px]"
        >
          {saving ? "SAVING TO DRIVE..." : "ENTER THE LIBRARY →"}
        </button>
      </div>
    </section>
  );
}
