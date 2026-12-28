class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'square',
    gainPeak = 0.06,
    delaySec = 0,
    endFreq?: number
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playNoiseBurst(durationSec: number, gainPeak = 0.14, delaySec = 0): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime + delaySec);

    const gain = ctx.createGain();
    const now = ctx.currentTime + delaySec;
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + durationSec + 0.02);
  }

  public playHardDrop(): void {
    this.playTone(190, 0.07, 'triangle', 0.08, 0, 75);
  }

  public playLineClear(lines: number, combo = 1, isSpecial = false): void {
    const baseNotes =
      lines >= 4
        ? [523.25, 659.25, 783.99, 1046.5]
        : lines === 3
          ? [440, 554.37, 659.25]
          : lines === 2
            ? [440, 587.33]
            : [523.25, 659.25];

    const comboSemitoneBoost = Math.min(8, Math.max(0, combo - 1));
    const multiplier = Math.pow(2, comboSemitoneBoost / 12);

    baseNotes.forEach((note, idx) => {
      this.playTone(
        note * multiplier,
        0.09,
        isSpecial ? 'triangle' : 'square',
        0.055,
        idx * 0.055
      );
    });
  }

  public playExplosion(chainCount = 1): void {
    const layers = Math.min(3, Math.max(1, chainCount));
    for (let i = 0; i < layers; i++) {
      const delay = i * 0.09;
      this.playNoiseBurst(0.26, 0.15, delay);
      this.playTone(130 - i * 15, 0.28, 'sawtooth', 0.08, delay, 36);
    }
  }
}

export const soundEngine = new SoundEngine();