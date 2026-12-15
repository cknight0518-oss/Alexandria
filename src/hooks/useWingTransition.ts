"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LobbyDestinationWing,
  LobbyTransitionPhase,
} from "@/components/GrandLobby";
import type { ActiveWing } from "@/components/TopHud";
import { audioEngine } from "@/lib/audio-engine";

function isRoomWing(w: ActiveWing): w is LobbyDestinationWing {
  return w === "literature" || w === "art" || w === "music";
}

export function useWingTransition(options?: {
  onBeforeWingChange?: () => void;
}) {
  const onBeforeWingChange = options?.onBeforeWingChange;
  const [activeWing, setActiveWing] = useState<ActiveWing>("lobby");
  const [lobbyTransition, setLobbyTransition] =
    useState<LobbyTransitionPhase | null>(null);
  const [wingTransitionKey, setWingTransitionKey] = useState(0);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const clearTransitionTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearTransitionTimers();
    };
  }, [clearTransitionTimers]);

  const handleChangeWing = useCallback(
    (nextWing: ActiveWing) => {
      if (nextWing === activeWing && !lobbyTransition) return;
      clearTransitionTimers();
      onBeforeWingChange?.();
      audioEngine.playWhoosh();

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
    [activeWing, lobbyTransition, clearTransitionTimers, onBeforeWingChange]
  );

  return {
    activeWing,
    lobbyTransition,
    wingTransitionKey,
    handleChangeWing,
  };
}
