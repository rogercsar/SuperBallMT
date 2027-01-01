import { audioManager } from '../../components/AudioManager';
import { useGameStore } from '../../store/gameStore';
import type { CrowdReactionState } from '../../store/matchStore';

/**
 * Dynamic stadium crowd audio controller.
 * Synchronizes ambient stadium loop excitement, Web Audio filtered swells,
 * goal roars, and near-miss "Uuuuh!" reactions while respecting global mute/volume.
 */
class CrowdAudioController {
  private ctx: AudioContext | null = null;
  private nearMissCooldown = 0;
  private lastState: CrowdReactionState = 'IDLE';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getEffectiveGain(): number {
    const { masterVolume, crowdVolume } = useGameStore.getState().options;
    const g = Math.pow(masterVolume, 1.8) * Math.pow(crowdVolume, 1.8);
    return Math.max(0, Math.min(1, g));
  }

  unlock() {
    this.ensureContext();
  }

  update(state: CrowdReactionState, dangerLevel: number) {
    if (state === 'GOAL_CELEBRATION') {
      audioManager.setCrowdExcitement(1.0);
    } else if (state === 'EXCITED') {
      audioManager.setCrowdExcitement(0.55 + Math.max(0, Math.min(1, dangerLevel)) * 0.4);
    } else if (state === 'NEAR_MISS') {
      audioManager.setCrowdExcitement(0.75);
    } else if (state === 'WAVE') {
      audioManager.setCrowdExcitement(0.45);
    } else {
      audioManager.setCrowdExcitement(0.22);
    }
    this.lastState = state;
  }

  triggerGoal(isHome: boolean) {
    audioManager.setCrowdExcitement(1.0);
    audioManager.playGoalRoar(isHome);
    this.playSwell(1.35, 780, 0.24);
  }

  triggerNearMiss() {
    const now = performance.now();
    if (now - this.nearMissCooldown < 1100) return;
    this.nearMissCooldown = now;

    audioManager.setCrowdExcitement(0.8);
    // Synthesize a short stadium "Uuuuh!" collective gasp using filtered noise
    const ctx = this.ensureContext();
    const gainLevel = this.getEffectiveGain();
    if (!ctx || gainLevel <= 0.005) return;

    try {
      const duration = 0.72;
      const sampleRate = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.65;
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 3.2;
      const t0 = ctx.currentTime;
      filter.frequency.setValueAtTime(520, t0);
      filter.frequency.exponentialRampToValueAtTime(240, t0 + duration);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(gainLevel * 0.28, t0 + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + duration);
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  private playSwell(duration: number, peakFreq: number, peakVol: number) {
    const ctx = this.ensureContext();
    const gainLevel = this.getEffectiveGain();
    if (!ctx || gainLevel <= 0.005) return;
    try {
      const sampleRate = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.55;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const t0 = ctx.currentTime;
      filter.frequency.setValueAtTime(320, t0);
      filter.frequency.exponentialRampToValueAtTime(peakFreq, t0 + 0.25);
      filter.frequency.exponentialRampToValueAtTime(280, t0 + duration);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(gainLevel * peakVol, t0 + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + duration);
    } catch {
      // Ignore Web Audio errors
    }
  }

  getLastState(): CrowdReactionState {
    return this.lastState;
  }
}

export const crowdAudio = new CrowdAudioController();
