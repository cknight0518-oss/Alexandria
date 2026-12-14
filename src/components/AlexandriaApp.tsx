"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { SessionProvider, useSession } from "next-auth/react";
import { ArtTastePicker } from "@/components/ArtTastePicker";
import { AudioPlayerProvider } from "@/components/AudioPlayerProvider";
import { AuthGateCard } from "@/components/AuthGateCard";
import { BookDetailModal } from "@/components/BookDetailModal";
import { CatalogProvider, useCatalog } from "@/components/CatalogProvider";
import { CatHallwayCutscene } from "@/components/CatHallwayCutscene";
import { ConservatoryConsole } from "@/components/ConservatoryConsole";
import { GalleryConsole } from "@/components/GalleryConsole";
import {
  GrandLobbyBackdrop,
  GrandLobbyConsole,
  type LobbyDestinationWing,
  type LobbyTransitionPhase,
} from "@/components/GrandLobby";
import { GrandSearchConsole } from "@/components/GrandSearchConsole";
import { LibraryConsole } from "@/components/LibraryConsole";
import {
  LibraryStateProvider,
  useLibraryState,
} from "@/components/LibraryStateProvider";
import {
  LivingBookcase,
  type ReadingRoomFloor,
} from "@/components/LivingBookcase";
import {
  LivingConservatory,
  type ConservatoryRoom,
} from "@/components/LivingConservatory";
import { LivingGallery } from "@/components/LivingGallery";
import { MusicTastePicker } from "@/components/MusicTastePicker";
import { SettingsModal } from "@/components/SettingsModal";
import { TastePicker } from "@/components/TastePicker";
import { TomeRevealOverlay } from "@/components/TomeRevealOverlay";
import { TopHud, type ActiveWing } from "@/components/TopHud";
import { audioEngine } from "@/lib/audio-engine";
import { pickSurpriseBook } from "@/lib/catalog-utils";
import type { CatalogBook } from "@/types/catalog";
import type { LibriVoxMatchMap } from "@/types/literature";
import type { ArtTastes, MusicTastes, UserTastes } from "@/types/state";

const emptySubscribe = () => () => {};

function AlexandriaShell() {
  const { data: session, status: sessionStatus } = useSession();
  const authDenied = useSyncExternalStore(
    emptySubscribe,
    () =>
      new URLSearchParams(window.location.search).get("authError") ===
      "AccessDenied",
    () => false
  );

  const {
    books,
    librivoxMatches,
    facets,
    loading: catalogLoading,
    error: catalogError,
  } = useCatalog();

  const isAuthenticated = sessionStatus === "authenticated" && Boolean(session);
  const isAllowed = Boolean(session?.allowed);
  const hasRefreshError = session?.error === "RefreshTokenError";

  return (
    <LibraryStateProvider
      autoLoad={isAuthenticated && isAllowed && !hasRefreshError}
    >
      <AlexandriaWorkspace
        sessionStatus={sessionStatus}
        isAuthenticated={isAuthenticated}
        isAllowed={isAllowed}
        authDenied={authDenied}
        hasRefreshError={hasRefreshError}
        userEmail={session?.user?.email}
        books={books}
        librivoxMatches={librivoxMatches}
        facets={facets}
        catalogLoading={catalogLoading}
        catalogError={catalogError}
      />
    </LibraryStateProvider>
  );
}

interface WorkspaceProps {
  sessionStatus: "loading" | "authenticated" | "unauthenticated";
  isAuthenticated: boolean;
  isAllowed: boolean;
  authDenied: boolean;
  hasRefreshError: boolean;
  userEmail?: string | null;
  books: CatalogBook[];
  librivoxMatches: LibriVoxMatchMap;
  facets: ReturnType<typeof useCatalog>["facets"];
  catalogLoading: boolean;
  catalogError: string | null;
}

function AlexandriaWorkspace({
  sessionStatus,
  isAuthenticated,
  isAllowed,
  authDenied,
  hasRefreshError,
  userEmail,
  books,
  librivoxMatches,
  facets,
  catalogLoading,
  catalogError,
}: WorkspaceProps) {
  const router = useRouter();
  const [catPets, setCatPets] = useState(0);
  const [catBubble, setCatBubble] = useState<{ key: number; symbol: string; cyan?: boolean } | null>(null);
  const [showCatCutscene, setShowCatCutscene] = useState(false);
  const catResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const {
    status: stateStatus,
    state,
    senderAddress,
    error: stateError,
    refresh,
    patchState,
    applyState,
  } = useLibraryState();

  const [audioEnabled, setAudioEnabled] = useState(true);
  const [activeWing, setActiveWing] = useState<ActiveWing>("lobby");
  const [lobbyTransition, setLobbyTransition] =
    useState<LobbyTransitionPhase | null>(null);
  const [wingTransitionKey, setWingTransitionKey] = useState(0);
  const [grandSearchQuery, setGrandSearchQuery] = useState("");
  const [floor, setFloor] = useState<ReadingRoomFloor>("curated");
  const [conservatoryRoom, setConservatoryRoom] =
    useState<ConservatoryRoom>("recordings");
  const [vistaMode, setVistaMode] = useState(false);
  const [zoomTrigger, setZoomTrigger] = useState(0);
  const [litResultCount, setLitResultCount] = useState<number | null>(null);
  const [spotlightMode, setSpotlightMode] = useState(false);
  const [surpriseBuilding, setSurpriseBuilding] = useState(false);
  const [editingTastes, setEditingTastes] = useState(false);
  const [editingArtTastes, setEditingArtTastes] = useState(false);
  const [editingMusicTastes, setEditingMusicTastes] = useState(false);
  const [savingTastes, setSavingTastes] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState<CatalogBook | null>(null);
  const [revealBook, setRevealBook] = useState<CatalogBook | null>(null);

  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const clearChoreographyTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    audioEngine.setEnabled(true);

    // Browsers suspend AudioContext until the first user gesture; unlock automatically
    // on the first click/tap/keypress while audioEnabled is ON.
    const unlockAudio = () => {
      if (audioEngine.isEnabled()) {
        audioEngine.setEnabled(true);
      }
    };
    window.addEventListener("pointerdown", unlockAudio, { passive: true });
    window.addEventListener("keydown", unlockAudio, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      clearChoreographyTimers();
      audioEngine.setEnabled(false);
    };
  }, [clearChoreographyTimers]);

  const handleToggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    audioEngine.setEnabled(next);
    if (next) {
      audioEngine.playClick();
    }
  };

  // Search choreography: 0ms silky 60fps zoom -> 540ms spines illuminate
  const handleStartSearchSequence = useCallback(
    (resultCount: number) => {
      clearChoreographyTimers();
      setSpotlightMode(false);
      setSurpriseBuilding(false);
      setLitResultCount(null);
      setZoomTrigger((n) => n + 1);

      const t1 = setTimeout(() => {
        setLitResultCount(resultCount);
      }, 540);
      timersRef.current.push(t1);
    },
    [clearChoreographyTimers]
  );

  const isRoomWing = (w: ActiveWing): w is LobbyDestinationWing =>
    w === "literature" || w === "art" || w === "music";

  const handleChangeWing = useCallback(
    (nextWing: ActiveWing) => {
      if (nextWing === activeWing && !lobbyTransition) return;
      clearChoreographyTimers();
      audioEngine.playWhoosh();
      setVistaMode(false);
      setSpotlightMode(false);
      setSurpriseBuilding(false);
      setLitResultCount(null);
      setSelectedBook(null);

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        setLobbyTransition(null);
        setActiveWing(nextWing);
        setWingTransitionKey((k) => k + 1);
        return;
      }

      // Case 1: Wing A -> Wing B:
      // Hide UI -> pull camera back out of Wing A into Grand Lobby -> immediately dive into Wing B!
      if (isRoomWing(activeWing) && isRoomWing(nextWing)) {
        setLobbyTransition({ mode: "pull_out", wing: activeWing });

        const tDive = setTimeout(() => {
          audioEngine.playWhoosh();
          setLobbyTransition({ mode: "dive_in", wing: nextWing });
        }, 520);

        const tLand = setTimeout(() => {
          setLobbyTransition(null);
          setActiveWing(nextWing);
          setWingTransitionKey((k) => k + 1);
        }, 1040);

        timersRef.current.push(tDive, tLand);
        return;
      }

      // Case 2: Wing A -> Lobby (or Grand Search):
      // Hide UI -> pull camera back out of Wing A into Grand Lobby!
      if (isRoomWing(activeWing) && !isRoomWing(nextWing)) {
        setLobbyTransition({ mode: "pull_out", wing: activeWing });
        const tLand = setTimeout(() => {
          setLobbyTransition(null);
          setActiveWing(nextWing);
          setWingTransitionKey((k) => k + 1);
        }, 520);
        timersRef.current.push(tLand);
        return;
      }

      // Case 3: Lobby (or Grand Search) -> Wing B:
      // Hide UI -> dive forward through Wing B's archway!
      if (!isRoomWing(activeWing) && isRoomWing(nextWing)) {
        setLobbyTransition({ mode: "dive_in", wing: nextWing });
        const tLand = setTimeout(() => {
          setLobbyTransition(null);
          setActiveWing(nextWing);
          setWingTransitionKey((k) => k + 1);
        }, 520);
        timersRef.current.push(tLand);
        return;
      }

      setLobbyTransition(null);
      setActiveWing(nextWing);
      setWingTransitionKey((k) => k + 1);
    },
    [activeWing, lobbyTransition, clearChoreographyTimers]
  );

  const handleGrandSearchFromLobby = useCallback(
    (q: string) => {
      setGrandSearchQuery(q);
      handleChangeWing("search");
    },
    [handleChangeWing]
  );

  const handleResetBookcase = useCallback(() => {
    clearChoreographyTimers();
    setSpotlightMode(false);
    setSurpriseBuilding(false);
    setLitResultCount(null);
    setZoomTrigger((n) => n + 1);
  }, [clearChoreographyTimers]);

  const handleChangeConservatoryRoom = useCallback(
    (nextRoom: ConservatoryRoom) => {
      clearChoreographyTimers();
      audioEngine.playWhoosh();
      setSpotlightMode(false);
      setSurpriseBuilding(false);
      setLitResultCount(null);
      setConservatoryRoom(nextRoom);
    },
    [clearChoreographyTimers]
  );

  const handleChangeFloor = useCallback(
    (nextFloor: ReadingRoomFloor) => {
      clearChoreographyTimers();
      audioEngine.playWhoosh();
      setVistaMode(false);
      setSpotlightMode(false);
      setSurpriseBuilding(false);
      setLitResultCount(null);
      setFloor(nextFloor);
    },
    [clearChoreographyTimers]
  );

  const handleSaveArtTastes = async (artTastes: ArtTastes) => {
    setSavingTastes(true);
    try {
      await patchState({ artTastes });
      setEditingArtTastes(false);
      handleResetBookcase();
    } finally {
      setSavingTastes(false);
    }
  };

  const handleSaveMusicTastes = async (musicTastes: MusicTastes) => {
    setSavingTastes(true);
    try {
      await patchState({ musicTastes });
      setEditingMusicTastes(false);
      handleResetBookcase();
    } finally {
      setSavingTastes(false);
    }
  };

  const handleToggleTbr = useCallback(
    async (slug: string) => {
      if (!state) return;
      audioEngine.playClick();
      const action = state.tbr.includes(slug) ? "remove" : "add";
      try {
        await patchState({ tbrAction: { slug, action } });
      } catch (err) {
        console.error("[Alexandria] Failed to toggle TBR:", err);
      }
    },
    [state, patchState]
  );

  const handleSaveTastes = async (tastes: UserTastes) => {
    setSavingTastes(true);
    try {
      await patchState({ tastes });
      setEditingTastes(false);
      handleResetBookcase();
    } finally {
      setSavingTastes(false);
    }
  };

  // Surprise Me choreography:
  // 0ms: hide foreground + silky 8-direction zoom
  // 640ms: single hero book spine slowly & brightly illuminates on the shelf
  // 1900ms: erupt into the Zelda-style Legendary Chest x10 Tome Reveal!
  const handleSurpriseMe = useCallback(() => {
    const pick = pickSurpriseBook(books, state);
    if (!pick) return;

    clearChoreographyTimers();

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setSelectedBook(pick);
      return;
    }

    audioEngine.playWhoosh();
    setSelectedBook(null);
    setRevealBook(null);
    setSpotlightMode(false);
    setLitResultCount(null);
    setSurpriseBuilding(true);
    setZoomTrigger((n) => n + 1);

    const tSpotlight = setTimeout(() => {
      setSpotlightMode(true);
    }, 640);

    const tReveal = setTimeout(() => {
      setRevealBook(pick);
    }, 1900);

    timersRef.current.push(tSpotlight, tReveal);
  }, [books, state, clearChoreographyTimers]);

  const handleRevealComplete = useCallback(
    (book: CatalogBook) => {
      clearChoreographyTimers();
      setRevealBook(null);
      setSpotlightMode(false);
      setSurpriseBuilding(false);
      setSelectedBook(book);
    },
    [clearChoreographyTimers]
  );

  const hasSavedTastes = Boolean(
    state &&
      (state.tastes.broad.length > 0 ||
        state.tastes.genres.length > 0 ||
        state.tastes.moods.length > 0)
  );

  const showTastePicker =
    activeWing === "literature" &&
    isAuthenticated &&
    isAllowed &&
    !hasRefreshError &&
    stateStatus === "ready" &&
    state !== null &&
    (!hasSavedTastes || editingTastes);

  const hasSavedArtTastes = Boolean(state?.artTastes?.completed);
  const showArtTastePicker =
    activeWing === "art" &&
    isAuthenticated &&
    isAllowed &&
    !hasRefreshError &&
    stateStatus === "ready" &&
    state !== null &&
    (!hasSavedArtTastes || editingArtTastes);

  const hasSavedMusicTastes = Boolean(state?.musicTastes?.completed);
  const showMusicTastePicker =
    activeWing === "music" &&
    isAuthenticated &&
    isAllowed &&
    !hasRefreshError &&
    stateStatus === "ready" &&
    state !== null &&
    (!hasSavedMusicTastes || editingMusicTastes);

  return (
    <div className="relative min-h-screen">
      {/* Wing-Specific Living 8-Bit Backdrop (z-index: 1; unmounts inactive wings for mobile GPU) */}
      {lobbyTransition || activeWing === "lobby" || activeWing === "search" ? (
        <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
          <GrandLobbyBackdrop transitionPhase={lobbyTransition} />
        </div>
      ) : (
        <div
          key={`${activeWing}-${wingTransitionKey}`}
          className="animate-wing-enter pointer-events-none fixed inset-0 z-[1] overflow-hidden"
        >
          {activeWing === "art" ? (
            <LivingGallery
              zoomTrigger={zoomTrigger}
              resultCount={litResultCount}
              spotlightMode={spotlightMode}
            />
          ) : activeWing === "music" ? (
            <LivingConservatory
              room={conservatoryRoom}
              zoomTrigger={zoomTrigger}
              resultCount={litResultCount}
              spotlightMode={spotlightMode}
            />
          ) : (
            <LivingBookcase
              floor={floor}
              vistaMode={vistaMode}
              zoomTrigger={zoomTrigger}
              resultCount={litResultCount}
              spotlightMode={spotlightMode}
              hideCat
            />
          )}
        </div>
      )}

      {/* Vista Mode Exit Pill */}
      {vistaMode && (
        <div className="fixed left-4 top-4 z-40">
          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              setVistaMode(false);
            }}
            className="pixel-btn bg-[#1E1019]/90 px-3.5 py-2 font-pixel text-[9px] text-[#F4C44E] shadow-[0_4px_20px_rgba(0,0,0,0.75)]"
          >
            ← RETURN TO LOFT
          </button>
        </div>
      )}

      {/* Top HUD Bar */}
      <div
        className={`transition-opacity duration-500 ${
          vistaMode ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <TopHud
          activeWing={activeWing}
          onChangeWing={handleChangeWing}
          isAuthenticated={isAuthenticated}
          isAllowed={isAllowed && !hasRefreshError}
          userEmail={userEmail}
          kindleConfigured={Boolean(state?.kindleEmail)}
          tbrCount={state?.tbr.length ?? 0}
          sentCount={Object.keys(state?.sent ?? {}).length}
          audioEnabled={audioEnabled}
          onToggleAudio={handleToggleAudio}
          onOpenSettings={() => {
            audioEngine.playClick();
            setSettingsOpen(true);
          }}
          onLogoClick={() => {
            setEditingTastes(false);
            setEditingArtTastes(false);
            setEditingMusicTastes(false);
            setSelectedBook(null);
            setVistaMode(false);
            handleChangeWing("lobby");
          }}
        />
      </div>

      {/* Foreground Interactive Layer */}
      <main
        className={`relative z-10 mx-auto flex min-h-[calc(100vh-56px)] max-w-6xl flex-col items-center justify-center px-4 py-8 transition-opacity duration-300 ${
          vistaMode || lobbyTransition !== null
            ? "pointer-events-none opacity-0"
            : "opacity-100"
        }`}
      >
        {sessionStatus === "loading" ? (
          <div className="pixel-panel px-6 py-5 text-center">
            <p className="font-pixel text-[10px] text-[#F4C44E]">
              LIGHTING THE LANTERNS...
            </p>
          </div>
        ) : !isAuthenticated ? (
          <AuthGateCard
            mode={authDenied ? "forbidden" : "unauthenticated"}
            catalogCount={books.length}
          />
        ) : !isAllowed ? (
          <AuthGateCard
            mode="forbidden"
            userEmail={userEmail}
            catalogCount={books.length}
          />
        ) : hasRefreshError || stateStatus === "unauthenticated" ? (
          <AuthGateCard
            mode="refresh_error"
            userEmail={userEmail}
            catalogCount={books.length}
          />
        ) : stateStatus === "forbidden" ? (
          <AuthGateCard
            mode="forbidden"
            userEmail={userEmail}
            catalogCount={books.length}
          />
        ) : stateStatus === "loading" || catalogLoading ? (
          <div className="pixel-panel px-6 py-5 text-center">
            <p className="font-pixel text-[10px] text-[#F4C44E]">
              OPENING YOUR PRIVATE SHELVES...
            </p>
            <p className="mt-2 text-xs text-[#B8A88A]">
              Syncing Google Drive state &amp; Standard Ebooks index
            </p>
          </div>
        ) : stateStatus === "error" || catalogError || !state ? (
          <div className="pixel-panel max-w-md p-6 text-center">
            <p className="font-pixel text-[10px] text-[#F4C44E]">
              ARCHIVE SYNC INTERRUPTED
            </p>
            <p className="mt-3 text-xs text-[#B8A88A]">
              {stateError ?? catalogError ?? "Could not load library state."}
            </p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="pixel-btn mt-4 bg-[#2A1B12] px-4 py-2 font-pixel text-[9px] text-[#F5EBD6]"
            >
              RETRY SYNC
            </button>
          </div>
        ) : activeWing === "lobby" ? (
          <GrandLobbyConsole
            bookCount={books.length}
            onEnterWing={(wing) => handleChangeWing(wing)}
            onGrandSearch={handleGrandSearchFromLobby}
          />
        ) : activeWing === "search" ? (
          <div className="w-full self-start">
            <GrandSearchConsole
              initialQuery={grandSearchQuery}
              books={books}
              state={state}
              onPatchState={patchState}
              onSelectBook={(book) => {
                audioEngine.playClick();
                setSelectedBook(book);
              }}
              onOpenWing={(wing) => handleChangeWing(wing)}
            />
          </div>
        ) : showTastePicker ? (
          <TastePicker
            facets={facets}
            initialTastes={state.tastes}
            saving={savingTastes}
            onSave={handleSaveTastes}
            onSkip={
              editingTastes ? () => setEditingTastes(false) : undefined
            }
          />
        ) : showArtTastePicker ? (
          <ArtTastePicker
            initialTastes={state.artTastes}
            saving={savingTastes}
            onSave={handleSaveArtTastes}
            onSkip={
              editingArtTastes ? () => setEditingArtTastes(false) : undefined
            }
          />
        ) : showMusicTastePicker ? (
          <MusicTastePicker
            initialTastes={state.musicTastes}
            saving={savingTastes}
            onSave={handleSaveMusicTastes}
            onSkip={
              editingMusicTastes ? () => setEditingMusicTastes(false) : undefined
            }
          />
        ) : activeWing === "music" ? (
          <div
            className={`w-full self-start transition-opacity duration-300 ${
              surpriseBuilding
                ? "pointer-events-none opacity-0"
                : "opacity-100"
            }`}
          >
            <ConservatoryConsole
              room={conservatoryRoom}
              onChangeRoom={handleChangeConservatoryRoom}
              state={state}
              kindleConfigured={Boolean(state.kindleEmail)}
              onPatchState={patchState}
              onStateUpdated={applyState}
              onOpenSettings={() => setSettingsOpen(true)}
              onStartSearchSequence={handleStartSearchSequence}
              onStartMusicSurprise={() => {
                clearChoreographyTimers();
                audioEngine.playWhoosh();
                setSpotlightMode(false);
                setLitResultCount(null);
                setSurpriseBuilding(true);
                setZoomTrigger((n) => n + 1);
                const tSpot = setTimeout(() => {
                  setSpotlightMode(true);
                }, 620);
                timersRef.current.push(tSpot);
              }}
              onEndMusicSurprise={() => {
                clearChoreographyTimers();
                setSpotlightMode(false);
                setSurpriseBuilding(false);
              }}
              onResetConservatory={handleResetBookcase}
              onEditMusicTastes={() => {
                audioEngine.playClick();
                setEditingMusicTastes(true);
              }}
            />
          </div>
        ) : activeWing === "art" ? (
          <div
            className={`w-full self-start transition-opacity duration-300 ${
              surpriseBuilding
                ? "pointer-events-none opacity-0"
                : "opacity-100"
            }`}
          >
            <GalleryConsole
              state={state}
              onPatchState={patchState}
              onStartSearchSequence={handleStartSearchSequence}
              onStartArtSurprise={() => {
                clearChoreographyTimers();
                audioEngine.playWhoosh();
                setSpotlightMode(false);
                setLitResultCount(null);
                setSurpriseBuilding(true);
                setZoomTrigger((n) => n + 1);
                const tSpot = setTimeout(() => {
                  setSpotlightMode(true);
                }, 620);
                timersRef.current.push(tSpot);
              }}
              onEndArtSurprise={() => {
                clearChoreographyTimers();
                setSpotlightMode(false);
                setSurpriseBuilding(false);
              }}
              onResetGallery={handleResetBookcase}
              onEditArtTastes={() => {
                audioEngine.playClick();
                setEditingArtTastes(true);
              }}
            />
          </div>
        ) : (
          <div
            className={`w-full self-start transition-opacity duration-300 ${
              surpriseBuilding
                ? "pointer-events-none opacity-0"
                : "opacity-100"
            }`}
          >
            <LibraryConsole
              floor={floor}
              onChangeFloor={handleChangeFloor}
              onEnterVista={() => setVistaMode(true)}
              books={books}
              librivoxMatches={librivoxMatches}
              facets={facets}
              state={state}
              kindleConfigured={Boolean(state.kindleEmail)}
              onStartSearchSequence={handleStartSearchSequence}
              onResetBookcase={handleResetBookcase}
              onSelectBook={(book) => {
                audioEngine.playClick();
                setSelectedBook(book);
              }}
              onToggleTbr={(slug) => void handleToggleTbr(slug)}
              onSurpriseMe={handleSurpriseMe}
              onEditTastes={() => {
                audioEngine.playClick();
                setEditingTastes(true);
              }}
              onOpenSettings={() => setSettingsOpen(true)}
              onStateUpdated={applyState}
            />
          </div>
        )}
      </main>

      {/* Interactive 8-bit White Library Cat (Main Floor Reading Room — 5 pets opens The Temple of Chimes) */}
      {activeWing === "literature" &&
        floor === "curated" &&
        !vistaMode &&
        !showCatCutscene &&
        isAuthenticated &&
        isAllowed &&
        !hasRefreshError && (
          <button
            type="button"
            aria-label="Pet the library cat"
            onClick={() => {
              audioEngine.playClick();
              if (catResetTimerRef.current) clearTimeout(catResetTimerRef.current);
              const next = catPets + 1;
              if (next >= 5) {
                setCatPets(0);
                setCatBubble(null);
                audioEngine.setExternalPlaybackActive(true);
                setShowCatCutscene(true);
                return;
              }
              setCatPets(next);
              const symbols = ["♥", "♪", "...", "◈"];
              setCatBubble({
                key: Date.now(),
                symbol: symbols[next - 1] ?? "♥",
                cyan: next === 4,
              });
              catResetTimerRef.current = setTimeout(() => {
                setCatPets(0);
                setCatBubble(null);
              }, 8000);
            }}
            className="group fixed bottom-3 right-5 z-30 cursor-pointer opacity-95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] transition-transform duration-150 hover:scale-105 active:scale-95"
          >
            {catBubble && (
              <span
                key={catBubble.key}
                className={`pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 font-pixel text-[10px] ${
                  catBubble.cyan
                    ? "text-[#5EEAD4] drop-shadow-[0_0_8px_#5EEAD4]"
                    : "text-[#F4C44E] drop-shadow-[0_0_6px_rgba(244,196,78,0.6)]"
                }`}
              >
                {catBubble.symbol}
              </span>
            )}
            <svg
              width="52"
              height="42"
              viewBox="0 0 13 11"
              shapeRendering="crispEdges"
              aria-hidden="true"
            >
              <rect x="2" y="1" width="2" height="2" fill="#FFFFFF" />
              <rect x="7" y="1" width="2" height="2" fill="#FFFFFF" />
              <rect x="3" y="2" width="1" height="1" fill="#E5A3A3" />
              <rect x="7" y="2" width="1" height="1" fill="#E5A3A3" />
              <rect x="2" y="3" width="7" height="4" fill="#F5EFE6" />
              <g className="animate-cat-blink">
                <rect
                  x="3"
                  y="4"
                  width="1"
                  height="1"
                  fill={catPets >= 4 ? "#5EEAD4" : "#241914"}
                />
                <rect
                  x="7"
                  y="4"
                  width="1"
                  height="1"
                  fill={catPets >= 4 ? "#5EEAD4" : "#241914"}
                />
              </g>
              <rect x="5" y="5" width="1" height="1" fill="#E5A3A3" />
              <rect x="3" y="7" width="7" height="3" fill="#EFE8DC" />
              <rect x="10" y="8" width="2" height="2" fill="#E5DDD0" />
              <rect x="11" y="6" width="1" height="2" fill="#FFFFFF" />
              <rect x="3" y="10" width="2" height="1" fill="#D4C9B8" />
              <rect x="7" y="10" width="2" height="1" fill="#D4C9B8" />
            </svg>
          </button>
        )}

      {/* Extended 8-Bit Hallway Pursuit Cutscene -> The Temple of Chimes */}
      {showCatCutscene && (
        <CatHallwayCutscene
          onComplete={() => {
            audioEngine.setExternalPlaybackActive(false);
            router.push("/chiptune");
          }}
        />
      )}

      {/* 3D Left-Hinged Tome Reveal Overlay */}
      <TomeRevealOverlay book={revealBook} onComplete={handleRevealComplete} />

      {/* Expanded Book Detail Modal */}
      <BookDetailModal
        key={selectedBook?.slug ?? "none"}
        book={selectedBook}
        inTbr={Boolean(selectedBook && state?.tbr.includes(selectedBook.slug))}
        sentRecord={selectedBook ? state?.sent[selectedBook.slug] : undefined}
        audiobookMatch={
          selectedBook ? librivoxMatches[selectedBook.slug] : undefined
        }
        kindleConfigured={Boolean(state?.kindleEmail)}
        driveFolderName={state?.wingFolders?.books?.name ?? state?.driveFolderName}
        onClose={() => setSelectedBook(null)}
        onToggleTbr={(slug) => void handleToggleTbr(slug)}
        onOpenSettings={() => setSettingsOpen(true)}
        onStateUpdated={applyState}
      />

      {/* Settings Modal */}
      {state && (
        <SettingsModal
          key={`${settingsOpen}-${state.kindleEmail}-${state.senderWhitelisted}-${state.driveFolderId ?? ""}`}
          open={settingsOpen}
          state={state}
          senderAddress={senderAddress}
          onClose={() => setSettingsOpen(false)}
          onSave={patchState}
        />
      )}
    </div>
  );
}

export function AlexandriaApp() {
  return (
    <SessionProvider refetchInterval={5 * 60}>
      <AudioPlayerProvider>
        <CatalogProvider>
          <AlexandriaShell />
        </CatalogProvider>
      </AudioPlayerProvider>
    </SessionProvider>
  );
}
