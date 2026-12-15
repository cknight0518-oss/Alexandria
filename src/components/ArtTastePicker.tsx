"use client";

import {
  GenericTastePicker,
  type TastePickerTheme,
  type TasteTabConfig,
} from "@/components/GenericTastePicker";
import {
  ART_MEDIUM_CATEGORIES,
  ART_MOVEMENTS,
  ART_SUBJECTS,
} from "@/types/art";
import type { ArtTastes } from "@/types/state";

type ArtTabKey = "movements" | "mediums" | "subjects";

interface ArtTastePickerProps {
  initialTastes?: ArtTastes;
  saving: boolean;
  onSave: (tastes: ArtTastes) => Promise<void>;
  onSkip?: () => void;
}

const ART_TABS: readonly TasteTabConfig<ArtTabKey>[] = [
  {
    key: "movements",
    label: "1. Movements",
    options: ART_MOVEMENTS.map((label) => ({ label })),
  },
  {
    key: "mediums",
    label: "2. Mediums",
    layout: "grid",
    options: ART_MEDIUM_CATEGORIES.map((label) => ({ label })),
  },
  {
    key: "subjects",
    label: "3. Subjects",
    options: ART_SUBJECTS.map((label) => ({ label })),
  },
];

const ART_THEME: TastePickerTheme = {
  panelClassName:
    "pixel-panel mx-auto flex h-[470px] w-full max-w-2xl flex-col border-[#9C7828] bg-[#1D0B10]/94 p-5 sm:p-6",
  tabRowClassName: "mt-4 grid grid-cols-3 gap-2 border-b border-[#4A1C26] pb-3",
  tabButtonBaseClassName:
    "border px-2 py-2 text-center font-pixel text-[8px] transition-colors sm:text-[9px]",
  tabActiveClassName: "border-[#F4C44E] bg-[#4A1C26] text-[#F4C44E]",
  tabInactiveClassName:
    "border-[#4A1C26] bg-[#14070A] text-[#B8A88A] hover:border-[#9C7828]",
  viewportClassName: "mt-4 flex-1 overflow-y-auto pr-1",
  chipBaseClassName: "border px-3 py-2 text-xs transition-colors",
  chipActiveClassName: "border-[#F4C44E] bg-[#5C1F2B] text-[#F4C44E]",
  chipInactiveClassName:
    "border-[#4A1C26] bg-[#14070A] text-[#F5EBD6] hover:border-[#F4C44E]",
  footerClassName:
    "mt-4 flex items-center justify-between gap-3 border-t border-[#4A1C26] pt-4",
  submitButtonClassName:
    "pixel-btn bg-[#9E2A2B] px-5 py-2.5 font-pixel text-[10px] text-[#F5EBD6]",
};

export function ArtTastePicker({
  initialTastes,
  saving,
  onSave,
  onSkip,
}: ArtTastePickerProps) {
  return (
    <GenericTastePicker<ArtTabKey>
      eyebrow="THE GALLERY · CURATE YOUR ART TASTES"
      title="WHAT DRAWS YOUR EYE?"
      tabs={ART_TABS}
      initialSelections={{
        movements: initialTastes?.movements ?? [],
        mediums: initialTastes?.mediums ?? [],
        subjects: initialTastes?.subjects ?? [],
      }}
      saving={saving}
      onSave={(next) =>
        onSave({
          movements: next.movements,
          mediums: next.mediums,
          subjects: next.subjects,
          completed: true,
        })
      }
      onSkip={onSkip}
      cancelPlacement="header"
      chipCheckmark
      footerNote="Fine Art only · saved to your Google Drive"
      submitLabel="ENTER THE GALLERY →"
      savingLabel="SAVING..."
      submitSound="success"
      errorFallback="Could not save art tastes."
      theme={ART_THEME}
    />
  );
}
