"use client";

// Gentle D Dorian study-room melody & bass (frequencies in Hz)
// D4=293.66, E4=329.63, F4=349.23, G4=392.00, A4=440.00, B4=493.88, C5=523.25, D5=587.33
const DORIAN_MELODY: Array<number | null> = [
  293.66, 349.23, 440.0, 523.25, 493.88, 440.0, 392.0, null,
  349.23, 440.0, 523.25, 587.33, 523.25, 493.88, 440.0, null,
  329.63, 392.0, 493.88, 440.0, 392.0, 349.23, 329.63, null,
  293.66, 329.63, 349.23, 440.0, 392.0, 349.23, 293.66, null,
];

const DORIAN_BASS: Array<number | null> = [
  146.83, null, null, null, 174.61, null, null, null,
  196.0, null, null, null, 164.81, null, null, null,
  130.81, null, null, null, 164.81, null, null, null,
  146.83, null, null, null, 110.0, null, null, null,
];

class AlexandriaAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private enabled = false;
  private externalPlaybackActive = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.055;
      this.bgmGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.11;
      this.sfxGain.connect(this.ctx.destination);
    }
    const state = this.ctx.state as AudioContextState | "interrupted";
    if (state === "suspended" || state === "interrupted") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private scheduleNote(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    destination: GainNode,
    peakGain: number,
    startOffsetSec = 0
  ) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + startOffsetSec;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next && !this.externalPlaybackActive) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
  }

  /**
   * Automatically pauses the 8-bit chiptune ambience while an external track
   * (LibriVox audiobook preview or Conservatory recording) is playing, and
   * resumes it cleanly when playback pauses or stops.
   */
  public setExternalPlaybackActive(active: boolean): void {
    this.externalPlaybackActive = active;
    if (active) {
      this.stopLoop();
    } else if (this.enabled) {
      this.startLoop();
    }
  }

  private startLoop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain) return;
    if (this.loopTimer) return;

    const stepMs = 340; // ~88 BPM eighth-note study pulse
    this.loopTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || !this.bgmGain) return;
      const idx = this.step % DORIAN_MELODY.length;
      const melodyFreq = DORIAN_MELODY[idx];
      const bassFreq = DORIAN_BASS[idx];

      if (melodyFreq) {
        this.scheduleNote(melodyFreq, 0.3, "triangle", this.bgmGain, 0.55);
      }
      if (bassFreq) {
        this.scheduleNote(bassFreq, 0.85, "sine", this.bgmGain, 0.7);
      }
      this.step++;
    }, stepMs);
  }

  private stopLoop(): void {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  public playClick(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    this.scheduleNote(660, 0.055, "square", this.sfxGain, 0.25);
  }

  public playWhoosh(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const notes = [293.66, 392.0, 523.25];
    notes.forEach((n, i) => {
      this.scheduleNote(n, 0.09, "triangle", this.sfxGain!, 0.3, i * 0.045);
    });
  }

  public playSuccess(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.scheduleNote(n, 0.16, "triangle", this.sfxGain!, 0.4, i * 0.07);
    });
  }

  /**
   * Plays a Zelda-inspired legendary chest-opening build-up + triumphant
   * 8-bit brass fanfare while smoothly ducking the study-room loop.
   */
  public playFanfare(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.bgmGain) return;

    const now = ctx.currentTime;
    // Duck study-room BGM dramatically
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
    this.bgmGain.gain.linearRampToValueAtTime(0.006, now + 0.12);
    this.bgmGain.gain.setValueAtTime(0.006, now + 2.8);
    this.bgmGain.gain.linearRampToValueAtTime(0.055, now + 3.5);

    // Act 1: Rising chromatic suspense build-up (0.0s -> 1.15s)
    const suspenseSteps = [
      293.66, 311.13, 329.63, 349.23, 369.99, 392.0, 415.3, 440.0,
      466.16, 493.88, 523.25, 554.37,
    ];
    suspenseSteps.forEach((freq, i) => {
      const delay = i * 0.095;
      const intensity = 0.18 + i * 0.022;
      this.scheduleNote(freq, 0.11, "triangle", this.sfxGain!, intensity, delay);
      if (i >= 6) {
        this.scheduleNote(freq * 1.5, 0.09, "square", this.sfxGain!, intensity * 0.45, delay);
      }
    });

    // Act 2: LEGENDARY REVEAL — triumphant 4-note Zelda-style brassy fanfare (1.28s)
    const revealNotes: Array<{ freq: number; delay: number; dur: number; peak: number }> = [
      { freq: 587.33, delay: 1.28, dur: 0.16, peak: 0.36 }, // D5
      { freq: 659.25, delay: 1.43, dur: 0.16, peak: 0.38 }, // E5
      { freq: 739.99, delay: 1.58, dur: 0.16, peak: 0.42 }, // F#5
      { freq: 880.0, delay: 1.74, dur: 1.05, peak: 0.48 },  // A5 (hero hold!)
    ];

    for (const note of revealNotes) {
      this.scheduleNote(note.freq, note.dur, "square", this.sfxGain, note.peak, note.delay);
      this.scheduleNote(note.freq / 2, note.dur, "sawtooth", this.sfxGain, note.peak * 0.45, note.delay);
    }

    // Heroic harmony chord + sparkling shimmer on the final hold (1.74s)
    this.scheduleNote(587.33, 1.05, "triangle", this.sfxGain, 0.42, 1.74); // D5
    this.scheduleNote(739.99, 1.05, "triangle", this.sfxGain, 0.36, 1.74); // F#5
    this.scheduleNote(146.83, 1.15, "sine", this.sfxGain, 0.55, 1.74);     // D3 bass boom
    this.scheduleNote(1174.66, 0.4, "square", this.sfxGain, 0.24, 1.92);   // D6 sparkle
    this.scheduleNote(1479.98, 0.5, "square", this.sfxGain, 0.22, 2.06);   // F#6 sparkle
    this.scheduleNote(1760.0, 0.7, "triangle", this.sfxGain, 0.26, 2.2);   // A6 sparkle
  }
}

export const audioEngine = new AlexandriaAudioEngine();
