"use client";

/**
 * Standalone, zero-dependency Standard MIDI File (SMF) parser + 8-bit Web Audio
 * chiptune synthesizer for the isolated /chiptune prototype.
 */

export type ChipPreset = "nes" | "gameboy" | "harpsichord" | "cozy";

export interface MidiNote {
  midi: number; // 0..127
  time: number; // start time in seconds
  duration: number; // duration in seconds
  velocity: number; // 0..1
  channel: number; // 0..15 (9 = percussion)
  track: number;
}

export interface DrumBeat {
  time: number; // exact song-time in seconds (converted via the MIDI's own tempo map)
  stepInBar: number;
  stepsPerBar: number;
}

export interface ParsedMidi {
  notes: MidiNote[];
  drumBeats: DrumBeat[];
  duration: number;
  trackCount: number;
  initialBpm: number;
}

interface RawNoteEvent {
  midi: number;
  tick: number;
  durationTicks: number;
  velocity: number;
  channel: number;
  track: number;
}

interface TempoEvent {
  tick: number;
  usPerQuarter: number; // microseconds per quarter note
}

export function midiNoteToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Parses a Standard MIDI File (Format 0 or Format 1) ArrayBuffer into a sorted
 * list of timed MidiNote events with accurate tempo-map conversion.
 */
export function parseMidi(buffer: ArrayBuffer): ParsedMidi {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let offset = 0;

  const readUint32 = (): number => {
    const val = view.getUint32(offset, false);
    offset += 4;
    return val;
  };
  const readUint16 = (): number => {
    const val = view.getUint16(offset, false);
    offset += 2;
    return val;
  };
  const readUint8 = (): number => bytes[offset++] ?? 0;

  const readVarLen = (limit: number): number => {
    let value = 0;
    for (let i = 0; i < 4 && offset < limit; i++) {
      const b = readUint8();
      value = (value << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return value;
  };

  // Validate MThd
  if (
    buffer.byteLength < 14 ||
    bytes[0] !== 0x4d ||
    bytes[1] !== 0x54 ||
    bytes[2] !== 0x68 ||
    bytes[3] !== 0x64
  ) {
    throw new Error("Invalid MIDI header (expected MThd)");
  }

  offset = 4;
  const headerLen = readUint32();
  const _format = readUint16();
  const trackCount = readUint16();
  const division = readUint16();
  offset = 8 + headerLen;

  // SMPTE division fallback (rare in Mutopia) vs standard PPQN
  const ticksPerQuarter =
    (division & 0x8000) === 0 ? Math.max(1, division) : 480;

  const tempoEvents: TempoEvent[] = [{ tick: 0, usPerQuarter: 500_000 }]; // 120 BPM default
  const timeSigEvents: Array<{ tick: number; numerator: number; denominator: number }> = [
    { tick: 0, numerator: 4, denominator: 4 },
  ];
  const rawNotes: RawNoteEvent[] = [];

  for (let t = 0; t < trackCount && offset + 8 <= bytes.length; t++) {
    const chunkId =
      String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
    offset += 4;
    const chunkLen = readUint32();
    const trackEnd = Math.min(bytes.length, offset + chunkLen);

    if (chunkId !== "MTrk") {
      offset = trackEnd;
      continue;
    }

    let tick = 0;
    let runningStatus = 0;
    // Key: `${channel}:${midi}` -> stack of active Note On events
    const active = new Map<string, Array<{ tick: number; velocity: number }>>();

    while (offset < trackEnd) {
      const delta = readVarLen(trackEnd);
      tick += delta;
      if (offset >= trackEnd) break;

      let status = bytes[offset];
      if (status < 0x80) {
        // Running status
        status = runningStatus;
      } else {
        offset++;
        if (status < 0xf0) {
          runningStatus = status;
        }
      }

      if (status === 0xff) {
        // Meta event
        if (offset >= trackEnd) break;
        const metaType = readUint8();
        const len = readVarLen(trackEnd);
        if (metaType === 0x51 && len === 3 && offset + 3 <= trackEnd) {
          const us =
            (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2];
          if (us > 0) {
            tempoEvents.push({ tick, usPerQuarter: us });
          }
        } else if (metaType === 0x58 && len >= 2 && offset + 2 <= trackEnd) {
          const num = bytes[offset];
          const den = 1 << bytes[offset + 1];
          if (num > 0 && den > 0) {
            timeSigEvents.push({ tick, numerator: num, denominator: den });
          }
        }
        offset = Math.min(trackEnd, offset + len);
        if (metaType === 0x2f) break; // End of Track
      } else if (status === 0xf0 || status === 0xf7) {
        // SysEx event
        const len = readVarLen(trackEnd);
        offset = Math.min(trackEnd, offset + len);
      } else {
        const type = status & 0xf0;
        const channel = status & 0x0f;

        if (type === 0x80 || type === 0x90) {
          if (offset + 2 > trackEnd) break;
          const midi = readUint8() & 0x7f;
          const vel = readUint8() & 0x7f;
          const key = `${channel}:${midi}`;

          if (type === 0x90 && vel > 0) {
            const list = active.get(key) ?? [];
            list.push({ tick, velocity: vel / 127 });
            active.set(key, list);
          } else {
            const list = active.get(key);
            const started = list?.shift();
            if (started) {
              rawNotes.push({
                midi,
                tick: started.tick,
                durationTicks: Math.max(1, tick - started.tick),
                velocity: started.velocity,
                channel,
                track: t,
              });
            }
          }
        } else if (
          type === 0xa0 ||
          type === 0xb0 ||
          type === 0xe0
        ) {
          offset = Math.min(trackEnd, offset + 2);
        } else if (type === 0xc0 || type === 0xd0) {
          offset = Math.min(trackEnd, offset + 1);
        } else {
          // Unknown status byte; bail out of this track safely
          break;
        }
      }
    }

    // Flush any dangling held notes
    for (const [key, list] of active.entries()) {
      const [chStr, midiStr] = key.split(":");
      const channel = Number(chStr);
      const midi = Number(midiStr);
      for (const started of list) {
        rawNotes.push({
          midi,
          tick: started.tick,
          durationTicks: Math.max(ticksPerQuarter / 2, tick - started.tick),
          velocity: started.velocity,
          channel,
          track: t,
        });
      }
    }

    offset = trackEnd;
  }

  // Sort and deduplicate tempo events by tick
  tempoEvents.sort((a, b) => a.tick - b.tick);
  const tempoMap: Array<{ tick: number; timeSec: number; usPerQuarter: number }> = [];
  let accumSec = 0;
  let lastTick = 0;
  let currentUs = 500_000;

  for (const ev of tempoEvents) {
    const dt = ev.tick - lastTick;
    if (dt > 0) {
      accumSec += (dt / ticksPerQuarter) * (currentUs / 1_000_000);
    }
    currentUs = ev.usPerQuarter;
    lastTick = ev.tick;
    if (tempoMap.length > 0 && tempoMap[tempoMap.length - 1].tick === ev.tick) {
      tempoMap[tempoMap.length - 1] = {
        tick: ev.tick,
        timeSec: accumSec,
        usPerQuarter: currentUs,
      };
    } else {
      tempoMap.push({ tick: ev.tick, timeSec: accumSec, usPerQuarter: currentUs });
    }
  }

  const tickToSeconds = (targetTick: number): number => {
    let lo = 0;
    let hi = tempoMap.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tempoMap[mid].tick <= targetTick) lo = mid;
      else hi = mid - 1;
    }
    const seg = tempoMap[lo];
    return (
      seg.timeSec +
      ((targetTick - seg.tick) / ticksPerQuarter) * (seg.usPerQuarter / 1_000_000)
    );
  };

  let maxEnd = 0;
  const notes: MidiNote[] = rawNotes.map((rn) => {
    const startSec = tickToSeconds(rn.tick);
    const endSec = tickToSeconds(rn.tick + rn.durationTicks);
    const dur = Math.max(0.04, Math.min(8, endSec - startSec));
    if (startSec + dur > maxEnd) maxEnd = startSec + dur;
    return {
      midi: rn.midi,
      time: startSec,
      duration: dur,
      velocity: rn.velocity,
      channel: rn.channel,
      track: rn.track,
    };
  });

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);

  // Trim leading silence so tracks start promptly
  const firstNoteTime = notes.length > 0 ? notes[0].time : 0;
  const trimShift = firstNoteTime > 0.25 ? firstNoteTime - 0.1 : 0;
  if (trimShift > 0) {
    for (const n of notes) n.time -= trimShift;
    maxEnd = Math.max(0, maxEnd - trimShift);
  }

  // Build sample-accurate Boss Battle drum grid directly on the MIDI's own tick & tempo map
  timeSigEvents.sort((a, b) => a.tick - b.tick);
  const drumBeats: DrumBeat[] = [];
  if (rawNotes.length > 0) {
    let minTick = Infinity;
    let maxTick = 0;
    for (const rn of rawNotes) {
      if (rn.tick < minTick) minTick = rn.tick;
      const endT = rn.tick + rn.durationTicks;
      if (endT > maxTick) maxTick = endT;
    }

    // 16th-note resolution in ticks
    const stepTicks = Math.max(1, ticksPerQuarter / 4);
    const startTick = Math.floor(minTick / ticksPerQuarter) * ticksPerQuarter;

    let tsIdx = 0;
    let barStartTick = 0;
    let stepsPerBar = 16;

    const updateTimeSig = (t: number) => {
      while (
        tsIdx + 1 < timeSigEvents.length &&
        timeSigEvents[tsIdx + 1].tick <= t
      ) {
        tsIdx++;
        barStartTick = timeSigEvents[tsIdx].tick;
      }
      const ts = timeSigEvents[tsIdx];
      // Quarter notes per bar = numerator * (4 / denominator); 4 sixteenth-steps per quarter
      const quartersPerBar = ts.numerator * (4 / ts.denominator);
      stepsPerBar = Math.max(4, Math.min(24, Math.round(quartersPerBar * 4)));
    };

    // Quick pointer to skip drum beats during long silent gaps
    let noteCursor = 0;
    for (let t = startTick; t <= maxTick; t += stepTicks) {
      updateTimeSig(t);
      const sec = tickToSeconds(t) - trimShift;
      if (sec < 0) continue;

      while (
        noteCursor < notes.length &&
        notes[noteCursor].time + notes[noteCursor].duration < sec - 0.8
      ) {
        noteCursor++;
      }
      const hasNearbyNote =
        noteCursor < notes.length && notes[noteCursor].time <= sec + 0.8;
      if (!hasNearbyNote) continue;

      const stepsSinceBar = Math.round((t - barStartTick) / stepTicks);
      const stepInBar = ((stepsSinceBar % stepsPerBar) + stepsPerBar) % stepsPerBar;

      drumBeats.push({
        time: sec,
        stepInBar,
        stepsPerBar,
      });
    }
  }

  const initialBpm = Math.round(60_000_000 / (tempoMap[0]?.usPerQuarter ?? 500_000));

  return {
    notes,
    drumBeats,
    duration: maxEnd,
    trackCount,
    initialBpm,
  };
}

export interface VisualizerNote {
  midi: number;
  voice: "lead" | "harmony" | "bass" | "perc";
  velocity: number;
  startedAt: number; // performance.now()
  durationMs: number;
}

/**
 * Web Audio 8-bit chiptune player with lookahead scheduling, live preset
 * switching, pitch-preserving tempo control, and real-time visualizer feed.
 */
export class ChiptunePlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private midi: ParsedMidi | null = null;
  private preset: ChipPreset = "nes";
  private volume = 0.65;
  private tempoRate = 1.0;
  private loop = false;
  private bossMode = false;

  private playing = false;
  private songOffsetSec = 0; // position in song-time when play started/paused
  private ctxStartTime = 0; // ctx.currentTime when play started
  private nextNoteIndex = 0;
  private nextDrumIndex = 0;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private activeOscs = new Set<AudioScheduledSourceNode>();

  public recentNotes: VisualizerNote[] = [];
  private onStateChange?: () => void;

  constructor(onStateChange?: () => void) {
    this.onStateChange = onStateChange;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();

      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = "lowpass";
      this.applyFilterForPreset();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.12;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 0.45;

      this.filterNode.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Create short white-noise buffer for 8-bit percussion channel
      const len = Math.floor(this.ctx.sampleRate * 0.15);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    const state = this.ctx.state as AudioContextState | "interrupted";
    if (state === "suspended" || state === "interrupted") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Synchronously creates & resumes the AudioContext inside a direct user tap
   * so mobile Safari / Chrome won't block playback after an async MIDI fetch.
   */
  public unlock(): void {
    this.ensureContext();
  }

  private applyFilterForPreset(): void {
    if (!this.filterNode || !this.ctx) return;
    if (this.bossMode) {
      this.filterNode.frequency.setTargetAtTime(5800, this.ctx.currentTime, 0.03);
      return;
    }
    const freqMap: Record<ChipPreset, number> = {
      nes: 4200,
      gameboy: 2300,
      harpsichord: 5800,
      cozy: 1700,
    };
    this.filterNode.frequency.setTargetAtTime(
      freqMap[this.preset],
      this.ctx.currentTime,
      0.03
    );
  }

  public setBossMode(next: boolean): void {
    this.bossMode = next;
    if (next && this.midi) {
      this.nextDrumIndex = this.findDrumIndex(this.getCurrentTime());
    }
    this.applyFilterForPreset();
    this.onStateChange?.();
  }

  public isBossMode(): boolean {
    return this.bossMode;
  }

  private findDrumIndex(timeSec: number): number {
    if (!this.midi) return 0;
    const beats = this.midi.drumBeats;
    let lo = 0;
    let hi = beats.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (beats[mid].time < timeSec) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /**
   * Returns all MIDI notes overlapping [startSec, endSec] in song-time.
   * Used by the Falling-Notes (Synthesia) renderer at 60fps.
   */
  public getNotesInWindow(startSec: number, endSec: number): MidiNote[] {
    if (!this.midi || this.midi.notes.length === 0) return [];
    const notes = this.midi.notes;
    // Start slightly earlier to include held notes that began before startSec
    const idx = this.findNoteIndex(Math.max(0, startSec - 4));
    const result: MidiNote[] = [];
    for (let i = idx; i < notes.length; i++) {
      const n = notes[i];
      if (n.time > endSec) break;
      if (n.time + n.duration >= startSec) {
        result.push(n);
      }
    }
    return result;
  }

  public load(parsed: ParsedMidi): void {
    this.stop();
    this.midi = parsed;
    this.songOffsetSec = 0;
    this.nextNoteIndex = 0;
    this.recentNotes = [];
    this.onStateChange?.();
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getDuration(): number {
    return this.midi?.duration ?? 0;
  }

  public getCurrentTime(): number {
    if (!this.midi) return 0;
    if (!this.playing || !this.ctx) {
      return Math.min(this.midi.duration, Math.max(0, this.songOffsetSec));
    }
    const elapsedWall = this.ctx.currentTime - this.ctxStartTime;
    return Math.min(
      this.midi.duration,
      Math.max(0, this.songOffsetSec + elapsedWall * this.tempoRate)
    );
  }

  public setPreset(next: ChipPreset): void {
    this.preset = next;
    this.applyFilterForPreset();
    this.onStateChange?.();
  }

  public getPreset(): ChipPreset {
    return this.preset;
  }

  public setVolume(next: number): void {
    this.volume = Math.max(0, Math.min(1, next));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.volume * 0.45,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public setTempoRate(next: number): void {
    const clamped = Math.max(0.5, Math.min(1.5, next));
    if (this.playing && this.ctx) {
      this.songOffsetSec = this.getCurrentTime();
      this.ctxStartTime = this.ctx.currentTime;
    }
    this.tempoRate = clamped;
    this.onStateChange?.();
  }

  public setLoop(next: boolean): void {
    this.loop = next;
    this.onStateChange?.();
  }

  public play(): void {
    if (!this.midi || this.midi.notes.length === 0) return;
    const ctx = this.ensureContext();
    if (this.playing) return;

    if (this.songOffsetSec >= this.midi.duration - 0.05) {
      this.songOffsetSec = 0;
    }

    this.playing = true;
    this.ctxStartTime = ctx.currentTime;
    this.nextNoteIndex = this.findNoteIndex(this.songOffsetSec);
    this.nextDrumIndex = this.findDrumIndex(this.songOffsetSec);

    this.scheduleBatch();
    this.schedulerTimer = setInterval(() => this.scheduleBatch(), 40);
    this.onStateChange?.();
  }

  public pause(): void {
    if (!this.playing) return;
    this.songOffsetSec = this.getCurrentTime();
    this.playing = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.silenceActiveVoices();
    this.onStateChange?.();
  }

  public stop(): void {
    this.playing = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.silenceActiveVoices();
    this.songOffsetSec = 0;
    this.nextNoteIndex = 0;
    this.recentNotes = [];
    this.onStateChange?.();
  }

  public seek(targetSec: number): void {
    if (!this.midi) return;
    const clamped = Math.max(0, Math.min(this.midi.duration, targetSec));
    const wasPlaying = this.playing;
    if (wasPlaying) {
      this.silenceActiveVoices();
      if (this.ctx) this.ctxStartTime = this.ctx.currentTime;
    }
    this.songOffsetSec = clamped;
    this.nextNoteIndex = this.findNoteIndex(clamped);
    this.nextDrumIndex = this.findDrumIndex(clamped);
    this.recentNotes = [];
    this.onStateChange?.();
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private findNoteIndex(timeSec: number): number {
    if (!this.midi) return 0;
    const notes = this.midi.notes;
    let lo = 0;
    let hi = notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (notes[mid].time < timeSec) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  private silenceActiveVoices(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const node of this.activeOscs) {
      try {
        node.stop(now + 0.015);
      } catch {
        // already stopped
      }
    }
    this.activeOscs.clear();
  }

  private scheduleBatch(): void {
    if (!this.playing || !this.midi || !this.ctx || !this.filterNode) return;

    const lookaheadWallSec = 0.16;
    const nowWall = this.ctx.currentTime;
    const currentSongTime =
      this.songOffsetSec + (nowWall - this.ctxStartTime) * this.tempoRate;
    const horizonSongTime = currentSongTime + lookaheadWallSec * this.tempoRate;

    const notes = this.midi.notes;

    while (
      this.nextNoteIndex < notes.length &&
      notes[this.nextNoteIndex].time <= horizonSongTime
    ) {
      const note = notes[this.nextNoteIndex++];
      const deltaSong = Math.max(0, note.time - currentSongTime);
      const startAtWall = nowWall + deltaSong / this.tempoRate;
      const durWall = Math.max(0.04, note.duration / this.tempoRate);
      this.triggerNote(note, startAtWall, durWall, (deltaSong / this.tempoRate) * 1000);
    }

    // Driving 8-bit NES Boss Battle drumline locked to the MIDI's own tick & tempo map
    if (this.bossMode && this.midi.drumBeats.length > 0) {
      const beats = this.midi.drumBeats;
      while (
        this.nextDrumIndex < beats.length &&
        beats[this.nextDrumIndex].time <= horizonSongTime
      ) {
        const beat = beats[this.nextDrumIndex++];
        if (beat.time < currentSongTime - 0.04) continue;
        const deltaSong = Math.max(0, beat.time - currentSongTime);
        const startAtWall = nowWall + deltaSong / this.tempoRate;
        this.triggerBossDrum(
          beat.stepInBar,
          beat.stepsPerBar,
          startAtWall,
          (deltaSong / this.tempoRate) * 1000
        );
      }
    }

    // Prune old visualizer notes
    const nowPerf = performance.now();
    if (this.recentNotes.length > 160) {
      this.recentNotes = this.recentNotes.filter(
        (n) => nowPerf - n.startedAt < n.durationMs + 450
      );
    }

    // End of track check
    if (currentSongTime >= this.midi.duration + 0.15) {
      if (this.loop) {
        this.songOffsetSec = 0;
        this.ctxStartTime = nowWall;
        this.nextNoteIndex = 0;
        this.nextDrumIndex = 0;
      } else {
        this.stop();
      }
    }
  }

  /**
   * Synthesizes a classic Castlevania / Mega Man 8-bit NES drum hit matched to
   * the score's actual time signature (4/4, 3/4 waltz, 6/8, 2/4).
   */
  private triggerBossDrum(
    stepInBar: number,
    stepsPerBar: number,
    startAt: number,
    delayMs: number
  ): void {
    if (!this.ctx || !this.filterNode) return;

    let isKick = false;
    let isSnare = false;
    let isHat = stepInBar % 2 === 0;

    if (stepsPerBar === 12) {
      // 3/4 Waltz or 6/8 Compound meter (beats 1, 2, 3)
      isKick = stepInBar === 0;
      isSnare = stepInBar === 4 || stepInBar === 8;
      isHat = stepInBar % 2 === 0;
    } else if (stepsPerBar === 8) {
      // 2/4 March
      isKick = stepInBar === 0;
      isSnare = stepInBar === 4;
    } else {
      // Standard 4/4 (16 steps) or general meter
      const halfBar = Math.floor(stepsPerBar / 2);
      const quarterBar = Math.max(2, Math.floor(stepsPerBar / 4));
      isKick =
        stepInBar === 0 ||
        stepInBar === halfBar ||
        (stepsPerBar >= 16 && stepInBar === halfBar + 2);
      isSnare =
        stepInBar === quarterBar ||
        stepInBar === Math.min(stepsPerBar - 1, quarterBar * 3);
      isHat = stepInBar % 2 === 0 || stepInBar === stepsPerBar - 1;
    }

    if (isKick) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(165, startAt);
      osc.frequency.exponentialRampToValueAtTime(42, startAt + 0.11);
      env.gain.setValueAtTime(0.36, startAt);
      env.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.13);
      osc.connect(env);
      env.connect(this.filterNode);
      osc.start(startAt);
      osc.stop(startAt + 0.14);
      this.activeOscs.add(osc);
      osc.onended = () => this.activeOscs.delete(osc);

      this.recentNotes.push({
        midi: 36,
        voice: "perc",
        velocity: 1,
        startedAt: performance.now() + delayMs,
        durationMs: 140,
      });
    }

    if (isSnare && this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.24, startAt);
      env.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.11);
      noise.connect(bp);
      bp.connect(env);
      env.connect(this.filterNode);
      noise.start(startAt);
      noise.stop(startAt + 0.12);
      this.activeOscs.add(noise);
      noise.onended = () => this.activeOscs.delete(noise);

      // Snare body snap
      const body = this.ctx.createOscillator();
      const bEnv = this.ctx.createGain();
      body.type = "square";
      body.frequency.setValueAtTime(220, startAt);
      body.frequency.exponentialRampToValueAtTime(110, startAt + 0.06);
      bEnv.gain.setValueAtTime(0.11, startAt);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.07);
      body.connect(bEnv);
      bEnv.connect(this.filterNode);
      body.start(startAt);
      body.stop(startAt + 0.08);
      this.activeOscs.add(body);
      body.onended = () => this.activeOscs.delete(body);

      this.recentNotes.push({
        midi: 60,
        voice: "perc",
        velocity: 0.95,
        startedAt: performance.now() + delayMs,
        durationMs: 120,
      });
    } else if (isHat && this.noiseBuffer) {
      const hat = this.ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 5400;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(
        stepInBar === stepsPerBar - 1 ? 0.11 : 0.075,
        startAt
      );
      env.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.032);
      hat.connect(hp);
      hp.connect(env);
      env.connect(this.filterNode);
      hat.start(startAt);
      hat.stop(startAt + 0.04);
      this.activeOscs.add(hat);
      hat.onended = () => this.activeOscs.delete(hat);
    }
  }

  private triggerNote(
    note: MidiNote,
    startAt: number,
    durationSec: number,
    delayMs: number
  ): void {
    if (!this.ctx || !this.filterNode) return;

    // Prevent runaway polyphony on dense orchestral MIDIs
    if (this.activeOscs.size > 44) return;

    const isPerc = note.channel === 9;
    const isBass = !isPerc && note.midi < 54;
    const isLead = !isPerc && note.midi >= 64;
    const voice: VisualizerNote["voice"] = isPerc
      ? "perc"
      : isBass
        ? "bass"
        : isLead
          ? "lead"
          : "harmony";

    this.recentNotes.push({
      midi: note.midi,
      voice,
      velocity: note.velocity,
      startedAt: performance.now() + delayMs,
      durationMs: Math.min(1800, durationSec * 1000),
    });

    if (isPerc && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const env = this.ctx.createGain();
      const peak = 0.14 * note.velocity;
      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.linearRampToValueAtTime(peak, startAt + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.08);
      src.connect(env);
      env.connect(this.filterNode);
      src.start(startAt);
      src.stop(startAt + 0.09);
      this.activeOscs.add(src);
      src.onended = () => this.activeOscs.delete(src);
      return;
    }

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const freq = midiNoteToFreq(note.midi);

    // Choose authentic 8-bit waveform & envelope per preset & register
    let wave: OscillatorType = "square";
    let baseGain = 0.13;
    let attack = 0.008;
    let decayFactor = 1.0;

    if (this.bossMode) {
      // Fierce Castlevania / Mega Man overdrive edge
      wave = isBass ? "sawtooth" : "square";
      baseGain = isBass ? 0.19 : isLead ? 0.145 : 0.11;
      attack = 0.003;
      decayFactor = 0.92;
    } else if (this.preset === "nes") {
      wave = isBass ? "triangle" : "square";
      baseGain = isBass ? 0.24 : isLead ? 0.12 : 0.095;
      attack = 0.006;
    } else if (this.preset === "gameboy") {
      wave = isBass ? "triangle" : "square";
      baseGain = isBass ? 0.22 : 0.1;
      attack = 0.008;
      decayFactor = 0.85;
    } else if (this.preset === "harpsichord") {
      wave = isBass ? "triangle" : "sawtooth";
      baseGain = isBass ? 0.22 : 0.09;
      attack = 0.003;
      decayFactor = 0.48; // plucky fast decay
    } else {
      // cozy
      wave = isBass ? "sine" : "triangle";
      baseGain = isBass ? 0.24 : 0.16;
      attack = 0.018;
      decayFactor = 1.1;
    }

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, startAt);

    const peak = Math.max(0.02, baseGain * (0.35 + 0.65 * note.velocity));
    const effectiveDur = Math.max(0.06, Math.min(3.2, durationSec * decayFactor));
    const releaseEnd = startAt + effectiveDur + 0.04;

    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(peak, startAt + attack);
    if (this.preset === "harpsichord") {
      env.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);
    } else {
      const sustain = Math.max(0.001, peak * 0.45);
      env.gain.exponentialRampToValueAtTime(
        sustain,
        startAt + Math.min(0.18, effectiveDur * 0.45)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);
    }

    osc.connect(env);
    env.connect(this.filterNode);

    osc.start(startAt);
    osc.stop(releaseEnd + 0.02);
    this.activeOscs.add(osc);
    osc.onended = () => {
      this.activeOscs.delete(osc);
      osc.disconnect();
      env.disconnect();
    };
  }
}

// Sparse Zelda-dungeon-inspired Phrygian / harmonic-minor motif (Hz)
// D4=293.66, Eb4=311.13, F4=349.23, G4=392.00, A4=440.00, Bb4=466.16, C#5=554.37, D5=587.33
const DUNGEON_MOTIF: Array<number | null> = [
  293.66, null, 311.13, null, 440.0, null, null, null,
  466.16, null, 440.0, null, 349.23, null, null, null,
  311.13, null, 293.66, null, 277.18, null, 293.66, null,
  null, null, 440.0, null, 554.37, null, 587.33, null,
];

const DUNGEON_DRONE: Array<number | null> = [
  73.42, null, null, null, null, null, null, null, // D2
  77.78, null, null, null, null, null, null, null, // Eb2
  69.3, null, null, null, null, null, null, null, // C#2
  73.42, null, null, null, null, null, null, null, // D2
];

/**
 * Light, mysterious Zelda-dungeon-style ambient synth that plays while the
 * secret chamber is dormant, then fades out with a retro-future awakening chime.
 */
export class DungeonAmbience {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private running = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 1150;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.22;

      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /**
   * Attempts to start the spooky ambience. Returns true if the AudioContext is
   * actively running (not blocked by browser autoplay policy).
   */
  public async tryStart(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    try {
      const state = ctx.state as AudioContextState | "interrupted";
      if (state === "suspended" || state === "interrupted") {
        await ctx.resume();
      }
    } catch {
      return false;
    }

    if (ctx.state !== "running") return false;
    if (this.running) return true;

    this.running = true;
    this.step = 0;
    this.tick();
    this.timer = setInterval(() => this.tick(), 420);
    return true;
  }

  public isRunning(): boolean {
    return this.running;
  }

  private scheduleTone(
    freq: number,
    durSec: number,
    type: OscillatorType,
    peak: number,
    offsetSec = 0
  ): void {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime + offsetSec;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    osc.connect(env);
    env.connect(this.filter);
    osc.start(now);
    osc.stop(now + durSec + 0.05);
  }

  private tick(): void {
    if (!this.running || !this.ctx) return;
    const idx = this.step % DUNGEON_MOTIF.length;
    const note = DUNGEON_MOTIF[idx];
    const drone = DUNGEON_DRONE[idx];

    if (note) {
      // Hollow, eerie melody + faint delayed echo
      this.scheduleTone(note, 0.72, "triangle", 0.14, 0);
      this.scheduleTone(note, 0.55, "sine", 0.055, 0.28);
    }
    if (drone) {
      this.scheduleTone(drone, 3.1, "sine", 0.2, 0);
      this.scheduleTone(drone * 2, 2.6, "triangle", 0.05, 0.04);
    }
    this.step++;
  }

  /**
   * Immediately silences the chamber background ambience without a chime.
   */
  public stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
    }
  }

  /**
   * Stops the dungeon loop and fires a retro-future 8-bit awakening chime.
   */
  public stopWithAwakenChime(): void {
    this.stop();

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const state = ctx.state as AudioContextState | "interrupted";
    if (state === "suspended" || state === "interrupted") {
      void ctx.resume();
    }

    // Crisp ascending retro-future power-up arpeggio (bypassing heavy lowpass)
    const chimeNotes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0];
    chimeNotes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.065;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = i % 2 === 0 ? "square" : "triangle";
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.09, now + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }

  public dispose(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
