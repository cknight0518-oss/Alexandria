"use client";

import { useMemo } from "react";
import {
  GenericTastePicker,
  type TastePickerTheme,
  type TasteTabConfig,
} from "@/components/GenericTastePicker";
import type { CatalogFacets } from "@/lib/catalog-utils";
import type { UserTastes } from "@/types/state";

type TasteTab = "broad" | "genres" | "moods";

interface TastePickerProps {
  facets: CatalogFacets;
  initialTastes: UserTastes;
  saving: boolean;
  onSave: (tastes: UserTastes) => Promise<void>;
  onSkip?: () => void;
}

const LITERATURE_THEME: TastePickerTheme = {
  panelClassName:
    "pixel-panel mx-auto flex w-full max-w-2xl flex-col p-5 sm:p-6",
  tabRowClassName: "mt-4 grid grid-cols-3 gap-2",
  tabButtonBaseClassName: "pixel-btn px-2 py-2 font-pixel text-[9px] sm:text-[10px]",
  tabActiveClassName: "border-[#F4C44E] bg-[#472E1E] text-[#F4C44E]",
  tabInactiveClassName: "bg-[#1C120B] text-[#B8A88A]",
  viewportClassName:
    "mt-4 h-[230px] overflow-y-auto border-2 border-[#472E1E] bg-[#120D0A]/85 p-3 sm:h-[250px]",
  chipBaseClassName: "border-2 px-3 py-1.5 text-xs transition-colors",
  chipActiveClassName:
    "border-[#F4C44E] bg-[#472E1E] text-[#F4C44E] shadow-[0_0_10px_rgba(244,196,78,0.25)]",
  chipInactiveClassName:
    "border-[#472E1E] bg-[#1F150E] text-[#F5EBD6] hover:border-[#9C7828]",
  footerClassName:
    "mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#472E1E] pt-4",
  submitButtonClassName:
    "pixel-btn bg-[#2D6A4F] px-5 py-3 font-pixel text-[10px] text-[#F5EBD6] sm:text-[11px]",
};

export function TastePicker({
  facets,
  initialTastes,
  saving,
  onSave,
  onSkip,
}: TastePickerProps) {
  const tabs = useMemo<readonly TasteTabConfig<TasteTab>[]>(
    () => [
      {
        key: "broad",
        label: "1. Broad",
        description: "Pick broad categories from the Standard Ebooks collection:",
        max: 10,
        options: facets.broad.map((item) => ({
          label: item.label,
          count: item.count,
        })),
      },
      {
        key: "genres",
        label: "2. Genres",
        description: "All real genres in the collection, ordered by volume:",
        max: 20,
        options: facets.genres.map((item) => ({
          label: item.label,
          count: item.count,
        })),
      },
      {
        key: "moods",
        label: "3. Moods",
        description: "Select the atmospheres you enjoy for Surprise Me picks:",
        max: 20,
        options: facets.moods.map((item) => ({
          label: item.label,
          count: item.count,
        })),
      },
    ],
    [facets]
  );

  return (
    <GenericTastePicker<TasteTab>
      eyebrow="CALIBRATE YOUR SHELVES"
      title="CHOOSE YOUR READING TASTES"
      tabs={tabs}
      initialSelections={{
        broad: initialTastes.broad,
        genres: initialTastes.genres,
        moods: initialTastes.moods,
      }}
      saving={saving}
      onSave={(next) =>
        onSave({
          broad: next.broad,
          genres: next.genres,
          moods: next.moods,
        })
      }
      onSkip={onSkip}
      showSelectedBadge
      cancelPlacement="footer"
      cancelLabel="Cancel / Return"
      showTabZeroCount
      footerNote="Synced privately to your Google Drive"
      submitLabel="ENTER THE LIBRARY →"
      savingLabel="SAVING TO DRIVE..."
      submitSound="whoosh"
      errorFallback="Could not save reading tastes."
      theme={LITERATURE_THEME}
    />
  );
}
