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
  homeFouls: number;
  awayFouls: number;
  homeYellowCards: number;
  awayYellowCards: number;
  homeRedCards: number;
  awayRedCards: number;
  homeOffsides: number;
  awayOffsides: number;
}

export type MatchHalf = 1 | 2 | 3 | 4 | 'PEN';
export type CrowdReactionState = 'IDLE' | 'EXCITED' | 'GOAL_CELEBRATION' | 'NEAR_MISS' | 'WAVE';

export interface PenaltyState {
  home: ('goal' | 'miss')[];
  away: ('goal' | 'miss')[];
  homeScore: number;
  awayScore: number;
  turn: 'home' | 'away';
  winner: 'home' | 'away' | null;
  introActive?: boolean;
}

export interface CardRecord {
  yellows: number;
  sentOff: boolean;
}

interface MatchState {
  homeScore: number;
  awayScore: number;
  elapsedSeconds: number;
  stoppageMinutes: number;
  half: MatchHalf;
  isHalfTime: boolean;
  homeSubsUsed: number;
  awaySubsUsed: number;
  sentOffKeys: string[];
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
  offsideFlagSide: 'left' | 'right' | null;
  stats: MatchStats;
  radarDots: RadarDot[];
  trainingProgress: {
    active: boolean;
    title: string;
    objective: string;
    current: number;
    target: number;
    attempts: number;
    maxAttempts: number | null;
    status: 'playing' | 'success' | 'failed';
  } | null;
  crowdReaction: {
    state: CrowdReactionState;
    team: 'home' | 'away' | null;
    dangerLevel: number;
    until: number;
  };

  resetMatch: () => void;
  addGoal: (team: 'home' | 'away', scorerName: string, teamName: string) => void;
  clearGoalBanner: () => void;
  setEventBanner: (banner: { label: string; teamShort: string; color: string } | null) => void;
  setCrowdReaction: (
    state: CrowdReactionState,
    team?: 'home' | 'away' | null,
    durationSec?: number,
    dangerLevel?: number
  ) => void;
  addShot: (team: 'home' | 'away') => void;
  addFoul: (team: 'home' | 'away') => void;
  addCard: (team: 'home' | 'away', card: 'yellow' | 'red', playerKey?: string) => void;
  addOffside: (team: 'home' | 'away') => void;
  recordPossession: (team: 'home' | 'away') => void;
  recordSubstitution: (team: 'home' | 'away') => void;
  setElapsedSeconds: (seconds: number, half?: MatchHalf, stoppageMinutes?: number) => void;
  setHalfTime: (active: boolean) => void;
  setPenalties: (penalties: PenaltyState | null) => void;
  setReplayActive: (active: boolean) => void;
  triggerSkipReplay: () => void;
  setSelectedPlayerInfo: (name: string, number: number, stamina: number) => void;
  setBallOwner: (
    owner: { name: string; number: number; team: 'home' | 'away'; teamShort: string } | null
  ) => void;
  setKickPower: (power: number) => void;
  setSprinting: (sprinting: boolean) => void;
  setOffsideFlagSide: (side: 'left' | 'right' | null) => void;
  setRadarDots: (dots: RadarDot[]) => void;
  setTrainingProgress: (progress: MatchState['trainingProgress']) => void;
  applyRemoteSnapshot: (partial: Partial<MatchState>) => void;
}

const initialStats = (): MatchStats => ({
  homeShots: 0,
  awayShots: 0,
  homePossessionTicks: 1,
  awayPossessionTicks: 1,
  homeFouls: 0,
  awayFouls: 0,
  homeYellowCards: 0,
  awayYellowCards: 0,
  homeRedCards: 0,
  awayRedCards: 0,
  homeOffsides: 0,
  awayOffsides: 0,
});

export const useMatchStore = create<MatchState>((set) => ({
  homeScore: 0,
  awayScore: 0,
  elapsedSeconds: 0,
  stoppageMinutes: 0,
  half: 1,
  isHalfTime: false,
  homeSubsUsed: 0,
  awaySubsUsed: 0,
  sentOffKeys: [],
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
  offsideFlagSide: null,
  stats: initialStats(),
  radarDots: [],
  trainingProgress: null,
  crowdReaction: { state: 'IDLE', team: null, dangerLevel: 0, until: 0 },

  resetMatch: () =>
    set({
      homeScore: 0,
      awayScore: 0,
      elapsedSeconds: 0,
      stoppageMinutes: 0,
      half: 1,
      isHalfTime: false,
      homeSubsUsed: 0,
      awaySubsUsed: 0,
      sentOffKeys: [],
      penalties: null,
      replayActive: false,
      goalBanner: null,
      eventBanner: null,
      ballOwner: null,
      kickPower: 0,
      isSprinting: false,
      offsideFlagSide: null,
      stats: initialStats(),
      radarDots: [],
      crowdReaction: { state: 'IDLE', team: null, dangerLevel: 0, until: 0 },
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
  setCrowdReaction: (state, team = null, durationSec = 0, dangerLevel = 0) =>
    set({
      crowdReaction: {
        state,
        team,
        dangerLevel,
        until: durationSec > 0 ? performance.now() + durationSec * 1000 : 0,
      },
    }),

  addShot: (team) =>
    set((state) => ({
      stats: {
        ...state.stats,
        homeShots: team === 'home' ? state.stats.homeShots + 1 : state.stats.homeShots,
        awayShots: team === 'away' ? state.stats.awayShots + 1 : state.stats.awayShots,
      },
    })),

  addFoul: (team) =>
    set((state) => ({
      stats: {
        ...state.stats,
        homeFouls: team === 'home' ? state.stats.homeFouls + 1 : state.stats.homeFouls,
        awayFouls: team === 'away' ? state.stats.awayFouls + 1 : state.stats.awayFouls,
      },
    })),

  addCard: (team, card, playerKey) =>
    set((state) => ({
      sentOffKeys:
        card === 'red' && playerKey && !state.sentOffKeys.includes(playerKey)
          ? [...state.sentOffKeys, playerKey]
          : state.sentOffKeys,
      stats: {
        ...state.stats,
        homeYellowCards:
          team === 'home' && card === 'yellow'
            ? state.stats.homeYellowCards + 1
            : state.stats.homeYellowCards,
        awayYellowCards:
          team === 'away' && card === 'yellow'
            ? state.stats.awayYellowCards + 1
            : state.stats.awayYellowCards,
        homeRedCards:
          team === 'home' && card === 'red'
            ? state.stats.homeRedCards + 1
            : state.stats.homeRedCards,
        awayRedCards:
          team === 'away' && card === 'red'
            ? state.stats.awayRedCards + 1
            : state.stats.awayRedCards,
      },
    })),

  addOffside: (team) =>
    set((state) => ({
      stats: {
        ...state.stats,
        homeOffsides: team === 'home' ? state.stats.homeOffsides + 1 : state.stats.homeOffsides,
        awayOffsides: team === 'away' ? state.stats.awayOffsides + 1 : state.stats.awayOffsides,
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

  recordSubstitution: (team) =>
    set((state) => ({
      homeSubsUsed: team === 'home' ? state.homeSubsUsed + 1 : state.homeSubsUsed,
      awaySubsUsed: team === 'away' ? state.awaySubsUsed + 1 : state.awaySubsUsed,
    })),

  setElapsedSeconds: (seconds, half, stoppageMinutes) =>
    set((state) => {
      const nextSec = Math.floor(seconds);
      const nextHalf = half ?? state.half;
      const nextStop = stoppageMinutes ?? state.stoppageMinutes;
      if (
        state.elapsedSeconds === nextSec &&
        state.half === nextHalf &&
        state.stoppageMinutes === nextStop
      ) {
        return state;
      }
      return {
        elapsedSeconds: nextSec,
        half: nextHalf,
        stoppageMinutes: nextStop,
      };
    }),

  setHalfTime: (isHalfTime) => set({ isHalfTime }),

  setPenalties: (penalties) => set({ penalties }),
  setReplayActive: (replayActive) => set({ replayActive }),
  triggerSkipReplay: () => set((s) => ({ skipReplayNonce: s.skipReplayNonce + 1 })),

  setSelectedPlayerInfo: (name, number, stamina) =>
    set((state) => {
      const rounded = Math.round(stamina);
      if (
        state.selectedPlayerName === name &&
        state.selectedPlayerNumber === number &&
        state.selectedPlayerStamina === rounded
      ) {
        return state;
      }
      return {
        selectedPlayerName: name,
        selectedPlayerNumber: number,
        selectedPlayerStamina: rounded,
      };
    }),

  setBallOwner: (ballOwner) => set({ ballOwner }),
  setKickPower: (power) =>
    set((state) => {
      const rounded = Math.round(power * 100) / 100;
      return state.kickPower === rounded ? state : { kickPower: rounded };
    }),
  setSprinting: (sprinting) =>
    set((state) => (state.isSprinting === sprinting ? state : { isSprinting: sprinting })),
  setOffsideFlagSide: (offsideFlagSide) =>
    set((state) => (state.offsideFlagSide === offsideFlagSide ? state : { offsideFlagSide })),
  setRadarDots: (radarDots) => set({ radarDots }),
  setTrainingProgress: (trainingProgress) => set({ trainingProgress }),
  applyRemoteSnapshot: (partial) => set(partial),
}));
