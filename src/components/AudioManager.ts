import { useGameStore } from '../store/gameStore';

class AudioManager {
  private ctx: AudioContext | null = null;
  private radioAudio: HTMLAudioElement | null = null;
  private currentRadioUrl = '';

  playRadio(url: string) {
    if (typeof window === 'undefined' || !url) return;
    if (!this.radioAudio) {
      this.radioAudio = new Audio();
      this.radioAudio.preload = 'none';
    }
    if (this.currentRadioUrl !== url) {
      this.radioAudio.pause();
      this.radioAudio.src = url;
      this.radioAudio.load();
      this.currentRadioUrl = url;
    }
    this.syncRadioVolume();
    this.radioAudio.play().catch((err) => {
      console.warn('Radio playback failed:', err);
    });
  }

  stopRadio() {
    if (this.radioAudio) {
      this.radioAudio.pause();
    }
  }

  syncRadioVolume() {
    if (!this.radioAudio) return;
    const { masterVolume, musicVolume } = useGameStore.getState().options;
    this.radioAudio.volume = Math.min(1, Math.max(0, masterVolume * musicVolume));
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getSfxGain(): number {
    const { masterVolume, sfxVolume } = useGameStore.getState().options;
    return masterVolume * sfxVolume;
  }

  private getCrowdGain(): number {
    const { masterVolume, crowdVolume } = useGameStore.getState().options;
    return masterVolume * crowdVolume;
  }

  playMenuClick() {
    const ctx = this.getContext();
    const vol = this.getSfxGain() * 0.18;
    if (!ctx || vol <= 0.001) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.06);

    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  }

  playMenuConfirm() {
    const ctx = this.getContext();
    const vol = this.getSfxGain() * 0.22;
    if (!ctx || vol <= 0.001) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(vol, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.18);
    });
  }

  playKick(power = 0.6) {
    const ctx = this.getContext();
    const vol = this.getSfxGain() * (0.2 + power * 0.25);
    if (!ctx || vol <= 0.001) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140 + power * 60, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playWhistle(long = false) {
    const ctx = this.getContext();
    const vol = this.getSfxGain() * 0.16;
    if (!ctx || vol <= 0.001) return;

    const now = ctx.currentTime;
    const dur = long ? 0.55 : 0.22;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, now);

    lfo.frequency.setValueAtTime(38, now);
    lfoGain.gain.setValueAtTime(140, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.02);
    gain.gain.setValueAtTime(vol, now + dur - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  playGoalRoar() {
    const ctx = this.getContext();
    const vol = this.getCrowdGain() * 0.25;
    if (!ctx || vol <= 0.001) return;

    const bufferSize = ctx.sampleRate * 1.8;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(750, ctx.currentTime);
    filter.Q.setValueAtTime(1.2, ctx.currentTime);

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 1.85);
  }
}

export const audioManager = new AudioManager();
