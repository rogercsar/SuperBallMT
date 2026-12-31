import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { FormationId } from '../data/formations';
import { TrainingCategory, TrainingDrillType } from '../data/trainingModes';
import { SkyId } from '../data/skys';
import { MT_TEAMS, PlayerData, getTeamById } from '../data/teams';
import { UserProfile } from '../services/database';
import { DeviceProfile, getDeviceProfile } from '../utils/devicePerformance';

export type GameScreen =
  | 'SPLASH'
  | 'AUTH'
  | 'TITLE'
  | 'MAIN_MENU'
  | 'PROFILE'
  | 'COPA_MT'
  | 'OPTIONS'
  | 'TEAM_SELECT'
  | 'TEAM_MANAGEMENT'
  | 'KIT_SELECT'
  | 'LOADING'
  | 'MATCH'
  | 'TRAINING_SELECT'
  | 'TRAINING'
  | 'PAUSE'
  | 'POST_MATCH';

export type GraphicsQuality = 'high' | 'medium' | 'low';
export type DifficultyLevel = 'amador' | 'profissional' | 'varzea_braba';
export type CameraMode = 'broadcast' | 'third_person' | 'first_person';
export type MatchMode = '1P_CPU' | '1P_2P';
export type TouchControlsMode = 'auto' | 'on' | 'off';
export type InputDeviceMode = 'auto' | 'keyboard' | 'gamepad';
export type GamepadPreset = 'standard' | 'classic_pes';
export type TurfType = 'classic' | 'striped' | 'checkered' | 'worn';
export type MatchFormat = 'single' | 'two_legs';

export interface GameOptions {
  masterVolume: number;
  sfxVolume: number;
  crowdVolume: number;
  musicVolume: number;
  radioEnabled: boolean;
  selectedRadioId: string;
  customRadioUrl: string;
  youtubePlaylistUrl: string;
  graphicsQuality: GraphicsQuality;
  cameraMode: CameraMode;
  skyId: SkyId;
  matchDurationMinutes: 2 | 3 | 5 | 10;
  matchHalves: 1 | 2;
  extraTimeEnabled: boolean;
  penaltiesEnabled: boolean;
  maxSubstitutions: 3 | 5 | 99;
  turfType: TurfType;
  selectedStadium: string;
  selectedBallId: string;
  matchFormat: MatchFormat;
  difficulty: DifficultyLevel;
  p1Scheme: 'wasd' | 'arrows';
  touchControlsMode: TouchControlsMode;
  inputDevice: InputDeviceMode;
  gamepadPreset: GamepadPreset;
  gamepadDeadzone: number;
  gamepadVibration: boolean;
}

interface GameState {
  screen: GameScreen;
  returnScreen: GameScreen;
  activePlayScreen: 'MATCH' | 'TRAINING';
  matchMode: MatchMode;
  homeTeamId: string;
  awayTeamId: string;
  homeKitIndex: number;
  awayKitIndex: number;
  homeFormation: FormationId;
  awayFormation: FormationId;
  managingSide: 'home' | 'away';
  squads: Record<string, PlayerData[]>;
  options: GameOptions;
  matchNonce: number;
  currentProfile: UserProfile | null;
  activeTournamentId: string | null;
  trainingConfig: {
    category: TrainingCategory;
    drill: TrainingDrillType;
    careerStageId: string | null;
  };
  completedCareerStages: string[];
  autoQuality: boolean;
  deviceProfile: DeviceProfile;

  setScreen: (screen: GameScreen, returnTo?: GameScreen) => void;
  setTrainingConfig: (config: {
    category: TrainingCategory;
    drill: TrainingDrillType;
    careerStageId: string | null;
  }) => void;
  completeCareerStage: (stageId: string) => void;
  setMatchMode: (mode: MatchMode) => void;
  setCurrentProfile: (profile: UserProfile | null) => void;
  setActiveTournamentId: (id: string | null) => void;
  setManagingSide: (side: 'home' | 'away') => void;
  selectHomeTeam: (teamId: string) => void;
  selectAwayTeam: (teamId: string) => void;
  setHomeKit: (index: number) => void;
  setAwayKit: (index: number) => void;
  setFormation: (side: 'home' | 'away', formation: FormationId) => void;
  swapPlayers: (teamId: string, indexA: number, indexB: number) => void;
  setTeamSquad: (teamId: string, squad: PlayerData[]) => void;
  updateOptions: (partial: Partial<GameOptions>) => void;
  setAutoQuality: (auto: boolean) => void;
  bumpMatchNonce: () => void;
}

const initialSquads: Record<string, PlayerData[]> = {};
for (const t of MT_TEAMS) {
  initialSquads[t.id] = t.players.map((p) => ({ ...p }));
}

const detectedDevice = getDeviceProfile();

const DEFAULT_OPTIONS: GameOptions = {
  masterVolume: 0.7,
  sfxVolume: 0.8,
  crowdVolume: 0.6,
  musicVolume: 0.5,
  radioEnabled: false,
  selectedRadioId: 'eletronica',
  customRadioUrl: '',
  youtubePlaylistUrl: '',
  graphicsQuality: detectedDevice.recommendedQuality,
  cameraMode: 'broadcast',
  skyId: 'golden-sunset',
  matchDurationMinutes: 3,
  matchHalves: 2,
  extraTimeEnabled: false,
  penaltiesEnabled: true,
  maxSubstitutions: 5,
  turfType: 'classic',
  selectedStadium: 'Arena Pantanal Raiz',
  selectedBallId: 'default',
  matchFormat: 'single',
  difficulty: 'profissional',
  p1Scheme: 'wasd',
  touchControlsMode: 'auto',
  inputDevice: 'auto',
  gamepadPreset: 'standard',
  gamepadDeadzone: 0.18,
  gamepadVibration: true,
};

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      screen: 'SPLASH',
      returnScreen: 'MAIN_MENU',
      activePlayScreen: 'MATCH',
      matchMode: '1P_CPU',
      homeTeamId: 'coxipo',
      awayTeamId: 'vg-united',
      homeKitIndex: 0,
      awayKitIndex: 0,
      homeFormation: '4-3-3',
      awayFormation: '4-4-2',
      managingSide: 'home',
      squads: initialSquads,
      matchNonce: 0,
      currentProfile: null,
      activeTournamentId: null,
      trainingConfig: { category: 'free', drill: 'free', careerStageId: null },
      completedCareerStages: [],
      autoQuality: true,
      deviceProfile: detectedDevice,
      options: DEFAULT_OPTIONS,

      setScreen: (screen, returnTo) =>
        set((state) => ({
          screen,
          returnScreen: returnTo ?? state.returnScreen,
          activePlayScreen:
            screen === 'TRAINING'
              ? 'TRAINING'
              : screen === 'MATCH'
                ? 'MATCH'
                : state.activePlayScreen,
        })),

      setMatchMode: (matchMode) => set({ matchMode }),
      setCurrentProfile: (currentProfile) => set({ currentProfile }),
      setActiveTournamentId: (activeTournamentId) => set({ activeTournamentId }),
      setTrainingConfig: (trainingConfig) => set({ trainingConfig }),
      completeCareerStage: (stageId) =>
        set((state) => ({
          completedCareerStages: state.completedCareerStages.includes(stageId)
            ? state.completedCareerStages
            : [...state.completedCareerStages, stageId],
        })),

      setManagingSide: (side) => set({ managingSide: side }),

      selectHomeTeam: (teamId) => {
        const team = getTeamById(teamId);
        set({
          homeTeamId: teamId,
          homeFormation: team.defaultFormation,
          homeKitIndex: 0,
        });
      },

      selectAwayTeam: (teamId) => {
        const team = getTeamById(teamId);
        const sameTeam = teamId === get().homeTeamId;
        set({
          awayTeamId: teamId,
          awayFormation: team.defaultFormation,
          awayKitIndex: sameTeam ? 1 : 0,
        });
      },

      setHomeKit: (index) => set({ homeKitIndex: index }),
      setAwayKit: (index) => set({ awayKitIndex: index }),

      setFormation: (side, formation) =>
        set(side === 'home' ? { homeFormation: formation } : { awayFormation: formation }),

      swapPlayers: (teamId, indexA, indexB) =>
        set((state) => {
          const current = [...(state.squads[teamId] ?? [])];
          if (!current[indexA] || !current[indexB]) return state;
          const temp = current[indexA];
          current[indexA] = current[indexB];
          current[indexB] = temp;
          return {
            squads: {
              ...state.squads,
              [teamId]: current,
            },
          };
        }),

      setTeamSquad: (teamId, squad) =>
        set((state) => ({
          squads: {
            ...state.squads,
            [teamId]: squad.map((p) => ({ ...p })),
          },
        })),

      updateOptions: (partial) =>
        set((state) => ({
          autoQuality: partial.graphicsQuality ? false : state.autoQuality,
          options: { ...state.options, ...partial },
        })),

      setAutoQuality: (auto) =>
        set((state) => ({
          autoQuality: auto,
          options: auto
            ? { ...state.options, graphicsQuality: state.deviceProfile.recommendedQuality }
            : state.options,
        })),

      bumpMatchNonce: () => set((state) => ({ matchNonce: state.matchNonce + 1 })),
    }),
    {
      name: 'superball_game_options_v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        options: {
          ...state.options,
          // Always start with radio off until user explicitly clicks play
          radioEnabled: false,
        },
        autoQuality: state.autoQuality,
        completedCareerStages: state.completedCareerStages,
      }),
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<GameState> | undefined;
        if (!persisted) return currentState;
        const autoQ = persisted.autoQuality ?? currentState.autoQuality;
        return {
          ...currentState,
          autoQuality: autoQ,
          completedCareerStages: Array.isArray(persisted.completedCareerStages)
            ? persisted.completedCareerStages
            : currentState.completedCareerStages,
          options: {
            ...currentState.options,
            ...(persisted.options ?? {}),
            radioEnabled: false,
            graphicsQuality: autoQ
              ? currentState.deviceProfile.recommendedQuality
              : persisted.options?.graphicsQuality ?? currentState.options.graphicsQuality,
          },
        };
      },
    }
  )
);
