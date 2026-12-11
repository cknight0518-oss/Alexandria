"use client";

import { useState } from "react";
import { audioEngine } from "@/lib/audio-engine";
import type { LibraryState, PatchStateInput } from "@/types/state";

interface SettingsModalProps {
  open: boolean;
  state: LibraryState;
  senderAddress: string;
  onClose: () => void;
  onSave: (patch: PatchStateInput) => Promise<LibraryState>;
}

export function SettingsModal({
  open,
  state,
  senderAddress,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [kindleEmail, setKindleEmail] = useState(state.kindleEmail);
  const [senderWhitelisted, setSenderWhitelisted] = useState(
    state.senderWhitelisted
  );
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!open) return null;

  const handleCopySender = async () => {
    if (!senderAddress) return;
    try {
      await navigator.clipboard.writeText(senderAddress);
      audioEngine.playClick();
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    const trimmed = kindleEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.endsWith("@kindle.com")) {
      setError("Please enter a valid @kindle.com address.");
      return;
    }

    setSaving(true);
    try {
      await onSave({
        kindleEmail: trimmed,
        senderWhitelisted,
      });
      audioEngine.playSuccess();
      setSavedNotice(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save settings."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Kindle and Google Drive Settings"
    >
      <div className="pixel-panel relative w-full max-w-lg p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-pixel text-[9px] text-[#F4C44E]">
              DELIVERY CONFIGURATION
            </p>
            <h2 className="mt-1 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
              ⚙ KINDLE &amp; GOOGLE DRIVE
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn bg-[#2A1B12] px-2.5 py-1 font-pixel text-[9px] text-[#B8A88A] hover:text-[#F5EBD6]"
          >
            ESC
          </button>
        </div>

        {/* Step 1: Whitelist relay address */}
        <div className="mt-5 border-2 border-[#472E1E] bg-[#120D0A]/85 p-3.5">
          <p className="font-pixel text-[9px] text-[#F4C44E]">
            1. APPROVE ALEXANDRIA IN AMAZON
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#B8A88A]">
            Add this relay address to your Amazon{" "}
            <strong className="text-[#F5EBD6]">
              Approved Personal Document E-mail List
            </strong>{" "}
            so Kindle accepts deliveries:
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <code className="flex-1 overflow-x-auto border border-[#472E1E] bg-[#1C120B] px-2.5 py-2 text-xs text-[#F4C44E]">
              {senderAddress || "(SMTP_USER not set)"}
            </code>
            <button
              type="button"
              onClick={() => void handleCopySender()}
              disabled={!senderAddress}
              className="pixel-btn shrink-0 bg-[#2A1B12] px-3 py-2 font-pixel text-[9px] text-[#F5EBD6]"
            >
              {copied ? "COPIED!" : "COPY"}
            </button>
          </div>
        </div>

        {/* Step 2: Kindle address form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="kindle-email-input"
              className="block font-pixel text-[9px] text-[#F4C44E]"
            >
              2. YOUR @KINDLE.COM ADDRESS
            </label>
            <input
              id="kindle-email-input"
              type="email"
              value={kindleEmail}
              onChange={(e) => setKindleEmail(e.target.value)}
              placeholder="reader_name@kindle.com"
              className="mt-2 w-full border-2 border-[#472E1E] bg-[#120D0A] px-3 py-2.5 text-sm text-[#F5EBD6] placeholder-[#B8A88A]/50 focus:border-[#F4C44E] focus:outline-none"
              required
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#F5EBD6]">
            <input
              type="checkbox"
              checked={senderWhitelisted}
              onChange={(e) => setSenderWhitelisted(e.target.checked)}
              className="h-4 w-4 accent-[#F4C44E]"
            />
            <span>
              I have added the relay email to my Amazon Approved List
            </span>
          </label>

          {/* Drive Sync Status */}
          <div className="border border-[#2D6A4F] bg-[#12261D]/70 px-3 py-2.5 text-xs text-[#F5EBD6]">
            <div className="flex items-center justify-between">
              <span className="font-pixel text-[9px] text-[#74C69D]">
                ● GOOGLE DRIVE SYNC ACTIVE
              </span>
              <span className="text-[#B8A88A]">/Standard Ebooks</span>
            </div>
            <p className="mt-1 text-[11px] text-[#B8A88A]">
              State stored in <code>library-state.json</code> ·{" "}
              {state.tbr.length} TBR · {Object.keys(state.sent).length} delivered
            </p>
          </div>

          {error && (
            <p className="border border-[#9E2A2B] bg-[#3B1212]/85 px-3 py-2 text-xs text-[#F5EBD6]">
              {error}
            </p>
          )}

          {savedNotice && (
            <p className="border border-[#2D6A4F] bg-[#163628]/90 px-3 py-2 text-xs text-[#B7E4C7]">
              Saved to your Google Drive library state!
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="pixel-btn bg-[#2A1B12] px-4 py-2.5 font-pixel text-[9px] text-[#B8A88A]"
            >
              CLOSE
            </button>
            <button
              type="submit"
              disabled={saving}
              className="pixel-btn bg-[#2D6A4F] px-4 py-2.5 font-pixel text-[9px] text-[#F5EBD6]"
            >
              {saving ? "SAVING..." : "SAVE SETTINGS"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
