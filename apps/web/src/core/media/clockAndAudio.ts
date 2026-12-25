/**
 * Drift-safe monotonic chess clock and deterministic audio adapter lifecycle.
 */

export type ClockSide = 'w' | 'b';

export interface ClockSnapshot {
  whiteMs: number;
  blackMs: number;
  active: ClockSide | null;
  flagged: ClockSide | null;
  paused: boolean;
}

export class MonotonicChessClock {
  private whiteMs: number;
  private blackMs: number;
  private readonly incrementMs: number;
  private readonly nowFn: () => number;
  private active: ClockSide | null = null;
  private lastTickMs: number | null = null;
  private flagged: ClockSide | null = null;
  private paused = false;

  constructor(
    initialMs: number,
    incrementMs = 0,
    nowFn: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
  ) {
    this.whiteMs = Math.max(0, initialMs);
    this.blackMs = Math.max(0, initialMs);
    this.incrementMs = Math.max(0, incrementMs);
    this.nowFn = nowFn;
  }

  private settleElapsed(now: number): void {
    if (!this.active || this.paused || this.lastTickMs === null || this.flagged) return;
    const elapsed = Math.max(0, now - this.lastTickMs);
    this.lastTickMs = now;
    if (this.active === 'w') {
      this.whiteMs = Math.max(0, this.whiteMs - elapsed);
      if (this.whiteMs === 0) this.flagged = 'w';
    } else {
      this.blackMs = Math.max(0, this.blackMs - elapsed);
      if (this.blackMs === 0) this.flagged = 'b';
    }
  }

  start(side: ClockSide): ClockSnapshot {
    const now = this.nowFn();
    this.active = side;
    this.paused = false;
    this.lastTickMs = now;
    return this.snapshot(now);
  }

  press(): ClockSnapshot {
    const now = this.nowFn();
    this.settleElapsed(now);
    if (this.flagged || !this.active) return this.snapshot(now);
    if (this.active === 'w') {
      this.whiteMs += this.incrementMs;
      this.active = 'b';
    } else {
      this.blackMs += this.incrementMs;
      this.active = 'w';
    }
    this.lastTickMs = now;
    return this.snapshot(now);
  }

  pause(): ClockSnapshot {
    const now = this.nowFn();
    this.settleElapsed(now);
    this.paused = true;
    this.lastTickMs = null;
    return this.snapshot(now);
  }

  resume(): ClockSnapshot {
    const now = this.nowFn();
    if (!this.flagged && this.active && this.paused) {
      this.paused = false;
      this.lastTickMs = now;
    }
    return this.snapshot(now);
  }

  reset(initialMs: number): ClockSnapshot {
    this.whiteMs = Math.max(0, initialMs);
    this.blackMs = Math.max(0, initialMs);
    this.active = null;
    this.lastTickMs = null;
    this.flagged = null;
    this.paused = false;
    return this.snapshot();
  }

  snapshot(atNow?: number): ClockSnapshot {
    const now = atNow ?? this.nowFn();
    this.settleElapsed(now);
    return {
      whiteMs: Math.round(this.whiteMs),
      blackMs: Math.round(this.blackMs),
      active: this.active,
      flagged: this.flagged,
      paused: this.paused
    };
  }
}

export interface AudioAdapter {
  playCue(cue: 'move' | 'capture' | 'check' | 'castle' | 'promote' | 'illegal' | 'gameover'): void;
  setEnabled(enabled: boolean): void;
  setVolume(volume: number): void;
  dispose(): void;
}
