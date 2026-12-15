"use client";

import { useState } from "react";
import { audioEngine } from "@/lib/audio-engine";
import { MUSIC_ERAS, MUSIC_INSTRUMENTS, MUSIC_MOODS } from "@/types/music";
import type { MusicTastes } from "@/types/state";

interface MusicTastePickerProps {
  initialTastes?: MusicTastes;
  saving: boolean;
  onSave: (tastes: MusicTastes) => Promise<void>;
  onSkip?: () => void;
}

type MusicTabKey = "eras" | "instruments" | "moods";

export function MusicTastePicker({
  initialTastes,
  saving,
  onSave,
  onSkip,
}: MusicTastePickerProps) {
  const [activeTab, setActiveTab] = useState<MusicTabKey>("eras");
  const [eras, setEras] = useState<string[]>(initialTastes?.eras ?? []);
  const [instruments, setInstruments] = useState<string[]>(
    initialTastes?.instruments ?? []
  );
  const [moods, setMoods] = useState<string[]>(initialTastes?.moods ?? []);
  const [error, setError] = useState<string | null>(null);

  const toggleItem = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => {
    audioEngine.playClick();
    setter(
      list.includes(value) ? list.filter((i) => i !== value) : [...list, value]
    );
  };

  const handleSubmit = async () => {
    setError(null);
    try {
      audioEngine.playSuccess();
      await onSave({
        eras,
        instruments,
        moods,
        completed: true,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save music tastes."
      );
    }
  };

  return (
    <section className="pixel-panel mx-auto flex h-[470px] w-full max-w-2xl flex-col border-[#9C7828] bg-[#131C15]/94 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-pixel text-[9px] text-[#F4C44E]">
            THE CONSERVATORY · CURATE YOUR MUSIC TASTES
          </p>
          <h2 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
            WHAT DO YOU LOVE TO HEAR &amp; PLAY?
          </h2>
        </div>
        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="text-xs text-[#B8A88A] underline underline-offset-4 hover:text-[#F4C44E]"
          >
            Cancel
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 border-b border-[#2D4032] pb-3">
        {(
          [
            { key: "eras", label: "1. Eras", count: eras.length },
            { key: "instruments", label: "2. Instruments", count: instruments.length },
            { key: "moods", label: "3. Moods", count: moods.length },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                audioEngine.playClick();
                setActiveTab(tab.key);
              }}
              className={`border px-2 py-2 text-center font-pixel text-[8px] transition-colors sm:text-[9px] ${
                active
                  ? "border-[#F4C44E] bg-[#24382A] text-[#F4C44E]"
                  : "border-[#2D4032] bg-[#0D140F] text-[#B8A88A] hover:border-[#9C7828]"
              }`}
            >
              {tab.label}
              {tab.count > 0 && (
                <span className="ml-1 text-[#F4C44E]">({tab.count})</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex-1 overflow-y-auto pr-1">
        {activeTab === "eras" && (
          <div className="flex flex-wrap gap-2">
            {MUSIC_ERAS.map((era) => {
              const active = eras.includes(era);
              return (
                <button
                  key={era}
                  type="button"
                  onClick={() => toggleItem(eras, setEras, era)}
                  className={`border px-3 py-2 text-xs transition-colors ${
                    active
                      ? "border-[#F4C44E] bg-[#24382A] text-[#F4C44E]"
                      : "border-[#2D4032] bg-[#0D140F] text-[#F5EBD6] hover:border-[#F4C44E]"
                  }`}
                >
                  {active ? `✓ ${era}` : era}
                </button>
              );
            })}
          </div>
        )}

        {activeTab === "instruments" && (
          <div className="flex flex-wrap gap-2">
            {MUSIC_INSTRUMENTS.map((inst) => {
              const active = instruments.includes(inst);
              return (
                <button
                  key={inst}
                  type="button"
                  onClick={() => toggleItem(instruments, setInstruments, inst)}
                  className={`border px-3 py-2 text-xs transition-colors ${
                    active
                      ? "border-[#F4C44E] bg-[#24382A] text-[#F4C44E]"
                      : "border-[#2D4032] bg-[#0D140F] text-[#F5EBD6] hover:border-[#F4C44E]"
                  }`}
                >
                  {active ? `✓ ${inst}` : inst}
                </button>
              );
            })}
          </div>
        )}

        {activeTab === "moods" && (
          <div className="flex flex-wrap gap-2">
            {MUSIC_MOODS.map((mood) => {
              const active = moods.includes(mood);
              return (
                <button
                  key={mood}
                  type="button"
                  onClick={() => toggleItem(moods, setMoods, mood)}
                  className={`border px-3 py-2 text-xs transition-colors ${
                    active
                      ? "border-[#F4C44E] bg-[#24382A] text-[#F4C44E]"
                      : "border-[#2D4032] bg-[#0D140F] text-[#F5EBD6] hover:border-[#F4C44E]"
                  }`}
                >
                  {active ? `✓ ${mood}` : mood}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <p className="mt-3 border border-[#9E2A2B] bg-[#3B1212]/80 px-3 py-2 text-xs text-[#F5EBD6]">
          {error}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#2D4032] pt-4">
        <p className="text-[11px] text-[#B8A88A]">
          Recordings + Mutopia Sheet Music · saved to Google Drive
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSubmit()}
          className="pixel-btn bg-[#2D6A4F] px-5 py-2.5 font-pixel text-[10px] text-[#F5EBD6]"
        >
          {saving ? "SAVING..." : "ENTER THE CONSERVATORY →"}
        </button>
      </div>
    </section>
  );
}
