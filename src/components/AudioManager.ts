import { useGameStore } from '../store/gameStore';

const CROWD_LOOP_TRACKS = [
  './sounds/crowd-ambient.mp3',
  './sounds/crowd-stadium.mp3',
];

const CROWD_BURST_TRACKS = [
  './sounds/crowd-cheers.mp3',
  './sounds/crowd-drums.mp3',
  './sounds/crowd-murmur.mp3',
];

const GOAL_NARRATIONS_HOME = [
  './sounds/narr-lindo.mp3',
  './sounds/narr-que-beleza.mp3',
  './sounds/narr-filhinhos.mp3',
];

const GOAL_NARRATIONS_AWAY = [
  './sounds/narr-que-fase.mp3',
  './sounds/narr-nao-e-assim.mp3',
];

class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGainNode: GainNode | null = null;
  private musicGainNode: GainNode | null = null;
  private crowdGainNode: GainNode | null = null;
  private sfxGainNode: GainNode | null = null;
  private connectedElements = new WeakSet<HTMLMediaElement>();

  private radioAudio: HTMLAudioElement | null = null;
  private currentRadioUrl = '';

  private introAudio: HTMLAudioElement | null = null;
  private shouldPlayIntro = false;

  private crowdLoopAudio: HTMLAudioElement | null = null;
  private crowdLoopIdx = 0;
  private shouldPlayCrowd = false;
  private crowdBurstTimer: number | null = null;
  private lastNarrationAt = 0;
  private unlockBound = false;
  private wasRadioPlayingBeforeHide = false;
  private whistleCache: Partial<Record<'kickoff' | 'long' | 'short' | 'stop' | 'foul', HTMLAudioElement>> = {};

  constructor() {
    this.bindUnlockHandler();
    this.bindVisibilityHandler();
    this.preloadWhistles();
  }

  private preloadWhistles() {
    if (typeof window === 'undefined') return;
    const files: Record<'kickoff' | 'long' | 'short' | 'stop' | 'foul', string> = {
      kickoff: './sounds/apito/whistle-kickoff.mp3',
      long: './sounds/apito/whistle-long.mp3',
      short: './sounds/apito/whistle-short.mp3',
      stop: './sounds/apito/whistle-stop.mp3',
      foul: './sounds/apito/whistle-foul.mp3',
    };
    (Object.keys(files) as Array<keyof typeof files>).forEach((k) => {
      const a = new Audio(files[k]);
      a.preload = 'auto';
      this.whistleCache[k] = a;
    });
  }

  private bindVisibilityHandler() {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      if (document.hidden) {
        this.wasRadioPlayingBeforeHide = Boolean(this.radioAudio && !this.radioAudio.paused);
        this.introAudio?.pause();
        this.crowdLoopAudio?.pause();
        this.radioAudio?.pause();
        if (this.crowdBurstTimer !== null) {
          window.clearTimeout(this.crowdBurstTimer);
          this.crowdBurstTimer = null;
        }
        if (this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      } else {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        if (this.wasRadioPlayingBeforeHide && useGameStore.getState().options.radioEnabled && this.radioAudio) {
          this.radioAudio.play().catch(() => {});
        }
        this.syncScreenAudio(useGameStore.getState().screen);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', () => {
      this.introAudio?.pause();
      this.crowdLoopAudio?.pause();
      this.radioAudio?.pause();
    });
  }

  private bindUnlockHandler() {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const unlock = () => {
      this.getContext();
      if (this.shouldPlayIntro && !useGameStore.getState().options.radioEnabled) {
        this.tryStartIntro();
      }
      if (this.shouldPlayCrowd) {
        this.tryStartCrowdLoop();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private stopIntro() {
    this.shouldPlayIntro = false;
    if (this.introAudio) {
      this.introAudio.pause();
      this.introAudio.currentTime = 0;
      this.introAudio.volume = 0;
    }
  }

  private isRadioActive(): boolean {
    const { radioEnabled } = useGameStore.getState().options;
    const radioPlaying = Boolean(this.radioAudio && !this.radioAudio.paused && !this.radioAudio.ended);
    return radioEnabled || radioPlaying;
  }

  private tryStartIntro() {
    if (typeof window === 'undefined') return;
    if (!this.shouldPlayIntro || this.isRadioActive()) {
      this.stopIntro();
      return;
    }
    if (!this.introAudio) {
      this.introAudio = new Audio('./sounds/intro.mp3');
      this.introAudio.loop = true;
      this.introAudio.preload = 'auto';
      this.routeElementToBus(this.introAudio, 'music');
    }
    this.syncMusicVolume();
    if (this.introAudio.paused) {
      this.introAudio
        .play()
        .then(() => {
          if (!this.shouldPlayIntro || this.isRadioActive()) {
            this.stopIntro();
          }
        })
        .catch(() => {});
    }
  }

  private tryStartCrowdLoop() {
    if (typeof window === 'undefined') return;
    if (!this.crowdLoopAudio) {
      this.crowdLoopAudio = new Audio(CROWD_LOOP_TRACKS[this.crowdLoopIdx]);
      this.crowdLoopAudio.preload = 'auto';
      this.routeElementToBus(this.crowdLoopAudio, 'crowd');
      this.crowdLoopAudio.addEventListener('ended', () => {
        if (!this.shouldPlayCrowd || !this.crowdLoopAudio) return;
        this.crowdLoopIdx = (this.crowdLoopIdx + 1) % CROWD_LOOP_TRACKS.length;
        this.crowdLoopAudio.src = CROWD_LOOP_TRACKS[this.crowdLoopIdx];
        this.syncCrowdVolume();
        this.crowdLoopAudio.play().catch(() => {});
      });
    }
    this.syncCrowdVolume();
    if (this.crowdLoopAudio.paused) {
      this.crowdLoopAudio.play().catch(() => {});
    }
    if (this.crowdBurstTimer === null) {
      this.scheduleNextCrowdBurst();
    }
  }

  private scheduleNextCrowdBurst() {
    if (typeof window === 'undefined') return;
    if (this.crowdBurstTimer !== null) {
      window.clearTimeout(this.crowdBurstTimer);
    }
    const delay = 12000 + Math.random() * 12000;
    this.crowdBurstTimer = window.setTimeout(() => {
      this.crowdBurstTimer = null;
      if (!this.shouldPlayCrowd) return;
      const track = CROWD_BURST_TRACKS[Math.floor(Math.random() * CROWD_BURST_TRACKS.length)];
      this.playClip(track, this.getCrowdGain() * 0.45);
      this.scheduleNextCrowdBurst();
    }, delay);
  }

  syncScreenAudio(screen: string) {
    const introScreens = new Set([
      'AUTH',
      'TITLE',
      'MAIN_MENU',
      'COPA_MT',
      'OPTIONS',
      'TEAM_SELECT',
      'TEAM_MANAGEMENT',
      'KIT_SELECT',
    ]);
    const crowdScreens = new Set(['LOADING', 'MATCH', 'TRAINING']);

    const { radioEnabled } = useGameStore.getState().options;

    if (introScreens.has(screen) && !this.isRadioActive()) {
      this.shouldPlayIntro = true;
      this.tryStartIntro();
    } else {
      this.stopIntro();
    }

    if (crowdScreens.has(screen)) {
      this.shouldPlayCrowd = true;
      this.tryStartCrowdLoop();
    } else {
      this.shouldPlayCrowd = false;
      if (this.crowdLoopAudio && !this.crowdLoopAudio.paused) {
        this.crowdLoopAudio.pause();
      }
      if (this.crowdBurstTimer !== null) {
        window.clearTimeout(this.crowdBurstTimer);
        this.crowdBurstTimer = null;
      }
    }
  }

  playRadio(url: string) {
    if (typeof window === 'undefined' || !url) return;
    this.stopIntro();
    if (this.radioAudio && this.currentRadioUrl === url && !this.radioAudio.error) {
      this.syncRadioVolume();
      this.radioAudio.play().catch((err) => {
        console.warn('Radio playback failed:', err);
      });
      return;
    }
    if (this.radioAudio) {
      this.radioAudio.pause();
      this.radioAudio.removeAttribute('src');
      this.radioAudio = null;
    }
    const audio = new Audio(url);
    this.radioAudio = audio;
    this.currentRadioUrl = url;
    this.syncRadioVolume();
    audio.play().catch((err) => {
      console.warn('Radio playback failed:', err);
    });
  }

  stopRadio() {
    if (this.radioAudio) {
      this.radioAudio.pause();
    }
    this.syncScreenAudio(useGameStore.getState().screen);
  }

  syncRadioVolume() {
    this.syncMusicVolume();
    if (!this.radioAudio) return;
    const { masterVolume, musicVolume } = useGameStore.getState().options;
    const vol = Math.min(1, Math.max(0, masterVolume * musicVolume));
    this.radioAudio.volume = vol;
    this.radioAudio.muted = vol <= 0.005;
  }

  syncMusicVolume() {
    const { masterVolume, musicVolume } = useGameStore.getState().options;
    const vol = Math.min(1, Math.max(0, masterVolume * musicVolume * 0.65));
    if (this.musicGainNode) {
      this.musicGainNode.gain.value = vol;
    }
    if (this.introAudio) {
      this.introAudio.volume = this.musicGainNode ? 1 : vol;
      this.introAudio.muted = vol <= 0.005;
    }
  }

  syncCrowdVolume() {
    const vol = Math.min(1, Math.max(0, this.getCrowdGain() * 0.42));
    if (this.crowdGainNode) {
      this.crowdGainNode.gain.value = vol;
    }
    if (this.crowdLoopAudio) {
      this.crowdLoopAudio.volume = this.crowdGainNode ? 1 : vol;
      this.crowdLoopAudio.muted = vol <= 0.005;
    }
  }

  syncAllVolumes() {
    const { masterVolume, sfxVolume, crowdVolume, musicVolume } = useGameStore.getState().options;
    if (this.masterGainNode) this.masterGainNode.gain.value = masterVolume;
    if (this.musicGainNode) this.musicGainNode.gain.value = masterVolume * musicVolume * 0.65;
    if (this.crowdGainNode) this.crowdGainNode.gain.value = masterVolume * crowdVolume * 0.42;
    if (this.sfxGainNode) this.sfxGainNode.gain.value = masterVolume * sfxVolume;
    this.syncRadioVolume();
    this.syncMusicVolume();
    this.syncCrowdVolume();
  }

  private routeElementToBus(el: HTMLMediaElement, bus: 'music' | 'crowd' | 'sfx') {
    const ctx = this.getContext();
    if (!ctx || this.connectedElements.has(el)) return;
    try {
      const src = ctx.createMediaElementSource(el);
      const target =
        bus === 'music'
          ? this.musicGainNode
          : bus === 'crowd'
            ? this.crowdGainNode
            : this.sfxGainNode;
      if (target) {
        src.connect(target);
        this.connectedElements.add(el);
      }
    } catch {
      // ignore if already connected
    }
  }

  private playClip(src: string, volume: number, delayMs = 0, bus: 'crowd' | 'sfx' = 'sfx') {
    if (typeof window === 'undefined' || volume <= 0.01) return;
    const start = () => {
      const audio = new Audio(src);
      this.routeElementToBus(audio, bus);
      audio.volume = this.connectedElements.has(audio) ? 1 : Math.min(1, Math.max(0, volume));
      audio.play().catch(() => {});
    };
    if (delayMs > 0) {
      window.setTimeout(start, delayMs);
    } else {
      start();
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGainNode = this.ctx.createGain();
        this.musicGainNode = this.ctx.createGain();
        this.crowdGainNode = this.ctx.createGain();
        this.sfxGainNode = this.ctx.createGain();
        this.musicGainNode.connect(this.masterGainNode);
        this.crowdGainNode.connect(this.masterGainNode);
        this.sfxGainNode.connect(this.masterGainNode);
        this.masterGainNode.connect(this.ctx.destination);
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

  playWhistle(kind: boolean | 'kickoff' | 'long' | 'short' | 'stop' | 'foul' = false) {
    const sfxVol = this.getSfxGain();
    if (sfxVol <= 0.001) return;

    const resolved =
      kind === true ? 'long' : kind === false ? 'short' : kind;

    const cached = this.whistleCache[resolved];
    const vol = Math.min(1, Math.max(0, sfxVol * 0.95));

    if (cached) {
      try {
        cached.pause();
        cached.currentTime = 0;
        cached.volume = vol;
        cached.play().catch(() => this.playSynthWhistleFallback(resolved === 'long'));
        return;
      } catch {
        // fall through to synth fallback
      }
    }
    this.playSynthWhistleFallback(resolved === 'long');
  }

  private playSynthWhistleFallback(long = false) {
    const ctx = this.getContext();
    const vol = this.getSfxGain() * 0.22;
    if (!ctx || vol <= 0.001) return;
    const now = ctx.currentTime;
    const dur = long ? 0.55 : 0.24;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playMatchKickoffNarration() {
    const now = Date.now();
    if (now - this.lastNarrationAt < 6000) return;
    this.lastNarrationAt = now;
    this.playClip('./sounds/narr-ele-chegou.mp3', this.getSfxGain() * 0.8, 350);
  }

  playGoalRoar(isPlayerTeam = true) {
    const crowdVol = this.getCrowdGain();
    const sfxVol = this.getSfxGain();

    // Stadium goal roar + excited crowd reactions
    this.playClip('./sounds/goal-roar.mp3', crowdVol * 0.9);
    this.playClip('./sounds/goal-crowd.mp3', crowdVol * 0.65, 900);

    // Classic Brazilian narration
    const now = Date.now();
    if (now - this.lastNarrationAt > 2500) {
      this.lastNarrationAt = now;
      const pool = isPlayerTeam ? GOAL_NARRATIONS_HOME : GOAL_NARRATIONS_AWAY;
      const track = pool[Math.floor(Math.random() * pool.length)];
      this.playClip(track, sfxVol * 0.85, 280);
    }
  }
}

export const audioManager = new AudioManager();
