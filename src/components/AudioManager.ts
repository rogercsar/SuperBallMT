import { create } from 'zustand';
import { useGameStore } from '../store/gameStore';
import { isSafeRadioUrl } from '../game/sim/math';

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

export const useAudioStatusStore = create<{
  radioStatus: 'idle' | 'loading' | 'playing' | 'error';
  radioError: string | null;
  setRadioStatus: (status: 'idle' | 'loading' | 'playing' | 'error', error?: string | null) => void;
}>((set) => ({
  radioStatus: 'idle',
  radioError: null,
  setRadioStatus: (radioStatus, radioError = null) => set({ radioStatus, radioError }),
}));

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
  private lastBounceAt = 0;
  private lastPostAt = 0;
  private unlockBound = false;
  private userUnlocked = false;
  private wasRadioPlayingBeforeHide = false;
  private whistleCache: Partial<
    Record<'kickoff' | 'long' | 'short' | 'stop' | 'foul', HTMLAudioElement>
  > = {};
  private clipPool = new Map<string, HTMLAudioElement>();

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

  private pauseAllWhistles() {
    Object.values(this.whistleCache).forEach((w) => {
      try {
        w?.pause();
      } catch {
        // ignore
      }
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
        this.pauseAllWhistles();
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
        if (
          this.wasRadioPlayingBeforeHide &&
          useGameStore.getState().options.radioEnabled &&
          this.radioAudio
        ) {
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
      this.pauseAllWhistles();
    });
  }

  private bindUnlockHandler() {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const unlock = () => {
      if (!this.userUnlocked) {
        this.userUnlocked = true;
        this.getContext();
        this.syncAllVolumes();
      }
      if (this.shouldPlayIntro && !useGameStore.getState().options.radioEnabled) {
        this.tryStartIntro();
      }
      if (this.shouldPlayCrowd) {
        this.tryStartCrowdLoop();
      }
    };
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private stopIntro() {
    this.shouldPlayIntro = false;
    if (this.introAudio) {
      this.introAudio.pause();
      this.introAudio.currentTime = 0;
    }
  }

  private isRadioActive(): boolean {
    const { radioEnabled } = useGameStore.getState().options;
    const radioPlaying = Boolean(this.radioAudio && !this.radioAudio.paused && !this.radioAudio.ended);
    return radioEnabled || radioPlaying;
  }

  private tryStartIntro() {
    if (typeof window === 'undefined' || !this.userUnlocked) return;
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
    if (typeof window === 'undefined' || !this.userUnlocked) return;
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
      this.playClip(track, this.getCrowdGain() * 0.45, 0, 'crowd');
      this.scheduleNextCrowdBurst();
    }, delay);
  }

  syncScreenAudio(screen: string) {
    const introScreens = new Set([
      'SPLASH',
      'AUTH',
      'TITLE',
      'MAIN_MENU',
      'PROFILE',
      'COPA_MT',
      'OPTIONS',
      'TEAM_SELECT',
      'TEAM_MANAGEMENT',
      'KIT_SELECT',
    ]);
    const crowdScreens = new Set(['LOADING', 'MATCH', 'TRAINING']);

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
    if (typeof window === 'undefined') return;
    const statusStore = useAudioStatusStore.getState();
    if (!isSafeRadioUrl(url)) {
      statusStore.setRadioStatus('error', 'URL inválida. Use um link seguro https://');
      return;
    }

    this.stopIntro();
    if (this.radioAudio && this.currentRadioUrl === url && !this.radioAudio.error) {
      this.syncRadioVolume();
      statusStore.setRadioStatus('loading');
      this.radioAudio
        .play()
        .then(() => statusStore.setRadioStatus('playing'))
        .catch(() => {
          statusStore.setRadioStatus('error', 'Não foi possível reproduzir esta rádio.');
        });
      return;
    }
    if (this.radioAudio) {
      this.radioAudio.pause();
      this.radioAudio.removeAttribute('src');
      this.radioAudio = null;
    }

    const audio = new Audio(url);
    audio.crossOrigin = 'anonymous';
    audio.addEventListener('playing', () => statusStore.setRadioStatus('playing'));
    audio.addEventListener('stalled', () =>
      statusStore.setRadioStatus('loading', 'Reconectando transmissão...')
    );
    audio.addEventListener('error', () =>
      statusStore.setRadioStatus('error', 'Falha ou bloqueio CORS na rádio online.')
    );

    this.radioAudio = audio;
    this.currentRadioUrl = url;
    this.syncRadioVolume();
    statusStore.setRadioStatus('loading');
    audio.play().catch(() => {
      statusStore.setRadioStatus('error', 'Falha ao iniciar a rádio (verifique a conexão).');
    });
  }

  stopRadio() {
    if (this.radioAudio) {
      this.radioAudio.pause();
    }
    useAudioStatusStore.getState().setRadioStatus('idle', null);
    this.syncScreenAudio(useGameStore.getState().screen);
  }

  syncRadioVolume() {
    if (!this.radioAudio) return;
    const { masterVolume, musicVolume } = useGameStore.getState().options;
    const vol = Math.pow(Math.min(1, Math.max(0, masterVolume * musicVolume)), 2.0);
    this.radioAudio.volume = vol;
    this.radioAudio.muted = vol <= 0.0005;
  }

  syncMusicVolume() {
    const { masterVolume, musicVolume } = useGameStore.getState().options;
    const perceptualMusic = Math.pow(musicVolume, 2.0) * 0.65;
    if (this.musicGainNode) {
      this.musicGainNode.gain.value = perceptualMusic;
    }
    if (this.introAudio) {
      const fallbackVol = Math.pow(masterVolume * musicVolume, 2.0) * 0.65;
      this.introAudio.volume = this.musicGainNode ? 1 : fallbackVol;
      this.introAudio.muted = fallbackVol <= 0.0005;
    }
  }

  syncCrowdVolume() {
    const { masterVolume, crowdVolume } = useGameStore.getState().options;
    const perceptualCrowd = Math.pow(crowdVolume, 2.0) * 0.45;
    if (this.crowdGainNode) {
      this.crowdGainNode.gain.value = perceptualCrowd;
    }
    if (this.crowdLoopAudio) {
      const fallbackVol = Math.pow(masterVolume * crowdVolume, 2.0) * 0.45;
      this.crowdLoopAudio.volume = this.crowdGainNode ? 1 : fallbackVol;
      this.crowdLoopAudio.muted = fallbackVol <= 0.0005;
    }
  }

  syncAllVolumes() {
    const { masterVolume, sfxVolume, crowdVolume, musicVolume } = useGameStore.getState().options;
    if (this.masterGainNode) this.masterGainNode.gain.value = Math.pow(masterVolume, 2.0);
    if (this.musicGainNode) this.musicGainNode.gain.value = Math.pow(musicVolume, 2.0) * 0.65;
    if (this.crowdGainNode) this.crowdGainNode.gain.value = Math.pow(crowdVolume, 2.0) * 0.45;
    if (this.sfxGainNode) this.sfxGainNode.gain.value = Math.pow(sfxVolume, 2.0);
    this.syncRadioVolume();
    if (!this.musicGainNode && this.introAudio) this.syncMusicVolume();
    if (!this.crowdGainNode && this.crowdLoopAudio) this.syncCrowdVolume();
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
      let audio = this.clipPool.get(src);
      if (!audio) {
        audio = new Audio(src);
        this.routeElementToBus(audio, bus);
        this.clipPool.set(src, audio);
      }
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.volume = this.connectedElements.has(audio)
          ? 1
          : Math.min(1, Math.max(0, volume));
        audio.play().catch(() => {});
      } catch {
        // ignore
      }
    };
    if (delayMs > 0) {
      window.setTimeout(start, delayMs);
    } else {
      start();
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.userUnlocked) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  private getSfxDest(ctx: AudioContext): AudioNode {
    return this.sfxGainNode ?? ctx.destination;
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

    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);

    osc.connect(gain);
    gain.connect(this.getSfxDest(ctx));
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
      gain.gain.setValueAtTime(0.22, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.16);
      osc.connect(gain);
      gain.connect(this.getSfxDest(ctx));
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.18);
    });
  }

  playKick(power = 0.6) {
    const ctx = this.getContext();
    if (!ctx || this.getSfxGain() <= 0.001) return;

    const now = ctx.currentTime;
    // Low thump body
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 + power * 65, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
    gain.gain.setValueAtTime(0.26 + power * 0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.getSfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.14);

    // Subtle leather snap
    const snap = ctx.createOscillator();
    const sGain = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(520 + power * 240, now);
    snap.frequency.exponentialRampToValueAtTime(110, now + 0.04);
    sGain.gain.setValueAtTime(0.08 + power * 0.1, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    snap.connect(sGain);
    sGain.connect(this.getSfxDest(ctx));
    snap.start(now);
    snap.stop(now + 0.05);
  }

  playBounce(intensity = 0.4) {
    const nowMs = Date.now();
    if (nowMs - this.lastBounceAt < 90) return;
    this.lastBounceAt = nowMs;
    const ctx = this.getContext();
    if (!ctx || this.getSfxGain() <= 0.001) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 + clamped * 35, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.07);
    gain.gain.setValueAtTime(0.16 * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.getSfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playPostHit(intensity = 0.8) {
    const nowMs = Date.now();
    if (nowMs - this.lastPostAt < 120) return;
    this.lastPostAt = nowMs;
    const ctx = this.getContext();
    if (!ctx || this.getSfxGain() <= 0.001) return;
    const now = ctx.currentTime;
    [340, 690, 1080].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.35);
      gain.gain.setValueAtTime((0.24 / (i + 1)) * Math.max(0.4, intensity), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      gain.connect(this.getSfxDest(ctx));
      osc.start(now);
      osc.stop(now + 0.4);
    });
  }

  playSave() {
    const ctx = this.getContext();
    if (!ctx || this.getSfxGain() <= 0.001) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.getSfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.12);
    this.playClip('./sounds/crowd-cheers.mp3', this.getCrowdGain() * 0.4, 80, 'crowd');
  }

  playCard(isRed: boolean) {
    const ctx = this.getContext();
    if (!ctx || this.getSfxGain() <= 0.001) return;
    const now = ctx.currentTime;
    const freqs = isRed ? [320, 220] : [480, 560];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      gain.gain.setValueAtTime(0.09, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.08);
      osc.connect(gain);
      gain.connect(this.getSfxDest(ctx));
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.09);
    });
  }

  playWhistle(kind: boolean | 'kickoff' | 'long' | 'short' | 'stop' | 'foul' = false) {
    const sfxVol = this.getSfxGain();
    if (sfxVol <= 0.001) return;

    const resolved = kind === true ? 'long' : kind === false ? 'short' : kind;
    const cached = this.whistleCache[resolved];

    if (cached) {
      try {
        this.routeElementToBus(cached, 'sfx');
        cached.pause();
        cached.currentTime = 0;
        cached.volume = this.connectedElements.has(cached)
          ? 0.95
          : Math.min(1, Math.max(0, sfxVol * 0.95));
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
    if (!ctx || this.getSfxGain() <= 0.001) return;
    const now = ctx.currentTime;
    const dur = long ? 0.55 : 0.24;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.getSfxDest(ctx));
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

    this.playClip('./sounds/goal-roar.mp3', crowdVol * 0.9, 0, 'crowd');
    this.playClip('./sounds/goal-crowd.mp3', crowdVol * 0.65, 900, 'crowd');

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
