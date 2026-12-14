"use client";

import { useState } from "react";
import { audioEngine } from "@/lib/audio-engine";
import {
  ART_MEDIUM_CATEGORIES,
  ART_MOVEMENTS,
  ART_SUBJECTS,
} from "@/types/art";
import type { ArtTastes } from "@/types/state";

interface ArtTastePickerProps {
  initialTastes?: ArtTastes;
  saving: boolean;
  onSave: (tastes: ArtTastes) => Promise<void>;
  onSkip?: () => void;
}

type ArtTabKey = "movements" | "mediums" | "subjects";

export function ArtTastePicker({
  initialTastes,
  saving,
  onSave,
  onSkip,
}: ArtTastePickerProps) {
  const [activeTab, setActiveTab] = useState<ArtTabKey>("movements");
  const [movements, setMovements] = useState<string[]>(
    initialTastes?.movements ?? []
  );
  const [mediums, setMediums] = useState<string[]>(
    initialTastes?.mediums ?? []
  );
  const [subjects, setSubjects] = useState<string[]>(
    initialTastes?.subjects ?? []
  );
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
        movements,
        mediums,
        subjects,
        completed: true,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save art tastes."
      );
    }
  };

  return (
    <section className="pixel-panel mx-auto flex h-[470px] w-full max-w-2xl flex-col border-[#9C7828] bg-[#1D0B10]/94 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-pixel text-[9px] text-[#F4C44E]">
            THE GALLERY · CURATE YOUR ART TASTES
          </p>
          <h2 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
            WHAT DRAWS YOUR EYE?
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

      {/* 3-Tab Switcher */}
      <div className="mt-4 grid grid-cols-3 gap-2 border-b border-[#4A1C26] pb-3">
        {(
          [
            { key: "movements", label: "1. Movements", count: movements.length },
            { key: "mediums", label: "2. Mediums", count: mediums.length },
            { key: "subjects", label: "3. Subjects", count: subjects.length },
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
                  ? "border-[#F4C44E] bg-[#4A1C26] text-[#F4C44E]"
                  : "border-[#4A1C26] bg-[#14070A] text-[#B8A88A] hover:border-[#9C7828]"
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

      {/* Scrollable Option Chips */}
      <div className="mt-4 flex-1 overflow-y-auto pr-1">
        {activeTab === "movements" && (
          <div className="flex flex-wrap gap-2">
            {ART_MOVEMENTS.map((mv) => {
              const active = movements.includes(mv);
              return (
                <button
                  key={mv}
                  type="button"
                  onClick={() => toggleItem(movements, setMovements, mv)}
                  className={`border px-3 py-2 text-xs transition-colors ${
                    active
                      ? "border-[#F4C44E] bg-[#5C1F2B] text-[#F4C44E]"
                      : "border-[#4A1C26] bg-[#14070A] text-[#F5EBD6] hover:border-[#F4C44E]"
                  }`}
                >
                  {active ? `✓ ${mv}` : mv}
                </button>
              );
            })}
          </div>
        )}

        {activeTab === "mediums" && (
          <div className="grid grid-cols-2 gap-2.5">
            {ART_MEDIUM_CATEGORIES.map((med) => {
              const active = mediums.includes(med);
              return (
                <button
                  key={med}
                  type="button"
                  onClick={() => toggleItem(mediums, setMediums, med)}
                  className={`border px-3 py-3 text-left text-xs transition-colors ${
                    active
                      ? "border-[#F4C44E] bg-[#5C1F2B] text-[#F4C44E]"
                      : "border-[#4A1C26] bg-[#14070A] text-[#F5EBD6] hover:border-[#F4C44E]"
                  }`}
                >
                  <span className="font-semibold">
                    {active ? `✓ ${med}` : med}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {activeTab === "subjects" && (
          <div className="flex flex-wrap gap-2">
            {ART_SUBJECTS.map((subj) => {
              const active = subjects.includes(subj);
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => toggleItem(subjects, setSubjects, subj)}
                  className={`border px-3 py-2 text-xs transition-colors ${
                    active
                      ? "border-[#F4C44E] bg-[#5C1F2B] text-[#F4C44E]"
                      : "border-[#4A1C26] bg-[#14070A] text-[#F5EBD6] hover:border-[#F4C44E]"
                  }`}
                >
                  {active ? `✓ ${subj}` : subj}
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

      {/* Pinned Footer */}
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#4A1C26] pt-4">
        <p className="text-[11px] text-[#B8A88A]">
          Fine Art only · saved to your Google Drive
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSubmit()}
          className="pixel-btn bg-[#9E2A2B] px-5 py-2.5 font-pixel text-[10px] text-[#F5EBD6]"
        >
          {saving ? "SAVING..." : "ENTER THE GALLERY →"}
        </button>
      </div>
    </section>
  );
}
