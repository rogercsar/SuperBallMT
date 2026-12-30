import { create } from 'zustand';

export interface RadarDot {
  x: number; // normalized -1..1
  z: number; // normalized -1..1
  team: 'home' | 'away' | 'ball' | 'ref';
  isControlled?: boolean;
}

export interface MatchStats {
  homeShots: number;
  awayShots: number;
  homePossessionTicks: number;
  awayPossessionTicks: number;
}

export type MatchHalf = 1 | 2 | 3 | 4 | 'PEN';

export interface PenaltyState {
  home: ('goal' | 'miss')[];
  away: ('goal' | 'miss')[];
  homeScore: number;
  awayScore: number;
  turn: 'home' | 'away';
  winner: 'home' | 'away' | null;
}

interface MatchState {
  homeScore: number;
  awayScore: number;
  elapsedSeconds: number; // 0..90*60 virtual or real match seconds
  half: MatchHalf;
  penalties: PenaltyState | null;
  replayActive: boolean;
  skipReplayNonce: number;
  goalBanner: {
    active: boolean;
    team: 'home' | 'away';
    scorerName: string;
    teamName: string;
  } | null;
  eventBanner: {
    label: string;
    teamShort: string;
    color: string;
  } | null;
  selectedPlayerName: string;
  selectedPlayerNumber: number;
  selectedPlayerStamina: number;
  ballOwner: {
    name: string;
    number: number;
    team: 'home' | 'away';
    teamShort: string;
  } | null;
  kickPower: number;
  isSprinting: boolean;
  stats: MatchStats;
  radarDots: RadarDot[];

  resetMatch: () => void;
  addGoal: (team: 'home' | 'away', scorerName: string, teamName: string) => void;
  clearGoalBanner: () => void;
  setEventBanner: (banner: { label: string; teamShort: string; color: string } | null) => void;
  addShot: (team: 'home' | 'away') => void;
  recordPossession: (team: 'home' | 'away') => void;
  setElapsedSeconds: (seconds: MatchHalf | number, half?: MatchHalf) => void;
  setPenalties: (penalties: PenaltyState | null) => void;
  setReplayActive: (active: boolean) => void;
  triggerSkipReplay: () => void;
  setSelectedPlayerInfo: (name: string, number: number, stamina: number) => void;
  setBallOwner: (
    owner: { name: string; number: number; team: 'home' | 'away'; teamShort: string } | null
  ) => void;
  setKickPower: (power: number) => void;
  setSprinting: (sprinting: boolean) => void;
  setRadarDots: (dots: RadarDot[]) => void;
}

export const useMatchStore = create<MatchState>((set) => ({
  homeScore: 0,
  awayScore: 0,
  elapsedSeconds: 0,
  half: 1,
  penalties: null,
  replayActive: false,
  skipReplayNonce: 0,
  goalBanner: null,
  eventBanner: null,
  selectedPlayerName: 'Jogador',
  selectedPlayerNumber: 10,
  selectedPlayerStamina: 100,
  ballOwner: null,
  kickPower: 0,
  isSprinting: false,
  stats: {
    homeShots: 0,
    awayShots: 0,
    homePossessionTicks: 1,
    awayPossessionTicks: 1,
  },
  radarDots: [],

  resetMatch: () =>
    set({
      homeScore: 0,
      awayScore: 0,
      elapsedSeconds: 0,
      half: 1,
      penalties: null,
      replayActive: false,
      goalBanner: null,
      eventBanner: null,
      ballOwner: null,
      kickPower: 0,
      isSprinting: false,
      stats: {
        homeShots: 0,
        awayShots: 0,
        homePossessionTicks: 1,
        awayPossessionTicks: 1,
      },
      radarDots: [],
    }),

  addGoal: (team, scorerName, teamName) =>
    set((state) => ({
      homeScore: team === 'home' ? state.homeScore + 1 : state.homeScore,
      awayScore: team === 'away' ? state.awayScore + 1 : state.awayScore,
      goalBanner: {
        active: true,
        team,
        scorerName,
        teamName,
      },
    })),

  clearGoalBanner: () => set({ goalBanner: null }),

  setEventBanner: (eventBanner) => set({ eventBanner }),

  addShot: (team) =>
    set((state) => ({
      stats: {
        ...state.stats,
        homeShots: team === 'home' ? state.stats.homeShots + 1 : state.stats.homeShots,
        awayShots: team === 'away' ? state.stats.awayShots + 1 : state.stats.awayShots,
      },
    })),

  recordPossession: (team) =>
    set((state) => ({
      stats: {
        ...state.stats,
        homePossessionTicks:
          team === 'home'
            ? state.stats.homePossessionTicks + 1
            : state.stats.homePossessionTicks,
        awayPossessionTicks:
          team === 'away'
            ? state.stats.awayPossessionTicks + 1
            : state.stats.awayPossessionTicks,
      },
    })),

  setElapsedSeconds: (seconds, half) =>
    set({ elapsedSeconds: Number(seconds), half: half ?? 1 }),
  setPenalties: (penalties) => set({ penalties }),
  setReplayActive: (replayActive) => set({ replayActive }),
  triggerSkipReplay: () => set((s) => ({ skipReplayNonce: s.skipReplayNonce + 1 })),

  setSelectedPlayerInfo: (name, number, stamina) =>
    set({
      selectedPlayerName: name,
      selectedPlayerNumber: number,
      selectedPlayerStamina: stamina,
    }),

  setBallOwner: (ballOwner) => set({ ballOwner }),

  setKickPower: (power) => set({ kickPower: power }),
  setSprinting: (sprinting) => set({ isSprinting: sprinting }),
  setRadarDots: (dots) => set({ radarDots: dots }),
}));
