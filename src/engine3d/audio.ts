type AudioContextCtor = new () => AudioContext;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const Ctor = (
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext
      ) as AudioContextCtor | undefined;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  playSpin(): void {
    this.playTone(180, 0.45, 'triangle', 0.08, 0, 520);
    this.playTone(360, 0.35, 'sine', 0.05, 0.1, 780);
  }

  playReveal(): void {
    this.playTone(587.33, 0.22, 'sine', 0.12, 0); // D5
    this.playTone(880, 0.36, 'triangle', 0.13, 0.09); // A5
  }

  playMark(): void {
    this.playTone(520, 0.08, 'sine', 0.08, 0, 740);
  }

  playAlmost(): void {
    this.playTone(659.25, 0.14, 'sine', 0.09, 0);
    this.playTone(783.99, 0.14, 'sine', 0.09, 0.09);
    this.playTone(1046.5, 0.24, 'triangle', 0.1, 0.18);
  }

  playBingoFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.65 : 0.18, 'triangle', 0.14, idx * 0.09);
    });
  }
}

export const soundEngine = new SoundEngine();
