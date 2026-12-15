"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { audioEngine } from "@/lib/audio-engine";
import { pickSurpriseBook } from "@/lib/catalog-utils";
import type { CatalogBook } from "@/types/catalog";
import type { LibraryState } from "@/types/state";

export function useSurpriseChoreography(params: {
  books: CatalogBook[];
  state: LibraryState | null;
  onSelectBook: (book: CatalogBook | null) => void;
}) {
  const { books, state, onSelectBook } = params;
  const [zoomTrigger, setZoomTrigger] = useState(0);
  const [litResultCount, setLitResultCount] = useState<number | null>(null);
  const [spotlightMode, setSpotlightMode] = useState(false);
  const [surpriseBuilding, setSurpriseBuilding] = useState(false);
  const [revealBook, setRevealBook] = useState<CatalogBook | null>(null);

  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const clearChoreographyTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearChoreographyTimers();
    };
  }, [clearChoreographyTimers]);

  const resetChoreography = useCallback(() => {
    clearChoreographyTimers();
    setSpotlightMode(false);
    setSurpriseBuilding(false);
    setLitResultCount(null);
  }, [clearChoreographyTimers]);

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

  const handleResetBookcase = useCallback(() => {
    resetChoreography();
    setZoomTrigger((n) => n + 1);
  }, [resetChoreography]);

  const startWingSurprise = useCallback(() => {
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
  }, [clearChoreographyTimers]);

  const endWingSurprise = useCallback(() => {
    clearChoreographyTimers();
    setSpotlightMode(false);
    setSurpriseBuilding(false);
  }, [clearChoreographyTimers]);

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
      onSelectBook(pick);
      return;
    }

    audioEngine.playWhoosh();
    onSelectBook(null);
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
  }, [books, state, clearChoreographyTimers, onSelectBook]);

  const handleRevealComplete = useCallback(
    (book: CatalogBook) => {
      clearChoreographyTimers();
      setRevealBook(null);
      setSpotlightMode(false);
      setSurpriseBuilding(false);
      onSelectBook(book);
    },
    [clearChoreographyTimers, onSelectBook]
  );

  return {
    zoomTrigger,
    litResultCount,
    spotlightMode,
    surpriseBuilding,
    revealBook,
    resetChoreography,
    handleStartSearchSequence,
    handleResetBookcase,
    startWingSurprise,
    endWingSurprise,
    handleSurpriseMe,
    handleRevealComplete,
  };
}
