"use client";

import { useEffect, useRef, useState } from "react";

interface CatHallwayCutsceneProps {
  onComplete: () => void;
}

/**
 * Plays a lightweight Web Audio 8-bit soundtrack synced to the hallway pursuit:
 * - Secret discovery chime at 0s
 * - Subtle rhythmic dungeon footsteps + eerie echoing motif during the walk
 * - Soft phosphor harmonic swell as the Temple of Chimes doorway appears
 */
function startCutsceneAudio(): () => void {
  if (typeof window === "undefined") return () => {};
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx: AudioContext | null = null;
  const timers: ReturnType<typeof setTimeout>[] = [];

  try {
    ctx = new AudioCtx();
    const state = ctx.state as AudioContextState | "interrupted";
    if (state === "suspended" || state === "interrupted") {
      void ctx.resume();
    }

    const playTone = (
      freq: number,
      dur: number,
      type: OscillatorType,
      gainPeak: number,
      delaySec = 0
    ) => {
      if (!ctx) return;
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    };

    // 1) Classic 8-bit secret-passage discovery chime (0.0s)
    const chime = [392.0, 369.99, 311.13, 220.0, 207.65, 329.63, 415.3, 523.25];
    chime.forEach((f, i) => {
      playTone(f, 0.22, "triangle", 0.08, i * 0.11);
    });

    // 2) Soft muffled stone footsteps + eerie hallway notes (1.7s -> 6.4s)
    const walkNotes = [293.66, 311.13, 440.0, 349.23, 311.13, 293.66, 440.0, 466.16];
    for (let step = 0; step < 11; step++) {
      const tMs = 1750 + step * 430;
      timers.push(
        setTimeout(() => {
          // Soft low stone footstep thud
          playTone(step % 2 === 0 ? 86 : 78, 0.09, "triangle", 0.07);
          if (step % 2 === 0) {
            const note = walkNotes[(step / 2) % walkNotes.length];
            playTone(note, 0.55, "sine", 0.045, 0.04);
          }
        }, tMs)
      );
    }

    // 3) Phosphor doorway harmonic swell (6.4s)
    timers.push(
      setTimeout(() => {
        playTone(293.66, 1.8, "triangle", 0.055, 0);
        playTone(440.0, 1.8, "sine", 0.05, 0.12);
        playTone(587.33, 1.8, "triangle", 0.05, 0.25);
        playTone(880.0, 1.6, "sine", 0.035, 0.4);
      }, 6400)
    );
  } catch {
    // Ignore audio errors if blocked
  }

  return () => {
    for (const t of timers) clearTimeout(t);
    if (ctx) {
      void ctx.close();
      ctx = null;
    }
  };
}

/**
 * Draws the 8-bit white cat on the low-res pixel canvas (320x180) so it pops
 * crisply against the dark stone hallway and flickering candlelight.
 * Supports facing away (walking down the corridor) or glancing back at the player.
 */
function drawPixelCat(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  scale: number,
  walkPhase: number,
  lookBack: boolean
) {
  const s = scale;
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(cx + x * s),
      Math.round(footY + y * s),
      Math.max(1, Math.round(w * s)),
      Math.max(1, Math.round(h * s))
    );
  };

  // Subtle ground shadow
  px(-6, -1, 12, 2, "rgba(0,0,0,0.5)");

  const bob = Math.sin(walkPhase * Math.PI * 2) > 0 ? -0.6 : 0;
  const tailSway = Math.sin(walkPhase * Math.PI * 2) * 1.4;
  const leftStep = Math.sin(walkPhase * Math.PI * 2) > 0 ? -1 : 0;
  const rightStep = Math.sin(walkPhase * Math.PI * 2) <= 0 ? -1 : 0;

  // Tail curving upward (warm ivory white with soft silver-cream shadow)
  px(3 + tailSway * 0.4, -7 + bob, 2, 3, "#D8D0C5");
  px(4 + tailSway * 0.8, -10 + bob, 2, 3, "#EFE9DF");
  px(3 + tailSway, -12 + bob, 2, 2, "#FFFFFF");

  // Legs
  px(-4, -3 + leftStep * 0.7, 2, 3, "#DDD5C8");
  px(1, -3 + rightStep * 0.7, 2, 3, "#DDD5C8");
  px(-4, -1 + leftStep * 0.7, 2, 1, "#FFFFFF");
  px(1, -1 + rightStep * 0.7, 2, 1, "#FFFFFF");

  // Body
  px(-5, -7 + bob, 9, 4.5, "#EFE9DF");
  px(-4, -6.5 + bob, 7, 2.2, "#FFFFFF"); // bright white back highlight
  px(-5, -3.5 + bob, 9, 1, "#CFC6B8"); // subtle underside shading

  // Head + pointed ears
  px(-4, -11.5 + bob, 7, 4.5, "#F7F3EC");
  px(-4, -13.5 + bob, 2, 2, "#FFFFFF");
  px(1, -13.5 + bob, 2, 2, "#FFFFFF");

  if (lookBack) {
    // Soft pink inner ears + bright golden eyes glancing back at you!
    px(-3.3, -12.8 + bob, 1, 1, "#E5A3A3");
    px(1.3, -12.8 + bob, 1, 1, "#E5A3A3");
    // Tiny dark eye sockets so golden eyes stand out cleanly on white fur
    px(-3.3, -10.3 + bob, 1.8, 1.8, "#1E1916");
    px(0.5, -10.3 + bob, 1.8, 1.8, "#1E1916");
    px(-3, -10 + bob, 1.2, 1.2, "#F4C44E");
    px(0.8, -10 + bob, 1.2, 1.2, "#F4C44E");
    px(-1, -8.8 + bob, 1, 0.9, "#E5A3A3");
  } else {
    // Subtle phosphor-cyan rim on ear tips from the distant doorway
    px(-4, -13.5 + bob, 2, 0.7, "rgba(94, 234, 212, 0.55)");
    px(1, -13.5 + bob, 2, 0.7, "rgba(94, 234, 212, 0.55)");
  }
}

/**
 * Full-screen extended 8-bit canvas cutscene:
 * 1) Secret bookcase panel slides open, cat beckons and hops inside
 * 2) First-person pursuit following the cat down a candlelit dark stone hallway
 * 3) Approaching the glowing phosphor-cyan doorway of The Temple of Chimes
 */
export function CatHallwayCutscene({ onComplete }: CatHallwayCutsceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const [caption, setCaption] = useState("A hidden panel clicks open...");

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    // Honor prefers-reduced-motion
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const t = setTimeout(() => finish(), 450);
      return () => clearTimeout(t);
    }

    const stopAudio = startCutsceneAudio();
    const startTime = performance.now();
    const TOTAL_MS = 8400;
    let rafId = 0;

    const render = () => {
      const elapsed = performance.now() - startTime;
      const t = Math.min(1, elapsed / TOTAL_MS);

      // Update atmospheric RPG captions
      if (elapsed < 1900) {
        setCaption("A hidden panel slides open behind the shelves...");
      } else if (elapsed < 4400) {
        setCaption("The white cat glances back, beckoning you down the hall...");
      } else if (elapsed < 6500) {
        setCaption("Flickering sconces line the forgotten subterranean corridor...");
      } else {
        setCaption("A strange phosphor glow hums beyond the arch...");
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          // Crisp low-res 8-bit internal canvas (320x180)
          const W = canvas.width;
          const H = canvas.height;
          const cx = W / 2;
          const cy = H / 2 - 4;

          ctx.fillStyle = "#050507";
          ctx.fillRect(0, 0, W, H);

          // ---- ACT 1 (0.0s - 1.8s): Secret Bookcase Slides Open ----
          if (elapsed < 1850) {
            const p = elapsed / 1850;
            const slide = Math.min(1, p * 1.45);
            const openHalfW = Math.round(slide * 58);

            // Dark passageway revealed behind the bookcase
            ctx.fillStyle = "#08070B";
            ctx.fillRect(cx - openHalfW, 18, openHalfW * 2, H - 36);

            // Faint distant cyan hint inside the dark passage
            const glowGrad = ctx.createRadialGradient(cx, cy + 8, 2, cx, cy + 8, 52);
            glowGrad.addColorStop(0, "rgba(94, 234, 212, 0.22)");
            glowGrad.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = glowGrad;
            ctx.fillRect(cx - openHalfW, 18, openHalfW * 2, H - 36);

            // Left & right wooden bookcase halves sliding apart
            const drawBookcaseSide = (startX: number, width: number) => {
              if (width <= 0) return;
              ctx.fillStyle = "#2A1B12";
              ctx.fillRect(startX, 0, width, H);
              // Shelves & colored pixel book spines
              const spineColors = ["#6E2626", "#234B3A", "#2C3E5D", "#785322", "#4E2B4B"];
              for (let row = 0; row < 5; row++) {
                const sy = 10 + row * 34;
                ctx.fillStyle = "#180F0A";
                ctx.fillRect(startX, sy + 26, width, 5);
                for (let bx = startX + 3; bx < startX + width - 6; bx += 8) {
                  const col = spineColors[Math.abs(bx + row * 7) % spineColors.length];
                  ctx.fillStyle = col;
                  ctx.fillRect(bx, sy + 4, 6, 22);
                  ctx.fillStyle = "rgba(244,196,78,0.45)";
                  ctx.fillRect(bx + 1, sy + 8, 4, 2);
                }
              }
              // Gold trim along the split seam
              ctx.fillStyle = "#6E5221";
              ctx.fillRect(startX, 0, 2, H);
              ctx.fillRect(startX + width - 2, 0, 2, H);
            };

            drawBookcaseSide(0, cx - openHalfW);
            drawBookcaseSide(cx + openHalfW, W - (cx + openHalfW));

            // Cat hops into the opening and looks back
            if (p > 0.22) {
              const catP = Math.min(1, (p - 0.22) / 0.78);
              const catScale = 2.6 - catP * 0.65;
              const catFootY = H - 24 - catP * 14;
              const lookBack = catP < 0.72;
              drawPixelCat(ctx, cx, catFootY, catScale, catP * 2.5, lookBack);

              // Tiny "!" / "♪" above cat when it first turns
              if (catP > 0.12 && catP < 0.55) {
                ctx.fillStyle = "#F4C44E";
                ctx.fillRect(cx - 1, catFootY - 36, 2, 6);
                ctx.fillRect(cx - 1, catFootY - 28, 2, 2);
              }
            }
          } else {
            // ---- ACT 2 & 3 (1.85s - 8.4s): First-Person Dark Stone Hallway Pursuit ----
            const hallElapsed = elapsed - 1850;
            const hallDur = TOTAL_MS - 1850; // 6550ms
            const hp = Math.min(1, hallElapsed / hallDur);

            // Subtle walking head-bob
            const bobY = Math.sin(hp * Math.PI * 16) * (hp < 0.88 ? 2.2 : 0.6);
            const vcy = cy + bobY;

            // Perspective corridor walls & flagstones
            const endBoxW = 26 + Math.pow(hp, 2.2) * 145;
            const endBoxH = 34 + Math.pow(hp, 2.2) * 112;
            const endL = cx - endBoxW / 2;
            const endR = cx + endBoxW / 2;
            const endT = vcy - endBoxH / 2;
            const endB = vcy + endBoxH / 2;

            // Ceiling
            ctx.fillStyle = "#0C0B0E";
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(W, 0);
            ctx.lineTo(endR, endT);
            ctx.lineTo(endL, endT);
            ctx.closePath();
            ctx.fill();

            // Floor
            ctx.fillStyle = "#121014";
            ctx.beginPath();
            ctx.moveTo(0, H);
            ctx.lineTo(W, H);
            ctx.lineTo(endR, endB);
            ctx.lineTo(endL, endB);
            ctx.closePath();
            ctx.fill();

            // Left & right stone walls
            ctx.fillStyle = "#171419";
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(endL, endT);
            ctx.lineTo(endL, endB);
            ctx.lineTo(0, H);
            ctx.closePath();
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(W, 0);
            ctx.lineTo(endR, endT);
            ctx.lineTo(endR, endB);
            ctx.lineTo(W, H);
            ctx.closePath();
            ctx.fill();

            // Passing perspective stone archway ribs + wall sconces rushing toward camera
            const travel = hp * 7.2;
            const RIB_COUNT = 8;
            for (let r = RIB_COUNT - 1; r >= 0; r--) {
              // z in (0.05 .. 1.0), where 1.0 is closest to camera
              const zRaw = ((r - (travel % 1) + RIB_COUNT) % RIB_COUNT) / RIB_COUNT;
              const z = Math.pow(zRaw, 1.85);
              if (z < 0.04) continue;

              const rxL = endL - endL * z;
              const rxR = endR + (W - endR) * z;
              const ryT = endT - endT * z;
              const ryB = endB + (H - endB) * z;

              // Stone archway rib frame
              ctx.strokeStyle = `rgba(52, 45, 56, ${(0.25 + z * 0.65).toFixed(2)})`;
              ctx.lineWidth = Math.max(1, Math.round(z * 4));
              ctx.strokeRect(rxL, ryT, rxR - rxL, ryB - ryT);

              // Floor flagstone horizontal seam
              ctx.fillStyle = `rgba(38, 33, 42, ${(0.25 + z * 0.5).toFixed(2)})`;
              ctx.fillRect(rxL, ryB, rxR - rxL, Math.max(1, Math.round(z * 2)));

              // Flickering wall sconces on alternating ribs
              if (r % 2 === 0 && z > 0.1 && z < 0.92) {
                const sconceY = ryT + (ryB - ryT) * 0.42;
                const flk = 0.8 + 0.2 * Math.sin(elapsed * 0.018 + r * 3);
                const rad = Math.max(6, z * 34);

                for (const sx of [rxL + 3 * z, rxR - 3 * z]) {
                  const glow = ctx.createRadialGradient(sx, sconceY, 1, sx, sconceY, rad);
                  glow.addColorStop(0, `rgba(244, 196, 78, ${(0.45 * z * flk).toFixed(2)})`);
                  glow.addColorStop(0.5, `rgba(196, 118, 38, ${(0.18 * z).toFixed(2)})`);
                  glow.addColorStop(1, "rgba(0,0,0,0)");
                  ctx.fillStyle = glow;
                  ctx.fillRect(sx - rad, sconceY - rad, rad * 2, rad * 2);

                  // Pixel flame + brass bracket
                  const fSize = Math.max(1, Math.round(z * 3.5));
                  ctx.fillStyle = "#FFF7D6";
                  ctx.fillRect(Math.round(sx - fSize / 2), Math.round(sconceY - fSize), fSize, fSize);
                  ctx.fillStyle = "#F4C44E";
                  ctx.fillRect(Math.round(sx - fSize / 2), Math.round(sconceY), fSize, fSize);
                  ctx.fillStyle = "#6E5221";
                  ctx.fillRect(Math.round(sx - fSize / 2), Math.round(sconceY + fSize), fSize, Math.max(1, Math.round(fSize * 1.4)));
                }
              }
            }

            // Distant Arched Doorway of The Temple of Chimes at the end of the corridor
            const doorGlowIntensity = 0.2 + hp * 0.8;
            const doorGrad = ctx.createRadialGradient(
              cx,
              vcy,
              2,
              cx,
              vcy,
              Math.max(24, endBoxW * 1.25)
            );
            doorGrad.addColorStop(
              0,
              `rgba(94, 234, 212, ${(0.65 * doorGlowIntensity).toFixed(2)})`
            );
            doorGrad.addColorStop(
              0.45,
              `rgba(45, 212, 191, ${(0.22 * doorGlowIntensity).toFixed(2)})`
            );
            doorGrad.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = doorGrad;
            ctx.fillRect(0, 0, W, H);

            // Archway interior showing faint silhouette of the antique brass organ pipes!
            ctx.fillStyle = "#081412";
            ctx.fillRect(endL, endT, endBoxW, endBoxH);

            // Mini brass organ pipes peeking through the archway
            const miniPipes = 9;
            const mpW = Math.max(1, (endBoxW - 8) / miniPipes);
            for (let p = 0; p < miniPipes; p++) {
              const dist = Math.abs(p - 4) / 4;
              const ph = endBoxH * (0.72 - dist * dist * 0.28);
              const px = endL + 4 + p * mpW;
              ctx.fillStyle = hp > 0.72 ? "#5EEAD4" : "#6E5529";
              ctx.fillRect(Math.round(px), Math.round(endB - ph), Math.max(1, Math.floor(mpW - 1)), Math.round(ph));
            }

            // Stone arch frame around the doorway
            ctx.strokeStyle = "#5EEAD4";
            ctx.globalAlpha = 0.35 + hp * 0.5;
            ctx.lineWidth = 2;
            ctx.strokeRect(endL, endT, endBoxW, endBoxH);
            ctx.globalAlpha = 1;

            // Phosphor light spilling onto the flagstones from the doorway
            ctx.fillStyle = `rgba(94, 234, 212, ${(0.08 + hp * 0.14).toFixed(2)})`;
            ctx.beginPath();
            ctx.moveTo(endL, endB);
            ctx.lineTo(endR, endB);
            ctx.lineTo(cx + endBoxW * 0.9, H);
            ctx.lineTo(cx - endBoxW * 0.9, H);
            ctx.closePath();
            ctx.fill();

            // ---- Our Pixel Cat Leading the Way Ahead of You ----
            // Cat pauses twice to look back at you (around hp 0.28..0.40 and 0.62..0.72),
            // then bounds right into the glowing Temple of Chimes doorway!
            if (hp < 0.92) {
              const lookBack =
                (hp > 0.24 && hp < 0.37) || (hp > 0.58 && hp < 0.69);
              const catDepth =
                hp < 0.75
                  ? 0.42 + Math.sin(hp * Math.PI * 3) * 0.04
                  : 0.42 - ((hp - 0.75) / 0.17) * 0.36;
              const catFootY = endB + (H - endB) * catDepth;
              const catScale = 1.0 + catDepth * 2.1;
              const catWalk = lookBack ? 0 : hp * 16;

              drawPixelCat(ctx, cx, catFootY, catScale, catWalk, lookBack);
            }

            // Final phosphor bloom transition into The Temple of Chimes (last 12%)
            if (hp > 0.85) {
              const fade = (hp - 0.85) / 0.15;
              ctx.fillStyle = `rgba(6, 14, 13, ${Math.min(1, fade).toFixed(2)})`;
              ctx.fillRect(0, 0, W, H);
            }
          }

          // Subtle retro CRT scanlines across the whole cutscene
          ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
          for (let y = 0; y < H; y += 2) {
            ctx.fillRect(0, y, W, 1);
          }
        }
      }

      if (t >= 1) {
        finish();
        return;
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      stopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Following the library cat to The Temple of Chimes"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050507] text-[#F5EBD6]"
    >
      <canvas
        ref={canvasRef}
        width={320}
        height={180}
        className="h-full w-full object-cover"
        style={{ imageRendering: "pixelated" }}
      />

      {/* RPG Dialogue Caption Box at Bottom */}
      <div className="pointer-events-none fixed bottom-8 left-1/2 z-10 w-[min(92vw,540px)] -translate-x-1/2 border-2 border-[#5EEAD4]/60 bg-[#080E0D]/88 px-4 py-3 text-center shadow-[0_8px_32px_rgba(0,0,0,0.9)]">
        <p className="font-pixel text-[9px] leading-relaxed tracking-wide text-[#F5EBD6] sm:text-[10px]">
          {caption}
        </p>
      </div>

      {/* Subtle Skip Button */}
      <button
        type="button"
        onClick={finish}
        className="fixed right-4 top-4 z-10 border border-[#9C7828]/50 bg-[#120D0A]/80 px-3 py-1.5 font-pixel text-[8px] text-[#B8A88A] transition hover:border-[#5EEAD4] hover:text-[#5EEAD4]"
      >
        SKIP ⏭
      </button>
    </div>
  );
}
