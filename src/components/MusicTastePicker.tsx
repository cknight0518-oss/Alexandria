"use client";

import {
  GenericTastePicker,
  type TastePickerTheme,
  type TasteTabConfig,
} from "@/components/GenericTastePicker";
import { MUSIC_ERAS, MUSIC_INSTRUMENTS, MUSIC_MOODS } from "@/types/music";
import type { MusicTastes } from "@/types/state";

type MusicTabKey = "eras" | "instruments" | "moods";

interface MusicTastePickerProps {
  initialTastes?: MusicTastes;
  saving: boolean;
  onSave: (tastes: MusicTastes) => Promise<void>;
  onSkip?: () => void;
}

const MUSIC_TABS: readonly TasteTabConfig<MusicTabKey>[] = [
  {
    key: "eras",
    label: "1. Eras",
    options: MUSIC_ERAS.map((label) => ({ label })),
  },
  {
    key: "instruments",
    label: "2. Instruments",
    options: MUSIC_INSTRUMENTS.map((label) => ({ label })),
  },
  {
    key: "moods",
    label: "3. Moods",
    options: MUSIC_MOODS.map((label) => ({ label })),
  },
];

const MUSIC_THEME: TastePickerTheme = {
  panelClassName:
    "pixel-panel mx-auto flex h-[470px] w-full max-w-2xl flex-col border-[#9C7828] bg-[#131C15]/94 p-5 sm:p-6",
  tabRowClassName: "mt-4 grid grid-cols-3 gap-2 border-b border-[#2D4032] pb-3",
  tabButtonBaseClassName:
    "border px-2 py-2 text-center font-pixel text-[8px] transition-colors sm:text-[9px]",
  tabActiveClassName: "border-[#F4C44E] bg-[#24382A] text-[#F4C44E]",
  tabInactiveClassName:
    "border-[#2D4032] bg-[#0D140F] text-[#B8A88A] hover:border-[#9C7828]",
  viewportClassName: "mt-4 flex-1 overflow-y-auto pr-1",
  chipBaseClassName: "border px-3 py-2 text-xs transition-colors",
  chipActiveClassName: "border-[#F4C44E] bg-[#24382A] text-[#F4C44E]",
  chipInactiveClassName:
    "border-[#2D4032] bg-[#0D140F] text-[#F5EBD6] hover:border-[#F4C44E]",
  footerClassName:
    "mt-4 flex items-center justify-between gap-3 border-t border-[#2D4032] pt-4",
  submitButtonClassName:
    "pixel-btn bg-[#2D6A4F] px-5 py-2.5 font-pixel text-[10px] text-[#F5EBD6]",
};

export function MusicTastePicker({
  initialTastes,
  saving,
  onSave,
  onSkip,
}: MusicTastePickerProps) {
  return (
    <GenericTastePicker<MusicTabKey>
      eyebrow="THE CONSERVATORY · CURATE YOUR MUSIC TASTES"
      title="WHAT DO YOU LOVE TO HEAR & PLAY?"
      tabs={MUSIC_TABS}
      initialSelections={{
        eras: initialTastes?.eras ?? [],
        instruments: initialTastes?.instruments ?? [],
        moods: initialTastes?.moods ?? [],
      }}
      saving={saving}
      onSave={(next) =>
        onSave({
          eras: next.eras,
          instruments: next.instruments,
          moods: next.moods,
          completed: true,
        })
      }
      onSkip={onSkip}
      cancelPlacement="header"
      chipCheckmark
      footerNote="Recordings + Mutopia Sheet Music · saved to Google Drive"
      submitLabel="ENTER THE CONSERVATORY →"
      savingLabel="SAVING..."
      submitSound="success"
      errorFallback="Could not save music tastes."
      theme={MUSIC_THEME}
    />
  );
}
