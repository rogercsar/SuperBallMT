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

export interface LocalAudioTrack {
  id: string;
  name: string;
  url: string;
}

type MusicSource = 'none' | 'radio' | 'youtube' | 'local';
type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'error';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  nextVideo: () => void;
  previousVideo: () => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  loadPlaylist: (opts: { list: string; listType: 'playlist'; index?: number }) => void;
  loadVideoById: (videoId: string) => void;
  getVideoData?: () => { title?: string };
  getPlayerState?: () => number;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          width?: number | string;
          height?: number | string;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export function parseYouTubeSource(
  raw: string
): { kind: 'playlist'; listId: string } | { kind: 'video'; videoId: string } | null {
  const input = raw.trim();
  if (!input) return null;
  if (/^(PL|RD|UU|OLAK5uy_)[A-Za-z0-9_-]{8,}$/.test(input)) {
    return { kind: 'playlist', listId: input };
  }
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) {
    return { kind: 'video', videoId: input };
  }
  try {
    const parsed = new URL(input);
    const host = parsed.hostname.toLowerCase();
    const isYt =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host === 'music.youtube.com';
    if (!isYt) return null;

    const listId = parsed.searchParams.get('list');
    if (listId && /^[A-Za-z0-9_-]{8,}$/.test(listId)) {
      return { kind: 'playlist', listId };
    }
    if (host === 'youtu.be') {
      const vid = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (vid && /^[A-Za-z0-9_-]{11}$/.test(vid)) return { kind: 'video', videoId: vid };
    }
    const vParam = parsed.searchParams.get('v');
    if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) {
      return { kind: 'video', videoId: vParam };
    }
    const shortsMatch = parsed.pathname.match(/\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
    if (shortsMatch) return { kind: 'video', videoId: shortsMatch[1] };
  } catch {
    return null;
  }
  return null;
}

export const useAudioStatusStore = create<{
  musicSource: MusicSource;
  radioStatus: PlaybackStatus;
  radioError: string | null;
  youtubeStatus: PlaybackStatus;
  youtubeError: string | null;
  youtubeTitle: string | null;
  localTracks: LocalAudioTrack[];
  localCurrentIndex: number;
  localPlaying: boolean;
  setMusicSource: (source: MusicSource) => void;
  setRadioStatus: (status: PlaybackStatus, error?: string | null) => void;
  setYoutubeStatus: (status: PlaybackStatus, error?: string | null, title?: string | null) => void;
  setLocalState: (patch: Partial<{
    localTracks: LocalAudioTrack[];
    localCurrentIndex: number;
    localPlaying: boolean;
  }>) => void;
}>((set) => ({
  musicSource: 'none',
  radioStatus: 'idle',
  radioError: null,
  youtubeStatus: 'idle',
  youtubeError: null,
  youtubeTitle: null,
  localTracks: [],
  localCurrentIndex: 0,
  localPlaying: false,
  setMusicSource: (musicSource) => set({ musicSource }),
  setRadioStatus: (radioStatus, radioError = null) => set({ radioStatus, radioError }),
  setYoutubeStatus: (youtubeStatus, youtubeError = null, youtubeTitle = undefined) =>
    set((s) => ({
      youtubeStatus,
      youtubeError,
      youtubeTitle: youtubeTitle === undefined ? s.youtubeTitle : youtubeTitle,
    })),
  setLocalState: (patch) => set(patch),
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

  private localAudio: HTMLAudioElement | null = null;
  private localTracks: LocalAudioTrack[] = [];
  private localIndex = 0;
  private wasLocalPlayingBeforeHide = false;

  private ytPlayer: YTPlayerInstance | null = null;
  private ytContainer: HTMLDivElement | null = null;
  private ytApiLoading = false;
  private ytReady = false;
  private pendingYtSource: ReturnType<typeof parseYouTubeSource> = null;
  private wasYtPlayingBeforeHide = false;

  private introAudio: HTMLAudioElement | null = null;
  private shouldPlayIntro = false;

  private crowdLoopAudio: HTMLAudioElement | null = null;
  private crowdLoopIdx = 0;
  private shouldPlayCrowd = false;
  private crowdBurstTimer: number | null = null;
  private crowdExcitement = 0.2;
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
        this.wasLocalPlayingBeforeHide = Boolean(this.localAudio && !this.localAudio.paused);
        this.wasYtPlayingBeforeHide = useAudioStatusStore.getState().youtubeStatus === 'playing';
        this.introAudio?.pause();
        this.crowdLoopAudio?.pause();
        this.radioAudio?.pause();
        this.localAudio?.pause();
        try {
          this.ytPlayer?.pauseVideo();
        } catch {
          // ignore
        }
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
        if (this.wasLocalPlayingBeforeHide && this.localAudio) {
          this.localAudio.play().catch(() => {});
        }
        if (this.wasYtPlayingBeforeHide && this.ytPlayer) {
          try {
            this.ytPlayer.playVideo();
          } catch {
            // ignore
          }
        }
        this.syncScreenAudio(useGameStore.getState().screen);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', () => {
      this.introAudio?.pause();
      this.crowdLoopAudio?.pause();
      this.radioAudio?.pause();
      this.localAudio?.pause();
      try {
        this.ytPlayer?.pauseVideo();
      } catch {
        // ignore
      }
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
    const localPlaying = Boolean(this.localAudio && !this.localAudio.paused && !this.localAudio.ended);
    const ytActive = useAudioStatusStore.getState().musicSource === 'youtube';
    return radioEnabled || radioPlaying || localPlaying || ytActive;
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
    this.updateYouTubeContainerVisibility(screen);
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

    this.stopYouTube(false);
    this.stopLocal(false);
    this.stopIntro();
    statusStore.setMusicSource('radio');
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

  stopRadio(syncAfter = true) {
    if (this.radioAudio) {
      this.radioAudio.pause();
    }
    const statusStore = useAudioStatusStore.getState();
    statusStore.setRadioStatus('idle', null);
    if (statusStore.musicSource === 'radio') statusStore.setMusicSource('none');
    if (syncAfter) this.syncScreenAudio(useGameStore.getState().screen);
  }

  syncRadioVolume() {
    if (!this.radioAudio) return;
    const { masterVolume, musicVolume } = useGameStore.getState().options;
    const vol = Math.pow(Math.min(1, Math.max(0, masterVolume * musicVolume)), 2.0);
    this.radioAudio.volume = vol;
    this.radioAudio.muted = vol <= 0.0005;
  }

  // ===== YouTube Playlist / Video Player =====
  private ensureYouTubeContainer(): HTMLDivElement | null {
    if (typeof document === 'undefined') return null;
    if (!this.ytContainer) {
      const host = document.createElement('div');
      host.id = 'superball-yt-host';
      host.style.position = 'fixed';
      host.style.bottom = '8px';
      host.style.right = '8px';
      host.style.width = '136px';
      host.style.height = '76px';
      host.style.borderRadius = '8px';
      host.style.overflow = 'hidden';
      host.style.border = '1px solid rgba(255,255,255,0.22)';
      host.style.background = '#000';
      host.style.boxShadow = '0 4px 16px rgba(0,0,0,0.5)';
      host.style.display = 'none';
      const inner = document.createElement('div');
      inner.id = 'superball-yt-player';
      host.appendChild(inner);
      document.body.appendChild(host);
      this.ytContainer = host;
    }
    return this.ytContainer;
  }

  private updateYouTubeContainerVisibility(screen: string) {
    if (!this.ytContainer) return;
    const active = useAudioStatusStore.getState().musicSource === 'youtube';
    if (!active) {
      this.ytContainer.style.display = 'none';
      return;
    }
    const inGameplay = screen === 'MATCH' || screen === 'TRAINING';
    this.ytContainer.style.display = 'block';
    this.ytContainer.style.zIndex = inGameplay ? '5' : '45';
    this.ytContainer.style.opacity = inGameplay ? '0.06' : '0.92';
    this.ytContainer.style.pointerEvents = inGameplay ? 'none' : 'auto';
  }

  private applyYouTubeSource(source: NonNullable<ReturnType<typeof parseYouTubeSource>>) {
    if (!this.ytPlayer || !this.ytReady) return;
    if (source.kind === 'playlist') {
      this.ytPlayer.loadPlaylist({ list: source.listId, listType: 'playlist', index: 0 });
    } else {
      this.ytPlayer.loadVideoById(source.videoId);
    }
    this.syncYouTubeVolume();
  }

  playYouTube(rawUrl: string) {
    if (typeof window === 'undefined') return;
    const parsed = parseYouTubeSource(rawUrl);
    const statusStore = useAudioStatusStore.getState();
    if (!parsed) {
      statusStore.setYoutubeStatus('error', 'Link inválido. Cole uma URL de playlist ou vídeo do YouTube.');
      return;
    }

    useGameStore.getState().updateOptions({ radioEnabled: false, youtubePlaylistUrl: rawUrl.trim() });
    this.stopRadio(false);
    this.stopLocal(false);
    this.stopIntro();
    statusStore.setMusicSource('youtube');
    statusStore.setYoutubeStatus('loading', null);
    this.pendingYtSource = parsed;

    const host = this.ensureYouTubeContainer();
    this.updateYouTubeContainerVisibility(useGameStore.getState().screen);
    if (!host) return;

    if (this.ytPlayer && this.ytReady) {
      this.applyYouTubeSource(parsed);
      return;
    }

    if (window.YT?.Player) {
      this.createYouTubePlayer();
      return;
    }

    if (!this.ytApiLoading) {
      this.ytApiLoading = true;
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        this.createYouTubePlayer();
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        this.ytApiLoading = false;
        useAudioStatusStore
          .getState()
          .setYoutubeStatus('error', 'Não foi possível carregar a API do YouTube.');
      };
      document.head.appendChild(script);
    }
  }

  private createYouTubePlayer() {
    const inner = document.getElementById('superball-yt-player');
    if (!inner || !window.YT?.Player || this.ytPlayer) return;
    const initial = this.pendingYtSource;
    const playerVars: Record<string, string | number> = {
      autoplay: 1,
      playsinline: 1,
      rel: 0,
      modestbranding: 1,
      origin: window.location.origin,
    };
    if (initial?.kind === 'playlist') {
      playerVars.listType = 'playlist';
      playerVars.list = initial.listId;
    }
    this.ytPlayer = new window.YT.Player(inner, {
      width: '100%',
      height: '100%',
      videoId: initial?.kind === 'video' ? initial.videoId : undefined,
      playerVars,
      events: {
        onReady: (e) => {
          this.ytReady = true;
          this.syncYouTubeVolume();
          if (this.pendingYtSource) {
            this.applyYouTubeSource(this.pendingYtSource);
          } else {
            e.target.playVideo();
          }
        },
        onStateChange: (e) => {
          const st = useAudioStatusStore.getState();
          const title = e.target.getVideoData?.()?.title || null;
          if (e.data === 1) {
            st.setYoutubeStatus('playing', null, title);
          } else if (e.data === 3) {
            st.setYoutubeStatus('loading', null, title);
          } else if (e.data === 2 && st.musicSource === 'youtube') {
            st.setYoutubeStatus('idle', null, title);
          }
        },
        onError: () => {
          useAudioStatusStore
            .getState()
            .setYoutubeStatus('error', 'Vídeo/playlist indisponível ou bloqueado para reprodução externa.');
        },
      },
    });
  }

  nextYouTubeTrack() {
    try {
      this.ytPlayer?.nextVideo();
    } catch {
      // ignore
    }
  }

  prevYouTubeTrack() {
    try {
      this.ytPlayer?.previousVideo();
    } catch {
      // ignore
    }
  }

  stopYouTube(syncAfter = true) {
    try {
      this.ytPlayer?.pauseVideo();
    } catch {
      // ignore
    }
    const statusStore = useAudioStatusStore.getState();
    statusStore.setYoutubeStatus('idle', null);
    if (statusStore.musicSource === 'youtube') statusStore.setMusicSource('none');
    this.updateYouTubeContainerVisibility(useGameStore.getState().screen);
    if (syncAfter) this.syncScreenAudio(useGameStore.getState().screen);
  }

  syncYouTubeVolume() {
    if (!this.ytPlayer || !this.ytReady) return;
    const { masterVolume, musicVolume } = useGameStore.getState().options;
    const vol = Math.pow(Math.min(1, Math.max(0, masterVolume * musicVolume)), 2.0);
    try {
      this.ytPlayer.setVolume(Math.round(vol * 100));
      if (vol <= 0.0005) this.ytPlayer.mute();
      else this.ytPlayer.unMute();
    } catch {
      // ignore
    }
  }

  // ===== Local Audio Playlist =====
  setLocalTracks(files: FileList | File[]) {
    const fileArr = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(f.name)
    );
    if (fileArr.length === 0) return;

    this.localTracks.forEach((t) => URL.revokeObjectURL(t.url));
    this.localTracks = fileArr.map((f, i) => ({
      id: `${Date.now()}-${i}`,
      name: f.name.replace(/\.[^/.]+$/, ''),
      url: URL.createObjectURL(f),
    }));
    this.localIndex = 0;
    useAudioStatusStore.getState().setLocalState({
      localTracks: this.localTracks,
      localCurrentIndex: 0,
      localPlaying: false,
    });
    this.playLocalTrack(0);
  }

  playLocalTrack(index = this.localIndex) {
    if (typeof window === 'undefined' || this.localTracks.length === 0) return;
    const safeIdx = ((index % this.localTracks.length) + this.localTracks.length) % this.localTracks.length;
    this.localIndex = safeIdx;
    const track = this.localTracks[safeIdx];

    useGameStore.getState().updateOptions({ radioEnabled: false });
    this.stopRadio(false);
    this.stopYouTube(false);
    this.stopIntro();

    if (!this.localAudio) {
      this.localAudio = new Audio();
      this.localAudio.addEventListener('ended', () => {
        this.playLocalTrack(this.localIndex + 1);
      });
    }
    if (this.localAudio.src !== track.url) {
      this.localAudio.src = track.url;
    }
    this.syncLocalVolume();
    const st = useAudioStatusStore.getState();
    st.setMusicSource('local');
    st.setLocalState({ localCurrentIndex: safeIdx, localPlaying: true });
    this.localAudio.play().catch(() => {
      useAudioStatusStore.getState().setLocalState({ localPlaying: false });
    });
  }

  nextLocalTrack() {
    if (this.localTracks.length === 0) return;
    this.playLocalTrack(this.localIndex + 1);
  }

  prevLocalTrack() {
    if (this.localTracks.length === 0) return;
    this.playLocalTrack(this.localIndex - 1);
  }

  stopLocal(syncAfter = true) {
    if (this.localAudio) {
      this.localAudio.pause();
    }
    const st = useAudioStatusStore.getState();
    st.setLocalState({ localPlaying: false });
    if (st.musicSource === 'local') st.setMusicSource('none');
    if (syncAfter) this.syncScreenAudio(useGameStore.getState().screen);
  }

  clearLocalTracks() {
    this.stopLocal();
    this.localTracks.forEach((t) => URL.revokeObjectURL(t.url));
    this.localTracks = [];
    this.localIndex = 0;
    useAudioStatusStore.getState().setLocalState({
      localTracks: [],
      localCurrentIndex: 0,
      localPlaying: false,
    });
  }

  syncLocalVolume() {
    if (!this.localAudio) return;
    const { masterVolume, musicVolume } = useGameStore.getState().options;
    const vol = Math.pow(Math.min(1, Math.max(0, masterVolume * musicVolume)), 2.0);
    this.localAudio.volume = vol;
    this.localAudio.muted = vol <= 0.0005;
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

  setCrowdExcitement(level: number) {
    const clamped = Math.max(0, Math.min(1, level));
    if (Math.abs(clamped - this.crowdExcitement) < 0.04) return;
    this.crowdExcitement = clamped;
    this.syncCrowdVolume();
  }

  syncCrowdVolume() {
    const { masterVolume, crowdVolume } = useGameStore.getState().options;
    const excitementBoost = 0.8 + this.crowdExcitement * 0.55;
    const perceptualCrowd = Math.min(1, Math.pow(crowdVolume, 2.0) * 0.45 * excitementBoost);
    if (this.crowdGainNode) {
      this.crowdGainNode.gain.value = perceptualCrowd;
    }
    if (this.crowdLoopAudio) {
      const fallbackVol = Math.min(1, Math.pow(masterVolume * crowdVolume, 2.0) * 0.45 * excitementBoost);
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
    this.syncYouTubeVolume();
    this.syncLocalVolume();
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
