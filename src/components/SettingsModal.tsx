"use client";

import { useCallback, useEffect, useState } from "react";
import { audioEngine } from "@/lib/audio-engine";
import type {
  LibraryState,
  PatchStateInput,
  WingFolderKey,
} from "@/types/state";

type FolderTarget = "root" | WingFolderKey;

const FOLDER_TARGET_META: Array<{
  key: FolderTarget;
  label: string;
  defaultPath: string;
}> = [
  { key: "root", label: "Root Library", defaultPath: "/Alexandria" },
  { key: "books", label: "Books · Ebooks", defaultPath: "/Alexandria/Books/Ebooks" },
  { key: "audio", label: "Music · MP3s", defaultPath: "/Alexandria/Music/MP3s" },
  { key: "sheetMusic", label: "Music · Sheet Music", defaultPath: "/Alexandria/Music/Sheet Music" },
  { key: "art", label: "Art (by Medium)", defaultPath: "/Alexandria/Art/<Medium>" },
];

interface DriveFolderItem {
  id: string;
  name: string;
}

interface BreadcrumbEntry {
  id: string;
  name: string;
}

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
  const [driveFolderId, setDriveFolderId] = useState(state.driveFolderId ?? "");
  const [driveFolderName, setDriveFolderName] = useState(
    state.driveFolderName ?? ""
  );
  const [activeTarget, setActiveTarget] = useState<FolderTarget | null>(null);
  const [savingWingFolder, setSavingWingFolder] = useState(false);

  // Inline Drive folder browser state
  const pickerOpen = activeTarget !== null;
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbEntry[]>([
    { id: "root", name: "My Drive" },
  ]);
  const [folders, setFolders] = useState<DriveFolderItem[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const currentParent = breadcrumbs[breadcrumbs.length - 1];

  const loadFolders = useCallback(async (parentId: string) => {
    setLoadingFolders(true);
    setFolderError(null);
    try {
      const res = await fetch(
        `/api/v1/drive/folders?parentId=${encodeURIComponent(parentId)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const body = (await res.json().catch(() => null)) as
        | { folders?: DriveFolderItem[]; error?: { message?: string } }
        | null;

      if (!res.ok) {
        setFolderError(
          body?.error?.message ?? "Failed to load Google Drive folders."
        );
        setFolders([]);
        return;
      }

      setFolders(body?.folders ?? []);
    } catch {
      setFolderError("Network error while loading Google Drive folders.");
      setFolders([]);
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !pickerOpen) return;
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void loadFolders(currentParent.id);
      }
    });
    return () => {
      active = false;
    };
  }, [open, pickerOpen, currentParent.id, loadFolders]);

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

  const handleCreateFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;

    setCreatingFolder(true);
    setFolderError(null);
    try {
      const res = await fetch("/api/v1/drive/folders", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          parentId: currentParent.id,
        }),
      });

      const body = (await res.json().catch(() => null)) as
        | { folder?: DriveFolderItem; error?: { message?: string } }
        | null;

      if (!res.ok || !body?.folder) {
        setFolderError(
          body?.error?.message ?? "Failed to create folder in Google Drive."
        );
        return;
      }

      audioEngine.playSuccess();
      setNewFolderName("");
      const created = body.folder;
      const fullPath =
        currentParent.id === "root"
          ? created.name
          : `${breadcrumbs.slice(1).map((b) => b.name).join("/")}/${created.name}`;
      await applySelectedFolder(created.id, fullPath);
      await loadFolders(currentParent.id);
    } catch {
      setFolderError("Network error while creating folder.");
    } finally {
      setCreatingFolder(false);
    }
  };

  const applySelectedFolder = async (folderId: string, fullPath: string) => {
    if (!activeTarget || activeTarget === "root") {
      setDriveFolderId(folderId);
      setDriveFolderName(fullPath);
      setActiveTarget(null);
      return;
    }

    setSavingWingFolder(true);
    try {
      await onSave({
        wingFolderAction: {
          wing: activeTarget,
          folderId,
          folderName: fullPath,
        },
      });
      audioEngine.playSuccess();
      setActiveTarget(null);
    } catch (err) {
      setFolderError(
        err instanceof Error ? err.message : "Failed to save folder override."
      );
    } finally {
      setSavingWingFolder(false);
    }
  };

  const handleSelectFolder = (folder: DriveFolderItem) => {
    audioEngine.playClick();
    const pathPrefix = breadcrumbs
      .slice(1)
      .map((b) => b.name)
      .join("/");
    const fullPath = pathPrefix ? `${pathPrefix}/${folder.name}` : folder.name;
    void applySelectedFolder(folder.id, fullPath);
  };

  const handleSelectCurrentParent = () => {
    if (currentParent.id === "root") return;
    audioEngine.playClick();
    const fullPath = breadcrumbs
      .slice(1)
      .map((b) => b.name)
      .join("/");
    void applySelectedFolder(currentParent.id, fullPath);
  };

  const handleResetTarget = async (target: FolderTarget) => {
    audioEngine.playClick();
    if (target === "root") {
      setDriveFolderId("");
      setDriveFolderName("");
      return;
    }
    setSavingWingFolder(true);
    try {
      await onSave({
        wingFolderAction: {
          wing: target,
          folderId: "",
          folderName: "",
        },
      });
    } finally {
      setSavingWingFolder(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    const trimmed = kindleEmail.trim().toLowerCase();
    if (trimmed && !trimmed.endsWith("@kindle.com")) {
      setError("Kindle address must end with @kindle.com (or leave blank for Drive-only).");
      return;
    }

    setSaving(true);
    try {
      await onSave({
        kindleEmail: trimmed,
        senderWhitelisted,
        driveFolderId,
        driveFolderName,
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

  const rootPrefix = driveFolderName ? `/${driveFolderName}` : "/Alexandria";

  const getTargetDisplay = (target: FolderTarget, defaultPath: string) => {
    if (target === "root") {
      return driveFolderName ? `/${driveFolderName}` : "/Alexandria (auto)";
    }
    const ref = state.wingFolders?.[target];
    if (ref?.isCustom && ref.name) {
      return `/${ref.name} (custom)`;
    }
    return defaultPath.replace(/^\/Alexandria/, rootPrefix);
  };

  const hasCustomOverride = (target: FolderTarget) => {
    if (target === "root") return Boolean(driveFolderId);
    return Boolean(state.wingFolders?.[target]?.isCustom);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Kindle and Google Drive Settings"
    >
      <div className="pixel-panel relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-5 sm:p-6">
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

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          {/* Google Drive Save Folders */}
          <div className="border-2 border-[#2D6A4F] bg-[#12261D]/75 p-3.5">
            <p className="font-pixel text-[9px] text-[#74C69D]">
              GOOGLE DRIVE SAVE FOLDERS
            </p>
            <p className="mt-1.5 text-xs text-[#B8A88A]">
              Auto-organized under <code className="text-[#B7E4C7]">{rootPrefix}</code> — customize any section below:
            </p>

            <div className="mt-3 space-y-2">
              {FOLDER_TARGET_META.map((item) => {
                const isPickingThis = activeTarget === item.key;
                const isCustom = hasCustomOverride(item.key);
                return (
                  <div
                    key={item.key}
                    className="flex flex-wrap items-center justify-between gap-2 border border-[#2D6A4F]/60 bg-[#0D1A14]/90 px-2.5 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-pixel text-[7px] text-[#74C69D]">
                        {item.label.toUpperCase()}
                      </p>
                      <code className="block truncate text-[11px] text-[#B7E4C7]">
                        {getTargetDisplay(item.key, item.defaultPath)}
                      </code>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isCustom && (
                        <button
                          type="button"
                          disabled={savingWingFolder}
                          onClick={() => void handleResetTarget(item.key)}
                          className="text-[10px] text-[#B8A88A] underline underline-offset-2 hover:text-[#F5EBD6]"
                        >
                          Auto
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingWingFolder}
                        onClick={() => {
                          audioEngine.playClick();
                          setActiveTarget((prev) =>
                            prev === item.key ? null : item.key
                          );
                        }}
                        className="pixel-btn bg-[#2D6A4F] px-2.5 py-1 font-pixel text-[8px] text-[#F5EBD6]"
                      >
                        {isPickingThis ? "HIDE" : "CHOOSE"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {pickerOpen && (
              <div className="mt-3 border border-[#472E1E] bg-[#120D0A] p-3">
                <p className="mb-2 font-pixel text-[8px] text-[#F4C44E]">
                  SELECTING FOLDER FOR:{" "}
                  {FOLDER_TARGET_META.find((m) => m.key === activeTarget)?.label.toUpperCase()}
                </p>
                {/* Breadcrumbs */}
                <div className="flex flex-wrap items-center gap-1 text-[11px] text-[#B8A88A]">
                  {breadcrumbs.map((crumb, idx) => (
                    <span key={crumb.id} className="flex items-center gap-1">
                      {idx > 0 && <span>/</span>}
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setBreadcrumbs((prev) => prev.slice(0, idx + 1));
                        }}
                        className={
                          idx === breadcrumbs.length - 1
                            ? "font-semibold text-[#F4C44E]"
                            : "underline underline-offset-2 hover:text-[#F5EBD6]"
                        }
                      >
                        {crumb.name}
                      </button>
                    </span>
                  ))}
                </div>

                {currentParent.id !== "root" && (
                  <button
                    type="button"
                    onClick={handleSelectCurrentParent}
                    className="mt-2 w-full border border-[#2D6A4F] bg-[#163628]/80 px-2.5 py-1.5 text-left text-xs text-[#B7E4C7] hover:bg-[#1E4735]"
                  >
                    ✓ Use this folder ({currentParent.name})
                  </button>
                )}

                {/* Folder list */}
                <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1">
                  {loadingFolders ? (
                    <p className="py-3 text-center text-xs text-[#B8A88A]">
                      Loading Google Drive folders...
                    </p>
                  ) : folderError ? (
                    <p className="border border-[#9E2A2B] bg-[#3B1212]/80 px-2.5 py-2 text-xs text-[#F5EBD6]">
                      {folderError}
                    </p>
                  ) : folders.length === 0 ? (
                    <p className="py-3 text-center text-xs text-[#B8A88A]">
                      No subfolders here.
                    </p>
                  ) : (
                    folders.map((folder) => {
                      const isSelected = driveFolderId === folder.id;
                      return (
                        <div
                          key={folder.id}
                          className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 text-xs ${
                            isSelected
                              ? "border-[#74C69D] bg-[#163628]/70 text-[#F5EBD6]"
                              : "border-[#472E1E] bg-[#1C120B] text-[#F5EBD6]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playClick();
                              setBreadcrumbs((prev) => [
                                ...prev,
                                { id: folder.id, name: folder.name },
                              ]);
                            }}
                            className="flex-1 truncate text-left hover:text-[#F4C44E]"
                            title="Open folder"
                          >
                            📁 {folder.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectFolder(folder)}
                            className="shrink-0 border border-[#2D6A4F] bg-[#12261D] px-2 py-0.5 font-pixel text-[8px] text-[#74C69D] hover:bg-[#2D6A4F] hover:text-[#F5EBD6]"
                          >
                            {isSelected ? "SELECTED" : "SELECT"}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Create new folder */}
                <div className="mt-2.5 flex items-center gap-2 border-t border-[#472E1E] pt-2.5">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="New folder name..."
                    className="flex-1 border border-[#472E1E] bg-[#1C120B] px-2.5 py-1.5 text-xs text-[#F5EBD6] placeholder-[#B8A88A]/50 focus:border-[#F4C44E] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={creatingFolder || !newFolderName.trim()}
                    onClick={() => void handleCreateFolder()}
                    className="pixel-btn shrink-0 bg-[#2A1B12] px-2.5 py-1.5 font-pixel text-[8px] text-[#F4C44E] disabled:opacity-50"
                  >
                    {creatingFolder ? "..." : "+ NEW"}
                  </button>
                </div>
              </div>
            )}

            <p className="mt-2 text-[11px] text-[#B8A88A]">
              Library state stays synced in <code>/Alexandria/library-state.json</code> ·{" "}
              {state.tbr.length} TBR · {Object.keys(state.sent).length} delivered
            </p>
          </div>

          {/* Optional Kindle Configuration */}
          <div className="border-2 border-[#472E1E] bg-[#120D0A]/85 p-3.5 space-y-3.5">
            <div className="flex items-center justify-between">
              <p className="font-pixel text-[9px] text-[#F4C44E]">
                KINDLE DELIVERY (OPTIONAL)
              </p>
              <span className="text-[11px] text-[#B8A88A]">
                Skip if Drive-only
              </span>
            </div>

            <div>
              <p className="text-xs leading-relaxed text-[#B8A88A]">
                If you use Kindle, add this relay address to your Amazon{" "}
                <strong className="text-[#F5EBD6]">
                  Approved Personal Document E-mail List
                </strong>
                :
              </p>
              <div className="mt-2 flex items-center gap-2">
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

            <div>
              <label
                htmlFor="kindle-email-input"
                className="block font-pixel text-[9px] text-[#F4C44E]"
              >
                YOUR @KINDLE.COM ADDRESS
              </label>
              <input
                id="kindle-email-input"
                type="email"
                value={kindleEmail}
                onChange={(e) => setKindleEmail(e.target.value)}
                placeholder="reader_name@kindle.com (optional)"
                className="mt-2 w-full border-2 border-[#472E1E] bg-[#120D0A] px-3 py-2.5 text-sm text-[#F5EBD6] placeholder-[#B8A88A]/50 focus:border-[#F4C44E] focus:outline-none"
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
