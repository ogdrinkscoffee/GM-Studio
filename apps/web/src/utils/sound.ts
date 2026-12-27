import { PieceColor, SoundPackId } from '../types/chess';

/**
 * Offline Web Audio sound effects generator with selectable acoustic sound packs.
 * Zero external MP3/WAV requests, zero network overhead, instant tactile response.
 */

export interface SoundPackInfo {
  id: SoundPackId;
  name: string;
  description: string;
}

export const SOUND_PACKS: SoundPackInfo[] = [
  { id: 'classic', name: 'Classic Wood', description: 'Warm tournament wood thock, crisp captures & royal fanfares' },
  { id: 'crystal', name: 'Crystal Glass', description: 'Harmonic acoustic chimes with shimmering resonance' },
  { id: 'arcade', name: '8-Bit Arcade', description: 'Snappy retro chiptune sweeps and 8-bit victory stingers' },
  { id: 'retro_arcade', name: 'Retro Arcade', description: 'Classic coin-op oscillators for captures, checks & checkmate fanfares' },
  { id: 'felt', name: 'Soft Felt', description: 'Gentle velvety thocks ideal for deep focused study' }
];

class SoundController {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;
  private volume: number = 0.55;
  private soundPack: SoundPackId = 'classic';

  private initCtx(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch((err: unknown) => {
        console.warn('[SoundController] AudioContext resume deferred:', err);
      });
    }
    return this.ctx;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  public setSoundPack(pack: SoundPackId) {
    this.soundPack = pack;
  }

  public getSoundPack(): SoundPackId {
    return this.soundPack;
  }

  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    gainScale: number,
    delaySec = 0
  ) {
    const ctx = this.initCtx();
    if (!ctx) return;

    const t = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, startFreq), t);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + durationSec);
    }

    const peak = Math.max(0.002, this.volume * gainScale);
    gain.gain.setValueAtTime(peak, t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + durationSec + 0.015);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    osc.stop(t + durationSec + 0.025);
  }

  public playMove() {
    if (!this.enabled) return;
    switch (this.soundPack) {
      case 'crystal':
        this.playTone('sine', 680, 520, 0.09, 0.28);
        this.playTone('sine', 1360, 1040, 0.07, 0.12);
        return;
      case 'arcade':
        this.playTone('square', 360, 540, 0.055, 0.2);
        return;
      case 'retro_arcade':
        this.playTone('square', 294, 440, 0.04, 0.16, 0);
        this.playTone('triangle', 588, 784, 0.035, 0.12, 0.025);
        return;
      case 'felt':
        this.playTone('sine', 210, 115, 0.05, 0.24);
        return;
      case 'classic':
      default:
        this.playTone('triangle', 310, 125, 0.065, 0.42);
        this.playTone('sine', 165, 90, 0.05, 0.26);
    }
  }

  /**
   * Multi-layered piece capture sound scaled by captured piece value and sound pack.
   * Queens and major pieces deliver a heavier sub-impact and longer acoustic sustain.
   */
  public playCapture(pieceType?: string, _capturedColor?: PieceColor) {
    if (!this.enabled) return;

    // Piece weight tier: 0 = pawn, 1 = minor piece, 2 = rook/compound, 3 = queen/royal
    const pt = (pieceType || 'p').toLowerCase();
    const isQueen = pt === 'q' || pt === 'z';
    const isRookOrMajor = pt === 'r' || pt === 'c' || pt === 'a';
    const isMinor = pt === 'b' || pt === 'n' || pt === 'e' || pt === 'f' || pt === 'o' || pt === 'm';

    const weightTier = isQueen ? 3 : isRookOrMajor ? 2 : isMinor ? 1 : 0;
    const subBoost = weightTier * 0.12;

    switch (this.soundPack) {
      case 'crystal': {
        // High harmonic glass chime + sub transient on heavy pieces
        const baseFreq = isQueen ? 1046.5 : isRookOrMajor ? 880 : 784;
        this.playTone('sine', baseFreq, baseFreq * 0.55, 0.14 + weightTier * 0.04, 0.38 + subBoost);
        this.playTone('triangle', baseFreq * 1.5, baseFreq * 0.75, 0.12, 0.2, 0.012);
        if (weightTier >= 2) {
          this.playTone('sine', baseFreq * 2.2, baseFreq * 1.8, 0.18, 0.15 + subBoost, 0.025);
          this.playTone('sine', 140, 60, 0.08, 0.32);
        }
        return;
      }

      case 'arcade': {
        // Retro crunchy impact sweep + square wave zap
        const startF = isQueen ? 560 : isRookOrMajor ? 460 : 380;
        this.playTone('sawtooth', startF, 110, 0.09 + weightTier * 0.03, 0.32 + subBoost);
        this.playTone('square', 260, 85, 0.08, 0.24, 0.02);
        if (weightTier >= 2) {
          this.playTone('square', 180, 50, 0.12, 0.35, 0.01);
        }
        return;
      }

      case 'retro_arcade': {
        // Stepped coin-op laser drop + double-oscillator crunch scaled by captured piece weight
        const topFreq = isQueen ? 980 : isRookOrMajor ? 820 : isMinor ? 660 : 540;
        this.playTone('sawtooth', topFreq, 130, 0.075 + weightTier * 0.02, 0.24 + subBoost * 0.6, 0);
        this.playTone('square', topFreq * 0.5, 95, 0.065, 0.19, 0.018);
        this.playTone('square', 196, 65, 0.085 + weightTier * 0.02, 0.22, 0.045);
        if (weightTier >= 2) {
          this.playTone('triangle', 140, 48, 0.13, 0.28, 0.01);
          this.playTone('square', 1046.5, 784, 0.045, 0.13, 0.085);
        }
        return;
      }

      case 'felt': {
        // Deep velvety muted thock with satisfying low-end punch
        const lowF = isQueen ? 240 : isRookOrMajor ? 210 : 180;
        this.playTone('triangle', lowF, 70, 0.09 + weightTier * 0.03, 0.42 + subBoost);
        this.playTone('sine', 130, 55, 0.07, 0.28);
        if (weightTier >= 2) {
          this.playTone('sine', 95, 45, 0.11, 0.38 + subBoost);
        }
        return;
      }

      case 'classic':
      default: {
        // Tournament wood strike + sub-bass body punch
        const woodFreq = isQueen ? 340 : isRookOrMajor ? 300 : 260;
        this.playTone('triangle', woodFreq, 72, 0.11 + weightTier * 0.035, 0.72 + subBoost);
        this.playTone('sawtooth', 160, 60, 0.07, 0.26);
        if (weightTier >= 2) {
          // Extra low-end thud for queens and rooks
          this.playTone('sine', 120, 48, 0.12, 0.45 + subBoost);
          this.playTone('triangle', 480, 220, 0.06, 0.18, 0.015);
        }
      }
    }
  }

  public playCheck() {
    if (!this.enabled) return;
    switch (this.soundPack) {
      case 'crystal':
        this.playTone('sine', 784, 784, 0.16, 0.35, 0);
        this.playTone('sine', 1174.66, 1174.66, 0.18, 0.3, 0.055);
        return;
      case 'arcade':
        this.playTone('square', 520, 680, 0.07, 0.22, 0);
        this.playTone('square', 780, 920, 0.09, 0.22, 0.065);
        return;
      case 'retro_arcade':
        // Classic 8-bit alert chirp: rapid alternating square-wave warning pulse
        this.playTone('square', 659.25, 659.25, 0.055, 0.19, 0);
        this.playTone('square', 880, 880, 0.055, 0.21, 0.06);
        this.playTone('square', 1174.66, 1318.51, 0.09, 0.22, 0.12);
        this.playTone('triangle', 329.63, 440, 0.09, 0.14, 0.06);
        return;
      case 'felt':
        this.playTone('sine', 392, 392, 0.12, 0.25, 0);
        this.playTone('sine', 523.25, 523.25, 0.14, 0.25, 0.06);
        return;
      case 'classic':
      default:
        this.playTone('sine', 440, 440, 0.15, 0.5, 0);
        this.playTone('sine', 660, 660, 0.15, 0.5, 0.05);
    }
  }

  /**
   * Triumphant checkmate cadence: fatal impact thud followed by an ascending
   * grand harmonic victory fanfare tailored to the active sound pack.
   */
  public playCheckmate() {
    if (!this.enabled) return;

    switch (this.soundPack) {
      case 'crystal': {
        // Glass chime impact + ascending crystalline harp cadence (C5, G5, C6, E6, G6)
        this.playTone('sine', 523.25, 261.63, 0.2, 0.42, 0);
        this.playTone('sine', 120, 50, 0.22, 0.38, 0.02);
        const notes = [523.25, 783.99, 1046.5, 1318.51, 1567.98];
        notes.forEach((freq, idx) => {
          this.playTone('sine', freq, freq, 0.45, 0.32, 0.12 + idx * 0.08);
          this.playTone('triangle', freq * 1.5, freq * 1.5, 0.3, 0.12, 0.14 + idx * 0.08);
        });
        return;
      }

      case 'arcade': {
        // Fatal 8-bit zap + triumphant retro arpeggio stinger
        this.playTone('sawtooth', 480, 70, 0.15, 0.38, 0);
        this.playTone('square', 180, 45, 0.18, 0.35, 0.015);
        const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          this.playTone('square', freq, freq, 0.22, 0.28, 0.1 + idx * 0.065);
        });
        return;
      }

      case 'retro_arcade': {
        // Coin-op KO slam + classic 2-voice chiptune stage-clear jingle
        this.playTone('sawtooth', 620, 55, 0.18, 0.3, 0);
        this.playTone('square', 220, 42, 0.2, 0.26, 0.015);
        const lead: [number, number, number][] = [
          [523.25, 0.11, 0.08],
          [659.25, 0.17, 0.08],
          [783.99, 0.23, 0.08],
          [1046.5, 0.29, 0.12],
          [783.99, 0.41, 0.08],
          [1046.5, 0.49, 0.36]
        ];
        const bass: [number, number, number][] = [
          [130.81, 0.11, 0.18],
          [196.0, 0.29, 0.18],
          [261.63, 0.49, 0.36]
        ];
        lead.forEach(([freq, delay, dur]) => {
          this.playTone('square', freq, freq, dur, 0.22, delay);
        });
        bass.forEach(([freq, delay, dur]) => {
          this.playTone('triangle', freq, freq, dur, 0.28, delay);
        });
        return;
      }

      case 'felt': {
        // Deep felt thud + warm organ-like resolution chord (C3, G3, C4, E4, G4)
        this.playTone('triangle', 180, 50, 0.2, 0.45, 0);
        this.playTone('sine', 100, 40, 0.24, 0.42, 0.02);
        const chord = [130.81, 196.0, 261.63, 329.63, 392.0];
        chord.forEach((freq, idx) => {
          this.playTone('sine', freq, freq, 0.55, 0.36, 0.12 + idx * 0.05);
        });
        return;
      }

      case 'classic':
      default: {
        // Tournament wood crack + deep sub thud + royal brass/bell cadence (C4, E4, G4, C5, E5)
        this.playTone('triangle', 360, 65, 0.18, 0.8, 0);
        this.playTone('sawtooth', 180, 50, 0.12, 0.35, 0.01);
        this.playTone('sine', 110, 42, 0.25, 0.55, 0.02);
        const fanfare = [261.63, 329.63, 392.0, 523.25, 659.25];
        fanfare.forEach((freq, idx) => {
          this.playTone('triangle', freq, freq, 0.42, 0.45, 0.12 + idx * 0.075);
          this.playTone('sine', freq * 2, freq * 2, 0.35, 0.2, 0.14 + idx * 0.075);
        });
      }
    }
  }

  public playCastle() {
    if (!this.enabled) return;
    this.playMove();
    setTimeout(() => this.playMove(), 85);
  }

  public playVictory() {
    if (!this.enabled) return;
    const isChip = this.soundPack === 'arcade' || this.soundPack === 'retro_arcade';
    const chord = isChip
      ? [523.25, 659.25, 783.99, 1046.5]
      : [392, 523.25, 659.25, 783.99];
    const oscType: OscillatorType = isChip
      ? 'square'
      : this.soundPack === 'crystal'
      ? 'sine'
      : 'triangle';
    const gainScale = isChip ? 0.24 : 0.45;
    chord.forEach((freq, idx) => {
      this.playTone(oscType, freq, freq, 0.38, gainScale, idx * 0.07);
    });
  }

  public playBlunder() {
    if (!this.enabled) return;
    if (this.soundPack === 'felt') {
      this.playTone('sine', 165, 110, 0.18, 0.25);
      return;
    }
    if (this.soundPack === 'crystal') {
      this.playTone('triangle', 280, 175, 0.22, 0.3);
      return;
    }
    if (this.soundPack === 'retro_arcade') {
      this.playTone('square', 220, 165, 0.08, 0.2, 0);
      this.playTone('sawtooth', 146.83, 82.41, 0.18, 0.24, 0.085);
      return;
    }
    this.playTone('sawtooth', 180, 110, 0.2, this.soundPack === 'arcade' ? 0.26 : 0.35);
  }

  public playPuzzleSuccess() {
    if (!this.enabled) return;
    const isChip = this.soundPack === 'arcade' || this.soundPack === 'retro_arcade';
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const oscType: OscillatorType = isChip ? 'square' : 'sine';
    const gainScale = isChip ? 0.22 : 0.4;
    notes.forEach((freq, idx) => {
      this.playTone(oscType, freq, freq, 0.2, gainScale, idx * 0.06);
    });
  }

  public playPremove() {
    if (!this.enabled) return;
    const isChip = this.soundPack === 'arcade' || this.soundPack === 'retro_arcade';
    this.playTone(isChip ? 'square' : 'sine', 510, 640, 0.055, 0.22);
  }

  public playPromote() {
    if (!this.enabled) return;
    const isChip = this.soundPack === 'arcade' || this.soundPack === 'retro_arcade';
    const oscType: OscillatorType = isChip ? 'square' : 'triangle';
    [523.25, 783.99].forEach((freq, i) => {
      this.playTone(oscType, freq, freq, 0.16, 0.32, i * 0.045);
    });
  }

  /** Plays a short move -> capture -> check -> checkmate sample to preview a sound pack immediately. */
  public previewPack(pack?: SoundPackId) {
    if (pack) this.soundPack = pack;
    const wasEnabled = this.enabled;
    this.enabled = true;
    this.playMove();
    setTimeout(() => this.playCapture('q'), 180);
    setTimeout(() => this.playCheck(), 400);
    setTimeout(() => {
      this.playCheckmate();
      setTimeout(() => {
        this.enabled = wasEnabled;
      }, 700);
    }, 620);
  }
}

export const sounds = new SoundController();
