"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CatHallwayCutscene } from "@/components/CatHallwayCutscene";
import { audioEngine } from "@/lib/audio-engine";

interface LibraryCatButtonProps {
  visible: boolean;
}

/**
 * Interactive 8-bit white library cat in the Main Floor Reading Room.
 * Five pets triggers the hallway pursuit cutscene to The Temple of Chimes.
 */
export function LibraryCatButton({ visible }: LibraryCatButtonProps) {
  const router = useRouter();
  const [catPets, setCatPets] = useState(0);
  const [catBubble, setCatBubble] = useState<{
    key: number;
    symbol: string;
    cyan?: boolean;
  } | null>(null);
  const [showCatCutscene, setShowCatCutscene] = useState(false);
  const catResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (catResetTimerRef.current) clearTimeout(catResetTimerRef.current);
    };
  }, []);

  return (
    <>
      {visible && !showCatCutscene && (
        <button
          type="button"
          aria-label="Pet the library cat"
          onClick={() => {
            audioEngine.playClick();
            if (catResetTimerRef.current) {
              clearTimeout(catResetTimerRef.current);
            }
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

      {showCatCutscene && (
        <CatHallwayCutscene
          onComplete={() => {
            audioEngine.setExternalPlaybackActive(false);
            router.push("/chiptune");
          }}
        />
      )}
    </>
  );
}
