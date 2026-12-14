"use client";

import { useState } from "react";
import { audioEngine } from "@/lib/audio-engine";

export interface TasteOption {
  label: string;
  count?: number;
}

export interface TasteTabConfig<K extends string> {
  key: K;
  label: string;
  options: TasteOption[];
  description?: string;
  max?: number;
  layout?: "wrap" | "grid";
}

export interface TastePickerTheme {
  panelClassName: string;
  tabRowClassName: string;
  tabButtonBaseClassName: string;
  tabActiveClassName: string;
  tabInactiveClassName: string;
  viewportClassName: string;
  chipBaseClassName: string;
  chipActiveClassName: string;
  chipInactiveClassName: string;
  footerClassName: string;
  submitButtonClassName: string;
}

export interface GenericTastePickerProps<K extends string> {
  eyebrow: string;
  title: string;
  tabs: readonly TasteTabConfig<K>[];
  initialSelections: Record<K, string[]>;
  saving: boolean;
  onSave: (selections: Record<K, string[]>) => Promise<void>;
  onSkip?: () => void;
  showSelectedBadge?: boolean;
  cancelPlacement?: "header" | "footer";
  cancelLabel?: string;
  showTabZeroCount?: boolean;
  chipCheckmark?: boolean;
  footerNote: string;
  submitLabel: string;
  savingLabel: string;
  submitSound: "whoosh" | "success";
  errorFallback: string;
  theme: TastePickerTheme;
}

export function GenericTastePicker<K extends string>({
  eyebrow,
  title,
  tabs,
  initialSelections,
  saving,
  onSave,
  onSkip,
  showSelectedBadge = false,
  cancelPlacement = "header",
  cancelLabel = "Cancel",
  showTabZeroCount = false,
  chipCheckmark = false,
  footerNote,
  submitLabel,
  savingLabel,
  submitSound,
  errorFallback,
  theme,
}: GenericTastePickerProps<K>) {
  const [activeTab, setActiveTab] = useState<K>(tabs[0].key);
  const [selections, setSelections] = useState<Record<K, string[]>>(() => {
    const copy = {} as Record<K, string[]>;
    for (const tab of tabs) {
      copy[tab.key] = [...(initialSelections[tab.key] ?? [])];
    }
    return copy;
  });
  const [error, setError] = useState<string | null>(null);

  const activeConfig = tabs.find((t) => t.key === activeTab) ?? tabs[0];
  const totalSelected = tabs.reduce(
    (sum, tab) => sum + (selections[tab.key]?.length ?? 0),
    0
  );

  const toggleItem = (tab: TasteTabConfig<K>, label: string) => {
    audioEngine.playClick();
    setSelections((prev) => {
      const list = prev[tab.key] ?? [];
      if (list.includes(label)) {
        return { ...prev, [tab.key]: list.filter((item) => item !== label) };
      }
      if (tab.max !== undefined && list.length >= tab.max) {
        return prev;
      }
      return { ...prev, [tab.key]: [...list, label] };
    });
  };

  const handleSubmit = async () => {
    setError(null);
    try {
      if (submitSound === "whoosh") {
        audioEngine.playWhoosh();
      } else {
        audioEngine.playSuccess();
      }
      await onSave(selections);
    } catch (err) {
      setError(err instanceof Error ? err.message : errorFallback);
    }
  };

  const activeSelected = selections[activeConfig.key] ?? [];

  return (
    <section className={theme.panelClassName}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-pixel text-[9px] text-[#F4C44E]">{eyebrow}</p>
          <h2 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
            {title}
          </h2>
        </div>

        {showSelectedBadge && (
          <span className="border border-[#472E1E] bg-[#120D0A] px-2.5 py-1 text-xs text-[#B8A88A]">
            Selected: <strong className="text-[#F4C44E]">{totalSelected}</strong>
          </span>
        )}

        {cancelPlacement === "header" && onSkip && (
          <button
            type="button"
            onClick={onSkip}
            disabled={saving}
            className="text-xs text-[#B8A88A] underline underline-offset-4 hover:text-[#F4C44E]"
          >
            {cancelLabel}
          </button>
        )}
      </div>

      {/* 3-Tab Switcher */}
      <div className={theme.tabRowClassName}>
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = selections[tab.key]?.length ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                audioEngine.playClick();
                setActiveTab(tab.key);
              }}
              className={`${theme.tabButtonBaseClassName} ${
                isActive ? theme.tabActiveClassName : theme.tabInactiveClassName
              }`}
            >
              {tab.label}
              {showTabZeroCount ? (
                <span> ({count})</span>
              ) : count > 0 ? (
                <span className="ml-1 text-[#F4C44E]">({count})</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Scrollable Option Chips */}
      <div className={theme.viewportClassName}>
        {activeConfig.description && (
          <p className="mb-3 text-xs text-[#B8A88A]">
            {activeConfig.description}
          </p>
        )}

        <div
          className={
            activeConfig.layout === "grid"
              ? "grid grid-cols-2 gap-2.5"
              : "flex flex-wrap gap-2"
          }
        >
          {activeConfig.options.map((option) => {
            const selected = activeSelected.includes(option.label);
            const isGrid = activeConfig.layout === "grid";
            return (
              <button
                key={option.label}
                type="button"
                onClick={() => toggleItem(activeConfig, option.label)}
                className={`${theme.chipBaseClassName} ${
                  isGrid ? "px-3 py-3 text-left" : ""
                } ${
                  selected
                    ? theme.chipActiveClassName
                    : theme.chipInactiveClassName
                }`}
              >
                <span className={isGrid ? "font-semibold" : undefined}>
                  {chipCheckmark && selected ? `✓ ${option.label}` : option.label}
                </span>
                {option.count !== undefined && (
                  <span className="ml-1.5 text-[11px] text-[#B8A88A]">
                    · {option.count}
                  </span>
                )}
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

      {/* Pinned Footer */}
      <div className={theme.footerClassName}>
        {cancelPlacement === "footer" && onSkip ? (
          <button
            type="button"
            onClick={onSkip}
            disabled={saving}
            className="text-xs text-[#B8A88A] underline underline-offset-4 hover:text-[#F5EBD6]"
          >
            {cancelLabel}
          </button>
        ) : (
          <span className="text-[11px] text-[#B8A88A] sm:text-xs">
            {footerNote}
          </span>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSubmit()}
          className={theme.submitButtonClassName}
        >
          {saving ? savingLabel : submitLabel}
        </button>
      </div>
    </section>
  );
}
