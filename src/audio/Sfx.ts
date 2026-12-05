// WebAudio synthesized SE for all 8 BATTLE_INTERACTION_SPEC hooks.
// Gracefully no-ops in Node/Vitest or muted sessions.

const STORAGE_KEY = "genju_sfx_muted";

export type SfxHook =
  | "onCardPlay"
  | "onSummon"
  | "onMove"
  | "onAttackHit"
  | "onDamage"
  | "onTurnEnd"
  | "onWin"
  | "onLose";

function readMutedFlag(): boolean {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(STORAGE_KEY) === "1";
    }
  } catch {
    // Ignore storage access restrictions.
  }
  return false;
}

function writeMutedFlag(muted: boolean): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    }
  } catch {
    // Ignore storage access restrictions.
  }
}

export class Sfx {
  private muted: boolean;
  private ctx: AudioContext | null = null;

  constructor(initialMuted?: boolean) {
    this.muted = initialMuted ?? readMutedFlag();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeMutedFlag(muted);
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  play(hook: SfxHook): void {
    if (this.muted) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    switch (hook) {
      case "onCardPlay":
        this.tone(ctx, now, 340, 520, 0.08, "triangle", 0.14);
        break;
      case "onSummon":
        this.tone(ctx, now, 160, 290, 0.16, "sawtooth", 0.12);
        this.tone(ctx, now + 0.04, 440, 660, 0.14, "sine", 0.12);
        break;
      case "onMove":
        this.tone(ctx, now, 240, 320, 0.09, "sine", 0.1);
        break;
      case "onAttackHit":
        this.tone(ctx, now, 220, 80, 0.13, "square", 0.15);
        break;
      case "onDamage":
        this.tone(ctx, now, 130, 55, 0.14, "sawtooth", 0.14);
        break;
      case "onTurnEnd":
        this.tone(ctx, now, 392, 494, 0.12, "triangle", 0.12);
        break;
      case "onWin":
        this.tone(ctx, now, 392, 392, 0.12, "triangle", 0.14);
        this.tone(ctx, now + 0.11, 494, 494, 0.12, "triangle", 0.14);
        this.tone(ctx, now + 0.22, 587, 784, 0.24, "triangle", 0.16);
        break;
      case "onLose":
        this.tone(ctx, now, 311, 261, 0.16, "sawtooth", 0.12);
        this.tone(ctx, now + 0.16, 233, 155, 0.26, "sawtooth", 0.12);
        break;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      return this.ctx;
    }
    if (typeof window === "undefined") {
      return null;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    try {
      this.ctx = new AudioCtx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    ctx: AudioContext,
    startTime: number,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + durationSec);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }
}
