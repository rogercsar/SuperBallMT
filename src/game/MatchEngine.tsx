import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FORMATIONS } from '../data/formations';
import {
  getTrainingChallengeById,
  getTrainingDrillLabel,
  TrainingChallenge,
  TrainingDrillType,
} from '../data/trainingModes';
import { getTeamById, PlayerData } from '../data/teams';
import { useGameStore } from '../store/gameStore';
import { RadarDot, useMatchStore } from '../store/matchStore';
import { audioManager } from '../components/AudioManager';
import { crowdAudio } from './audio/CrowdAudio';
import { p2pManager, P2PKickAction, useP2PStore } from '../services/p2pManager';
import { BALL_RADIUS, BallEffects, BallMesh } from './Ball';
import { emitTurfBurst, MatchEffects } from './MatchEffects';
import { HALF_L, HALF_W, GOAL_HALF_W, GOAL_HEIGHT, triggerGoalNetRipple } from './Pitch';
import { getSlideBlend, PlayerAnimState, PlayerModel } from './PlayerModel';
import { Officials } from './Referee';
import { virtualInput } from './virtualInput';
import {
  createTacticalTargetBuffer,
  isActorOffside,
  updateTacticalAnchors,
} from './ai/TacticalAI';
import {
  applyDefensiveZone,
  applySupportBehavior,
  chooseCpuAction,
  createTeamAssignments,
  getTeamAIState,
  nextDeterministicRandom,
  randomCpuPassPower,
  updateCoverTarget,
  updateTeamAssignments,
} from './ai/TeamAI';
import {
  arrangeSetPiecePositions,
  findSetPieceTakerIndex,
  getAutomaticRestartDelay,
  getKickoffPosition,
  getSetPiecePhase,
  positionDefensiveWall,
  chooseAutomaticRestartTarget,
  updateAutomaticRestartVelocity,
} from './ai/SetPiecesAI';
import type { MatchFlowPhase } from './ai/SetPiecesAI';
import {
  approachVelocity,
  classifyBallBoundary,
  clampThrowInRotation,
  computeStealChance,
  enforceSetPieceDistance,
  getDefendingStat,
  gkReactionSeconds,
  gkReachByHeight,
  passLaneClearance,
  passLanePenalty,
  getPenaltySpotZ,
  GRAVITY,
  isInsidePenaltyBox,
  lerpAngle,
  separatePlayers,
  solveShotVerticalVelocity,
  stepBallPhysics,
} from './sim';

interface SimPlayer {
  index: number;
  team: 'home' | 'away';
  data: PlayerData;
  isGK: boolean;
  sentOff: boolean;
  yellowCards: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotY: number;
  stamina: number;
  isMoving: boolean;
  speedRatio: number;
  kickTimer: number;
  kickFoot: 'left' | 'right';
  kickPower?: number;
  isShortPass?: boolean;
  aerialType?: 'volley' | 'bicycle' | null;
  gkDiveTimer: number;
  gkRecoverTimer: number;
  gkDiveDir: number;
  gkDiveHeight: 'high' | 'low';
  gkDistributeStyle: 'overarm' | 'underarm' | 'punt' | null;
  gkDistributeTimer: number;
  gkReactTimer: number;
  gkReactLock: boolean;
  dribbleSkillTimer: number;
  slideTimer: number;
  fallTimer: number;
  headerTimer: number;
  headerIsHead: boolean;
  oneTwoRunTimer: number;
  tackleCooldown: number;
  roleX: number;
  roleZ: number;
  animState: React.MutableRefObject<PlayerAnimState>;
}

// Hoisted reusable temporaries to avoid per-frame GC allocations
const _camTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _ballVec3 = { x: 0, y: 0, z: 0 };
const _ballVel3 = { x: 0, y: 0, z: 0 };
const _kickoffTarget = { x: 0, z: 0 };
const _coverTarget = { x: 0, z: 0 };
const SLIDE_DURATION = 0.68;
const GK_RECOVERY_DURATION = 0.42;

function getGkRecoveryBlend(timer: number): number {
  const progress = Math.max(0, Math.min(1, 1 - timer / GK_RECOVERY_DURATION));
  return progress * progress * (3 - 2 * progress);
}

function triggerHaptic(durationMs = 60, weak = 0.25, strong = 0.55) {
  const opts = useGameStore.getState().options;
  if (!opts.gamepadVibration) return;
  try {
    const gp = navigator.getGamepads?.()[0] as Gamepad & {
      vibrationActuator?: {
        playEffect: (
          type: string,
          params: { duration: number; weakMagnitude: number; strongMagnitude: number }
        ) => Promise<string>;
      };
    };
    if (gp?.vibrationActuator?.playEffect) {
      gp.vibrationActuator
        .playEffect('dual-rumble', {
          duration: durationMs,
          weakMagnitude: weak,
          strongMagnitude: strong,
        })
        .catch(() => {});
    } else if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(Math.min(120, durationMs));
    }
  } catch {
    // ignore unsupported vibration API
  }
}

export const MatchEngine: React.FC = () => {
  const { camera } = useThree();
  const screen = useGameStore((s) => s.screen);
  const activePlayScreen = useGameStore((s) => s.activePlayScreen);
  const setScreen = useGameStore((s) => s.setScreen);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const homeKitIndex = useGameStore((s) => s.homeKitIndex);
  const awayKitIndex = useGameStore((s) => s.awayKitIndex);
  const homeFormationId = useGameStore((s) => s.homeFormation);
  const awayFormationId = useGameStore((s) => s.awayFormation);
  const squads = useGameStore((s) => s.squads);
  const options = useGameStore((s) => s.options);
  const matchNonce = useGameStore((s) => s.matchNonce);
  const matchMode = useGameStore((s) => s.matchMode);

  const isTraining =
    screen === 'TRAINING' || (screen === 'PAUSE' && activePlayScreen === 'TRAINING');
  const isPaused = screen !== 'MATCH' && screen !== 'TRAINING';

  const homeTeam = useMemo(() => getTeamById(homeTeamId), [homeTeamId]);
  const awayTeam = useMemo(() => getTeamById(awayTeamId), [awayTeamId]);
  const homeKit = homeTeam.kits[homeKitIndex] ?? homeTeam.kits[0];
  const awayKit = awayTeam.kits[awayKitIndex] ?? awayTeam.kits[0];

  const homeSquad = useMemo(
    () => (squads[homeTeamId] ?? homeTeam.players).slice(0, 11),
    [squads, homeTeamId, homeTeam]
  );
  const awaySquad = useMemo(
    () => (squads[awayTeamId] ?? awayTeam.players).slice(0, 11),
    [squads, awayTeamId, awayTeam]
  );

  const ballRef = useRef<THREE.Group>(null);
  const ballPos = useRef(new THREE.Vector3(0, BALL_RADIUS, 0));
  const ballVel = useRef(new THREE.Vector3(0, 0, 0));

  const lastTouchTeam = useRef<'home' | 'away'>('home');
  const lastTouchName = useRef<string>(homeSquad[10]?.name ?? 'Atacante');
  const lastTouchIdxRef = useRef<number>(10);
  const lastTouchWasFootPassRef = useRef<boolean>(false);
  const lastPassInfoRef = useRef<{
    active: boolean;
    team: 'home' | 'away';
    passerIdx: number;
    ballZ: number;
    offsideSnapshots: boolean[];
    timer: number;
  }>({ active: false, team: 'home', passerIdx: -1, ballZ: 0, offsideSnapshots: [], timer: 0 });
  const lastScorerTeamRef = useRef<'home' | 'away'>('home');
  const celebrationStyleRef = useRef<0 | 1 | 2>(0);
  const homeAttackDirRef = useRef<1 | -1>(1); // Swaps to -1 at halftime & 2nd half of extra time

  const replayBufferRef = useRef<
    Array<{
      ball: [number, number, number];
      players: [number, number, number, number, number, number, number][];
    }>
  >([]);
  const replayPlaybackIdxRef = useRef<number>(0);
  const replayTickRef = useRef<number>(0);
  const lastSkipNonceRef = useRef<number>(0);

  const controlledIdxRef = useRef<number>(10);
  const [controlledIdxState, setControlledIdxState] = useState(10);
  const controlledAwayIdxRef = useRef<number>(10);
  const [controlledAwayIdxState, setControlledAwayIdxState] = useState(10);
  const [ballOwnerGlobalIdx, setBallOwnerGlobalIdx] = useState<number | null>(null);
  const lastBallOwnerGlobalRef = useRef<number | null>(null);

  const playersRef = useRef<SimPlayer[]>([]);
  const tacticalTargetsRef = useRef<Array<{ x: number; z: number }>>([]);
  const teamAssignmentsRef = useRef(createTeamAssignments());
  const cpuDecisionRef = useRef({ state: 'BUILD_UP' as const, action: 'none' as const, targetIndex: -1 });
  const cpuReactionRef = useRef({ playerIndex: -1, timer: 0 });
  const aiRandomRef = useRef({ value: 0x4d595df4 });
  const restartTargetRef = useRef({ x: 0, z: 0 });
  const restartVelocityRef = useRef({ x: 0, y: 0, z: 0 });
  const playerGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const [renderPlayers, setRenderPlayers] = useState<SimPlayer[]>([]);

  const keysRef = useRef<Record<string, boolean>>({});
  const gpPrevRef = useRef<{ buttons: boolean[]; p2Buttons: boolean[] }>({
    buttons: [],
    p2Buttons: [],
  });

  const matchPhaseRef = useRef<'regular' | 'extra' | 'penalties'>('regular');
  const matchFlowPhaseRef = useRef<MatchFlowPhase>('KICKOFF');
  const halfTwoStartedRef = useRef<boolean>(false);
  const extraHalfTwoStartedRef = useRef<boolean>(false);
  const stoppageMinutesRef = useRef<number>(0);
  const stoppageAnnouncedRef = useRef<boolean>(false);
  const firstHalfStoppageTimerRef = useRef<number | null>(null);
  const stoppageTrackerRef = useRef<{
    goals: number;
    fouls: number;
    cards: number;
    setPieces: number;
    deadSeconds: number;
  }>({ goals: 0, fouls: 0, cards: 0, setPieces: 0, deadSeconds: 0 });
  const penaltyKickNumRef = useRef<number>(0);

  const penaltySimRef = useRef<{
    stage: 'intro' | 'ready' | 'approach' | 'flight' | 'result';
    timer: number;
    home: ('goal' | 'miss')[];
    away: ('goal' | 'miss')[];
    homeScore: number;
    awayScore: number;
    turn: 'home' | 'away';
    aimX: number;
    gkDir: number;
    scoredThisKick: boolean;
    winner: 'home' | 'away' | null;
    kickerIdx: number;
    defendingEnd: 1 | -1;
    pendingSpeed?: number;
    pendingTargetY?: number;
  }>({
    stage: 'ready',
    timer: 1.6,
    home: [],
    away: [],
    homeScore: 0,
    awayScore: 0,
    turn: 'home',
    aimX: 0,
    gkDir: 0,
    scoredThisKick: false,
    winner: null,
    kickerIdx: 10,
    defendingEnd: 1,
  });

  const chargeRef = useRef<{
    active: boolean;
    type: 'pass' | 'lob_pass' | 'shoot' | 'cross';
    power: number;
  }>({ active: false, type: 'pass', power: 0 });
  const guestChargeRef = useRef<{
    active: boolean;
    type: 'pass' | 'lob_pass' | 'shoot' | 'cross';
    power: number;
  }>({ active: false, type: 'pass', power: 0 });
  const pendingKickRef = useRef<{
    type: 'pass' | 'lob_pass' | 'shoot' | 'cross';
    power: number;
    timer: number;
  } | null>(null);
  const gkHoldRef = useRef<{ idx: number; team: 'home' | 'away'; timer: number } | null>(null);
  const autoSwitchCooldownRef = useRef<number>(0);
  const p2pSyncTickRef = useRef<number>(0);
  const p2ChargeRef = useRef<{
    active: boolean;
    type: 'pass' | 'lob_pass' | 'shoot' | 'cross';
    power: number;
  }>({ active: false, type: 'pass', power: 0 });

  const dribblerIdxRef = useRef<number | null>(null);
  const kickGraceTimerRef = useRef<number>(0);
  const stealCooldownRef = useRef<number>(0);
  const fakeShotWindowRef = useRef<number>(0);
  const cutSideToggleRef = useRef<number>(1);
  const ballSpinRef = useRef<number>(0);
  const cameraShakeRef = useRef<number>(0);
  const advantageRef = useRef<{
    active: boolean;
    timer: number;
    victimTeam: 'home' | 'away';
    foulX: number;
    foulZ: number;
    victimIdx: number;
  }>({ active: false, timer: 0, victimTeam: 'home', foulX: 0, foulZ: 0, victimIdx: 0 });
  const aimInputRef = useRef<{ x: number; z: number; aimSide: number }>({
    x: 0,
    z: 0,
    aimSide: 0,
  });

  const matchClockRef = useRef(0);
  const goalResetTimerRef = useRef(0);
  const setPieceRef = useRef<{
    active: boolean;
    timer: number;
    spot: THREE.Vector3;
    team: 'home' | 'away';
    type: 'lateral' | 'escanteio' | 'tiro_meta' | 'falta' | 'penalti';
    takerGlobalIdx: number;
  }>({
    active: false,
    timer: 0,
    spot: new THREE.Vector3(),
    team: 'home',
    type: 'lateral',
    takerGlobalIdx: 10,
  });
  const kickoffPauseTimerRef = useRef(0);
  const radarTickRef = useRef(0);
  const aiKickCooldownRef = useRef(0);
  const offsideFlagClearTimerRef = useRef(0);
  const eventsTickRef = useRef(0);
  const aimArrowRef = useRef<THREE.Group>(null);

  const trainingResetTimerRef = useRef(0);
  const trainingBallIdleTimerRef = useRef(0);
  const trainingAttemptStartedRef = useRef(false);
  const trainingPassSourceRef = useRef<number | null>(null);
  const trainingStatsRef = useRef<{
    current: number;
    attempts: number;
    status: 'playing' | 'success' | 'failed';
  }>({ current: 0, attempts: 0, status: 'playing' });

  const isPlayerVisibleInTraining = (
    p: SimPlayer,
    drill: TrainingDrillType,
    pressureDefenders: number
  ): boolean => {
    if (drill === 'free') {
      return (p.team === 'home' && p.index >= 8) || p.isGK;
    }
    if (drill === 'free_kick') {
      return (p.team === 'home' && p.index === 10) || p.isGK || (p.team === 'away' && p.index >= 1 && p.index <= 4);
    }
    if (drill === 'corner') {
      return (p.team === 'home' && p.index >= 7) || p.isGK || (p.team === 'away' && p.index >= 1 && p.index <= 3);
    }
    if (drill === 'penalty') {
      return (p.team === 'home' && p.index === 10) || p.isGK;
    }
    if (drill === 'passing') {
      return (p.team === 'home' && p.index >= 7) || (p.team === 'away' && p.index >= 1 && p.index <= pressureDefenders);
    }
    if (drill === 'dribbling') {
      return (p.team === 'home' && p.index === 10) || p.isGK || (p.team === 'away' && p.index >= 1 && p.index <= Math.max(2, pressureDefenders));
    }
    return true;
  };

  const publishTrainingProgress = (
    drill: TrainingDrillType,
    challenge: TrainingChallenge | null
  ) => {
    const st = trainingStatsRef.current;
    if (drill === 'free' && !challenge) {
      useMatchStore.getState().setTrainingProgress(null);
      return;
    }
    const defaultObj =
      drill === 'free_kick'
        ? 'Pratique cobranças de falta com barreira'
        : drill === 'corner'
          ? 'Cruze da bandeirinha e finalize na área'
          : drill === 'penalty'
            ? 'Mire nos cantos e bata o pênalti'
            : drill === 'passing'
              ? 'Troque passes seguidos entre os jogadores'
              : 'Drible os marcadores e finalize no gol';
    useMatchStore.getState().setTrainingProgress({
      active: true,
      title: challenge ? challenge.title : getTrainingDrillLabel(drill),
      objective: challenge ? challenge.objective : defaultObj,
      current: st.current,
      target: challenge ? challenge.targetCount : 0,
      attempts: st.attempts,
      maxAttempts: challenge ? challenge.maxAttempts : null,
      status: st.status,
    });
  };

  const setupTrainingDrill = (
    drill: TrainingDrillType,
    challenge: TrainingChallenge | null
  ) => {
    const list = playersRef.current;
    if (list.length !== 22) return;
    dribblerIdxRef.current = null;
    gkHoldRef.current = null;
    kickGraceTimerRef.current = 0;
    trainingResetTimerRef.current = 0;
    trainingBallIdleTimerRef.current = 0;
    trainingAttemptStartedRef.current = false;
    trainingPassSourceRef.current = null;
    ballVel.current.set(0, 0, 0);
    ballSpinRef.current = 0;
    controlledIdxRef.current = 10;
    setControlledIdxState(10);
    useMatchStore.getState().setEventBanner(null);

    const attempt = trainingStatsRef.current.attempts;
    list.forEach((p) => {
      p.vel.set(0, 0, 0);
      p.gkDiveTimer = 0;
      p.gkRecoverTimer = 0;
      p.slideTimer = 0;
      p.isMoving = false;
      p.animState.current.isMoving = false;
      // Default park off-pitch
      p.pos.set(p.team === 'home' ? -10 : -HALF_W - 2, 0, -25);
    });

    const striker = list[10];
    const awayGk = list[11];
    if (awayGk) {
      awayGk.pos.set(0, 0, HALF_L - 1.0);
      awayGk.rotY = Math.PI;
    }

    if (drill === 'free') {
      ballPos.current.set(0, BALL_RADIUS, 20);
      if (striker) {
        striker.pos.set(0, 0, 18.5);
        striker.rotY = 0;
        dribblerIdxRef.current = 10;
      }
      if (list[8]) {
        list[8].pos.set(-8, 0, 16);
        list[8].rotY = 0;
      }
      if (list[9]) {
        list[9].pos.set(8, 0, 16);
        list[9].rotY = 0;
      }
    } else if (drill === 'free_kick') {
      const spotX = ((attempt % 3) - 1) * 5.0;
      const spotZ = HALF_L - 21;
      ballPos.current.set(spotX, BALL_RADIUS, spotZ);
      if (striker) {
        striker.pos.set(spotX, 0, spotZ - 1.55);
        striker.rotY = Math.atan2(-spotX, HALF_L - spotZ);
        dribblerIdxRef.current = 10;
      }
      // 4-man defensive wall 9.5m ahead
      for (let w = 0; w < 4; w++) {
        const wallP = list[12 + w];
        if (wallP) {
          wallP.pos.set(spotX * 0.72 + (w - 1.5) * 1.1, 0, spotZ + 9.5);
          wallP.rotY = Math.PI;
        }
      }
    } else if (drill === 'corner') {
      const side = attempt % 2 === 0 ? 1 : -1;
      const cornerX = side * (HALF_W - 0.18);
      const cornerZ = HALF_L - 0.18;
      ballPos.current.set(cornerX, BALL_RADIUS, cornerZ);
      if (striker) {
        striker.pos.set(cornerX + side * 0.72, 0, cornerZ + 0.72);
        striker.rotY = Math.atan2(-side, -0.45);
        dribblerIdxRef.current = 10;
      }
      // Attackers in the box
      const attSpots: [number, number][] = [
        [side * 3.5, HALF_L - 7.5],
        [-side * 3.5, HALF_L - 9.0],
        [0, HALF_L - 11.5],
      ];
      attSpots.forEach(([ax, az], idxOffset) => {
        const att = list[7 + idxOffset];
        if (att) {
          att.pos.set(ax, 0, az);
          att.rotY = 0;
        }
      });
      // Defenders in the box
      const defSpots: [number, number][] = [
        [side * 2.0, HALF_L - 6.5],
        [-side * 2.5, HALF_L - 8.2],
        [0.5, HALF_L - 10.0],
      ];
      defSpots.forEach(([dx, dz], idxOffset) => {
        const def = list[12 + idxOffset];
        if (def) {
          def.pos.set(dx, 0, dz);
          def.rotY = Math.PI;
        }
      });
    } else if (drill === 'penalty') {
      ballPos.current.set(0, BALL_RADIUS, HALF_L - 11);
      if (striker) {
        striker.pos.set(0, 0, HALF_L - 12.6);
        striker.rotY = 0;
        dribblerIdxRef.current = 10;
      }
      if (awayGk) {
        awayGk.pos.set(0, 0, HALF_L - 0.4);
        awayGk.rotY = Math.PI;
      }
    } else if (drill === 'passing') {
      ballPos.current.set(0, BALL_RADIUS, 4);
      if (striker) {
        striker.pos.set(0, 0, 4);
        striker.rotY = 0;
        dribblerIdxRef.current = 10;
        trainingPassSourceRef.current = 10;
      }
      const rondoSpots: [number, number][] = [
        [-9, 10],
        [9, 10],
        [0, 18],
      ];
      rondoSpots.forEach(([rx, rz], idxOffset) => {
        const mate = list[7 + idxOffset];
        if (mate) {
          mate.pos.set(rx, 0, rz);
          mate.rotY = Math.atan2(-rx, 4 - rz);
        }
      });
      const pressure = challenge?.pressureDefenders ?? 0;
      for (let d = 0; d < pressure; d++) {
        const def = list[12 + d];
        if (def) {
          def.pos.set(d === 0 ? -4.5 : 4.5, 0, 12);
          def.rotY = Math.PI;
        }
      }
    } else if (drill === 'dribbling') {
      ballPos.current.set(0, BALL_RADIUS, 6);
      if (striker) {
        striker.pos.set(0, 0, 6);
        striker.rotY = 0;
        dribblerIdxRef.current = 10;
      }
      const defCount = Math.max(2, challenge?.pressureDefenders ?? 2);
      const defSpots: [number, number][] = [
        [-2.8, 17],
        [3.2, 26],
        [0, 34],
      ];
      for (let d = 0; d < defCount && d < defSpots.length; d++) {
        const def = list[12 + d];
        if (def) {
          def.pos.set(defSpots[d][0], 0, defSpots[d][1]);
          def.rotY = Math.PI;
        }
      }
    }

    publishTrainingProgress(drill, challenge);
    audioManager.playWhistle('short');
  };

  // Initialize players strictly on new match start (matchNonce or team ID change)
  useEffect(() => {
    const state = useGameStore.getState();
    const hForm = FORMATIONS[state.homeFormation];
    const aForm = FORMATIONS[state.awayFormation];
    const hTeam = getTeamById(state.homeTeamId);
    const aTeam = getTeamById(state.awayTeamId);
    const hSquad = (state.squads[state.homeTeamId] ?? hTeam.players).slice(0, 11);
    const aSquad = (state.squads[state.awayTeamId] ?? aTeam.players).slice(0, 11);

    const list: SimPlayer[] = [];
    hForm.slots.forEach((slot, i) => {
      const startZ = i === 10 ? -1.8 : Math.min(-2.5, slot.z * (HALF_L * 0.92));
      const startX = i === 10 ? 0 : slot.x * (HALF_W * 0.88);
      list.push({
        index: i,
        team: 'home',
        data: hSquad[i] ?? hTeam.players[i],
        isGK: i === 0,
        sentOff: false,
        yellowCards: 0,
        pos: new THREE.Vector3(startX, 0, startZ),
        vel: new THREE.Vector3(),
        rotY: 0,
        stamina: 100,
        isMoving: false,
        speedRatio: 1,
        kickTimer: 0,
        kickFoot: 'right',
        gkDiveTimer: 0,
        gkRecoverTimer: 0,
        gkDiveDir: 0,
        gkDiveHeight: 'high',
        gkDistributeStyle: null,
        gkDistributeTimer: 0,
        gkReactTimer: 0,
        gkReactLock: false,
        dribbleSkillTimer: 0,
        slideTimer: 0,
        fallTimer: 0,
        headerTimer: 0,
        headerIsHead: false,
        oneTwoRunTimer: 0,
        tackleCooldown: 0,
        roleX: slot.x,
        roleZ: slot.z,
        animState: { current: { isMoving: false, speedRatio: 1, isKicking: false } },
      });
    });

    aForm.slots.forEach((slot, i) => {
      const startZ = Math.max(2.5, -slot.z * (HALF_L * 0.92));
      const startX = -slot.x * (HALF_W * 0.88);
      list.push({
        index: i,
        team: 'away',
        data: aSquad[i] ?? aTeam.players[i],
        isGK: i === 0,
        sentOff: false,
        yellowCards: 0,
        pos: new THREE.Vector3(startX, 0, startZ),
        vel: new THREE.Vector3(),
        rotY: Math.PI,
        stamina: 100,
        isMoving: false,
        speedRatio: 1,
        kickTimer: 0,
        kickFoot: 'right',
        gkDiveTimer: 0,
        gkRecoverTimer: 0,
        gkDiveDir: 0,
        gkDiveHeight: 'high',
        gkDistributeStyle: null,
        gkDistributeTimer: 0,
        gkReactTimer: 0,
        gkReactLock: false,
        dribbleSkillTimer: 0,
        slideTimer: 0,
        fallTimer: 0,
        headerTimer: 0,
        headerIsHead: false,
        oneTwoRunTimer: 0,
        tackleCooldown: 0,
        roleX: -slot.x,
        roleZ: -slot.z,
        animState: { current: { isMoving: false, speedRatio: 1, isKicking: false } },
      });
    });

    playersRef.current = list;
    const passSnapshots: boolean[] = [];
    for (let i = 0; i < list.length; i++) passSnapshots.push(false);
    lastPassInfoRef.current.active = false;
    lastPassInfoRef.current.offsideSnapshots = passSnapshots;
    tacticalTargetsRef.current = createTacticalTargetBuffer(list.length);
    teamAssignmentsRef.current = createTeamAssignments();
    cpuDecisionRef.current = { state: 'BUILD_UP', action: 'none', targetIndex: -1 };
    cpuReactionRef.current = { playerIndex: -1, timer: 0 };
    aiRandomRef.current.value =
      (state.matchNonce * 2654435761 + state.homeTeamId.length * 97 + state.awayTeamId.length * 193) >>> 0;
    setRenderPlayers(list);

    // Reset ALL simulation refs cleanly between matches / rematches
    ballPos.current.set(0, BALL_RADIUS, 0);
    ballVel.current.set(0, 0, 0);
    ballSpinRef.current = 0;
    dribblerIdxRef.current = null;
    chargeRef.current = { active: false, type: 'pass', power: 0 };
    guestChargeRef.current = { active: false, type: 'pass', power: 0 };
    p2ChargeRef.current = { active: false, type: 'pass', power: 0 };
    pendingKickRef.current = null;
    setPieceRef.current = {
      active: false,
      timer: 0,
      spot: new THREE.Vector3(),
      team: 'home',
      type: 'lateral',
      takerGlobalIdx: 10,
    };
    replayBufferRef.current = [];
    replayPlaybackIdxRef.current = 0;
    kickGraceTimerRef.current = 0;
    stealCooldownRef.current = 0;
    aiKickCooldownRef.current = 0;
    cpuReactionRef.current.playerIndex = -1;
    cpuReactionRef.current.timer = 0;
    autoSwitchCooldownRef.current = 0;
    lastTouchTeam.current = 'home';
    lastTouchName.current = hSquad[10]?.name ?? 'Atacante';
    lastTouchIdxRef.current = 10;
    lastTouchWasFootPassRef.current = false;
    lastPassInfoRef.current.active = false;
    lastScorerTeamRef.current = 'home';
    homeAttackDirRef.current = 1;
    matchClockRef.current = 0;
    matchPhaseRef.current = 'regular';
    matchFlowPhaseRef.current = 'KICKOFF';
    halfTwoStartedRef.current = false;
    extraHalfTwoStartedRef.current = false;
    stoppageMinutesRef.current = 0;
    stoppageAnnouncedRef.current = false;
    firstHalfStoppageTimerRef.current = null;
    stoppageTrackerRef.current = { goals: 0, fouls: 0, cards: 0, setPieces: 0, deadSeconds: 0 };
    penaltyKickNumRef.current = 0;
    goalResetTimerRef.current = 0;
    gkHoldRef.current = null;
    controlledIdxRef.current = 10;
    controlledAwayIdxRef.current = 10;
    setControlledIdxState(10);
    setControlledAwayIdxState(10);
    setBallOwnerGlobalIdx(null);
    lastBallOwnerGlobalRef.current = null;
    offsideFlagClearTimerRef.current = 0;

    useMatchStore.getState().resetMatch();

    const trainingNow = useGameStore.getState().activePlayScreen === 'TRAINING' && state.screen === 'TRAINING';
    if (!trainingNow) {
      useMatchStore.getState().setTrainingProgress(null);
      kickoffPauseTimerRef.current = 1.8;
      useMatchStore.getState().setEventBanner({
        label: 'APITA O ÁRBITRO!',
        teamShort: 'PREPARE-SE',
        color: '#e8b84b',
      });
      audioManager.playMatchKickoffNarration();
    } else {
      kickoffPauseTimerRef.current = 0;
      matchFlowPhaseRef.current = 'PLAYING';
      trainingStatsRef.current = { current: 0, attempts: 0, status: 'playing' };
      const tCfg = useGameStore.getState().trainingConfig;
      const tChallenge = getTrainingChallengeById(tCfg.careerStageId);
      setupTrainingDrill(tCfg.drill, tChallenge);
      audioManager.playWhistle('short');
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.focus();
  }, [matchNonce, homeTeamId, awayTeamId]);

  // Hot-swap player data & tactical role anchors IN-PLACE when edited during PAUSE (no match reset!)
  useEffect(() => {
    if (playersRef.current.length !== 22) return;
    const hForm = FORMATIONS[homeFormationId];
    const aForm = FORMATIONS[awayFormationId];
    const attackDir = homeAttackDirRef.current;

    playersRef.current.forEach((p) => {
      if (p.team === 'home') {
        const nextData = homeSquad[p.index];
        if (nextData) p.data = nextData;
        const slot = hForm.slots[p.index];
        if (slot) {
          p.roleX = slot.x * attackDir;
          p.roleZ = slot.z * attackDir;
        }
      } else {
        const nextData = awaySquad[p.index];
        if (nextData) p.data = nextData;
        const slot = aForm.slots[p.index];
        if (slot) {
          p.roleX = -slot.x * attackDir;
          p.roleZ = -slot.z * attackDir;
        }
      }
    });
    // Refresh player models' name tags / kits without recreating positions or clock
    setRenderPlayers([...playersRef.current]);
  }, [homeFormationId, awayFormationId, homeSquad, awaySquad]);

  // Clear stuck keys when entering PAUSE or losing window focus
  useEffect(() => {
    const clearKeys = () => {
      keysRef.current = {};
      chargeRef.current.active = false;
      p2ChargeRef.current.active = false;
      useMatchStore.getState().setKickPower(0);
    };
    window.addEventListener('blur', clearKeys);
    if (isPaused) clearKeys();
    return () => window.removeEventListener('blur', clearKeys);
  }, [isPaused]);

  const emitHostEvent = (
    kind:
      | 'whistle'
      | 'kick'
      | 'goal'
      | 'banner'
      | 'clear_goal'
      | 'bounce'
      | 'post'
      | 'save'
      | 'penalties'
      | 'replay'
      | 'end',
    data?: Record<string, unknown>
  ) => {
    const p2p = useP2PStore.getState();
    if (p2p.connectionStatus === 'connected' && p2p.role === 'host') {
      p2pManager.sendHostEvent({ kind, data });
    }
  };

  const resetPositionsForKickoff = (kickoffTeam: 'home' | 'away' = 'home') => {
    matchFlowPhaseRef.current = 'KICKOFF';
    dribblerIdxRef.current = null;
    gkHoldRef.current = null;
    ballSpinRef.current = 0;
    ballPos.current.set(0, BALL_RADIUS, 0);
    ballVel.current.set(0, 0, 0);
    lastPassInfoRef.current.active = false;

    const homeForm = FORMATIONS[homeFormationId];
    const awayForm = FORMATIONS[awayFormationId];
    const attackDir = homeAttackDirRef.current;

    for (let idx = 0; idx < playersRef.current.length; idx++) {
      const p = playersRef.current[idx];
      if (p.sentOff) continue;
      const slot = p.team === 'home' ? homeForm.slots[p.index] : awayForm.slots[p.index];
      if (!slot) continue;
      const teamAttackDir = p.team === 'home' ? attackDir : -attackDir;
      getKickoffPosition(p.team, kickoffTeam, p.index, slot.x, slot.z, attackDir, _kickoffTarget);

      p.roleX = p.team === 'home' ? slot.x * attackDir : -slot.x * attackDir;
      p.roleZ = p.team === 'home' ? slot.z * attackDir : -slot.z * attackDir;
      p.pos.set(_kickoffTarget.x, 0, _kickoffTarget.z);
      p.vel.set(0, 0, 0);
      p.rotY = teamAttackDir === 1 ? 0 : Math.PI;
      p.isMoving = false;
      p.gkDiveTimer = 0;
      p.gkRecoverTimer = 0;
      p.gkReactTimer = 0;
      p.gkReactLock = false;
      p.slideTimer = 0;
      p.headerTimer = 0;
      p.headerIsHead = false;
      p.animState.current.isMoving = false;
      p.animState.current.isThrowIn = false;

      const g = playerGroupRefs.current[idx];
      if (g) {
        g.position.set(p.pos.x, 0, p.pos.z);
        g.rotation.set(0, p.rotY, 0);
      }
    }

    controlledIdxRef.current = 10;
    setControlledIdxState(10);
  };

  const switchPlayerForTeam = (team: 'home' | 'away') => {
    const curRef = team === 'home' ? controlledIdxRef : controlledAwayIdxRef;
    const setFn = team === 'home' ? setControlledIdxState : setControlledAwayIdxState;
    const offset = team === 'home' ? 0 : 11;

    let bestIdx = curRef.current;
    let bestDist = Infinity;
    for (let i = 1; i < 11; i++) {
      if (i === curRef.current) continue;
      const p = playersRef.current[offset + i];
      if (!p || p.sentOff) continue;
      const d = p.pos.distanceTo(ballPos.current);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    curRef.current = bestIdx;
    setFn(bestIdx);
    if (team === 'home') autoSwitchCooldownRef.current = 0.65;
  };
  const switchPlayer = () => switchPlayerForTeam('home');

  // Starts an offside watch at the exact moment of a pass (or free kick):
  // snapshots which teammates are in offside position right now.
  const beginOffsideSnapshot = (team: 'home' | 'away', kIdx: number) => {
    const attackDirZ: 1 | -1 =
      team === 'home' ? homeAttackDirRef.current : homeAttackDirRef.current === 1 ? -1 : 1;
    const offsideSnapshots = lastPassInfoRef.current.offsideSnapshots;
    for (let mIdx = 0; mIdx < playersRef.current.length; mIdx++) {
      const mate = playersRef.current[mIdx];
      offsideSnapshots[mIdx] = false;
      if (
        mate.team === team &&
        !mate.sentOff &&
        mIdx !== kIdx &&
        isActorOffside(mate, playersRef.current, ballPos.current.z, attackDirZ)
      ) {
        offsideSnapshots[mIdx] = true;
      }
    }
    lastPassInfoRef.current.active = true;
    lastPassInfoRef.current.team = team;
    lastPassInfoRef.current.passerIdx = kIdx;
    lastPassInfoRef.current.ballZ = ballPos.current.z;
    lastPassInfoRef.current.timer = 3.5;
  };

  // Execute kick (pass, lob_pass, cross, one_two, or shoot)
  const executeKick = (
    player: SimPlayer,
    type: 'pass' | 'lob_pass' | 'shoot' | 'cross' | 'one_two',
    power: number
  ): boolean => {
    if (player.sentOff) return false;
    const horizDist = Math.hypot(
      player.pos.x - ballPos.current.x,
      player.pos.z - ballPos.current.z
    );
    const isDribbler =
      dribblerIdxRef.current !== null && playersRef.current[dribblerIdxRef.current] === player;
    const isControlledCaller =
      player.team === 'home' && player.index === controlledIdxRef.current;
    const isHeaderHeight = ballPos.current.y >= 0.72;
    if (!isDribbler && horizDist > (isHeaderHeight ? 1.55 : isControlledCaller ? 1.85 : 1.65)) {
      return false;
    }

    const isHeaderOrChest = ballPos.current.y >= 0.72 && ballPos.current.y <= 2.95;
    if (isHeaderOrChest) {
      player.headerTimer = 0.42;
      player.headerIsHead = ballPos.current.y >= 1.35;
    }

    const kIdx = playersRef.current.indexOf(player);
    const localBallX =
      (ballPos.current.x - player.pos.x) * Math.cos(player.rotY) -
      (ballPos.current.z - player.pos.z) * Math.sin(player.rotY);
    player.kickFoot = localBallX < -0.08 ? 'left' : 'right';
    const tCfgNow = useGameStore.getState().trainingConfig;
    const wasTrainingSetPiece =
      isTraining &&
      !trainingAttemptStartedRef.current &&
      (tCfgNow.drill === 'free_kick' || tCfgNow.drill === 'corner' || tCfgNow.drill === 'penalty');
    if (isTraining) {
      trainingAttemptStartedRef.current = true;
    }
    const attackDirZ: 1 | -1 =
      player.team === 'home' ? homeAttackDirRef.current : homeAttackDirRef.current === 1 ? -1 : 1;
    const fatigueFactor = 0.82 + (player.stamina / 100) * 0.18;
    const passStatMult = 0.86 + (player.data.passing / 100) * 0.24;

    dribblerIdxRef.current = null;
    kickGraceTimerRef.current = 0.28;
    player.kickTimer = type === 'pass' || type === 'one_two' ? 0.28 : 0.48;
    player.kickPower = power;
    player.isShortPass = type === 'pass' || type === 'one_two';
    if (type === 'shoot' && power >= 0.7) {
      cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.22);
      emitTurfBurst(ballPos.current.x, ballPos.current.z, 5, 2.2);
    }
    audioManager.playKick(power);
    emitHostEvent('kick', { power });
    lastTouchTeam.current = player.team;
    lastTouchName.current = player.data.name;
    if (kIdx >= 0) lastTouchIdxRef.current = kIdx;
    lastTouchWasFootPassRef.current = !player.isGK && !isHeaderOrChest && type !== 'shoot';

    // Offside watch starts on any pass (pass, lob, 1-2, cross). Shots end it.
    if (!isTraining && (type === 'pass' || type === 'lob_pass' || type === 'one_two' || type === 'cross')) {
      beginOffsideSnapshot(player.team, kIdx);
    } else {
      lastPassInfoRef.current.active = false;
    }

    if (type === 'pass' || type === 'one_two') {
      const facingX = Math.sin(player.rotY);
      const facingZ = Math.cos(player.rotY);
      let bestTarget: SimPlayer | null = null;
      let bestScore = -Infinity;
      const laneOpponents: Array<{ x: number; z: number; radius: number }> = [];
      for (const opp of playersRef.current) {
        if (opp.team === player.team || opp.sentOff) continue;
        laneOpponents.push({ x: opp.pos.x, z: opp.pos.z, radius: 0.4 });
      }

      playersRef.current.forEach((mate) => {
        if (mate.team !== player.team || mate.index === player.index || mate.sentOff) return;
        const dx = mate.pos.x - player.pos.x;
        const dz = mate.pos.z - player.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2 || dist > 55) return;
        const align = (facingX * dx + facingZ * dz) / dist;
        const distPenalty = power > 0.55 ? dist * 0.012 : dist * 0.032;
        // Prefer targets whose passing lane is free of opponents
        const leadX = mate.pos.x + mate.vel.x * 0.35;
        const leadZ = mate.pos.z + mate.vel.z * 0.35;
        const laneClearance = passLaneClearance(
          ballPos.current.x,
          ballPos.current.z,
          leadX,
          leadZ,
          laneOpponents
        );
        const score = align * 2.5 - distPenalty + passLanePenalty(laneClearance);
        if (score > bestScore) {
          bestScore = score;
          bestTarget = mate;
        }
      });

      if (bestTarget) {
        const mate = bestTarget as SimPlayer;
        // Lead pass along teammate's current velocity
        const leadX = mate.pos.x + mate.vel.x * 0.35;
        const leadZ = mate.pos.z + mate.vel.z * 0.35;
        _tmpDir.set(leadX - ballPos.current.x, 0, leadZ - ballPos.current.z).normalize();
      } else {
        _tmpDir.set(facingX, 0, facingZ);
      }

      // Slight inaccuracy when low stamina or low passing stat
      const spread = (1 - player.data.passing / 100) * 0.08 + (1 - fatigueFactor) * 0.08;
      const errAngle = (nextDeterministicRandom(aiRandomRef.current) - 0.5) * spread;
      const cosE = Math.cos(errAngle);
      const sinE = Math.sin(errAngle);
      const dirX = _tmpDir.x * cosE - _tmpDir.z * sinE;
      const dirZ = _tmpDir.x * sinE + _tmpDir.z * cosE;

      const speed = (11 + power * 23) * passStatMult * fatigueFactor;
      ballSpinRef.current = 0;
      ballVel.current.set(dirX * speed, 0.25 + power * 0.9, dirZ * speed);

      if (type === 'one_two' && bestTarget && player.team === 'home') {
        player.oneTwoRunTimer = 2.6;
        controlledIdxRef.current = (bestTarget as SimPlayer).index;
        setControlledIdxState((bestTarget as SimPlayer).index);
      }
    } else if (type === 'lob_pass') {
      const facingX = Math.sin(player.rotY);
      const facingZ = Math.cos(player.rotY);
      let bestTarget: SimPlayer | null = null;
      let bestScore = -Infinity;

      playersRef.current.forEach((mate) => {
        if (mate.team !== player.team || mate.isGK || mate.index === player.index || mate.sentOff) return;
        const dx = mate.pos.x - player.pos.x;
        const dz = mate.pos.z - player.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 8 || dist > 72) return;
        const ahead = dz * attackDirZ;
        const align = (facingX * dx + facingZ * dz) / dist;
        const score = align * 2.2 + ahead * 0.08 + dist * 0.03;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = mate;
        }
      });

      if (bestTarget) {
        const mate = bestTarget as SimPlayer;
        _tmpDir
          .set(
            mate.pos.x + mate.vel.x * 0.4 - ballPos.current.x,
            0,
            mate.pos.z + attackDirZ * 3.5 - ballPos.current.z
          )
          .normalize();
      } else {
        _tmpDir.set(facingX, 0, facingZ);
      }

      const speed = (14 + power * 20) * passStatMult * fatigueFactor;
      player.rotY = Math.atan2(_tmpDir.x, _tmpDir.z);
      ballSpinRef.current = 0;
      ballVel.current.set(_tmpDir.x * speed, 7.2 + power * 6.8, _tmpDir.z * speed);
    } else if (type === 'cross') {
      const isSetPieceKick = setPieceRef.current.active || wasTrainingSetPiece;

      if (isSetPieceKick) {
        const isCornerKick =
          (setPieceRef.current.active && setPieceRef.current.type === 'escanteio') ||
          (wasTrainingSetPiece && useGameStore.getState().trainingConfig.drill === 'corner');
        const dirX = Math.sin(player.rotY);
        const dirZ = Math.cos(player.rotY);
        const dist = 20 + power * 12;
        const speed = isCornerKick
          ? THREE.MathUtils.clamp((24 + power * 11) * passStatMult, 23, 35)
          : THREE.MathUtils.clamp(dist * (0.58 + power * 0.22) * passStatMult, 14, 28);
        ballSpinRef.current = isCornerKick
          ? Math.sign(player.pos.x) * attackDirZ * (0.45 + power * 0.45)
          : Math.sign(player.pos.x) * -(1.6 + power * 2.2);
        ballVel.current.set(
          dirX * speed,
          isCornerKick ? 10.4 + power * 3.8 : 7.6 + power * 6.0,
          dirZ * speed
        );
      } else {
        const inAttackingWing =
          Math.abs(player.pos.x) > 7 && player.pos.z * attackDirZ > 2;

        let bestForwardMate: SimPlayer | null = null;
        let bestForwardScore = -Infinity;
        playersRef.current.forEach((mate) => {
          if (mate.team !== player.team || mate.isGK || mate.index === player.index || mate.sentOff) return;
          const mateProgress = mate.pos.z * attackDirZ;
          const ahead = (mate.pos.z - player.pos.z) * attackDirZ;
          const inBoxZone = Math.abs(mate.pos.x) < 18 && mateProgress > HALF_L - 26;
          if (ahead > 1 || inAttackingWing || inBoxZone) {
            const boxBonus = inBoxZone ? 25 : 0;
            const penaltySpotProximity = inAttackingWing ? Math.max(0, 14 - Math.abs(mateProgress - (HALF_L - 11.5))) * 1.4 : 0;
            const score = boxBonus + penaltySpotProximity + ahead * 0.6 + (inAttackingWing ? (13 - Math.abs(mate.pos.x)) * 1.5 : 0);
            if (score > bestForwardScore) {
              bestForwardScore = score;
              bestForwardMate = mate;
            }
          }
        });

        const penaltySpotZ = attackDirZ * (HALF_L - 11.5);
        let tx = inAttackingWing ? -Math.sign(player.pos.x) * 3.2 : THREE.MathUtils.clamp(player.pos.x * 0.4, -10, 10);
        let tz = inAttackingWing
          ? penaltySpotZ
          : THREE.MathUtils.clamp(player.pos.z + attackDirZ * 22, -HALF_L + 10, HALF_L - 10);

        if (bestForwardMate) {
          const mate = bestForwardMate as SimPlayer;
          tx = THREE.MathUtils.clamp(mate.pos.x + mate.vel.x * 0.45, -14, 14);
          tz = THREE.MathUtils.clamp(mate.pos.z + mate.vel.z * 0.45, -HALF_L + 9.5, HALF_L - 9.5);
        }

        _tmpDir.set(tx - ballPos.current.x, 0, tz - ballPos.current.z);
        const dist = Math.max(4, _tmpDir.length());
        _tmpDir.normalize();
        const speed = THREE.MathUtils.clamp(dist * (0.52 + power * 0.2) * passStatMult, 13, 23);

        player.rotY = Math.atan2(_tmpDir.x, _tmpDir.z);
        // Curva suave abrindo para a marca do pênalti (sem fechar direto no goleiro)
        ballSpinRef.current = inAttackingWing ? Math.sign(player.pos.x) * attackDirZ * (0.9 + power * 0.9) : 0;
        ballVel.current.set(_tmpDir.x * speed, 7.4 + power * 5.2, _tmpDir.z * speed);
      }
    } else {
      // Driven Shot using unified gravity solver and natural stat/stamina dispersion
      const targetZ = attackDirZ * HALF_L;
      const isHumanP1 = player.team === 'home' && player.index === controlledIdxRef.current;
      const isHumanP2 =
        useGameStore.getState().matchMode === '1P_2P' &&
        player.team === 'away' &&
        player.index === controlledAwayIdxRef.current;

      const isSetPieceShot = setPieceRef.current.active || wasTrainingSetPiece;
      const targetY =
        power < 0.35
          ? 0.28
          : power < 0.72
            ? 0.85 + (power - 0.35) * 1.4
            : Math.min(GOAL_HEIGHT + 0.35, 1.42 + (power - 0.72) * 1.5);
      const shotStatMult = (0.9 + (player.data.shooting / 100) * 0.26) * fatigueFactor;
      const speed = (18 + power * 24) * shotStatMult;

      if (isSetPieceShot && (isHumanP1 || isHumanP2)) {
        const isFreeKick =
          (setPieceRef.current.active && setPieceRef.current.type === 'falta') ||
          (isTraining && tCfgNow.drill === 'free_kick');
        const dirX = Math.sin(player.rotY);
        const dirZ = Math.cos(player.rotY);
        const towardGoal = dirZ * attackDirZ > 0.12;
        const horizDist = towardGoal
          ? Math.max(4, Math.abs(targetZ - ballPos.current.z) / Math.max(0.25, Math.abs(dirZ)))
          : 22;
        const fkTargetY = isFreeKick
          ? Math.min(GOAL_HEIGHT - 0.24, 1.35 + power * 0.85)
          : Math.min(GOAL_HEIGHT - 0.22, targetY);
        const fkSpeed = isFreeKick ? (22 + power * 20) * shotStatMult : speed;
        const yVel = solveShotVerticalVelocity(ballPos.current.y, fkTargetY, horizDist, fkSpeed);
        ballSpinRef.current = THREE.MathUtils.clamp(
          -dirX * (isFreeKick ? 3.4 + power * 3.2 : 1.5 + power * 2.0),
          -5.5,
          5.5
        );
        ballVel.current.set(dirX * fkSpeed, yVel, dirZ * fkSpeed);
        player.kickTimer = 0.42;
        player.pos.x += dirX * 0.65;
        player.pos.z += dirZ * 0.65;
        if (isFreeKick) {
          const defGk = playersRef.current.find(
            (pl) => pl.isGK && pl.team !== player.team
          );
          if (defGk) defGk.gkReactTimer = 0.22;
        }
        useMatchStore.getState().addShot(player.team);
      } else {
        let aimSide = (nextDeterministicRandom(aiRandomRef.current) - 0.5) * 1.7;
        if (isHumanP1) {
          aimSide =
            Math.abs(aimInputRef.current.aimSide) > 0.08
              ? THREE.MathUtils.clamp(aimInputRef.current.aimSide, -1, 1)
              : (nextDeterministicRandom(aiRandomRef.current) - 0.5) * 0.85;
        } else if (isHumanP2) {
          const gi = p2pManager.latestGuestInput;
          aimSide =
            Math.abs(gi.u) > 0.08
              ? THREE.MathUtils.clamp(gi.u, -1, 1)
              : (nextDeterministicRandom(aiRandomRef.current) - 0.5) * 0.9;
        }

        // High-power / fatigued shots can occasionally drift wide or hit the post/crossbar
        const errSpread =
          ((100 - player.data.shooting) / 100) * 0.55 +
          (power > 0.88 ? 0.38 : 0) +
          (1 - fatigueFactor) * 0.35;
        const aimX =
          aimSide * (GOAL_HALF_W - 0.15) + (nextDeterministicRandom(aiRandomRef.current) - 0.5) * errSpread * 2.1;

        const dx = aimX - ballPos.current.x;
        const dz = targetZ - ballPos.current.z;
        const horizDist = Math.max(2, Math.hypot(dx, dz));
        const isAerialShot = ballPos.current.y >= 0.72 && ballPos.current.y <= 2.35;
        const facingGoalDot = Math.cos(player.rotY) * attackDirZ;
        const isBicycle = isAerialShot && ballPos.current.y >= 1.0 && facingGoalDot < -0.15;
        const isVolley = isAerialShot && !isBicycle;
        const aerialMult = isBicycle ? 1.15 : isVolley ? 1.08 : 1.0;
        const finalSpeed = speed * aerialMult;
        const yVel = solveShotVerticalVelocity(ballPos.current.y, targetY, horizDist, finalSpeed);

        player.aerialType = isBicycle ? 'bicycle' : isVolley ? 'volley' : null;
        if (isBicycle) {
          player.kickTimer = 0.52;
          useMatchStore.getState().setEventBanner({
            label: 'BICICLETA!',
            teamShort: player.team === 'home' ? homeTeam.shortName : awayTeam.shortName,
            color: '#e8b84b',
          });
        } else if (isVolley) {
          player.kickTimer = 0.44;
        }

        player.rotY = Math.atan2(dx, dz);
        ballSpinRef.current = THREE.MathUtils.clamp(-aimSide * (2.6 + power * 3.0), -5.0, 5.0);
        ballVel.current.set((dx / horizDist) * finalSpeed, yVel, (dz / horizDist) * finalSpeed);
        useMatchStore.getState().addShot(player.team);
      }
      if (isHumanP1) triggerHaptic(55, 0.2, 0.5);
    }
    return true;
  };

  const triggerSetPiece = (
    type: 'lateral' | 'escanteio' | 'tiro_meta' | 'falta' | 'penalti',
    team: 'home' | 'away',
    spotX: number,
    spotZ: number,
    preferredIdx?: number
  ) => {
    const store = useMatchStore.getState();
    stoppageTrackerRef.current.setPieces += 1;
    if (type === 'falta' || type === 'penalti') {
      stoppageTrackerRef.current.fouls += 1;
    }
    dribblerIdxRef.current = null;
    gkHoldRef.current = null;
    ballSpinRef.current = 0;
    lastPassInfoRef.current.active = false;
    chargeRef.current.active = false;
    store.setKickPower(0);
    playersRef.current.forEach((pl) => {
      pl.gkDiveTimer = 0;
      pl.gkRecoverTimer = 0;
      pl.gkDistributeStyle = null;
      pl.gkDistributeTimer = 0;
      pl.fallTimer = 0;
      pl.slideTimer = 0;
      pl.kickTimer = 0;
      pl.headerTimer = 0;
      pl.vel.set(0, 0, 0);
      pl.animState.current.gkIsDiving = false;
      pl.animState.current.gkIsGettingUp = false;
      pl.animState.current.gkDistributeStyle = null;
      pl.animState.current.isMoving = false;
      pl.animState.current.isKicking = false;
      pl.animState.current.isFalling = false;
      pl.animState.current.celebrateMode = null;
    });

    audioManager.playWhistle(type === 'falta' || type === 'penalti' ? 'foul' : 'stop');
    emitHostEvent('whistle', { kind: type === 'falta' || type === 'penalti' ? 'foul' : 'stop' });

    const takerGlobalIdx = findSetPieceTakerIndex(
      playersRef.current,
      team,
      type,
      spotX,
      spotZ,
      preferredIdx ?? -1
    );
    const taker = playersRef.current[takerGlobalIdx];

    const attackDirZ: 1 | -1 = team === 'home' ? homeAttackDirRef.current : homeAttackDirRef.current === 1 ? -1 : 1;

    // Enforce minimum opposing player distance (9.15m free kick/corner, 2.5m throw-in)
    if (type === 'falta' || type === 'escanteio') {
      enforceSetPieceDistance(playersRef.current, team, spotX, spotZ, 9.15);
    } else if (type === 'lateral') {
      enforceSetPieceDistance(playersRef.current, team, spotX, spotZ, 2.5);
    }

    // Place a 3-player defensive wall for attacking free kicks outside the box
    if (type === 'falta' && Math.abs(spotZ - attackDirZ * HALF_L) < 34) {
      positionDefensiveWall(playersRef.current, team, spotX, spotZ, attackDirZ * HALF_L);
    }

    if (taker) {
      taker.pos.set(spotX, 0, spotZ);
      const inXDir = spotX > 0 ? -1 : 1;
      const inZDir = type === 'escanteio' ? -Math.sign(spotZ) : attackDirZ;
      taker.rotY = type === 'lateral'
        ? clampThrowInRotation(Math.atan2(inXDir * 0.9, inZDir * 0.35), spotX)
        : Math.atan2(inXDir * 0.6, inZDir);

      // Switch human control to the taker (INCLUDING GK for home goal kick!)
      if (team === 'home') {
        controlledIdxRef.current = taker.index;
        setControlledIdxState(taker.index);
      } else if (useGameStore.getState().matchMode === '1P_2P') {
        controlledAwayIdxRef.current = taker.index;
        setControlledAwayIdxState(taker.index);
      }
    }

    arrangeSetPiecePositions(
      playersRef.current,
      team,
      type,
      spotX,
      spotZ,
      attackDirZ,
      taker?.index ?? -1
    );

    const baseLabel =
      type === 'escanteio'
        ? 'ESCANTEIO'
        : type === 'tiro_meta'
          ? 'TIRO DE META'
          : type === 'falta'
            ? 'FALTA'
            : type === 'penalti'
              ? 'PÊNALTI!'
              : 'LATERAL';
    const label = team === 'home' ? `${baseLabel} • COBRE` : baseLabel;
    const tShort = team === 'home' ? homeTeam.shortName : awayTeam.shortName;
    const banner = { label, teamShort: tShort, color: team === 'home' ? '#e8b84b' : '#258a55' };
    store.setEventBanner(banner);
    emitHostEvent('banner', banner);

    const state = setPieceRef.current;
    state.active = true;
    state.timer =
      team === 'home' || useGameStore.getState().matchMode === '1P_2P'
        ? 15
        : getAutomaticRestartDelay(type);
    state.spot.set(spotX, BALL_RADIUS, spotZ);
    state.team = team;
    state.type = type;
    state.takerGlobalIdx = takerGlobalIdx >= 0 ? takerGlobalIdx : 10;
    matchFlowPhaseRef.current = getSetPiecePhase(type);
  };

  // Slide tackle winning the ball: stronger than a standing steal, but still a
  // roll against the defender's `defending` attribute.
  const attemptSlideTackle = (player: SimPlayer, bonusMult = 1.85): boolean => {
    if (stealCooldownRef.current > 0 || player.tackleCooldown > 0) return false;
    const idx = playersRef.current.indexOf(player);
    if (idx < 0) return false;
    const curDribbler =
      dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
    if (curDribbler && (curDribbler === player || curDribbler.team === player.team)) return false;

    if (curDribbler) {
      if (gkHoldRef.current && gkHoldRef.current.idx === dribblerIdxRef.current) return false;
      const baseChance = computeStealChance(getDefendingStat(player.data), curDribbler.data.ovr, bonusMult);
      const gkFootBonus = curDribbler.isGK ? 0.25 : 0;
      const chance = Math.min(1, (bonusMult >= 2.2 ? Math.max(0.85, baseChance) : baseChance) + gkFootBonus);
      if (nextDeterministicRandom(aiRandomRef.current) >= chance) {
        player.tackleCooldown = 0.25;
        return false;
      }
    }

    dribblerIdxRef.current = idx;
    kickGraceTimerRef.current = 0.08;
    stealCooldownRef.current = 0.3;
    lastTouchTeam.current = player.team;
    lastTouchName.current = player.data.name;
    lastTouchIdxRef.current = idx;
    lastTouchWasFootPassRef.current = false;
    // A successful tackle is a touch on the ball: reset the offside watch.
    lastPassInfoRef.current.active = false;
    ballSpinRef.current = 0;
    ballVel.current.set(Math.sin(player.rotY) * 8.5, 0.4, Math.cos(player.rotY) * 8.5);
    audioManager.playKick(0.4);
    return true;
  };

  const performTackleOrSlide = (player: SimPlayer) => {
    if (player.slideTimer > 0) return;
    const distToBall = player.pos.distanceTo(ballPos.current);
    _tmpVec.copy(ballPos.current).sub(player.pos).setY(0);
    if (_tmpVec.lengthSq() > 0.01) {
      _tmpVec.normalize();
      player.rotY = Math.atan2(_tmpVec.x, _tmpVec.z);
    }
    if (distToBall < 2.9) {
      // Quick standing poke/lunge steal when close behind/beside the opponent
      if (_tmpVec.lengthSq() > 0.01) {
        player.pos.x = THREE.MathUtils.clamp(player.pos.x + _tmpVec.x * 1.15, -HALF_W + 0.6, HALF_W - 0.6);
        player.pos.z = THREE.MathUtils.clamp(player.pos.z + _tmpVec.z * 1.15, -HALF_L + 0.6, HALF_L - 0.6);
      }
      if (player.pos.distanceTo(ballPos.current) < 2.6) {
        attemptSlideTackle(player, 2.35);
      }
      return;
    }
    player.slideTimer = SLIDE_DURATION;
    if (distToBall >= 4.0) return;
    if (_tmpVec.lengthSq() > 0.01) {
      player.pos.x = THREE.MathUtils.clamp(player.pos.x + _tmpVec.x * 1.1, -HALF_W + 0.6, HALF_W - 0.6);
      player.pos.z = THREE.MathUtils.clamp(player.pos.z + _tmpVec.z * 1.1, -HALF_L + 0.6, HALF_L - 0.6);
    }
    if (player.pos.distanceTo(ballPos.current) < 2.55) {
      attemptSlideTackle(player, 2.15);
    }
  };

  const performDribbleFeint = (player: SimPlayer) => {
    if (player.dribbleSkillTimer > 0) return;
    player.dribbleSkillTimer = 0.36;
    stealCooldownRef.current = 0.45;
    const sideAngle = player.rotY + (nextDeterministicRandom(aiRandomRef.current) > 0.5 ? Math.PI / 3 : -Math.PI / 3);
    player.pos.x = THREE.MathUtils.clamp(player.pos.x + Math.sin(sideAngle) * 1.1, -HALF_W + 0.8, HALF_W - 0.8);
    player.pos.z = THREE.MathUtils.clamp(player.pos.z + Math.cos(sideAngle) * 1.1, -HALF_L + 0.8, HALF_L - 0.8);
  };

  /**
   * Drible "Corte" (Finta de chute: Quadrado -> X):
   * Cancela o chute, finge a batida com uma perna e corta a bola para a outra perna.
   */
  const performCutDribble = (player: SimPlayer): boolean => {
    const pIdx = playersRef.current.indexOf(player);
    if (pIdx < 0) return false;
    const hasBall = dribblerIdxRef.current === pIdx;
    const distToBall = player.pos.distanceTo(ballPos.current);
    const maxAllowedDist = fakeShotWindowRef.current > 0 ? 9.5 : 2.6;
    if (!hasBall && distToBall > maxAllowedDist) return false;

    chargeRef.current.active = false;
    useMatchStore.getState().setKickPower(0);
    pendingKickRef.current = null;
    fakeShotWindowRef.current = 0;
    kickGraceTimerRef.current = 0;
    dribblerIdxRef.current = pIdx;
    ballVel.current.set(0, 0, 0);
    ballSpinRef.current = 0;

    player.dribbleSkillTimer = 0.42;
    stealCooldownRef.current = 0.5;

    // Escolhe o lado do corte (oposto ao marcador mais próximo ou alternado)
    let cutDir = cutSideToggleRef.current;
    cutSideToggleRef.current *= -1;
    const rightX = Math.cos(player.rotY);
    const rightZ = -Math.sin(player.rotY);
    let nearestOppDist = 5.5;
    for (const opp of playersRef.current) {
      if (opp.team === player.team || opp.sentOff) continue;
      const dx = opp.pos.x - player.pos.x;
      const dz = opp.pos.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < nearestOppDist) {
        nearestOppDist = d;
        const sideDot = dx * rightX + dz * rightZ;
        cutDir = sideDot >= 0 ? -1 : 1;
      }
    }

    const cutAngle = player.rotY + cutDir * (Math.PI * 0.36);
    player.pos.x = THREE.MathUtils.clamp(player.pos.x + Math.sin(cutAngle) * 1.4, -HALF_W + 0.8, HALF_W - 0.8);
    player.pos.z = THREE.MathUtils.clamp(player.pos.z + Math.cos(cutAngle) * 1.4, -HALF_L + 0.8, HALF_L - 0.8);
    player.rotY += cutDir * 0.42;

    ballPos.current.set(
      player.pos.x + Math.sin(player.rotY) * 0.72,
      BALL_RADIUS,
      player.pos.z + Math.cos(player.rotY) * 0.72,
    );
    triggerHaptic(35, 0.25, 0.15);
    return true;
  };

  // Start penalty shootout (uses proper defending GK, rotating kickers, midfield clearance)
  const startPenaltyShootout = (virtualSeconds: number) => {
    matchPhaseRef.current = 'penalties';
    penaltyKickNumRef.current = 0;
    const defendingEnd: 1 | -1 = homeAttackDirRef.current;
    penaltySimRef.current = {
      stage: 'intro',
      timer: 2.4,
      home: [],
      away: [],
      homeScore: 0,
      awayScore: 0,
      turn: 'home',
      aimX: 0,
      gkDir: 0,
      scoredThisKick: false,
      winner: null,
      kickerIdx: 10,
      defendingEnd,
    };
    const penState = {
      home: [] as ('goal' | 'miss')[],
      away: [] as ('goal' | 'miss')[],
      homeScore: 0,
      awayScore: 0,
      turn: 'home' as const,
      winner: null,
      introActive: true,
    };
    const store = useMatchStore.getState();
    store.setElapsedSeconds(virtualSeconds, 'PEN');
    store.setPenalties(penState);
    emitHostEvent('penalties', { penalties: penState });
    audioManager.playWhistle('long');
    emitHostEvent('whistle', { kind: 'long' });
    const banner = { label: 'DISPUTA DE PÊNALTIS', teamShort: homeTeam.shortName, color: '#258a55' };
    store.setEventBanner(banner);
    emitHostEvent('banner', banner);
  };

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        const state = useGameStore.getState();
        if (state.screen === 'MATCH') setScreen('PAUSE', 'MATCH');
        else if (state.screen === 'TRAINING') setScreen('PAUSE', 'TRAINING');
        else if (state.screen === 'PAUSE') setScreen(state.activePlayScreen);
        return;
      }
      const curScreen = useGameStore.getState().screen;
      if (curScreen !== 'MATCH' && curScreen !== 'TRAINING') return;

      if (curScreen === 'TRAINING' && e.code === 'KeyR') {
        const tCfg = useGameStore.getState().trainingConfig;
        const tChallenge = getTrainingChallengeById(tCfg.careerStageId);
        setupTrainingDrill(tCfg.drill, tChallenge);
        return;
      }

      keysRef.current[e.code] = true;

      const p2p = useP2PStore.getState();
      const isP2PGuest =
        p2p.connectionStatus === 'connected' && p2p.role === 'guest' && curScreen === 'MATCH';

      if (e.code === 'KeyQ') {
        if (isP2PGuest) p2pManager.sendGuestKick('switch', 1);
        else switchPlayer();
      }
      if (e.code === 'KeyV') {
        if (isP2PGuest) p2pManager.sendGuestKick('dribble', 1);
        else {
          const ctrl = playersRef.current[controlledIdxRef.current];
          if (ctrl) performDribbleFeint(ctrl);
        }
      }
      if (e.code === 'KeyC') {
        const cur = useGameStore.getState().options.cameraMode;
        const next =
          cur === 'broadcast' ? 'third_person' : cur === 'third_person' ? 'first_person' : 'broadcast';
        useGameStore.getState().updateOptions({ cameraMode: next });
      }
      if (e.code === 'KeyT') {
        if (isP2PGuest) p2pManager.sendGuestKick('one_two', 0.55);
        else {
          const ctrl = playersRef.current[controlledIdxRef.current];
          if (ctrl) executeKick(ctrl, 'one_two', 0.55);
        }
      }

      // Guest uses chargeRef for real power bars and sends kicks over reliable channel on release
      const targetCharge = isP2PGuest ? guestChargeRef : chargeRef;
      const isHomeSetPiece = setPieceRef.current.active && setPieceRef.current.team === 'home';

      if ((e.code === 'Space' || e.code === 'KeyX') && !isP2PGuest) {
        const ctrl = playersRef.current[controlledIdxRef.current];
        if (
          ctrl &&
          !isHomeSetPiece &&
          ((targetCharge.current.active && targetCharge.current.type === 'shoot') ||
            fakeShotWindowRef.current > 0) &&
          performCutDribble(ctrl)
        ) {
          return;
        }
      }

      if ((e.code === 'Space' || e.code === 'KeyX') && !targetCharge.current.active) {
        if (isP2PGuest || isHomeSetPiece) {
          targetCharge.current = { active: true, type: 'pass', power: 0.08 };
        } else {
          const ctrl = playersRef.current[controlledIdxRef.current];
          const curDribbler =
            dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
          const canPass =
            dribblerIdxRef.current === controlledIdxRef.current ||
            (ctrl &&
              ctrl.pos.distanceTo(ballPos.current) < 2.6 &&
              (!curDribbler || curDribbler.team === 'home'));
          if (canPass) {
            targetCharge.current = { active: true, type: 'pass', power: 0.08 };
          } else if (ctrl && stealCooldownRef.current <= 0) {
            performTackleOrSlide(ctrl);
          }
        }
      }
      if (e.code === 'KeyG' && !targetCharge.current.active) {
        targetCharge.current = { active: true, type: 'lob_pass', power: 0.08 };
      }
      if ((e.code === 'KeyF' || e.code === 'KeyZ') && !targetCharge.current.active) {
        targetCharge.current = { active: true, type: 'cross', power: 0.08 };
      }
      if ((e.code === 'ShiftLeft' || e.code === 'KeyK') && !targetCharge.current.active) {
        if (isP2PGuest || isHomeSetPiece) {
          targetCharge.current = { active: true, type: 'shoot', power: 0.08 };
        } else {
          const ctrl = playersRef.current[controlledIdxRef.current];
          const curDribbler =
            dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
          const canShoot =
            dribblerIdxRef.current === controlledIdxRef.current ||
            (ctrl &&
              ctrl.pos.distanceTo(ballPos.current) < 2.6 &&
              (!curDribbler || curDribbler.team === 'home'));
          if (canShoot) {
            targetCharge.current = { active: true, type: 'shoot', power: 0.08 };
            if (!isP2PGuest && !isHomeSetPiece) {
              fakeShotWindowRef.current = 0.3;
            }
          } else if (
            ctrl &&
            ctrl.slideTimer <= 0 &&
            !gkHoldRef.current &&
            ctrl.pos.distanceTo(ballPos.current) < 4.5
          ) {
            ctrl.slideTimer = SLIDE_DURATION;
          }
        }
      }

      // P2 Local Keyboard Actions (1P vs 2P offline)
      if (!isP2PGuest && useGameStore.getState().matchMode === '1P_2P') {
        if (e.code === 'Slash' || e.code === 'Numpad3') switchPlayerForTeam('away');
        if ((e.code === 'KeyM' || e.code === 'Numpad0') && !p2ChargeRef.current.active) {
          p2ChargeRef.current = { active: true, type: 'pass', power: 0.08 };
        }
        if ((e.code === 'Comma' || e.code === 'Numpad1') && !p2ChargeRef.current.active) {
          p2ChargeRef.current = { active: true, type: 'shoot', power: 0.08 };
        }
        if ((e.code === 'Period' || e.code === 'Numpad2') && !p2ChargeRef.current.active) {
          p2ChargeRef.current = { active: true, type: 'cross', power: 0.08 };
        }
        if ((e.code === 'Semicolon' || e.code === 'Numpad4') && !p2ChargeRef.current.active) {
          p2ChargeRef.current = { active: true, type: 'lob_pass', power: 0.08 };
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      const p2p = useP2PStore.getState();
      const isP2PGuest =
        p2p.connectionStatus === 'connected' &&
        p2p.role === 'guest' &&
        useGameStore.getState().screen === 'MATCH';

      const fireOrQueueP1 = (type: 'pass' | 'lob_pass' | 'shoot' | 'cross', power: number) => {
        if (isP2PGuest) {
          p2pManager.sendGuestKick(type, power);
          return;
        }
        if (setPieceRef.current.active && setPieceRef.current.team === 'home') {
          if (type === 'pass') virtualInput.passJustReleased = true;
          else if (type === 'lob_pass') virtualInput.lobPassJustReleased = true;
          else if (type === 'cross') virtualInput.crossJustReleased = true;
          else virtualInput.shootJustReleased = true;
          return;
        }
        const p = playersRef.current[controlledIdxRef.current];
        if (!p) return;
        const fired = executeKick(p, type, power);
        if (!fired && p.pos.distanceTo(ballPos.current) < 12) {
          pendingKickRef.current = { type, power, timer: 1.4 };
        }
      };

      const targetCharge = isP2PGuest ? guestChargeRef : chargeRef;
      const releaseCheck = (codes: string[], type: 'pass' | 'lob_pass' | 'shoot' | 'cross') => {
        if (
          codes.includes(e.code) &&
          targetCharge.current.active &&
          targetCharge.current.type === type
        ) {
          fireOrQueueP1(type, targetCharge.current.power);
          targetCharge.current.active = false;
          useMatchStore.getState().setKickPower(0);
        }
      };
      releaseCheck(['Space', 'KeyX'], 'pass');
      releaseCheck(['KeyG'], 'lob_pass');
      releaseCheck(['KeyF', 'KeyZ'], 'cross');
      releaseCheck(['ShiftLeft', 'KeyK'], 'shoot');

      if (!isP2PGuest && useGameStore.getState().matchMode === '1P_2P') {
        const p2 = playersRef.current[11 + controlledAwayIdxRef.current];
        const releaseP2 = (codes: string[], type: 'pass' | 'lob_pass' | 'shoot' | 'cross') => {
          if (codes.includes(e.code) && p2ChargeRef.current.active && p2ChargeRef.current.type === type) {
            if (p2) executeKick(p2, type, p2ChargeRef.current.power);
            p2ChargeRef.current.active = false;
          }
        };
        releaseP2(['KeyM', 'Numpad0'], 'pass');
        releaseP2(['Comma', 'Numpad1'], 'shoot');
        releaseP2(['Period', 'Numpad2'], 'cross');
        releaseP2(['Semicolon', 'Numpad4'], 'lob_pass');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [setScreen]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const store = useMatchStore.getState();
    const gameState = useGameStore.getState();
    const p2pState = useP2PStore.getState();
    const isP2PConnected = p2pState.connectionStatus === 'connected' && !isTraining;
    const isP2PGuest = isP2PConnected && p2pState.role === 'guest';
    const camMode = gameState.options.cameraMode;
    const camFocusPlayer = isP2PGuest
      ? playersRef.current[11 + controlledAwayIdxRef.current]
      : playersRef.current[controlledIdxRef.current];

    // Freeze camera updates when paused
    if (isPaused || store.isHalfTime) return;

    // Camera tracking (hoisted temporaries, zero allocations)
    if (matchPhaseRef.current === 'penalties') {
      const pen = penaltySimRef.current;
      const goalZ = pen.defendingEnd * HALF_L;
      const spotZ = getPenaltySpotZ(pen.defendingEnd);
      const kickDirZ = pen.defendingEnd;
      const playerIsKicking =
        (pen.turn === 'home' && !isP2PGuest) || (pen.turn === 'away' && isP2PGuest);

      if (playerIsKicking) {
        // 3rd-person camera behind the kicker looking toward the goal
        _camTarget.set(0, 2.85, spotZ - kickDirZ * 6.4);
        camera.position.lerp(_camTarget, 0.16);
        camera.lookAt(0, 1.15, goalZ);
      } else {
        // 3rd-person camera behind the goalkeeper looking toward the penalty spot
        _camTarget.set(0, 2.65, goalZ + kickDirZ * 4.4);
        camera.position.lerp(_camTarget, 0.16);
        camera.lookAt(0, 1.1, spotZ);
      }
    } else if (camMode === 'first_person' && camFocusPlayer) {
      const lookDirX = Math.sin(camFocusPlayer.rotY);
      const lookDirZ = Math.cos(camFocusPlayer.rotY);
      _camTarget.set(
        camFocusPlayer.pos.x + lookDirX * 0.22,
        1.65,
        camFocusPlayer.pos.z + lookDirZ * 0.22
      );
      camera.position.lerp(_camTarget, 0.35);
      camera.lookAt(
        camFocusPlayer.pos.x + lookDirX * 12,
        1.2,
        camFocusPlayer.pos.z + lookDirZ * 12
      );
    } else if (camMode === 'third_person' && camFocusPlayer) {
      const dirSign = isP2PGuest ? -homeAttackDirRef.current : homeAttackDirRef.current;
      _camTarget.set(
        camFocusPlayer.pos.x * 0.88,
        4.2,
        camFocusPlayer.pos.z - dirSign * 7.5
      );
      camera.position.lerp(_camTarget, 0.12);
      const lookX = THREE.MathUtils.lerp(camFocusPlayer.pos.x, ballPos.current.x, 0.35);
      const lookZ = THREE.MathUtils.lerp(camFocusPlayer.pos.z + dirSign * 6, ballPos.current.z, 0.35);
      camera.lookAt(lookX, 0.9, lookZ);
    } else {
      const isMobile = gameState.deviceProfile.isMobile;
      const focusX = camFocusPlayer
        ? THREE.MathUtils.lerp(camFocusPlayer.pos.x, ballPos.current.x, 0.65)
        : ballPos.current.x;
      const focusZ = camFocusPlayer
        ? THREE.MathUtils.lerp(camFocusPlayer.pos.z, ballPos.current.z, 0.68)
        : ballPos.current.z;
      const camTargetZ = THREE.MathUtils.clamp(
        focusZ * (isMobile ? 0.9 : 0.82),
        isMobile ? -46 : -40,
        isMobile ? 46 : 40
      );
      const inBoxZoom =
        Math.abs(ballPos.current.z) > HALF_L - 18 && Math.abs(ballPos.current.x) < 24 ? 0.9 : 1;
      const baseDist = (isMobile ? -23 : -36) * inBoxZoom;
      const camHeight = (isMobile ? 14.5 : 21.5) * (inBoxZoom < 1 ? 0.93 : 1);
      const xShift = focusX < 0 ? focusX * 0.85 : focusX * 0.52;
      const camTargetX = THREE.MathUtils.clamp(
        baseDist + xShift,
        isMobile ? -46 : -62,
        isMobile ? -12 : -18
      );
      const camLerp = 1 - Math.exp(-8.5 * dt);
      _camTarget.set(camTargetX, camHeight, camTargetZ);
      camera.position.lerp(_camTarget, camLerp);
      if (cameraShakeRef.current > 0) {
        cameraShakeRef.current = Math.max(0, cameraShakeRef.current - dt * 2.2);
        const shake = cameraShakeRef.current * 0.28;
        const shakeT = performance.now() * 0.055;
        camera.position.x += Math.sin(shakeT) * shake;
        camera.position.y += Math.cos(shakeT * 1.22) * shake * 0.6;
      }
      const lookAtX = THREE.MathUtils.clamp(
        focusX < 0 ? focusX * 0.94 : focusX * 0.72,
        -HALF_W + 0.5,
        HALF_W - 0.5
      );
      const lookAtZ = THREE.MathUtils.clamp(focusZ * 0.92, -HALF_L + 1, HALF_L - 1);
      camera.lookAt(lookAtX, 0.5, lookAtZ);
    }

    // Clear offside assistant flag after brief display
    if (offsideFlagClearTimerRef.current > 0) {
      offsideFlagClearTimerRef.current -= dt;
      if (offsideFlagClearTimerRef.current <= 0) {
        store.setOffsideFlagSide(null);
      }
    }

    // ========================================================
    // P2P GUEST MODE — runs BEFORE P1 consumes virtualInput!
    // ========================================================
    if (isP2PGuest) {
      const keys = keysRef.current;
      const p1Scheme = gameState.options.p1Scheme;
      let rawUpDown = 0;
      let rawLeftRight = 0;
      let sprint = Boolean(keys['KeyE']);

      if (p1Scheme === 'wasd') {
        if (keys['KeyW']) rawUpDown += 1;
        if (keys['KeyS']) rawUpDown -= 1;
        if (keys['KeyD']) rawLeftRight += 1;
        if (keys['KeyA']) rawLeftRight -= 1;
      } else {
        if (keys['ArrowUp']) rawUpDown += 1;
        if (keys['ArrowDown']) rawUpDown -= 1;
        if (keys['ArrowRight']) rawLeftRight += 1;
        if (keys['ArrowLeft']) rawLeftRight -= 1;
      }
      if (Math.abs(virtualInput.moveX) > 0.05 || Math.abs(virtualInput.moveY) > 0.05) {
        rawLeftRight += virtualInput.moveX;
        rawUpDown += virtualInput.moveY;
      }
      if (virtualInput.sprint) sprint = true;

      if (guestChargeRef.current.active) {
        guestChargeRef.current.power = Math.min(1, guestChargeRef.current.power + dt * 1.02);
        store.setKickPower(guestChargeRef.current.power);
      }

      // Forward virtualInput actions reliably BEFORE anything clears them
      if (virtualInput.switchJustPressed) {
        virtualInput.switchJustPressed = false;
        p2pManager.sendGuestKick('switch', 1);
      }
      if (virtualInput.dribbleJustPressed) {
        virtualInput.dribbleJustPressed = false;
        p2pManager.sendGuestKick('dribble', 1);
      }
      if (virtualInput.oneTwoJustPressed) {
        virtualInput.oneTwoJustPressed = false;
        p2pManager.sendGuestKick('one_two', 0.55);
      }
      const handleGuestTouchRel = (
        flag: 'passJustReleased' | 'lobPassJustReleased' | 'shootJustReleased' | 'crossJustReleased',
        action: P2PKickAction
      ) => {
        if (virtualInput[flag]) {
          virtualInput[flag] = false;
          const pwr = guestChargeRef.current.active ? guestChargeRef.current.power : 0.7;
          guestChargeRef.current.active = false;
          store.setKickPower(0);
          p2pManager.sendGuestKick(action, pwr);
        }
      };
      if (
        (virtualInput.passHeld || virtualInput.lobPassHeld || virtualInput.shootHeld || virtualInput.crossHeld) &&
        !guestChargeRef.current.active
      ) {
        guestChargeRef.current = {
          active: true,
          type: virtualInput.shootHeld
            ? 'shoot'
            : virtualInput.crossHeld
              ? 'cross'
              : virtualInput.lobPassHeld
                ? 'lob_pass'
                : 'pass',
          power: 0.12,
        };
      }
      handleGuestTouchRel('passJustReleased', 'pass');
      handleGuestTouchRel('lobPassJustReleased', 'lob_pass');
      handleGuestTouchRel('shootJustReleased', 'shoot');
      handleGuestTouchRel('crossJustReleased', 'cross');

      p2pManager.sendGuestInput({
        t: 'in',
        u: THREE.MathUtils.clamp(rawUpDown, -1, 1),
        l: THREE.MathUtils.clamp(rawLeftRight, -1, 1),
        s: sprint,
      });

      // Drain Host reliable events (whistles, goals, banners, penalties, match end!)
      while (p2pManager.hostEventQueue.length > 0) {
        const evt = p2pManager.hostEventQueue.shift()!;
        const d = evt.data ?? {};
        if (evt.kind === 'whistle') {
          audioManager.playWhistle((d.kind as 'kickoff' | 'long' | 'short' | 'stop' | 'foul') ?? 'short');
        } else if (evt.kind === 'kick') {
          audioManager.playKick(typeof d.power === 'number' ? d.power : 0.6);
        } else if (evt.kind === 'bounce') {
          audioManager.playBounce(typeof d.intensity === 'number' ? d.intensity : 0.4);
        } else if (evt.kind === 'post') {
          audioManager.playPostHit(typeof d.intensity === 'number' ? d.intensity : 0.8);
        } else if (evt.kind === 'save') {
          audioManager.playSave();
        } else if (evt.kind === 'goal') {
          const team = d.team === 'home' ? 'home' : 'away';
          audioManager.playGoalRoar(team === 'away');
          store.applyRemoteSnapshot({
            goalBanner: {
              active: true,
              team,
              scorerName: String(d.scorerName ?? 'Jogador'),
              teamName: String(d.teamName ?? ''),
            },
          });
        } else if (evt.kind === 'clear_goal') {
          store.clearGoalBanner();
        } else if (evt.kind === 'banner') {
          store.setEventBanner(
            d.label
              ? {
                  label: String(d.label),
                  teamShort: String(d.teamShort ?? ''),
                  color: String(d.color ?? '#e8b84b'),
                }
              : null
          );
        } else if (evt.kind === 'penalties') {
          store.setPenalties((d.penalties as typeof store.penalties) ?? null);
        } else if (evt.kind === 'replay') {
          store.setReplayActive(Boolean(d.active));
        } else if (evt.kind === 'end') {
          audioManager.playWhistle('long');
          setScreen('POST_MATCH');
          return;
        }
      }

      // Smoothly interpolate Host state snapshot
      const hs = p2pManager.latestHostState;
      if (hs) {
        _tmpVec.set(hs.b[0], hs.b[1], hs.b[2]);
        ballPos.current.lerp(_tmpVec, 0.45);
        if (ballRef.current) {
          ballRef.current.position.copy(ballPos.current);
          ballRef.current.rotation.x += (ballVel.current.z * dt) / BALL_RADIUS;
          ballRef.current.rotation.z -= (ballVel.current.x * dt) / BALL_RADIUS;
        }
        store.setElapsedSeconds(hs.es, hs.h, hs.sm ?? 0);
        if (hs.hs !== store.homeScore || hs.as !== store.awayScore) {
          store.applyRemoteSnapshot({ homeScore: hs.hs, awayScore: hs.as });
        }
        if (typeof hs.ca === 'number' && hs.ca !== controlledAwayIdxRef.current) {
          controlledAwayIdxRef.current = hs.ca;
          setControlledAwayIdxState(hs.ca);
        }
        if (hs.bo !== undefined && hs.bo !== lastBallOwnerGlobalRef.current) {
          lastBallOwnerGlobalRef.current = hs.bo;
          setBallOwnerGlobalIdx(hs.bo);
        }

        hs.p.forEach((pd, i) => {
          const pl = playersRef.current[i];
          if (!pl) return;
          pl.pos.x = THREE.MathUtils.lerp(pl.pos.x, pd[0], 0.4);
          pl.pos.z = THREE.MathUtils.lerp(pl.pos.z, pd[1], 0.4);
          pl.rotY = lerpAngle(pl.rotY, pd[2], 0.45);
          pl.animState.current.isMoving = pd[3] === 1;
          const g = playerGroupRefs.current[i];
          if (g) {
            g.position.set(pl.pos.x, pd[4] ?? 0, pl.pos.z);
            g.rotation.set(pd[5] ?? 0, pl.rotY, pd[6] ?? 0);
          }
        });

        // Update Guest radar at ~10Hz
        radarTickRef.current += dt;
        if (radarTickRef.current > 0.1) {
          radarTickRef.current = 0;
          const dots: RadarDot[] = playersRef.current.map((p) => ({
            x: p.pos.x / HALF_W,
            z: p.pos.z / HALF_L,
            team: p.team,
            isControlled: p.team === 'away' && p.index === controlledAwayIdxRef.current,
          }));
          dots.push({ x: ballPos.current.x / HALF_W, z: ballPos.current.z / HALF_L, team: 'ball' });
          store.setRadarDots(dots);
        }
      }
      return;
    }

    // Pre-kickoff / post-goal whistle pause (always reset rotation.x / rotation.z / y)
    if (matchFlowPhaseRef.current === 'KICKOFF' && kickoffPauseTimerRef.current > 0) {
      kickoffPauseTimerRef.current -= dt;
      if (ballRef.current) ballRef.current.position.copy(ballPos.current);
      playersRef.current.forEach((p, i) => {
        p.animState.current.gkIsDiving = false;
        p.animState.current.gkIsGettingUp = false;
        p.animState.current.isMoving = false;
        const g = playerGroupRefs.current[i];
        if (g) {
          g.position.set(p.pos.x, 0, p.pos.z);
          g.rotation.set(0, p.rotY, 0);
        }
      });
      if (kickoffPauseTimerRef.current <= 0) {
        matchFlowPhaseRef.current = 'PLAYING';
        store.setEventBanner(null);
        emitHostEvent('banner', {});
        audioManager.playWhistle('kickoff');
        emitHostEvent('whistle', { kind: 'kickoff' });
      }
      return;
    }

    const tConfig = gameState.trainingConfig;
    const tChallenge = isTraining ? getTrainingChallengeById(tConfig.careerStageId) : null;
    const activeDrill: TrainingDrillType = isTraining ? tConfig.drill : 'free';

      if (aimArrowRef.current) {
        const showTrainingAim =
          isTraining &&
          !trainingAttemptStartedRef.current &&
          (activeDrill === 'free_kick' || activeDrill === 'corner' || activeDrill === 'penalty');
        if (showTrainingAim) {
          const takerP = playersRef.current[controlledIdxRef.current];
          aimArrowRef.current.visible = true;
          aimArrowRef.current.position.set(ballPos.current.x, 0.1, ballPos.current.z);
          aimArrowRef.current.rotation.set(0, takerP ? takerP.rotY : 0, 0);
        } else {
          aimArrowRef.current.visible = false;
        }
      }

    if (isTraining && trainingResetTimerRef.current > 0) {
      trainingResetTimerRef.current -= dt;
      if (trainingResetTimerRef.current <= 0 && trainingStatsRef.current.status === 'playing') {
        setupTrainingDrill(activeDrill, tChallenge);
      }
    }

    if (isTraining && trainingStatsRef.current.status !== 'playing') {
      return;
    }

    if ((!isTraining || activeDrill === 'free') && matchFlowPhaseRef.current === 'GOAL_CELEBRATION' && goalResetTimerRef.current > 0) {
      goalResetTimerRef.current -= dt;

      if (isTraining) {
        playersRef.current.forEach((p, idx) => {
          if (p.sentOff) return;
          const g = playerGroupRefs.current[idx];
          if (p.gkRecoverTimer > 0) p.gkRecoverTimer = Math.max(0, p.gkRecoverTimer - dt);
          if (p.gkDiveTimer > 0) {
            p.gkDiveTimer = Math.max(0, p.gkDiveTimer - dt);
            if (p.gkDiveTimer === 0) p.gkRecoverTimer = GK_RECOVERY_DURATION;
          }
          p.slideTimer = 0;

          if (p.gkDiveTimer <= 0 && p.gkRecoverTimer <= 0) {
            const dir = p.team === 'home' ? homeAttackDirRef.current : -homeAttackDirRef.current;
            const targetX = p.index === 10 ? 0 : p.roleX * (HALF_W * 0.88);
            const targetZ =
              p.index === 10 ? -dir * 1.8 : -dir * Math.max(2.5, Math.abs(p.roleZ) * (HALF_L * 0.92));
            const dx = targetX - p.pos.x;
            const dz = targetZ - p.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.6) {
              const walkSpeed = Math.min(7.5, Math.max(3.5, d * 1.4));
              p.pos.x += (dx / d) * walkSpeed * dt;
              p.pos.z += (dz / d) * walkSpeed * dt;
              p.rotY = Math.atan2(dx, dz);
              p.isMoving = true;
              p.animState.current.isMoving = true;
              p.animState.current.speedRatio = 0.85;
            } else {
              p.isMoving = false;
              p.animState.current.isMoving = false;
            }
          }
          if (g) {
            g.position.set(p.pos.x, 0, p.pos.z);
            g.rotation.set(0, p.rotY, 0);
          }
        });

        _ballVec3.x = ballPos.current.x;
        _ballVec3.y = ballPos.current.y;
        _ballVec3.z = ballPos.current.z;
        _ballVel3.x = ballVel.current.x;
        _ballVel3.y = ballVel.current.y;
        _ballVel3.z = ballVel.current.z;
        stepBallPhysics(_ballVec3, _ballVel3, 0, dt, options.turfType);
        const netSlow = Math.pow(0.32, dt);
        _ballVel3.x *= netSlow;
        _ballVel3.z *= netSlow;
        ballPos.current.set(_ballVec3.x, _ballVec3.y, _ballVec3.z);
        ballVel.current.set(_ballVel3.x, _ballVel3.y, _ballVel3.z);
        if (ballRef.current) {
          ballRef.current.position.copy(ballPos.current);
          ballRef.current.rotation.x += (ballVel.current.z * dt) / BALL_RADIUS;
          ballRef.current.rotation.z -= (ballVel.current.x * dt) / BALL_RADIUS;
        }

        if (goalResetTimerRef.current <= 0) {
          replayBufferRef.current = [];
          store.setReplayActive(false);
          store.clearGoalBanner();
          resetPositionsForKickoff('home');
          kickoffPauseTimerRef.current = 0.5;
        }
        return;
      }

      const skipRequested =
        store.skipReplayNonce !== lastSkipNonceRef.current || keysRef.current['Enter'];
      if (skipRequested && goalResetTimerRef.current < 5.2) {
        lastSkipNonceRef.current = store.skipReplayNonce;
        keysRef.current['Enter'] = false;
        goalResetTimerRef.current = 0;
      }

      if (goalResetTimerRef.current > 5.8) {
        const scorer = playersRef.current[lastTouchIdxRef.current];
        const celElapsed = 8.3 - goalResetTimerRef.current;
        const celStyle = celebrationStyleRef.current;
        const cornerX = scorer ? (scorer.pos.x >= 0 ? 1 : -1) * (HALF_W - 2.6) : HALF_W - 2.6;
        const scoringDir = lastScorerTeamRef.current === 'home' ? homeAttackDirRef.current : -homeAttackDirRef.current;
        const cornerZ = scoringDir * (HALF_L - 2.6);

        playersRef.current.forEach((p, idx) => {
          if (p.sentOff) return;
          const g = playerGroupRefs.current[idx];
          if (p.gkRecoverTimer > 0) {
            p.gkRecoverTimer = Math.max(0, p.gkRecoverTimer - dt);
          }
          if (p.gkDiveTimer > 0) {
            p.gkDiveTimer = Math.max(0, p.gkDiveTimer - dt);
            if (p.gkDiveTimer === 0) p.gkRecoverTimer = GK_RECOVERY_DURATION;
          }
          p.slideTimer = 0;
          p.animState.current.celebrateMode = null;

          let sadBow = 0;
          let extraY = 0;
          let extraRotY = 0;
          if (idx === lastTouchIdxRef.current) {
            const dx = cornerX - p.pos.x;
            const dz = cornerZ - p.pos.z;
            const d = Math.hypot(dx, dz);
            if (celStyle === 1 && celElapsed > 1.05) {
              // Comemoração deslizando de joelhos perto do escanteio
              const slideRatio = Math.max(0, 1 - (celElapsed - 1.05) / 1.35);
              p.pos.x = THREE.MathUtils.clamp(p.pos.x + Math.sin(p.rotY) * 6.5 * slideRatio * dt, -HALF_W + 1, HALF_W - 1);
              p.pos.z = THREE.MathUtils.clamp(p.pos.z + Math.cos(p.rotY) * 6.5 * slideRatio * dt, -HALF_L + 1, HALF_L - 1);
              p.isMoving = false;
              p.animState.current.isMoving = false;
              sadBow = 0.45;
              extraY = -0.2;
            } else if (d > 1.4 && celElapsed < 1.25) {
              // Corre para a bandeirinha de escanteio antes de comemorar
              p.pos.x += (dx / d) * 8.6 * dt;
              p.pos.z += (dz / d) * 8.6 * dt;
              p.rotY = Math.atan2(dx, dz);
              p.isMoving = true;
              p.animState.current.isMoving = true;
              p.animState.current.speedRatio = 1.35;
              p.animState.current.celebrateMode = 'jump';
            } else if (celStyle === 2) {
              // Dança animada no escanteio
              p.isMoving = false;
              p.animState.current.isMoving = false;
              p.animState.current.celebrateMode = 'dance';
              extraY = Math.abs(Math.sin(celElapsed * 8.5)) * 0.22;
              extraRotY = Math.sin(celElapsed * 6.5) * 0.42;
            } else {
              // Pulos comemorando no escanteio
              p.isMoving = false;
              p.animState.current.isMoving = false;
              p.animState.current.celebrateMode = 'jump';
              extraY = Math.abs(Math.sin(celElapsed * 7.5)) * 0.56;
              extraRotY = Math.sin(celElapsed * 3.5) * 0.25;
            }
          } else if (p.team === lastScorerTeamRef.current && !p.isGK && scorer) {
            const dx = scorer.pos.x - p.pos.x;
            const dz = scorer.pos.z - p.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 3.0) {
              p.pos.x += (dx / d) * 6.0 * dt;
              p.pos.z += (dz / d) * 6.0 * dt;
              p.rotY = Math.atan2(dx, dz);
              p.isMoving = true;
              p.animState.current.isMoving = true;
              p.animState.current.speedRatio = 1.05;
            } else {
              p.isMoving = false;
              p.animState.current.isMoving = false;
              p.animState.current.celebrateMode = celStyle === 2 ? 'dance' : 'jump';
              extraY = Math.abs(Math.sin((celElapsed + idx * 0.4) * 7.0)) * 0.3;
            }
          } else if (p.team !== lastScorerTeamRef.current) {
            sadBow = p.gkDiveTimer > 0 ? 0 : 0.18;
            if (p.gkDiveTimer <= 0 && p.gkRecoverTimer <= 0) {
              const ownGoalZ =
                (p.team === 'home' ? -homeAttackDirRef.current : homeAttackDirRef.current) * HALF_L;
              const targetX = p.isGK ? 0 : p.pos.x * 0.7;
              const targetZ = p.isGK ? ownGoalZ - Math.sign(ownGoalZ) * 1.5 : 0;
              const dx = targetX - p.pos.x;
              const dz = targetZ - p.pos.z;
              const d = Math.hypot(dx, dz);
              if (d > 0.8) {
                p.pos.x += (dx / d) * 2.4 * dt;
                p.pos.z += (dz / d) * 2.4 * dt;
                p.rotY = Math.atan2(dx, dz);
                p.isMoving = true;
                p.animState.current.isMoving = true;
                p.animState.current.speedRatio = 0.5;
              } else {
                p.isMoving = false;
                p.animState.current.isMoving = false;
              }
            }
          }

          if (g) {
            const recoverBlend = getGkRecoveryBlend(p.gkRecoverTimer);
            const fallBlend = p.gkDiveTimer > 0 ? 1 : 1 - recoverBlend;
            const diveArc =
              p.isGK && p.gkDiveTimer > 0
                ? Math.sin((p.gkDiveTimer / 0.55) * Math.PI) * 0.28
                : 0;
            const recoveryDrop = p.isGK && p.gkRecoverTimer > 0 ? -(1 - recoverBlend) * 0.16 : 0;
            g.position.set(p.pos.x, diveArc + recoveryDrop + extraY, p.pos.z);
            g.rotation.set(
              sadBow,
              p.rotY + extraRotY,
              p.isGK ? -p.gkDiveDir * 0.65 * fallBlend : 0
            );
          }
        });

        if (scorer) {
          _camTarget.set(scorer.pos.x - 10, 4.5, scorer.pos.z - scoringDir * 8);
          camera.position.lerp(_camTarget, 0.09);
          camera.lookAt(scorer.pos.x, 1.2, scorer.pos.z);
        }

        // Keep ball bouncing inside goal net during Phase 1
        _ballVec3.x = ballPos.current.x;
        _ballVec3.y = ballPos.current.y;
        _ballVec3.z = ballPos.current.z;
        _ballVel3.x = ballVel.current.x;
        _ballVel3.y = ballVel.current.y;
        _ballVel3.z = ballVel.current.z;
        stepBallPhysics(_ballVec3, _ballVel3, 0, dt, options.turfType);
        const netSlow = Math.pow(0.32, dt);
        _ballVel3.x *= netSlow;
        _ballVel3.z *= netSlow;
        ballPos.current.set(_ballVec3.x, _ballVec3.y, _ballVec3.z);
        ballVel.current.set(_ballVel3.x, _ballVel3.y, _ballVel3.z);
        if (ballRef.current) {
          ballRef.current.position.copy(ballPos.current);
          ballRef.current.rotation.x += (ballVel.current.z * dt) / BALL_RADIUS;
          ballRef.current.rotation.z -= (ballVel.current.x * dt) / BALL_RADIUS;
        }
      } else if (goalResetTimerRef.current > 0) {
        if (store.goalBanner?.active) {
          store.clearGoalBanner();
          emitHostEvent('clear_goal');
        }
        playersRef.current.forEach((pl) => {
          pl.animState.current.celebrateMode = null;
          pl.animState.current.isKicking = false;
        });
        if (replayBufferRef.current.length === 0) {
          goalResetTimerRef.current = 0;
        } else {
          if (!store.replayActive) {
            store.setReplayActive(true);
            emitHostEvent('replay', { active: true });
          }
          replayPlaybackIdxRef.current = Math.min(
            replayBufferRef.current.length - 1,
            replayPlaybackIdxRef.current + dt * 16
          );
          const frame = replayBufferRef.current[Math.floor(replayPlaybackIdxRef.current)];
          if (frame) {
            ballPos.current.set(frame.ball[0], frame.ball[1], frame.ball[2]);
            if (ballRef.current) {
          ballRef.current.position.copy(ballPos.current);
          ballRef.current.rotation.x += (ballVel.current.z * dt) / BALL_RADIUS;
          ballRef.current.rotation.z -= (ballVel.current.x * dt) / BALL_RADIUS;
        }
            frame.players.forEach((pd, i) => {
              const g = playerGroupRefs.current[i];
              const pl = playersRef.current[i];
              if (pl) {
                pl.pos.set(pd[0], 0, pd[1]);
                pl.rotY = pd[2];
                pl.animState.current.isMoving = pd[3] === 1;
              }
              if (g) {
                g.position.set(pd[0], pd[4] ?? 0, pd[1]);
                g.rotation.set(pd[5] ?? 0, pd[2], pd[6] ?? 0);
              }
            });
            _camTarget.set(ballPos.current.x - 9.5, 5.2, ballPos.current.z * 0.88);
            camera.position.lerp(_camTarget, 0.14);
            camera.lookAt(ballPos.current.x, 0.8, ballPos.current.z);
          }
        }
      }

      if (goalResetTimerRef.current <= 0) {
        replayBufferRef.current = [];
        store.setReplayActive(false);
        emitHostEvent('replay', { active: false });
        store.clearGoalBanner();
        emitHostEvent('clear_goal');
        const kickoffTeam = lastScorerTeamRef.current === 'home' ? 'away' : 'home';
        resetPositionsForKickoff(kickoffTeam);
        kickoffPauseTimerRef.current = 1.4;
        const banner = {
          label: 'SAÍDA DE BOLA',
          teamShort: kickoffTeam === 'home' ? homeTeam.shortName : awayTeam.shortName,
          color: kickoffTeam === 'home' ? '#e8b84b' : '#258a55',
        };
        store.setEventBanner(banner);
        emitHostEvent('banner', banner);
      }
      return;
    }

    // Set-piece pause (Lateral / Escanteio / Tiro de Meta / Falta / Pênalti)
    if (setPieceRef.current.active && matchFlowPhaseRef.current !== 'PLAYING') {
      const sp = setPieceRef.current;
      sp.timer -= dt;
      ballPos.current.copy(sp.spot);
      ballVel.current.set(0, 0, 0);
      if (ballRef.current) ballRef.current.position.copy(ballPos.current);

      const taker = playersRef.current[sp.takerGlobalIdx];
      if (taker) {
        if (sp.type === 'escanteio') {
          taker.pos.set(
            sp.spot.x + Math.sign(sp.spot.x || 1) * 0.72,
            0,
            sp.spot.z + Math.sign(sp.spot.z || 1) * 0.72
          );
        } else {
          taker.pos.set(sp.spot.x, 0, sp.spot.z);
        }
        if (sp.type === 'lateral') {
          taker.animState.current.isThrowIn = true;
          ballPos.current.set(
            taker.pos.x + Math.sin(taker.rotY) * 0.1,
            1.92,
            taker.pos.z + Math.cos(taker.rotY) * 0.1
          );
          if (ballRef.current) {
          ballRef.current.position.copy(ballPos.current);
          ballRef.current.rotation.x += (ballVel.current.z * dt) / BALL_RADIUS;
          ballRef.current.rotation.z -= (ballVel.current.x * dt) / BALL_RADIUS;
        }
        } else {
          taker.animState.current.isThrowIn = false;
        }

        const humanControlsSetPiece =
          sp.team === 'home' || (useGameStore.getState().matchMode === '1P_2P' && sp.team === 'away');

        if (humanControlsSetPiece) {
          const keys = keysRef.current;
          const p1Scheme = gameState.options.p1Scheme;
          let rawUpDown = 0;
          let rawLeftRight = 0;
          if (sp.team === 'home') {
            if (p1Scheme === 'wasd') {
              if (keys['KeyW']) rawUpDown += 1;
              if (keys['KeyS']) rawUpDown -= 1;
              if (keys['KeyD']) rawLeftRight += 1;
              if (keys['KeyA']) rawLeftRight -= 1;
            } else {
              if (keys['ArrowUp']) rawUpDown += 1;
              if (keys['ArrowDown']) rawUpDown -= 1;
              if (keys['ArrowRight']) rawLeftRight += 1;
              if (keys['ArrowLeft']) rawLeftRight -= 1;
            }
            if (Math.abs(virtualInput.moveX) > 0.1 || Math.abs(virtualInput.moveY) > 0.1) {
              rawLeftRight += virtualInput.moveX;
              rawUpDown += virtualInput.moveY;
            }
          } else if (isP2PConnected && p2pState.role === 'host') {
            rawUpDown = p2pManager.latestGuestInput.u;
            rawLeftRight = p2pManager.latestGuestInput.l;
          }

          if (Math.abs(rawUpDown) > 0.1 || Math.abs(rawLeftRight) > 0.1) {
            let ax = rawUpDown;
            let az = rawLeftRight;
            if (camMode !== 'broadcast') {
              camera.getWorldDirection(_camDir);
              _camDir.y = 0;
              if (_camDir.lengthSq() < 0.001) _camDir.set(0, 0, 1);
              _camDir.normalize();
              _camRight.set(-_camDir.z, 0, _camDir.x);
              ax = _camDir.x * rawUpDown + _camRight.x * rawLeftRight;
              az = _camDir.z * rawUpDown + _camRight.z * rawLeftRight;
            }
            const rawAngle = Math.atan2(ax, az);
            const targetRot =
              sp.type === 'lateral'
                ? clampThrowInRotation(rawAngle, sp.spot.x)
                : rawAngle;
            taker.rotY = lerpAngle(taker.rotY, targetRot, 1 - Math.exp(-3.2 * dt));
          }

          if (aimArrowRef.current) {
            aimArrowRef.current.visible = true;
            aimArrowRef.current.position.set(ballPos.current.x, 0.1, ballPos.current.z);
            aimArrowRef.current.rotation.set(0, taker.rotY, 0);
          }

          if (
            sp.team === 'home' &&
            (virtualInput.passHeld || virtualInput.lobPassHeld || virtualInput.shootHeld || virtualInput.crossHeld) &&
            !chargeRef.current.active
          ) {
            chargeRef.current = {
              active: true,
              type: virtualInput.shootHeld
                ? 'shoot'
                : virtualInput.crossHeld
                  ? 'cross'
                  : virtualInput.lobPassHeld
                    ? 'lob_pass'
                    : 'pass',
              power: 0.15,
            };
          }
          if (chargeRef.current.active) {
            chargeRef.current.power = Math.min(1, chargeRef.current.power + dt * 1.05);
            store.setKickPower(chargeRef.current.power);
          }

          const manualRelease =
            sp.team === 'home'
              ? virtualInput.passJustReleased ||
                virtualInput.lobPassJustReleased ||
                virtualInput.shootJustReleased ||
                virtualInput.crossJustReleased
              : isP2PConnected && p2pManager.guestKickQueue.length > 0;

          if (manualRelease) {
            let relType: 'pass' | 'lob_pass' | 'shoot' | 'cross' = 'pass';
            let pwr = 0.65;
            if (sp.team === 'home') {
              relType = virtualInput.shootJustReleased
                ? 'shoot'
                : virtualInput.crossJustReleased
                  ? 'cross'
                  : virtualInput.lobPassJustReleased
                    ? 'lob_pass'
                    : 'pass';
              virtualInput.passJustReleased = false;
              virtualInput.lobPassJustReleased = false;
              virtualInput.shootJustReleased = false;
              virtualInput.crossJustReleased = false;
              pwr = chargeRef.current.active ? chargeRef.current.power : 0.65;
            } else {
              const gk = p2pManager.guestKickQueue.shift()!;
              relType =
                gk.type === 'shoot' || gk.type === 'cross' || gk.type === 'lob_pass'
                  ? gk.type
                  : 'pass';
              pwr = gk.power;
            }

            chargeRef.current.active = false;
            store.setKickPower(0);
            sp.active = false;
            matchFlowPhaseRef.current = 'PLAYING';
            store.setEventBanner(null);
            emitHostEvent('banner', {});
            audioManager.playWhistle('short');
            emitHostEvent('whistle', { kind: 'short' });

            const dirX = Math.sin(taker.rotY);
            const dirZ = Math.cos(taker.rotY);
            const wasThrowIn = sp.type === 'lateral';
            taker.animState.current.isThrowIn = false;
            taker.kickTimer = wasThrowIn ? 0 : 0.48;
            taker.isShortPass = relType === 'pass';
            audioManager.playKick(wasThrowIn ? 0.35 : pwr);
            emitHostEvent('kick', { power: wasThrowIn ? 0.35 : pwr });
            lastTouchTeam.current = sp.team;
            lastTouchName.current = taker.data.name;
            lastTouchIdxRef.current = sp.takerGlobalIdx;
            lastTouchWasFootPassRef.current = false;

            // Offside does not apply from a throw-in, corner or goal kick.
            // A free kick counts as a pass: start the offside watch.
            if (sp.type === 'falta' && !isTraining) {
              beginOffsideSnapshot(sp.team, sp.takerGlobalIdx);
            } else {
              lastPassInfoRef.current.active = false;
            }

            if (wasThrowIn) {
              ballPos.current.set(taker.pos.x + dirX * 0.45, 1.85, taker.pos.z + dirZ * 0.45);
              const spd = 10 + pwr * 12;
              ballVel.current.set(dirX * spd, 3.8 + pwr * 2.4, dirZ * spd);
            } else if (sp.type === 'penalti') {
              const spd = 22 + pwr * 16;
              ballVel.current.set(dirX * spd, 1.6 + pwr * 2.2, dirZ * spd);
              store.addShot(sp.team);
            } else if (relType === 'cross' || relType === 'lob_pass') {
              const spd = 14 + pwr * 15;
              ballVel.current.set(dirX * spd, 7.8 + pwr * 6.2, dirZ * spd);
            } else if (relType === 'shoot') {
              const spd = 18 + pwr * 20;
              ballVel.current.set(dirX * spd, 2.2 + pwr * 3.0, dirZ * spd);
            } else {
              const spd = 11 + pwr * 18;
              ballVel.current.set(dirX * spd, 0.6 + pwr * 1.4, dirZ * spd);
            }
            kickGraceTimerRef.current = 0.28;
            return;
          }
        }
      }

      playersRef.current.forEach((p, i) => {
        p.animState.current.gkIsDiving = false;
        p.animState.current.gkIsGettingUp = false;
        p.animState.current.isMoving = false;
        const g = playerGroupRefs.current[i];
        if (g) {
          g.position.set(p.pos.x, 0, p.pos.z);
          g.rotation.set(0, p.rotY, 0);
        }
      });

      if (sp.timer <= 0) {
        sp.active = false;
        matchFlowPhaseRef.current = 'PLAYING';
        chargeRef.current.active = false;
        store.setKickPower(0);
        store.setEventBanner(null);
        emitHostEvent('banner', {});
        audioManager.playWhistle('short');
        emitHostEvent('whistle', { kind: 'short' });

        if (taker) {
          taker.animState.current.isThrowIn = false;
          const inZDir: 1 | -1 = sp.team === 'home'
            ? homeAttackDirRef.current
            : homeAttackDirRef.current === 1
              ? -1
              : 1;
          taker.kickTimer = 0.48;
          taker.isShortPass = false;
          lastTouchTeam.current = sp.team;
          lastTouchName.current = taker.data.name;
          lastTouchIdxRef.current = sp.takerGlobalIdx;
          if (sp.type === 'penalti') {
            const aim = (nextDeterministicRandom(aiRandomRef.current) - 0.5) * 4.5;
            ballVel.current.set(aim, 2.4, inZDir * 26);
            store.addShot(sp.team);
          } else {
            chooseAutomaticRestartTarget(
              playersRef.current,
              sp.team,
              sp.type,
              sp.spot.x,
              sp.spot.z,
              inZDir,
              taker.index,
              restartTargetRef.current
            );
            updateAutomaticRestartVelocity(
              sp.type,
              sp.spot.x,
              sp.spot.z,
              restartTargetRef.current.x,
              restartTargetRef.current.z,
              inZDir,
              restartVelocityRef.current
            );
            if (sp.type === 'lateral') {
              const inXDir = sp.spot.x > 0 ? -1 : 1;
              ballPos.current.set(taker.pos.x + inXDir * 0.45, 1.85, taker.pos.z);
            }
            ballVel.current.set(
              restartVelocityRef.current.x,
              restartVelocityRef.current.y,
              restartVelocityRef.current.z
            );
          }
          audioManager.playKick(0.65);
          emitHostEvent('kick', { power: 0.65 });
          kickGraceTimerRef.current = 0.25;

          // Offside does not apply from a throw-in, corner or goal kick.
          // A free kick counts as a pass: start the offside watch.
          if (sp.type === 'falta' && !isTraining) {
            beginOffsideSnapshot(sp.team, sp.takerGlobalIdx);
          } else {
            lastPassInfoRef.current.active = false;
          }
        }
      }
      return;
    }

    // Match Clock & Penalty Shootout
    if (!isTraining) {
      const totalRealSeconds = options.matchDurationMinutes * 60;

      if (matchPhaseRef.current === 'penalties') {
        const pen = penaltySimRef.current;
        pen.timer -= dt;

        const defendingTeam = pen.turn === 'home' ? 'away' : 'home';
        const gk = playersRef.current.find((p) => p.team === defendingTeam && p.isGK);
        const outfieldKickers = playersRef.current.filter(
          (p) => p.team === pen.turn && !p.isGK && !p.sentOff
        );
        const kicker =
          outfieldKickers[penaltyKickNumRef.current % Math.max(1, outfieldKickers.length)];
        const goalZ = pen.defendingEnd * HALF_L;
        const spotZ = getPenaltySpotZ(pen.defendingEnd);
        const kickDirZ = pen.defendingEnd;

        // Place non-participating players cleanly near halfway line
        playersRef.current.forEach((p) => {
          if (p === gk || p === kicker || p.sentOff) return;
          p.pos.set(((p.index - 5.5) * 2.2), 0, -kickDirZ * 2.5);
          p.rotY = kickDirZ === 1 ? 0 : Math.PI;
          p.isMoving = false;
          p.animState.current.isMoving = false;
        });

        if (pen.stage === 'intro') {
          ballPos.current.set(0, BALL_RADIUS, spotZ);
          ballVel.current.set(0, 0, 0);
          if (gk) {
            gk.pos.set(0, 0, goalZ - kickDirZ * 0.6);
            gk.rotY = kickDirZ === 1 ? Math.PI : 0;
            gk.gkDiveTimer = 0;
          }
          if (kicker) {
            kicker.pos.set(0, 0, spotZ - kickDirZ * 3.8);
            kicker.rotY = kickDirZ === 1 ? 0 : Math.PI;
          }
          if (pen.timer <= 0) {
            pen.stage = 'ready';
            pen.timer = 2.0;
            const penState = {
              home: [...pen.home],
              away: [...pen.away],
              homeScore: pen.homeScore,
              awayScore: pen.awayScore,
              turn: pen.turn,
              winner: pen.winner,
              introActive: false,
            };
            store.setPenalties(penState);
            emitHostEvent('penalties', { penalties: penState });
          }
        } else if (pen.stage === 'ready') {
          ballPos.current.set(0, BALL_RADIUS, spotZ);
          ballVel.current.set(0, 0, 0);
          if (gk) {
            gk.pos.set(0, 0, goalZ - kickDirZ * 0.6);
            gk.rotY = kickDirZ === 1 ? Math.PI : 0;
            gk.gkDiveTimer = 0;
          }
          if (kicker) {
            kicker.pos.set(0, 0, spotZ - kickDirZ * 2.8);
            kicker.rotY = kickDirZ === 1 ? 0 : Math.PI;
          }

          const keys = keysRef.current;
          const aimInput =
            (keys['ArrowLeft'] || keys['KeyA'] ? -1 : 0) +
            (keys['ArrowRight'] || keys['KeyD'] ? 1 : 0) +
            (Math.abs(virtualInput.moveX) > 0.2 ? Math.sign(virtualInput.moveX) : 0);

          const homeAction =
            keys['ShiftLeft'] ||
            keys['KeyK'] ||
            keys['Space'] ||
            virtualInput.shootJustReleased ||
            virtualInput.passJustReleased;

          if (pen.turn === 'home') {
            if (homeAction || pen.timer <= 0) {
              virtualInput.shootJustReleased = false;
              virtualInput.passJustReleased = false;
              pen.aimX = THREE.MathUtils.clamp(aimInput, -1, 1) * (GOAL_HALF_W - 0.55);
              pen.gkDir = nextDeterministicRandom(aiRandomRef.current) < 0.35 ? 0 : nextDeterministicRandom(aiRandomRef.current) < 0.5 ? -1 : 1;
              pen.pendingSpeed = 25 + nextDeterministicRandom(aiRandomRef.current) * 6;
              pen.pendingTargetY = 1.25 + nextDeterministicRandom(aiRandomRef.current) * 0.8;
              pen.stage = 'approach';
              pen.timer = 0.36;
              pen.scoredThisKick = false;
            }
          } else if (pen.timer <= 0) {
            const aimChoices = [-2.6, -1.45, 0, 1.45, 2.6];
            pen.aimX = aimChoices[Math.floor(nextDeterministicRandom(aiRandomRef.current) * aimChoices.length)];
            // Home player chooses GK dive direction using Left/Right/Stick
            pen.gkDir = aimInput !== 0 ? Math.sign(aimInput) : 0;
            pen.pendingSpeed = 25 + nextDeterministicRandom(aiRandomRef.current) * 6;
            pen.pendingTargetY = 1.15 + nextDeterministicRandom(aiRandomRef.current) * 0.9;
            pen.stage = 'approach';
            pen.timer = 0.36;
            pen.scoredThisKick = false;
          }
        } else if (pen.stage === 'approach') {
          ballPos.current.set(0, BALL_RADIUS, spotZ);
          ballVel.current.set(0, 0, 0);
          if (kicker) {
            const tRun = 1 - Math.max(0, pen.timer) / 0.36;
            kicker.pos.z = THREE.MathUtils.lerp(spotZ - kickDirZ * 2.8, spotZ - kickDirZ * 0.65, tRun);
            kicker.pos.x = THREE.MathUtils.lerp(0, -Math.sign(pen.aimX || 1) * 0.25, tRun);
            kicker.rotY = Math.atan2(pen.aimX * 0.14, kickDirZ);
            kicker.isMoving = true;
            kicker.speedRatio = 0.95;
            kicker.animState.current.isMoving = true;
            kicker.animState.current.speedRatio = 0.95;
          }
          if (pen.timer <= 0) {
            const speed = pen.pendingSpeed ?? 27;
            const targetY = pen.pendingTargetY ?? 1.5;
            const dz = goalZ - spotZ;
            const len = Math.hypot(pen.aimX, dz);
            ballVel.current.set(
              (pen.aimX / len) * speed,
              solveShotVerticalVelocity(BALL_RADIUS, targetY, len, speed),
              (dz / len) * speed
            );
            audioManager.playKick(pen.turn === 'home' ? 0.88 : 0.85);
            emitHostEvent('kick', { power: pen.turn === 'home' ? 0.88 : 0.85 });
            if (gk && pen.gkDir !== 0) {
              gk.gkDiveTimer = 0.72;
              gk.gkRecoverTimer = 0;
              gk.gkDiveDir = pen.gkDir;
            }
            if (kicker) {
              kicker.isMoving = false;
              kicker.animState.current.isMoving = false;
              kicker.kickTimer = 0.42;
              kicker.kickFoot = 'right';
              kicker.isShortPass = false;
              kicker.animState.current.isKicking = true;
              kicker.animState.current.kickFoot = 'right';
              kicker.animState.current.isShortPass = false;
              kicker.animState.current.kickProgress = 0;
            }
            pen.stage = 'flight';
            pen.timer = 1.05;
          }
        } else if (pen.stage === 'flight') {
          _ballVec3.x = ballPos.current.x;
          _ballVec3.y = ballPos.current.y;
          _ballVec3.z = ballPos.current.z;
          _ballVel3.x = ballVel.current.x;
          _ballVel3.y = ballVel.current.y;
          _ballVel3.z = ballVel.current.z;
          const penPhys = stepBallPhysics(_ballVec3, _ballVel3, 0, dt, options.turfType);
          ballPos.current.set(_ballVec3.x, _ballVec3.y, _ballVec3.z);
          ballVel.current.set(_ballVel3.x, _ballVel3.y, _ballVel3.z);
          if (penPhys.hitPost || penPhys.hitCrossbar) {
            const intensity = Math.min(1, penPhys.impactSpeed / 18);
            audioManager.playPostHit(intensity);
            emitHostEvent('post', { intensity });
          } else if (penPhys.hitGround && penPhys.impactSpeed > 1.8) {
            audioManager.playBounce(Math.min(1, penPhys.impactSpeed / 12));
          }
          if (gk && gk.gkRecoverTimer > 0) {
            gk.gkRecoverTimer = Math.max(0, gk.gkRecoverTimer - dt);
          }
          if (gk && gk.gkDiveTimer > 0) {
            gk.gkDiveTimer = Math.max(0, gk.gkDiveTimer - dt);
            if (gk.gkDiveTimer === 0) {
              gk.gkRecoverTimer = GK_RECOVERY_DURATION;
              gk.vel.x = 0;
              gk.vel.z = 0;
            }
            gk.pos.x = THREE.MathUtils.clamp(
              gk.pos.x + gk.gkDiveDir * 5.6 * dt,
              -GOAL_HALF_W + 0.4,
              GOAL_HALF_W - 0.4
            );
          }

          const crossedLine =
            kickDirZ === 1 ? ballPos.current.z >= goalZ - 0.35 : ballPos.current.z <= goalZ + 0.35;

          if (crossedLine && !pen.scoredThisKick) {
            const penaltyGkReach = gk
              ? gkReachByHeight(gk.data.ovr, ballPos.current.y, gk.gkDiveTimer > 0)
              : 0;
            const gkSaved =
              gk && penaltyGkReach > 0 && Math.abs(ballPos.current.x - gk.pos.x) < penaltyGkReach;
            const underBar = ballPos.current.y < GOAL_HEIGHT - 0.05;
            const inGoal = Math.abs(ballPos.current.x) < GOAL_HALF_W - 0.18 && underBar && !gkSaved;
            pen.scoredThisKick = true;

            if (inGoal) {
              if (pen.turn === 'home') {
                pen.home.push('goal');
                pen.homeScore++;
              } else {
                pen.away.push('goal');
                pen.awayScore++;
              }
              ballVel.current.x *= 0.72;
              ballVel.current.z *= 0.75;
              audioManager.playGoalRoar(pen.turn === 'home');
              triggerGoalNetRipple(goalZ >= 0 ? 1 : -1);
              emitHostEvent('goal', {
                team: pen.turn,
                scorerName: kicker?.data.name ?? 'Cobrador',
                teamName: pen.turn === 'home' ? homeTeam.name : awayTeam.name,
              });
              store.setEventBanner({
                label: 'GOL DE PÊNALTI!',
                teamShort: pen.turn === 'home' ? homeTeam.shortName : awayTeam.shortName,
                color: '#4bb878',
              });
            } else {
              if (pen.turn === 'home') pen.home.push('miss');
              else pen.away.push('miss');
              if (gkSaved) {
                ballVel.current.z = -kickDirZ * Math.max(4.5, Math.abs(ballVel.current.z) * 0.38);
                ballVel.current.x = (gk ? gk.gkDiveDir * 5.2 : 0) + (Math.random() - 0.5) * 2.5;
                ballVel.current.y = Math.max(2.2, Math.abs(ballVel.current.y) * 0.45);
                audioManager.playSave();
                emitHostEvent('save');
              } else {
                audioManager.playWhistle('short');
                emitHostEvent('whistle', { kind: 'short' });
              }
              store.setEventBanner({
                label: gkSaved ? 'DEFENDEU O GOLEIRO!' : 'PRA FORA!',
                teamShort: pen.turn === 'home' ? homeTeam.shortName : awayTeam.shortName,
                color: '#bb3845',
              });
            }

            const hLen = pen.home.length;
            const aLen = pen.away.length;
            if (hLen <= 5 && aLen <= 5) {
              const hRem = 5 - hLen;
              const aRem = 5 - aLen;
              if (pen.homeScore > pen.awayScore + aRem) pen.winner = 'home';
              else if (pen.awayScore > pen.homeScore + hRem) pen.winner = 'away';
            } else if (hLen === aLen && pen.homeScore !== pen.awayScore) {
              pen.winner = pen.homeScore > pen.awayScore ? 'home' : 'away';
            }

            const updatedPen = {
              home: [...pen.home],
              away: [...pen.away],
              homeScore: pen.homeScore,
              awayScore: pen.awayScore,
              turn: pen.turn,
              winner: pen.winner,
            };
            store.setPenalties(updatedPen);
            emitHostEvent('penalties', { penalties: updatedPen });
            pen.stage = 'result';
            pen.timer = 1.4;
          } else if (pen.timer <= 0) {
            pen.stage = 'result';
            pen.timer = 1.1;
          }
        } else if (pen.stage === 'result') {
          _ballVec3.x = ballPos.current.x;
          _ballVec3.y = ballPos.current.y;
          _ballVec3.z = ballPos.current.z;
          _ballVel3.x = ballVel.current.x;
          _ballVel3.y = ballVel.current.y;
          _ballVel3.z = ballVel.current.z;
          stepBallPhysics(_ballVec3, _ballVel3, 0, dt, options.turfType);
          const inGoalNet =
            Math.abs(_ballVec3.z) > HALF_L &&
            Math.abs(_ballVec3.x) < GOAL_HALF_W &&
            _ballVec3.y < GOAL_HEIGHT;
          if (inGoalNet) {
            const netSlow = Math.pow(0.08, dt);
            _ballVel3.x *= netSlow;
            _ballVel3.z *= netSlow;
            if ((_ballVec3.z > 0 && _ballVel3.z < 0) || (_ballVec3.z < 0 && _ballVel3.z > 0)) {
              // Keep ball rolling gently inside the net instead of rebounding back out of the goal
              _ballVel3.z *= 0.15;
            }
          }
          ballPos.current.set(_ballVec3.x, _ballVec3.y, _ballVec3.z);
          ballVel.current.set(_ballVel3.x, _ballVel3.y, _ballVel3.z);
          if (pen.timer <= 0) {
            if (pen.winner) {
              audioManager.playWhistle('long');
              emitHostEvent('end');
              setScreen('POST_MATCH');
              return;
            }
            if (pen.turn === 'away') penaltyKickNumRef.current++;
            pen.turn = pen.turn === 'home' ? 'away' : 'home';
            pen.stage = 'ready';
            pen.timer = 2.0;
            store.clearGoalBanner();
            emitHostEvent('clear_goal');
            const banner = {
              label:
                pen.turn === 'home'
                  ? `PÊNALTI • MIRE (←/→) E CHUTE!`
                  : `DEFENDA (←/→) • ${awayTeam.shortName}`,
              teamShort: pen.turn === 'home' ? homeTeam.shortName : awayTeam.shortName,
              color: pen.turn === 'home' ? '#e8b84b' : '#258a55',
            };
            store.setEventBanner(banner);
            emitHostEvent('banner', banner);
          }
        }

        if (ballRef.current) {
          ballRef.current.position.copy(ballPos.current);
          ballRef.current.rotation.x += (ballVel.current.z * dt) / BALL_RADIUS;
          ballRef.current.rotation.z -= (ballVel.current.x * dt) / BALL_RADIUS;
        }
        playersRef.current.forEach((p, i) => {
          if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
          p.animState.current.isKicking = p.kickTimer > 0;
          p.animState.current.kickProgress = Math.max(0, Math.min(1, 1 - p.kickTimer / 0.42));
          const g = playerGroupRefs.current[i];
          if (g) {
            const recoverBlend = getGkRecoveryBlend(p.gkRecoverTimer);
            const fallBlend = p.gkDiveTimer > 0 ? 1 : 1 - recoverBlend;
            const diveArc =
              p.isGK && p.gkDiveTimer > 0 ? Math.sin((p.gkDiveTimer / 0.72) * Math.PI) * 0.28 : 0;
            const recoveryDrop = p.isGK && p.gkRecoverTimer > 0 ? -(1 - recoverBlend) * 0.16 : 0;
            g.position.set(p.pos.x, diveArc + recoveryDrop, p.pos.z);
            g.rotation.set(0, p.rotY, p.isGK ? -p.gkDiveDir * 0.65 * fallBlend : 0);
          }
        });
        return;
      }

      if (
        matchFlowPhaseRef.current === 'GOAL_CELEBRATION' ||
        setPieceRef.current.active ||
        gkHoldRef.current !== null
      ) {
        stoppageTrackerRef.current.deadSeconds += dt;
      }

      const computeRefereeStoppageMinutes = () => {
        const tr = stoppageTrackerRef.current;
        const subsCount = store.homeSubsUsed + store.awaySubsUsed;
        const score =
          tr.goals * 0.85 +
          tr.fouls * 0.35 +
          tr.cards * 0.6 +
          subsCount * 0.5 +
          tr.setPieces * 0.18 +
          tr.deadSeconds * 0.06;
        if (score < 1.1) return 0;
        return Math.min(6, Math.round(score));
      };

      if (firstHalfStoppageTimerRef.current !== null) {
        firstHalfStoppageTimerRef.current -= dt;
        store.setElapsedSeconds(45 * 60, 1, stoppageMinutesRef.current);
        if (firstHalfStoppageTimerRef.current <= 0) {
          firstHalfStoppageTimerRef.current = null;
          halfTwoStartedRef.current = true;
          stoppageMinutesRef.current = 0;
          stoppageAnnouncedRef.current = false;
          stoppageTrackerRef.current = { goals: 0, fouls: 0, cards: 0, setPieces: 0, deadSeconds: 0 };
          store.setElapsedSeconds(45 * 60, 2, 0);
          homeAttackDirRef.current = -1; // Swap sides!
          audioManager.playWhistle('long');
          emitHostEvent('whistle', { kind: 'long' });
          resetPositionsForKickoff('away'); // Away kicks off 2nd half!
          kickoffPauseTimerRef.current = 1.7;
          store.setHalfTime(true);
          const banner = { label: '2º TEMPO • LADOS INVERTIDOS', teamShort: awayTeam.shortName, color: '#e8b84b' };
          store.setEventBanner(banner);
          emitHostEvent('banner', banner);
          return;
        }
      } else {
        matchClockRef.current += dt;

        if (matchPhaseRef.current === 'regular') {
          const targetVirtualTotal = options.matchHalves === 1 ? 45 * 60 : 90 * 60;
          const virtualSeconds = (matchClockRef.current / totalRealSeconds) * targetVirtualTotal;
          const half: 1 | 2 = options.matchHalves === 2 && virtualSeconds >= 45 * 60 ? 2 : 1;

          if (half === 2 && !halfTwoStartedRef.current) {
            const addedMins = computeRefereeStoppageMinutes();
            stoppageMinutesRef.current = addedMins;
            if (addedMins > 0) {
              firstHalfStoppageTimerRef.current = addedMins * 2.0;
              const banner = {
                label: `+${addedMins}' ACRÉSCIMOS (1ºT)`,
                teamShort: 'INTERVALO PRÓXIMO',
                color: '#e8b84b',
              };
              store.setEventBanner(banner);
              emitHostEvent('banner', banner);
              store.setElapsedSeconds(45 * 60, 1, addedMins);
            } else {
              halfTwoStartedRef.current = true;
              stoppageTrackerRef.current = { goals: 0, fouls: 0, cards: 0, setPieces: 0, deadSeconds: 0 };
              store.setElapsedSeconds(45 * 60, 2, 0);
              homeAttackDirRef.current = -1; // Swap sides!
              audioManager.playWhistle('long');
              emitHostEvent('whistle', { kind: 'long' });
              resetPositionsForKickoff('away'); // Away kicks off 2nd half!
              kickoffPauseTimerRef.current = 1.7;
              store.setHalfTime(true);
              const banner = { label: '2º TEMPO • LADOS INVERTIDOS', teamShort: awayTeam.shortName, color: '#e8b84b' };
              store.setEventBanner(banner);
              emitHostEvent('banner', banner);
              return;
            }
          } else {
            // Stoppage time analysis near end of regulation
            if (matchClockRef.current >= totalRealSeconds && !stoppageAnnouncedRef.current) {
              stoppageAnnouncedRef.current = true;
              const addedMins = computeRefereeStoppageMinutes();
              stoppageMinutesRef.current = addedMins;
              const banner =
                addedMins > 0
                  ? { label: `+${addedMins}' ACRÉSCIMOS`, teamShort: 'FIM PRÓXIMO', color: '#e8b84b' }
                  : { label: 'SEM ACRÉSCIMOS', teamShort: 'FIM DE JOGO', color: '#4bb878' };
              store.setEventBanner(banner);
              emitHostEvent('banner', banner);
            }
            const stoppageRealSec = stoppageMinutesRef.current * 2.0;

            store.setElapsedSeconds(Math.min(targetVirtualTotal, virtualSeconds), half, stoppageMinutesRef.current);

            if (matchClockRef.current >= totalRealSeconds + stoppageRealSec) {
              const isTied = store.homeScore === store.awayScore;
              if (isTied && options.extraTimeEnabled) {
                matchPhaseRef.current = 'extra';
                matchClockRef.current = 0;
                extraHalfTwoStartedRef.current = false;
                stoppageMinutesRef.current = 0;
                stoppageAnnouncedRef.current = false;
                homeAttackDirRef.current = 1;
                audioManager.playWhistle('long');
                emitHostEvent('whistle', { kind: 'long' });
                resetPositionsForKickoff('home');
                kickoffPauseTimerRef.current = 1.7;
                const banner = { label: 'PRORROGAÇÃO', teamShort: 'PREPARE-SE', color: '#e8b84b' };
                store.setEventBanner(banner);
                emitHostEvent('banner', banner);
                return;
              }
              if (isTied && options.penaltiesEnabled) {
                startPenaltyShootout(virtualSeconds);
                return;
              }
              audioManager.playWhistle('long');
              emitHostEvent('end');
              setScreen('POST_MATCH');
              return;
            }
          }
        } else if (matchPhaseRef.current === 'extra') {
        const extraDuration = Math.max(25, totalRealSeconds * 0.35);
        const virtualSeconds = 90 * 60 + (matchClockRef.current / extraDuration) * (30 * 60);
        const half: 3 | 4 = virtualSeconds >= 105 * 60 ? 4 : 3;

        if (half === 4 && !extraHalfTwoStartedRef.current) {
          extraHalfTwoStartedRef.current = true;
          homeAttackDirRef.current = -1;
          audioManager.playWhistle('long');
          emitHostEvent('whistle', { kind: 'long' });
          resetPositionsForKickoff('away');
          kickoffPauseTimerRef.current = 1.5;
          const banner = { label: '2º TEMPO PRORROGAÇÃO', teamShort: awayTeam.shortName, color: '#e8b84b' };
          store.setEventBanner(banner);
          emitHostEvent('banner', banner);
          return;
        }

        store.setElapsedSeconds(Math.min(120 * 60, virtualSeconds), half, 0);

        if (matchClockRef.current >= extraDuration) {
          const isTied = store.homeScore === store.awayScore;
          if (isTied && options.penaltiesEnabled) {
            startPenaltyShootout(virtualSeconds);
            return;
          }
          audioManager.playWhistle('long');
          emitHostEvent('end');
          setScreen('POST_MATCH');
          return;
        }
      }
      }
    }

    // Smooth kick power charge
    if (chargeRef.current.active) {
      chargeRef.current.power = Math.min(1, chargeRef.current.power + dt * 1.38);
      store.setKickPower(chargeRef.current.power);
    }
    if (p2ChargeRef.current.active) {
      p2ChargeRef.current.power = Math.min(1, p2ChargeRef.current.power + dt * 1.38);
    }

    // Pending one-timer
    if (pendingKickRef.current) {
      pendingKickRef.current.timer -= dt;
      const ctrl = playersRef.current[controlledIdxRef.current];
      const hDist = ctrl
        ? Math.hypot(ctrl.pos.x - ballPos.current.x, ctrl.pos.z - ballPos.current.z)
        : Infinity;
      if (ctrl && hDist <= 2.8) {
        executeKick(ctrl, pendingKickRef.current.type, pendingKickRef.current.power);
        pendingKickRef.current = null;
      } else if (pendingKickRef.current.timer <= 0) {
        pendingKickRef.current = null;
      }
    }

    if (aiKickCooldownRef.current > 0) aiKickCooldownRef.current -= dt;
    if (kickGraceTimerRef.current > 0) kickGraceTimerRef.current -= dt;
    if (stealCooldownRef.current > 0) stealCooldownRef.current -= dt;
    if (fakeShotWindowRef.current > 0) fakeShotWindowRef.current -= dt;
    const activeCpuCarrier =
      matchMode === '1P_CPU' &&
      dribblerIdxRef.current !== null &&
      playersRef.current[dribblerIdxRef.current]?.team === 'away'
        ? dribblerIdxRef.current
        : -1;
    if (activeCpuCarrier !== cpuReactionRef.current.playerIndex) {
      cpuReactionRef.current.playerIndex = activeCpuCarrier;
      cpuReactionRef.current.timer = activeCpuCarrier >= 0
        ? 0.25 + ((activeCpuCarrier * 37) % 26) / 100
        : 0;
    } else if (activeCpuCarrier >= 0 && cpuReactionRef.current.timer > 0) {
      cpuReactionRef.current.timer = Math.max(0, cpuReactionRef.current.timer - dt);
    }
    if (lastPassInfoRef.current.active) {
      lastPassInfoRef.current.timer -= dt;
      if (lastPassInfoRef.current.timer <= 0) lastPassInfoRef.current.active = false;
    }
    if (!isTraining || trainingStatsRef.current.status === 'playing') {
      const absZ = Math.abs(ballPos.current.z);
      const dangerLevel =
        absZ > HALF_L - 20
          ? Math.min(1, (absZ - (HALF_L - 20)) / 18)
          : absZ > HALF_L - 35
            ? 0.25
            : 0;
      const curReaction = store.crowdReaction;
      const nowMs = performance.now();
      const timedActive =
        (curReaction.state === 'GOAL_CELEBRATION' || curReaction.state === 'NEAR_MISS') &&
        nowMs < curReaction.until;
      if (!timedActive) {
        const isDangerCornerOrFreekick =
          (setPieceRef.current.active &&
            (setPieceRef.current.type === 'escanteio' || setPieceRef.current.type === 'falta')) ||
          (isTraining &&
            (activeDrill === 'free_kick' || activeDrill === 'corner' || activeDrill === 'penalty'));
        if (goalResetTimerRef.current > 0 || (isTraining && trainingResetTimerRef.current > 0 && store.eventBanner?.label.startsWith('GOOOL'))) {
          crowdAudio.update('GOAL_CELEBRATION', 1);
        } else if (dangerLevel > 0.1 || isDangerCornerOrFreekick) {
          const d = isDangerCornerOrFreekick ? Math.max(0.65, dangerLevel) : dangerLevel;
          if (curReaction.state !== 'EXCITED' || Math.abs(curReaction.dangerLevel - d) > 0.12) {
            store.setCrowdReaction('EXCITED', null, 0, d);
          }
          crowdAudio.update('EXCITED', d);
        } else {
          const scoreDiff = Math.abs(store.homeScore - store.awayScore);
          const wantWave = !isTraining && scoreDiff >= 2 && Math.floor(store.elapsedSeconds / 18) % 2 === 1;
          const nextState = wantWave ? 'WAVE' : 'IDLE';
          if (curReaction.state !== nextState) {
            store.setCrowdReaction(nextState, null, 0, 0);
          }
          crowdAudio.update(nextState, 0);
        }
      }
    }
    if (advantageRef.current.active) {
      advantageRef.current.timer -= dt;
      const curAdvOwner =
        dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
      if (curAdvOwner && curAdvOwner.team !== advantageRef.current.victimTeam) {
        const adv = advantageRef.current;
        adv.active = false;
        audioManager.playWhistle('foul');
        triggerSetPiece('falta', adv.victimTeam, adv.foulX, adv.foulZ, adv.victimIdx);
      } else if (advantageRef.current.timer <= 0) {
        advantageRef.current.active = false;
      }
    }

    // Read keyboard + touch + Gamepad input
    const keys = keysRef.current;
    const is2P = matchMode === '1P_2P' && !isTraining;
    const p1Scheme = options.p1Scheme;

    let rawUpDown = 0;
    let rawLeftRight = 0;
    let sprint = Boolean(keys['KeyE']);

    if (!is2P || p1Scheme === 'wasd') {
      if (keys['KeyW']) rawUpDown += 1;
      if (keys['KeyS']) rawUpDown -= 1;
      if (keys['KeyD']) rawLeftRight += 1;
      if (keys['KeyA']) rawLeftRight -= 1;
    }
    if (!is2P || p1Scheme === 'arrows') {
      if (keys['ArrowUp']) rawUpDown += 1;
      if (keys['ArrowDown']) rawUpDown -= 1;
      if (keys['ArrowRight']) rawLeftRight += 1;
      if (keys['ArrowLeft']) rawLeftRight -= 1;
    }
    if (Math.abs(virtualInput.moveX) > 0.05 || Math.abs(virtualInput.moveY) > 0.05) {
      rawLeftRight += virtualInput.moveX;
      rawUpDown += virtualInput.moveY;
    }
    if (virtualInput.sprint) sprint = true;

    // Mobile Virtual Buttons
    if (virtualInput.switchJustPressed) {
      virtualInput.switchJustPressed = false;
      switchPlayer();
    }
    if (virtualInput.dribbleJustPressed) {
      virtualInput.dribbleJustPressed = false;
      const ctrl = playersRef.current[controlledIdxRef.current];
      if (ctrl) performDribbleFeint(ctrl);
    }
    if (virtualInput.oneTwoJustPressed) {
      virtualInput.oneTwoJustPressed = false;
      const ctrl = playersRef.current[controlledIdxRef.current];
      if (ctrl) executeKick(ctrl, 'one_two', 0.55);
    }

    if (virtualInput.passHeld || virtualInput.passJustReleased) {
      const ctrl = playersRef.current[controlledIdxRef.current];
      if (
        ctrl &&
        ((chargeRef.current.active && chargeRef.current.type === 'shoot') ||
          fakeShotWindowRef.current > 0) &&
        performCutDribble(ctrl)
      ) {
        virtualInput.shootHeld = false;
        virtualInput.shootJustReleased = false;
        virtualInput.passHeld = false;
        virtualInput.passJustReleased = false;
      }
    }

    if (
      (virtualInput.passHeld || virtualInput.lobPassHeld || virtualInput.shootHeld || virtualInput.crossHeld) &&
      !chargeRef.current.active
    ) {
      const type = virtualInput.shootHeld
        ? 'shoot'
        : virtualInput.crossHeld
          ? 'cross'
          : virtualInput.lobPassHeld
            ? 'lob_pass'
            : 'pass';
      const ctrl = playersRef.current[controlledIdxRef.current];
      const curDribbler =
        dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
      const nearBall =
        dribblerIdxRef.current === controlledIdxRef.current ||
        (ctrl &&
          Math.hypot(ctrl.pos.x - ballPos.current.x, ctrl.pos.z - ballPos.current.z) < 2.6 &&
          (!curDribbler || curDribbler.team === 'home'));

      if (type === 'pass' && !nearBall && ctrl && stealCooldownRef.current <= 0) {
        performTackleOrSlide(ctrl);
        virtualInput.passHeld = false;
        virtualInput.passJustReleased = false;
      } else if (
        type === 'shoot' &&
        !nearBall &&
        ctrl &&
        ctrl.slideTimer <= 0 &&
        !gkHoldRef.current &&
        Math.hypot(ctrl.pos.x - ballPos.current.x, ctrl.pos.z - ballPos.current.z) < 4.5
      ) {
        ctrl.slideTimer = SLIDE_DURATION;
      } else if (type !== 'shoot' || nearBall) {
        chargeRef.current = { active: true, type, power: 0.18 };
        if (type === 'shoot') {
          fakeShotWindowRef.current = 0.3;
        }
      }
    }

    if (
      virtualInput.passJustReleased ||
      virtualInput.lobPassJustReleased ||
      virtualInput.shootJustReleased ||
      virtualInput.crossJustReleased
    ) {
      const relType = virtualInput.shootJustReleased
        ? 'shoot'
        : virtualInput.crossJustReleased
          ? 'cross'
          : virtualInput.lobPassJustReleased
            ? 'lob_pass'
            : 'pass';
      virtualInput.passJustReleased = false;
      virtualInput.lobPassJustReleased = false;
      virtualInput.shootJustReleased = false;
      virtualInput.crossJustReleased = false;
      const p = playersRef.current[controlledIdxRef.current];
      const curDribbler =
        dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
      if (relType === 'pass' && p && curDribbler && curDribbler.team !== 'home' && stealCooldownRef.current <= 0) {
        performTackleOrSlide(p);
      } else {
        const kickPower =
          chargeRef.current.active && chargeRef.current.type === relType
            ? chargeRef.current.power
            : 0.45;
        if (p) {
          if (relType === 'shoot') {
            fakeShotWindowRef.current = 0.34;
          }
          const fired = executeKick(p, relType, kickPower);
          if (!fired && Math.hypot(p.pos.x - ballPos.current.x, p.pos.z - ballPos.current.z) < 12) {
            pendingKickRef.current = { type: relType, power: kickPower, timer: 1.4 };
          }
        }
      }
      chargeRef.current.active = false;
      store.setKickPower(0);
    }

    // P2 Input (P2P Host consumes guest input + reliable kick queue, OR local keyboard/gamepad[1])
    let p2UpDown = 0;
    let p2LeftRight = 0;
    let p2Sprint = Boolean(keys['ShiftRight']);

    if (isP2PConnected && p2pState.role === 'host') {
      const gi = p2pManager.latestGuestInput;
      p2UpDown = gi.u;
      p2LeftRight = gi.l;
      p2Sprint = gi.s;
      while (p2pManager.guestKickQueue.length > 0) {
        const gk = p2pManager.guestKickQueue.shift()!;
        const p2 = playersRef.current[11 + controlledAwayIdxRef.current];
        if (gk.type === 'switch') {
          switchPlayerForTeam('away');
        } else if (gk.type === 'dribble') {
          if (p2) performDribbleFeint(p2);
        } else if (gk.type === 'slide') {
          if (p2) performTackleOrSlide(p2);
        } else if (p2) {
          executeKick(p2, gk.type, gk.power);
        }
      }
    } else if (is2P) {
      if (p1Scheme === 'wasd') {
        if (keys['ArrowUp']) p2UpDown += 1;
        if (keys['ArrowDown']) p2UpDown -= 1;
        if (keys['ArrowRight']) p2LeftRight += 1;
        if (keys['ArrowLeft']) p2LeftRight -= 1;
      } else {
        if (keys['KeyW']) p2UpDown += 1;
        if (keys['KeyS']) p2UpDown -= 1;
        if (keys['KeyD']) p2LeftRight += 1;
        if (keys['KeyA']) p2LeftRight -= 1;
      }
    }

    // Edge-triggered Gamepad API support (P1 = [0], P2 = [1] in local 1P_2P)
    const pads = options.inputDevice !== 'keyboard' ? navigator.getGamepads?.() ?? [] : [];
    const gp = pads[0];
    if (gp && gp.connected) {
      const dz = options.gamepadDeadzone ?? 0.18;
      if (Math.abs(gp.axes[0]) > dz) rawLeftRight += gp.axes[0];
      if (Math.abs(gp.axes[1]) > dz) rawUpDown -= gp.axes[1];
      if (gp.buttons[12]?.pressed) rawUpDown += 1;
      if (gp.buttons[13]?.pressed) rawUpDown -= 1;
      if (gp.buttons[14]?.pressed) rawLeftRight -= 1;
      if (gp.buttons[15]?.pressed) rawLeftRight += 1;
      if (gp.buttons[7]?.pressed || gp.buttons[5]?.pressed) sprint = true;

      const prev = gpPrevRef.current.buttons;
      const justPressed = (i: number) => Boolean(gp.buttons[i]?.pressed) && !prev[i];
      const justReleased = (i: number) => !gp.buttons[i]?.pressed && Boolean(prev[i]);

      if (justPressed(9)) {
        setScreen('PAUSE', isTraining ? 'TRAINING' : 'MATCH');
      }
      if (justPressed(8)) {
        const next =
          camMode === 'broadcast' ? 'third_person' : camMode === 'third_person' ? 'first_person' : 'broadcast';
        useGameStore.getState().updateOptions({ cameraMode: next });
      }
      if (justPressed(4)) switchPlayer();
      if (justPressed(6)) {
        const p = playersRef.current[controlledIdxRef.current];
        if (p) performDribbleFeint(p);
      }

      const isClassic = options.gamepadPreset === 'classic_pes';
      const passIdx = 0;
      const crossIdx = isClassic ? 3 : 1;
      const shootIdx = 2;
      const lobIdx = isClassic ? 1 : 3;

      const p = playersRef.current[controlledIdxRef.current];
      const btnMap: Array<[number, 'pass' | 'cross' | 'shoot' | 'lob_pass']> = [
        [passIdx, 'pass'],
        [crossIdx, 'cross'],
        [shootIdx, 'shoot'],
        [lobIdx, 'lob_pass'],
      ];
      if (
        p &&
        justPressed(passIdx) &&
        ((chargeRef.current.active && chargeRef.current.type === 'shoot') ||
          fakeShotWindowRef.current > 0) &&
        performCutDribble(p)
      ) {
        // Corte executado via Gamepad (Quadrado -> X)
      } else {
        const curGpDribbler =
          dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
        const gpCanPass =
          dribblerIdxRef.current === controlledIdxRef.current ||
          (p &&
            p.pos.distanceTo(ballPos.current) < 2.6 &&
            (!curGpDribbler || curGpDribbler.team === 'home'));

        for (const [bIdx, kType] of btnMap) {
          if (justPressed(bIdx) && !chargeRef.current.active) {
            if (kType === 'pass' && !gpCanPass && p && stealCooldownRef.current <= 0) {
              performTackleOrSlide(p);
            } else {
              chargeRef.current = { active: true, type: kType, power: 0.18 };
              if (kType === 'shoot') {
                fakeShotWindowRef.current = 0.3;
              }
            }
          }
          if (justReleased(bIdx) && chargeRef.current.active && chargeRef.current.type === kType) {
            if (kType === 'shoot') {
              fakeShotWindowRef.current = 0.34;
            }
            if (p) executeKick(p, kType, chargeRef.current.power);
            chargeRef.current.active = false;
            store.setKickPower(0);
          }
        }
      }
      gpPrevRef.current.buttons = gp.buttons.map((b) => Boolean(b?.pressed));
    }

    // Second gamepad support for P2 in local 1P_2P
    const gp2 = is2P && !isP2PConnected ? pads[1] : null;
    if (gp2 && gp2.connected) {
      const dz = options.gamepadDeadzone ?? 0.18;
      if (Math.abs(gp2.axes[0]) > dz) p2LeftRight += gp2.axes[0];
      if (Math.abs(gp2.axes[1]) > dz) p2UpDown -= gp2.axes[1];
      if (gp2.buttons[7]?.pressed || gp2.buttons[5]?.pressed) p2Sprint = true;
      const prev2 = gpPrevRef.current.p2Buttons;
      const jp2 = (i: number) => Boolean(gp2.buttons[i]?.pressed) && !prev2[i];
      if (jp2(4)) switchPlayerForTeam('away');
      const p2 = playersRef.current[11 + controlledAwayIdxRef.current];
      if (p2) {
        if (jp2(0)) executeKick(p2, 'pass', 0.65);
        if (jp2(2)) executeKick(p2, 'shoot', 0.78);
        if (jp2(1)) executeKick(p2, 'cross', 0.7);
        if (jp2(3)) executeKick(p2, 'lob_pass', 0.7);
      }
      gpPrevRef.current.p2Buttons = gp2.buttons.map((b) => Boolean(b?.pressed));
    }

    // Map inputs relative to active camera mode (for BOTH P1 and P2!)
    let inX = 0;
    let inZ = 0;
    let p2InX = 0;
    let p2InZ = 0;
    if (camMode === 'broadcast') {
      inX = rawUpDown;
      inZ = rawLeftRight;
      p2InX = p2UpDown;
      p2InZ = p2LeftRight;
    } else {
      camera.getWorldDirection(_camDir);
      _camDir.y = 0;
      if (_camDir.lengthSq() < 0.001) _camDir.set(0, 0, 1);
      _camDir.normalize();
      _camRight.set(-_camDir.z, 0, _camDir.x);
      inX = _camDir.x * rawUpDown + _camRight.x * rawLeftRight;
      inZ = _camDir.z * rawUpDown + _camRight.z * rawLeftRight;
      p2InX = _camDir.x * p2UpDown + _camRight.x * p2LeftRight;
      p2InZ = _camDir.z * p2UpDown + _camRight.z * p2LeftRight;
    }

    const aimSide = camMode === 'broadcast' ? rawUpDown : -rawLeftRight;
    aimInputRef.current = { x: inX, z: inZ, aimSide };
    store.setSprinting(sprint);

    // Closest AI players (primary + secondary presser)
    let closestHomeAI = -1;
    let closestHomeDist = Infinity;
    let closestAwayAI = -1;
    let closestAwayDist = Infinity;
    let secondAwayAI = -1;
    let secondAwayDist = Infinity;

    const ctrlPlayer = playersRef.current[controlledIdxRef.current];
    const controlledDistToBall = ctrlPlayer ? ctrlPlayer.pos.distanceTo(ballPos.current) : Infinity;
    const dribblerOwner =
      dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
    const homeHasBall = dribblerOwner?.team === 'home';
    updateTacticalAnchors(
      playersRef.current,
      tacticalTargetsRef.current,
      ballPos.current.x,
      ballPos.current.z,
      homeAttackDirRef.current,
      dribblerOwner?.team ?? null
    );
    updateTeamAssignments(
      playersRef.current,
      ballPos.current.x,
      ballPos.current.z,
      dribblerOwner?.team ?? null,
      dribblerIdxRef.current ?? -1,
      controlledIdxRef.current,
      controlledAwayIdxRef.current,
      is2P,
      homeAttackDirRef.current,
      teamAssignmentsRef.current
    );

    if (autoSwitchCooldownRef.current > 0) {
      autoSwitchCooldownRef.current = Math.max(0, autoSwitchCooldownRef.current - dt);
    }

    const homeOwnGoalZ = -homeAttackDirRef.current * HALF_L;
    const ballNearHomeBox =
      matchFlowPhaseRef.current === 'PLAYING' &&
      Math.abs(ballPos.current.z - homeOwnGoalZ) < 18 &&
      dribblerIdxRef.current === null;

    for (let idx = 0; idx < playersRef.current.length; idx++) {
      const p = playersRef.current[idx];
      if (p.sentOff) continue;
      if (p.isGK && (isTraining || p.team !== 'home' || !ballNearHomeBox || gkHoldRef.current)) {
        continue;
      }
      if (
        isTraining &&
        !isPlayerVisibleInTraining(p, activeDrill, tChallenge?.pressureDefenders ?? 0)
      ) {
        continue;
      }
      const d = p.pos.distanceTo(ballPos.current);
      if (p.team === 'home' && p.index !== controlledIdxRef.current && d < closestHomeDist) {
        closestHomeDist = d;
        closestHomeAI = idx;
      }
      if (p.team === 'away' && (!is2P || p.index !== controlledAwayIdxRef.current)) {
        if (d < closestAwayDist) {
          secondAwayDist = closestAwayDist;
          secondAwayAI = closestAwayAI;
          closestAwayDist = d;
          closestAwayAI = idx;
        } else if (d < secondAwayDist) {
          secondAwayDist = d;
          secondAwayAI = idx;
        }
      }
    }

    if (!chargeRef.current.active && autoSwitchCooldownRef.current <= 0) {
      if (
        dribblerOwner &&
        dribblerOwner.team === 'home' &&
        !dribblerOwner.sentOff &&
        dribblerOwner.index !== controlledIdxRef.current
      ) {
        controlledIdxRef.current = dribblerOwner.index;
        setControlledIdxState(dribblerOwner.index);
        autoSwitchCooldownRef.current = 0.35;
      } else if (
        dribblerIdxRef.current !== controlledIdxRef.current &&
        closestHomeAI !== -1 &&
        controlledDistToBall > 3.0 &&
        closestHomeDist + 1.8 < controlledDistToBall
      ) {
        const nextIdx = playersRef.current[closestHomeAI].index;
        controlledIdxRef.current = nextIdx;
        setControlledIdxState(nextIdx);
        autoSwitchCooldownRef.current = 0.45;
      }
    }

    const diffMult =
      options.difficulty === 'varzea_braba' ? 1.12 : options.difficulty === 'profissional' ? 0.96 : 0.78;

    let currentBallOwnerIdx: number | null = null;
    let currentBallOwnerDist = 1.35;
    const attackDir = homeAttackDirRef.current;

    for (let idx = 0; idx < playersRef.current.length; idx++) {
      const p = playersRef.current[idx];
      const isHiddenInTraining =
        isTraining &&
        !isPlayerVisibleInTraining(p, activeDrill, tChallenge?.pressureDefenders ?? 0);
      const g = playerGroupRefs.current[idx];
      if (isHiddenInTraining || p.sentOff) {
        if (g) g.visible = false;
        continue;
      }
      if (g && !g.visible) g.visible = true;

      if (p.kickTimer > 0) p.kickTimer -= dt;
      if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
      if (p.gkRecoverTimer > 0) p.gkRecoverTimer = Math.max(0, p.gkRecoverTimer - dt);
      if (p.gkDiveTimer > 0) {
        p.gkDiveTimer = Math.max(0, p.gkDiveTimer - dt);
        if (p.gkDiveTimer === 0) {
          p.gkRecoverTimer = GK_RECOVERY_DURATION;
          p.vel.x = 0;
          p.vel.z = 0;
        }
      }
      if (p.dribbleSkillTimer > 0) p.dribbleSkillTimer -= dt;
      if (p.fallTimer > 0) p.fallTimer = Math.max(0, p.fallTimer - dt);
      if (p.gkDistributeTimer > 0) {
        p.gkDistributeTimer = Math.max(0, p.gkDistributeTimer - dt);
        if (p.gkDistributeTimer === 0) p.gkDistributeStyle = null;
      }

      // Goalkeeper reaction delay: the keeper only reacts after a short read
      // time once a shot is heading toward their goal.
      if (p.isGK) {
        const gkAttackDir: 1 | -1 = p.team === 'home' ? attackDir : attackDir === 1 ? -1 : 1;
        const gkOwnGoalZ = -gkAttackDir * HALF_L;
        const gkDistToGoal = Math.abs(ballPos.current.z - gkOwnGoalZ);
        const shotIncoming =
          (gkAttackDir === 1 ? ballVel.current.z < -9 : ballVel.current.z > 9) &&
          gkDistToGoal < 30;
        if (shotIncoming && !p.gkReactLock) {
          p.gkReactLock = true;
          p.gkReactTimer =
            gkReactionSeconds(p.data.ovr, getDefendingStat(p.data)) +
            nextDeterministicRandom(aiRandomRef.current) * 0.05;
        } else if (!shotIncoming) {
          p.gkReactLock = false;
          p.gkReactTimer = 0;
        } else if (p.gkReactTimer > 0) {
          p.gkReactTimer = Math.max(0, p.gkReactTimer - dt);
        }
      }
      if (p.dribbleSkillTimer > 0) p.dribbleSkillTimer -= dt;
      if (p.fallTimer > 0) p.fallTimer = Math.max(0, p.fallTimer - dt);
      if (p.gkDistributeTimer > 0) {
        p.gkDistributeTimer = Math.max(0, p.gkDistributeTimer - dt);
        if (p.gkDistributeTimer === 0) p.gkDistributeStyle = null;
      }
      if (p.slideTimer > 0) p.slideTimer -= dt;
      if (p.headerTimer > 0) p.headerTimer = Math.max(0, p.headerTimer - dt);
      if (p.headerTimer <= 0) p.headerIsHead = false;
      if (p.oneTwoRunTimer > 0) p.oneTwoRunTimer -= dt;

      const isControlled = p.team === 'home' && p.index === controlledIdxRef.current;
      const isControlledP2 = is2P && p.team === 'away' && p.index === controlledAwayIdxRef.current;
      const fatigueSpeed = 0.72 + (p.stamina / 100) * 0.28;
      const baseSpeed = (4.2 + (p.data.speed / 100) * 1.65) * fatigueSpeed;
      const teamAttackDir: 1 | -1 = p.team === 'home' ? attackDir : attackDir === 1 ? -1 : 1;

      let moveX = 0;
      let moveZ = 0;
      let targetSpeed = baseSpeed;

      const isTrainingSetPieceHold =
        isTraining &&
        !trainingAttemptStartedRef.current &&
        (activeDrill === 'free_kick' || activeDrill === 'corner' || activeDrill === 'penalty');

      if ((isControlled || isControlledP2) && !(gkHoldRef.current && gkHoldRef.current.idx === idx)) {
        const uX = isControlled ? inX : p2InX;
        const uZ = isControlled ? inZ : p2InZ;
        const uSprint = isControlled ? sprint : p2Sprint;
        if (isTrainingSetPieceHold && isControlled) {
          // Lock taker at the set-piece spot until they kick/cross (smooth 360-degree aiming)
          moveX = 0;
          moveZ = 0;
          targetSpeed = 0;
          if (Math.hypot(uX, uZ) > 0.05) {
            p.rotY = lerpAngle(p.rotY, Math.atan2(uX, uZ), 1 - Math.exp(-3.2 * dt));
          }
        } else if (p.slideTimer > 0) {
          moveX = Math.sin(p.rotY);
          moveZ = Math.cos(p.rotY);
          targetSpeed = baseSpeed * 1.65;
          if (Math.random() < 0.35) emitTurfBurst(p.pos.x, p.pos.z, 2, 1.8);
          if (p.pos.distanceTo(ballPos.current) < 2.55) {
            const wonSlide = attemptSlideTackle(p, 2.15);
            if (wonSlide && isControlled) triggerHaptic(45, 0.2, 0.4);
          }
        } else {
          const len = Math.hypot(uX, uZ);
          if (len > 0.05) {
            moveX = uX / len;
            moveZ = uZ / len;
            if (uSprint && p.stamina > 5) {
              const chasingOpponent = dribblerOwner !== null && dribblerOwner.team !== p.team;
              targetSpeed *= chasingOpponent ? 1.46 : 1.38;
              p.stamina = Math.max(0, p.stamina - dt * 20);
            } else {
              p.stamina = Math.min(100, p.stamina + dt * 10);
            }
          } else {
            p.stamina = Math.min(100, p.stamina + dt * 16);
          }
        }
        if (isControlled) {
          store.setSelectedPlayerInfo(p.data.name, p.data.number, p.stamina);
        }
      } else if (p.oneTwoRunTimer > 0) {
        moveX = 0;
        moveZ = teamAttackDir;
        targetSpeed = baseSpeed * 1.3;
        p.stamina = Math.max(5, p.stamina - dt * 10);
      } else if (p.isGK) {
        const ownGoalZ = -teamAttackDir * HALF_L;
        const distBallToGoal = Math.abs(ballPos.current.z - ownGoalZ);
        const ballInBox = distBallToGoal < 19 && Math.abs(ballPos.current.x) < 22;
        const insidePenaltyArea = distBallToGoal < 16.5 && Math.abs(ballPos.current.x) < 20.1;
        const looseInBox =
          (ballInBox || (!isTraining && distBallToGoal < 26 && p.pos.distanceTo(ballPos.current) < 11)) &&
          dribblerOwner === null &&
          ballPos.current.y < 1.8 &&
          ballVel.current.length() < 12;
        const oppHasBallInBox =
          ballInBox && (dribblerOwner === null || dribblerOwner.team !== p.team);
        const gkStat = 0.85 + (p.data.ovr / 100) * 0.3;

        if (gkHoldRef.current && gkHoldRef.current.idx === idx) {
          p.gkDiveTimer = 0;
          p.vel.x = 0;
          p.vel.z = 0;
          gkHoldRef.current.timer -= dt;
          if (p.team === 'home' && (Math.abs(inX) > 0.1 || Math.abs(inZ) > 0.1)) {
            p.rotY = Math.atan2(inX, inZ);
          } else if (gkHoldRef.current.timer > (p.team === 'home' ? 4.3 : 2.0)) {
            p.rotY = teamAttackDir === 1 ? 0 : Math.PI;
          }
          if (p.team === 'home' && aimArrowRef.current) {
            aimArrowRef.current.visible = true;
            aimArrowRef.current.position.set(p.pos.x, 0.1, p.pos.z);
            aimArrowRef.current.rotation.set(0, p.rotY, 0);
          }
          ballPos.current.set(
            p.pos.x + Math.sin(p.rotY) * 0.55,
            0.95,
            p.pos.z + Math.cos(p.rotY) * 0.55
          );
          ballVel.current.set(0, 0, 0);

          const gpHold = options.inputDevice !== 'keyboard' ? navigator.getGamepads?.()?.[0] : null;
          const gpBtn = Boolean(
            gpHold?.connected &&
              (gpHold.buttons[0]?.pressed ||
                gpHold.buttons[1]?.pressed ||
                gpHold.buttons[2]?.pressed ||
                gpHold.buttons[3]?.pressed)
          );
          const manualDistribute =
            p.team === 'home' &&
            (keys['Space'] ||
              keys['KeyX'] ||
              keys['KeyG'] ||
              keys['KeyF'] ||
              keys['KeyZ'] ||
              keys['ShiftLeft'] ||
              keys['KeyK'] ||
              virtualInput.passHeld ||
              virtualInput.lobPassHeld ||
              virtualInput.crossHeld ||
              virtualInput.shootHeld ||
              virtualInput.passJustReleased ||
              virtualInput.lobPassJustReleased ||
              virtualInput.crossJustReleased ||
              virtualInput.shootJustReleased ||
              gpBtn);

          if (manualDistribute || gkHoldRef.current.timer <= 0) {
            const useLob =
              keys['KeyG'] ||
              keys['KeyF'] ||
              keys['KeyZ'] ||
              keys['ShiftLeft'] ||
              keys['KeyK'] ||
              virtualInput.lobPassHeld ||
              virtualInput.crossHeld ||
              virtualInput.shootHeld ||
              virtualInput.lobPassJustReleased ||
              virtualInput.crossJustReleased ||
              virtualInput.shootJustReleased ||
              Boolean(gpHold?.connected && (gpHold.buttons[1]?.pressed || gpHold.buttons[2]?.pressed || gpHold.buttons[3]?.pressed)) ||
              (!manualDistribute && nextDeterministicRandom(aiRandomRef.current) < 0.5);
            virtualInput.passHeld = false;
            virtualInput.lobPassHeld = false;
            virtualInput.crossHeld = false;
            virtualInput.shootHeld = false;
            virtualInput.passJustReleased = false;
            virtualInput.lobPassJustReleased = false;
            virtualInput.crossJustReleased = false;
            virtualInput.shootJustReleased = false;
            if (aimArrowRef.current) aimArrowRef.current.visible = false;
            gkHoldRef.current = null;
            aiKickCooldownRef.current = 0.75;
            kickGraceTimerRef.current = 0.35;
            p.gkDistributeStyle = useLob
              ? nextDeterministicRandom(aiRandomRef.current) < 0.45
                ? 'punt'
                : 'overarm'
              : 'underarm';
            p.gkDistributeTimer = 0.72;
            executeKick(p, useLob ? 'lob_pass' : 'pass', 0.6 + nextDeterministicRandom(aiRandomRef.current) * 0.3);
          }
        } else {
          let targetX = THREE.MathUtils.clamp(
            ballPos.current.x * 0.62,
            -GOAL_HALF_W + 0.35,
            GOAL_HALF_W - 0.35
          );
          let targetZ = ownGoalZ + teamAttackDir * 2.2;

          if (isTraining && activeDrill === 'penalty') {
            // In penalty drill, the goalkeeper must stay on the goal line inside the 6-yard box
            targetX = THREE.MathUtils.clamp(
              ballPos.current.x * 0.25,
              -GOAL_HALF_W + 0.4,
              GOAL_HALF_W - 0.4
            );
            targetZ = ownGoalZ + teamAttackDir * 0.45;
          } else if (looseInBox) {
            targetX = THREE.MathUtils.clamp(ballPos.current.x, -20, 20);
            targetZ = ballPos.current.z;
            if (
              p.pos.distanceTo(ballPos.current) < 1.45 &&
              kickGraceTimerRef.current <= 0 &&
              aiKickCooldownRef.current <= 0
            ) {
              const isFootBackpass =
                lastTouchTeam.current === p.team && lastTouchWasFootPassRef.current;
              if (isFootBackpass || !insidePenaltyArea) {
                aiKickCooldownRef.current = 0.65;
                kickGraceTimerRef.current = 0.3;
                lastTouchWasFootPassRef.current = false;
                executeKick(p, nextDeterministicRandom(aiRandomRef.current) < 0.5 ? 'pass' : 'lob_pass', 0.65);
              } else {
                gkHoldRef.current = { idx, team: p.team, timer: p.team === 'home' ? 4.5 : 2.2 };
                if (p.gkDiveTimer > 0) p.gkRecoverTimer = GK_RECOVERY_DURATION;
                p.gkDiveTimer = 0;
                p.vel.x = 0;
                p.vel.z = 0;
                dribblerIdxRef.current = idx;
                ballVel.current.set(0, 0, 0);
                // Any touch by a defender (here the keeper) resets the offside watch.
                lastPassInfoRef.current.active = false;
              }
            }
          } else if (oppHasBallInBox && distBallToGoal < 14) {
            targetX = THREE.MathUtils.clamp(ballPos.current.x, -14, 14);
            targetZ = THREE.MathUtils.lerp(ownGoalZ, ballPos.current.z, 0.72);
          } else if (ballInBox) {
            targetZ = ownGoalZ + teamAttackDir * 5.2;
          }

          const dx = targetX - p.pos.x;
          const dz = targetZ - p.pos.z;
          const dist = Math.hypot(dx, dz);

          const headingToGoal =
            teamAttackDir === 1 ? ballVel.current.z < -8.5 : ballVel.current.z > 8.5;
          if (
            headingToGoal &&
            distBallToGoal < 26 &&
            p.gkDiveTimer <= 0 &&
            p.gkRecoverTimer <= 0 &&
            p.gkReactTimer <= 0 &&
            Math.abs(ballPos.current.x - p.pos.x) > 0.45
          ) {
            p.gkDiveTimer = 0.55;
            p.gkRecoverTimer = 0;
            p.gkDiveDir = Math.sign(ballPos.current.x - p.pos.x);
            p.gkDiveHeight = ballPos.current.y >= 1.1 ? 'high' : 'low';
          }

          if (p.gkDiveTimer > 0) {
            moveX = p.gkDiveTimer > 0.16 ? p.gkDiveDir : 0;
            moveZ = 0;
            targetSpeed = baseSpeed * 1.55 * gkStat;
          } else if (p.gkRecoverTimer > 0) {
            moveX = 0;
            moveZ = 0;
            targetSpeed = 0;
          } else if (dist > 0.18) {
            moveX = dx / dist;
            moveZ = dz / dist;
            targetSpeed = (looseInBox || oppHasBallInBox ? baseSpeed * 1.3 : baseSpeed * 1.08) * gkStat;
          }
        }
      } else {
        const gkHoldingTeam = gkHoldRef.current?.team ?? null;
        const assignments = teamAssignmentsRef.current;
        const pressIndex = p.team === 'home' ? assignments.homePress : assignments.awayPress;
        const coverIndex = p.team === 'home' ? assignments.homeCover : assignments.awayCover;
        const aiState = getTeamAIState(
          p.team,
          dribblerOwner?.team ?? null,
          idx,
          dribblerIdxRef.current ?? -1,
          pressIndex,
          coverIndex,
          Math.abs(teamAttackDir * HALF_L - p.pos.z)
        );
        const isTrainingWallHold =
          isTraining &&
          !trainingAttemptStartedRef.current &&
          (activeDrill === 'free_kick' || activeDrill === 'corner' || activeDrill === 'penalty') &&
          p.team === 'away';
        const isPressing = !isTrainingWallHold && p.team !== gkHoldingTeam && aiState === 'PRESS';
        const isCovering = !isTrainingWallHold && p.team !== gkHoldingTeam && aiState === 'COVER';
        const isCpuCarrier =
          p.team === 'away' && matchMode === '1P_CPU' && dribblerIdxRef.current === idx;

        if (isTrainingWallHold) {
          moveX = 0;
          moveZ = 0;
          targetSpeed = 0;
        } else if (isPressing) {
          const dx = ballPos.current.x - p.pos.x;
          const dz = ballPos.current.z - p.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.5) {
            moveX = dx / dist;
            moveZ = dz / dist;
            targetSpeed = baseSpeed * (p.team === 'away' ? diffMult : 0.94);
            p.stamina = Math.max(8, p.stamina - dt * 6);
          }
        } else if (isCovering && updateCoverTarget(
          playersRef.current,
          idx,
          pressIndex,
          teamAttackDir,
          _coverTarget
        )) {
          const dx = _coverTarget.x - p.pos.x;
          const dz = _coverTarget.z - p.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.8) {
            moveX = dx / dist;
            moveZ = dz / dist;
            targetSpeed = baseSpeed * 0.78;
          }
        } else if (isCpuCarrier) {
          const reaction = cpuReactionRef.current;
          if (reaction.timer <= 0 && aiKickCooldownRef.current <= 0) {
            chooseCpuAction(playersRef.current, idx, teamAttackDir, cpuDecisionRef.current);
            const decision = cpuDecisionRef.current;
            if (decision.action !== 'none') {
              const targetPlayer = decision.targetIndex >= 0 ? playersRef.current[decision.targetIndex] : null;
              if (targetPlayer) {
                p.rotY = Math.atan2(targetPlayer.pos.x - p.pos.x, targetPlayer.pos.z - p.pos.z);
              }
              const targetDistance = targetPlayer
                ? Math.hypot(targetPlayer.pos.x - p.pos.x, targetPlayer.pos.z - p.pos.z)
                : 24;
              const power = decision.action === 'shoot'
                ? 0.66 + nextDeterministicRandom(aiRandomRef.current) * 0.18
                : decision.action === 'cross'
                  ? 0.72
                  : randomCpuPassPower(aiRandomRef.current, targetDistance);
              executeKick(p, decision.action, power);
              aiKickCooldownRef.current = 0.62;
              reaction.timer = 0.36;
            } else {
              reaction.timer = 0.28 + (p.index % 5) * 0.04;
            }
          }

          if (dribblerIdxRef.current === idx) {
            let targetX = THREE.MathUtils.clamp(p.pos.x * 0.58, -13, 13);
            const targetZ = THREE.MathUtils.clamp(
              p.pos.z + teamAttackDir * 10,
              -HALF_L + 6,
              HALF_L - 6
            );
            for (let otherIdx = 0; otherIdx < playersRef.current.length; otherIdx++) {
              const opponent = playersRef.current[otherIdx];
              if (opponent.team === p.team || opponent.sentOff || opponent.isGK) continue;
              const ahead = (opponent.pos.z - p.pos.z) * teamAttackDir;
              if (ahead > 0 && ahead < 9 && Math.abs(opponent.pos.x - p.pos.x) < 4.5) {
                targetX += p.pos.x >= opponent.pos.x ? 5 : -5;
                break;
              }
            }
            const dx = targetX - p.pos.x;
            const dz = targetZ - p.pos.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.5) {
              moveX = dx / dist;
              moveZ = dz / dist;
              targetSpeed = baseSpeed * diffMult;
            }
          }
        } else {
          const target = tacticalTargetsRef.current[idx];
          if (dribblerOwner?.team === p.team) {
            applySupportBehavior(
              playersRef.current,
              idx,
              dribblerIdxRef.current ?? -1,
              teamAttackDir,
              ballPos.current.x,
              ballPos.current.z,
              assignments,
              target
            );
          } else if (p.team !== gkHoldingTeam) {
            applyDefensiveZone(playersRef.current, idx, teamAttackDir, pressIndex, target);
          }
          const dx = target.x - p.pos.x;
          const dz = target.z - p.pos.z;
          const dist = Math.hypot(dx, dz);
          const stopThreshold = p.isMoving ? 0.65 : 1.75;
          if (dist > stopThreshold) {
            moveX = dx / dist;
            moveZ = dz / dist;
            const boxRun =
              Math.abs(ballPos.current.x) > 10 &&
              Math.abs(ballPos.current.z) > HALF_L - 24 &&
              Math.abs(target.z) > HALF_L - 20;
            targetSpeed = baseSpeed * (boxRun ? 0.96 : 0.82);
            p.stamina = Math.min(100, p.stamina + dt * 4);
          } else {
            p.stamina = Math.min(100, p.stamina + dt * 10);
          }
        }
      }

      // Inertia movement using SimPlayer.vel + smooth turn rate!
      const desiredVx = moveX * targetSpeed;
      const desiredVz = moveZ * targetSpeed;
      const accelRate = moveX !== 0 || moveZ !== 0 ? 11.5 : 9.0;
      approachVelocity(p.vel, desiredVx, desiredVz, accelRate, dt);
      const speedMag = Math.hypot(p.vel.x, p.vel.z);

      let targetTurnLean = 0;
      if (speedMag > 0.25) {
        p.pos.x = THREE.MathUtils.clamp(p.pos.x + p.vel.x * dt, -HALF_W + 0.6, HALF_W - 0.6);
        p.pos.z = THREE.MathUtils.clamp(p.pos.z + p.vel.z * dt, -HALF_L + 0.6, HALF_L - 0.6);
        const desiredRot = Math.atan2(p.vel.x, p.vel.z);
        let rotDiff = desiredRot - p.rotY;
        while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
        while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
        targetTurnLean = THREE.MathUtils.clamp(-rotDiff * (speedMag / 7.5) * 0.38, -0.22, 0.22);
        p.rotY = lerpAngle(p.rotY, desiredRot, 1 - Math.exp(-14 * dt));
        p.isMoving = true;
        p.speedRatio = speedMag / 7.5;
      } else {
        p.isMoving = false;
        if (!(isTrainingSetPieceHold && isControlled)) {
          const faceBallX = ballPos.current.x - p.pos.x;
          const faceBallZ = ballPos.current.z - p.pos.z;
          if (faceBallX * faceBallX + faceBallZ * faceBallZ > 0.25) {
            p.rotY = lerpAngle(
              p.rotY,
              Math.atan2(faceBallX, faceBallZ),
              1 - Math.exp(-7 * dt)
            );
          }
        }
      }

      p.animState.current.isMoving =
        p.isMoving && !(p.isGK && p.gkDiveTimer > 0) && p.slideTimer <= 0;
      p.animState.current.speedRatio = p.speedRatio;
      p.animState.current.isKicking = p.kickTimer > 0 && !p.headerIsHead;
      p.animState.current.celebrateMode = null;
      p.animState.current.kickFoot = p.kickFoot;
      p.animState.current.kickPower = p.kickPower ?? 0.6;
      p.animState.current.isShortPass = p.kickTimer > 0 ? Boolean(p.isShortPass) : false;
      p.animState.current.aerialType = p.kickTimer > 0 ? p.aerialType ?? null : null;
      p.animState.current.kickProgress = Math.max(
        0,
        Math.min(1, 1 - p.kickTimer / (p.isShortPass ? 0.25 : 0.42))
      );
      p.animState.current.isHeading = p.headerIsHead && p.headerTimer > 0;
      p.animState.current.headProgress = Math.max(0, Math.min(1, 1 - p.headerTimer / 0.42));
      p.animState.current.slideProgress = Math.max(0, Math.min(1, 1 - p.slideTimer / SLIDE_DURATION));
      p.animState.current.isDribbling = p.dribbleSkillTimer > 0;
      p.animState.current.isFalling = p.fallTimer > 0;
      p.animState.current.turnLean = THREE.MathUtils.lerp(
        p.animState.current.turnLean ?? 0,
        targetTurnLean,
        1 - Math.exp(-10 * dt)
      );
      if (p.isGK) {
        p.animState.current.gkIsDiving = p.gkDiveTimer > 0;
        p.animState.current.gkDiveSide = p.gkDiveDir < 0 ? 'left' : 'right';
        p.animState.current.gkDiveHeight = p.gkDiveHeight;
        p.animState.current.gkIsGettingUp = p.gkDiveTimer <= 0 && p.gkRecoverTimer > 0;
        p.animState.current.gkDistributeStyle = p.gkDistributeStyle;
      }

      // Dribble / possession indicator
      const distBall = p.pos.distanceTo(ballPos.current);
      if (distBall < currentBallOwnerDist && ballPos.current.y < 1.5) {
        currentBallOwnerDist = distBall;
        currentBallOwnerIdx = idx;
      }

      // Goalkeeper active save hitbox (parries rockets wide, catches manageable shots)
      if (
        p.isGK &&
        p.gkReactTimer <= 0 &&
        aiKickCooldownRef.current <= 0 &&
        kickGraceTimerRef.current <= 0 &&
        !gkHoldRef.current
      ) {
        const gkDx = Math.abs(p.pos.x - ballPos.current.x);
        const gkDz = Math.abs(p.pos.z - ballPos.current.z);
        // Reach depends on ball height; a dive extends the arms.
        const reach = gkReachByHeight(p.data.ovr, ballPos.current.y, p.gkDiveTimer > 0);
        if (reach > 0 && gkDx < reach && gkDz < 1.5) {
          const isFootBackpass =
            lastTouchTeam.current === p.team && lastTouchWasFootPassRef.current;
          const ballSpeed = ballVel.current.length();
          lastTouchTeam.current = p.team;
          lastTouchName.current = p.data.name;
          lastTouchWasFootPassRef.current = false;
          // Save or parry by the keeper resets the offside watch.
          lastPassInfoRef.current.active = false;
          aiKickCooldownRef.current = 0.65;
          if (p.gkDiveTimer > 0) p.gkRecoverTimer = GK_RECOVERY_DURATION;
          p.gkDiveTimer = 0;
          p.vel.x = 0;
          p.vel.z = 0;
          const gkOwnGoalZ = -teamAttackDir * HALF_L;
          const gkInOwnBox =
            Math.abs(p.pos.z - gkOwnGoalZ) < 16.5 && Math.abs(p.pos.x) < 20.1;
          if (!gkInOwnBox) {
            // Fora da área o goleiro não pode usar as mãos: domina ou rebate com os pés
            if (ballSpeed < 14) {
              dribblerIdxRef.current = idx;
              ballVel.current.set(0, 0, 0);
            } else {
              dribblerIdxRef.current = null;
              kickGraceTimerRef.current = 0.2;
              ballVel.current.set(
                (ballPos.current.x >= 0 ? 1 : -1) * 5.0,
                2.5,
                teamAttackDir * 9.0
              );
            }
          } else if (!isFootBackpass && ballSpeed < 16.5 && p.gkDiveTimer <= 0) {
            gkHoldRef.current = { idx, team: p.team, timer: p.team === 'home' ? 4.5 : 2.2 };
            dribblerIdxRef.current = idx;
            ballVel.current.set(0, 0, 0);
            audioManager.playSave();
            emitHostEvent('save');
          } else {
            // Parry hard shot or diving save -> real rebound in/around the box!
            dribblerIdxRef.current = null;
            kickGraceTimerRef.current = 0.25;
            const sideClear = (ballPos.current.x >= 0 ? 1 : -1) * (5.5 + nextDeterministicRandom(aiRandomRef.current) * 5.5);
            ballSpinRef.current = 0;
            ballVel.current.set(
              sideClear,
              isFootBackpass ? 4.8 : 3.2,
              teamAttackDir * (isFootBackpass ? 20 : 8.5 + nextDeterministicRandom(aiRandomRef.current) * 3.5)
            );
            audioManager.playSave();
            emitHostEvent('save');
          }
        }
      }

      // Foul detection + Penalty-in-the-box + Yellow/Red cards!
      if (!isTraining && p.slideTimer > 0 && !p.isGK && stealCooldownRef.current <= 0) {
        const victim = playersRef.current.find(
          (opp) =>
            !opp.sentOff &&
            opp.team !== p.team &&
            !opp.isGK &&
            opp.pos.distanceTo(p.pos) < 1.35 &&
            opp.pos.distanceTo(ballPos.current) > 1.25
        );
        if (victim) {
          p.slideTimer = 0;
          dribblerIdxRef.current = null;
          stealCooldownRef.current = 1.0;
          store.addFoul(p.team);

          const victimAttackDir: 1 | -1 =
            victim.team === 'home' ? attackDir : attackDir === 1 ? -1 : 1;
          const inVictimAttackBox = isInsidePenaltyBox(victim.pos.x, victim.pos.z, victimAttackDir);

          // Yellow / 2nd Yellow = Red card check
          p.yellowCards += 1;
          const pKey = `${p.team}-${p.index}`;
          if (p.yellowCards >= 2) {
            p.sentOff = true;
            store.addCard(p.team, 'red', pKey);
            stoppageTrackerRef.current.cards += 1;
            audioManager.playCard(true);
            store.setEventBanner({
              label: `CARTÃO VERMELHO! ${p.data.name}`,
              teamShort: p.team === 'home' ? homeTeam.shortName : awayTeam.shortName,
              color: '#bb3845',
            });
          } else if (nextDeterministicRandom(aiRandomRef.current) < 0.65 || inVictimAttackBox) {
            store.addCard(p.team, 'yellow', pKey);
            stoppageTrackerRef.current.cards += 1;
            audioManager.playCard(false);
          }

          if (inVictimAttackBox) {
            const spotZ = getPenaltySpotZ(victimAttackDir);
            triggerSetPiece('penalti', victim.team, 0, spotZ, victim.index);
          } else {
            victim.fallTimer = 1.25;
            const spotX = THREE.MathUtils.clamp(victim.pos.x, -HALF_W + 2, HALF_W - 2);
            const spotZ = THREE.MathUtils.clamp(victim.pos.z, -HALF_L + 3, HALF_L - 3);
            const mateCanContinue =
              !p.sentOff &&
              ballPos.current.z * victimAttackDir > -8 &&
              playersRef.current.some(
                (m) =>
                  !m.sentOff &&
                  m.team === victim.team &&
                  m !== victim &&
                  m.pos.distanceTo(ballPos.current) < 7.5
              );
            if (mateCanContinue) {
              advantageRef.current = {
                active: true,
                timer: 2.3,
                victimTeam: victim.team,
                foulX: spotX,
                foulZ: spotZ,
                victimIdx: victim.index,
              };
              store.setEventBanner({
                label: 'VANTAGEM!',
                teamShort: victim.team === 'home' ? homeTeam.shortName : awayTeam.shortName,
                color: '#258a55',
              });
            } else {
              triggerSetPiece('falta', victim.team, spotX, spotZ, victim.index);
            }
          }
          continue;
        }
      }

      // Loose-ball pickup and contested steal (no GK hold). A steal is rolled
      // against the defender's `defending` attribute, not an automatic grab.
      if (
        !gkHoldRef.current &&
        distBall < 1.05 &&
        ballPos.current.y < 1.25 &&
        kickGraceTimerRef.current <= 0
      ) {
        const curDribbler =
          dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
        const isContest =
          !p.isGK && curDribbler !== null && curDribbler !== p && curDribbler.team !== p.team;
        let canTouchBall = true;

        if (isContest && curDribbler) {
          canTouchBall = false;
          if (p.tackleCooldown <= 0 && stealCooldownRef.current <= 0) {
            const chance = Math.min(
              1,
              computeStealChance(getDefendingStat(p.data), curDribbler.data.ovr) +
                (curDribbler.isGK ? 0.25 : 0)
            );
            if (nextDeterministicRandom(aiRandomRef.current) < chance) {
              canTouchBall = true;
              stealCooldownRef.current = 0.45;
              dribblerIdxRef.current = idx;
              kickGraceTimerRef.current = 0.08;
              ballSpinRef.current = 0;
              ballVel.current.set(Math.sin(p.rotY) * 4.2, 0.2, Math.cos(p.rotY) * 4.2);
              if (isControlled) triggerHaptic(35, 0.15, 0.3);
            } else {
              p.tackleCooldown = 0.6;
            }
          }
        }

        if (!canTouchBall) {
          // Failed tackle: defender stays near the ball but does not touch it.
        } else {
        // Offside check when receiving teammate's pass
        if (
          !isTraining &&
          lastPassInfoRef.current.active &&
          lastPassInfoRef.current.team === p.team &&
          lastPassInfoRef.current.passerIdx !== idx &&
          lastPassInfoRef.current.offsideSnapshots[idx]
        ) {
          const oppTeam = p.team === 'home' ? 'away' : 'home';
          store.addOffside(p.team);
          store.setOffsideFlagSide(p.pos.x < 0 ? 'left' : 'right');
          offsideFlagClearTimerRef.current = 2.0;
          lastPassInfoRef.current.active = false;
          triggerSetPiece('falta', oppTeam, p.pos.x, p.pos.z);
          store.setEventBanner({
            label: 'IMPEDIMENTO!',
            teamShort: oppTeam === 'home' ? homeTeam.shortName : awayTeam.shortName,
            color: '#e36a3e',
          });
          emitHostEvent('banner', {
            label: 'IMPEDIMENTO!',
            teamShort: oppTeam === 'home' ? homeTeam.shortName : awayTeam.shortName,
            color: '#e36a3e',
          });
          continue;
        }

        lastTouchTeam.current = p.team;
        lastTouchName.current = p.data.name;
        lastTouchIdxRef.current = idx;
        lastTouchWasFootPassRef.current = false;
        // The ball was touched (by an opponent or by a teammate): the previous
        // pass phase ends, so an offside flag cannot carry over to this touch.
        lastPassInfoRef.current.active = false;

        if (!p.isGK) {
          const incomingSpeed = ballVel.current.length();
          if (!curDribbler) {
            const isBlockedOppShot =
              incomingSpeed > 15.5 &&
              lastTouchTeam.current !== null &&
              lastTouchTeam.current !== p.team &&
              (incomingSpeed > 21 || nextDeterministicRandom(aiRandomRef.current) < 0.65);

            if (isBlockedOppShot) {
              // Bloqueio/desvio realista de chute forte no corpo do marcador
              const bDx = ballPos.current.x - p.pos.x;
              const bDz = ballPos.current.z - p.pos.z;
              const bLen = Math.max(0.1, Math.hypot(bDx, bDz));
              const deflectSpeed = incomingSpeed * 0.45;
              ballVel.current.set(
                (bDx / bLen) * deflectSpeed + (nextDeterministicRandom(aiRandomRef.current) - 0.5) * 3,
                2.2 + nextDeterministicRandom(aiRandomRef.current) * 2.0,
                (bDz / bLen) * deflectSpeed
              );
              ballSpinRef.current = 0;
              kickGraceTimerRef.current = 0.14;
              dribblerIdxRef.current = null;
              audioManager.playBounce(0.55);
            } else {
              dribblerIdxRef.current = idx;
              // Domínio/recepção amortecida em passes fortes ou bolas altas
              if (incomingSpeed > 8.5 || ballPos.current.y > 0.75) {
                kickGraceTimerRef.current = 0.14;
                const cushionSpeed = Math.min(5.0, incomingSpeed * 0.26);
                ballVel.current.set(
                  Math.sin(p.rotY) * cushionSpeed,
                  0.15,
                  Math.cos(p.rotY) * cushionSpeed
                );
                ballSpinRef.current = 0;
                audioManager.playBounce(0.25);
              }
            }
          } else if (curDribbler !== p && curDribbler.team !== p.team && stealCooldownRef.current <= 0) {
            dribblerIdxRef.current = idx;
            stealCooldownRef.current = 0.45;
          }

          if (p.team === 'home' && p.index !== controlledIdxRef.current && dribblerIdxRef.current === idx) {
            controlledIdxRef.current = p.index;
            setControlledIdxState(p.index);
          }
          if (is2P && p.team === 'away' && p.index !== controlledAwayIdxRef.current && dribblerIdxRef.current === idx) {
            controlledAwayIdxRef.current = p.index;
            setControlledAwayIdxState(p.index);
          }
        }
        }
      }

      if (g) {
        const headerArc = p.headerIsHead && p.headerTimer > 0
          ? Math.sin((p.headerTimer / 0.42) * Math.PI) * 0.28
          : 0;
        const slideProgress = Math.max(0, Math.min(1, 1 - p.slideTimer / SLIDE_DURATION));
        const slidePose = getSlideBlend(slideProgress);
        const skillSpin = p.dribbleSkillTimer > 0 ? (p.dribbleSkillTimer / 0.36) * Math.PI * 2 : 0;
        g.position.set(p.pos.x, headerArc - slidePose * 0.16, p.pos.z);
        g.rotation.set(
          slidePose * 0.85,
          p.rotY + skillSpin,
          p.isGK ? 0 : slidePose * Math.sign(p.vel.x || 1) * 0.22 + (p.animState.current.turnLean ?? 0)
        );
      }
    }

    // Player-to-player soft collision separation
    separatePlayers(playersRef.current, 0.86, isTraining);

    // Record possession ONCE per frame (fixes multi-write skew)
    if (dribblerOwner) {
      store.recordPossession(dribblerOwner.team);
    } else if (currentBallOwnerIdx !== null) {
      const owner = playersRef.current[currentBallOwnerIdx];
      if (owner) store.recordPossession(owner.team);
    }

    if (currentBallOwnerIdx !== lastBallOwnerGlobalRef.current) {
      lastBallOwnerGlobalRef.current = currentBallOwnerIdx;
      setBallOwnerGlobalIdx(currentBallOwnerIdx);
      if (currentBallOwnerIdx !== null) {
        const owner = playersRef.current[currentBallOwnerIdx];
        if (owner) {
          store.setBallOwner({
            name: owner.data.name,
            number: owner.data.number,
            team: owner.team,
            teamShort: owner.team === 'home' ? homeTeam.shortName : awayTeam.shortName,
          });
        }
      } else {
        store.setBallOwner(null);
      }
    }

    // Ball physics using pure sim module (live posts/crossbar/net + Magnus curve + turf friction)
    const activeDribbler =
      dribblerIdxRef.current !== null && kickGraceTimerRef.current <= 0
        ? playersRef.current[dribblerIdxRef.current]
        : null;

    const holdSetPieceBall =
      isTraining &&
      !trainingAttemptStartedRef.current &&
      (activeDrill === 'free_kick' || activeDrill === 'corner' || activeDrill === 'penalty');

    let dribbleRollDx = 0;
    let dribbleRollDz = 0;

    if (holdSetPieceBall) {
      ballVel.current.set(0, 0, 0);
      ballSpinRef.current = 0;
    } else if (activeDribbler) {
      const prevBallX = ballPos.current.x;
      const prevBallZ = ballPos.current.z;
      const dribbleSpeed = Math.hypot(activeDribbler.vel.x, activeDribbler.vel.z);
      const leadDist = dribbleSpeed > 0.35 ? 0.72 + Math.min(0.28, dribbleSpeed * 0.032) : 0.68;
      const footX = activeDribbler.pos.x + Math.sin(activeDribbler.rotY) * leadDist;
      const footZ = activeDribbler.pos.z + Math.cos(activeDribbler.rotY) * leadDist;
      ballPos.current.x = THREE.MathUtils.lerp(ballPos.current.x, footX, 0.55);
      ballPos.current.z = THREE.MathUtils.lerp(ballPos.current.z, footZ, 0.55);
      ballPos.current.y = BALL_RADIUS;
      ballVel.current.set(0, 0, 0);
      ballSpinRef.current = 0;
      if (dribbleSpeed > 0.25) {
        dribbleRollDx = ballPos.current.x - prevBallX;
        dribbleRollDz = ballPos.current.z - prevBallZ;
      }
    } else {
      _ballVec3.x = ballPos.current.x;
      _ballVec3.y = ballPos.current.y;
      _ballVec3.z = ballPos.current.z;
      _ballVel3.x = ballVel.current.x;
      _ballVel3.y = ballVel.current.y;
      _ballVel3.z = ballVel.current.z;
      const isWet = options.skyId === 'grey-overcast';
      const phys = stepBallPhysics(_ballVec3, _ballVel3, ballSpinRef.current, dt, options.turfType, isWet);
      if (
        isTraining &&
        activeDrill !== 'free' &&
        trainingResetTimerRef.current > 0 &&
        Math.abs(_ballVec3.z) > HALF_L - 0.15 &&
        Math.abs(_ballVec3.x) < GOAL_HALF_W &&
        _ballVec3.y < GOAL_HEIGHT
      ) {
        const netSlow = Math.pow(0.32, dt);
        _ballVel3.x *= netSlow;
        _ballVel3.z *= netSlow;
      }
      ballPos.current.set(_ballVec3.x, _ballVec3.y, _ballVec3.z);
      ballVel.current.set(_ballVel3.x, _ballVel3.y, _ballVel3.z);
      ballSpinRef.current = phys.spin;

      if (phys.hitPost || phys.hitCrossbar) {
        const intensity = Math.min(1, phys.impactSpeed / 18);
        cameraShakeRef.current = Math.max(cameraShakeRef.current, intensity);
        audioManager.playPostHit(intensity);
        emitHostEvent('post', { intensity });
        triggerHaptic(90, 0.4, 0.8);
        store.setCrowdReaction('NEAR_MISS', null, 1.25, 0.85);
        crowdAudio.triggerNearMiss();
      } else if (phys.hitGround) {
        const intensity = Math.min(1, phys.impactSpeed / 12);
        if (phys.impactSpeed > 6.5) emitTurfBurst(ballPos.current.x, ballPos.current.z, 5, 2.4);
        audioManager.playBounce(intensity);
        emitHostEvent('bounce', { intensity });
      }
    }

    // Record ~30Hz replay frames (including Y, rotX, rotZ!)
    replayTickRef.current += dt;
    if (replayTickRef.current > 0.033) {
      replayTickRef.current = 0;
      replayBufferRef.current.push({
        ball: [ballPos.current.x, ballPos.current.y, ballPos.current.z],
        players: playersRef.current.map((pl, idx) => {
          const g = playerGroupRefs.current[idx];
          return [
            pl.pos.x,
            pl.pos.z,
            pl.rotY,
            pl.isMoving ? 1 : 0,
            g ? g.position.y : 0,
            g ? g.rotation.x : 0,
            g ? g.rotation.z : 0,
          ];
        }),
      });
      if (replayBufferRef.current.length > 135) {
        replayBufferRef.current.shift();
      }
    }

    // Unified boundary classification (fixes ball-over-crossbar soft-lock!)
    const boundary = classifyBallBoundary(ballPos.current, homeAttackDirRef.current);

    if (boundary.kind === 'goal') {
      triggerGoalNetRipple(ballPos.current.z >= 0 ? 1 : -1);
      if (isTraining && activeDrill !== 'free' && trainingResetTimerRef.current > 0) {
        // Already scored and waiting for drill reset; do not re-trigger every frame!
      } else {
        dribblerIdxRef.current = null;
        lastScorerTeamRef.current = boundary.scoringTeam;
        replayPlaybackIdxRef.current = 0;
        lastSkipNonceRef.current = store.skipReplayNonce;

        if (isTraining) {
          audioManager.playWhistle('long');
          if (boundary.scoringTeam === 'home') {
            crowdAudio.triggerGoal(true);
            store.setCrowdReaction('GOAL_CELEBRATION', 'home', 3.2, 1);
            store.setEventBanner({
              label: 'GOOOL! 🎯',
              teamShort: homeTeam.shortName,
              color: '#258a55',
            });
          }
          store.addGoal(boundary.scoringTeam, lastTouchName.current, homeTeam.name);
          store.clearGoalBanner();

          if (activeDrill === 'free') {
            goalResetTimerRef.current = 1.8;
            matchFlowPhaseRef.current = 'GOAL_CELEBRATION';
          } else {
            const st = trainingStatsRef.current;
            st.attempts += 1;
            if (boundary.scoringTeam === 'home' && (!tChallenge || tChallenge.goalMetric === 'goals')) {
              st.current += 1;
            }
            if (tChallenge && st.current >= tChallenge.targetCount) {
              st.status = 'success';
              gameState.completeCareerStage(tChallenge.id);
              audioManager.playWhistle('long');
            } else if (tChallenge?.maxAttempts && st.attempts >= tChallenge.maxAttempts) {
              st.status = 'failed';
              audioManager.playWhistle('stop');
            } else {
              trainingResetTimerRef.current = 1.2;
            }
            publishTrainingProgress(activeDrill, tChallenge);
          }
        } else {
          audioManager.playWhistle('long');
          crowdAudio.triggerGoal(boundary.scoringTeam === 'home');
          store.setCrowdReaction('GOAL_CELEBRATION', boundary.scoringTeam, 4.2, 1);
          stoppageTrackerRef.current.goals += 1;
          triggerHaptic(120, 0.6, 1.0);
          const scorerTeamName = boundary.scoringTeam === 'home' ? homeTeam.name : awayTeam.name;
          store.addGoal(boundary.scoringTeam, lastTouchName.current, scorerTeamName);
          emitHostEvent('goal', {
            team: boundary.scoringTeam,
            scorerName: lastTouchName.current,
            teamName: scorerTeamName,
          });
          goalResetTimerRef.current = 8.3;
          celebrationStyleRef.current = Math.floor(
            nextDeterministicRandom(aiRandomRef.current) * 3
          ) as 0 | 1 | 2;
          matchFlowPhaseRef.current = 'GOAL_CELEBRATION';
        }
      }
    } else if (!isTraining) {
      if (boundary.kind === 'throw_in') {
        const oppTeam = lastTouchTeam.current === 'home' ? 'away' : 'home';
        const sideX = boundary.endX * (HALF_W - 0.6);
        triggerSetPiece('lateral', oppTeam, sideX, boundary.z);
      } else if (boundary.kind === 'endline') {
        // Determine defending team of the crossed endline based on side swap
        const defendingTeam: 'home' | 'away' =
          boundary.end === homeAttackDirRef.current ? 'away' : 'home';
        const attackingTeam: 'home' | 'away' = defendingTeam === 'home' ? 'away' : 'home';
        if (Math.abs(boundary.x) < GOAL_HALF_W + 4.5 && !lastTouchWasFootPassRef.current) {
          store.setCrowdReaction('NEAR_MISS', null, 1.15, 0.75);
          crowdAudio.triggerNearMiss();
        }
        if (lastTouchTeam.current === defendingTeam) {
          const cornerX = boundary.x >= 0 ? HALF_W - 0.18 : -HALF_W + 0.18;
          const cornerZ = boundary.end * (HALF_L - 0.18);
          triggerSetPiece('escanteio', attackingTeam, cornerX, cornerZ);
        } else {
          const gkZ = boundary.end * (HALF_L - 5.5);
          triggerSetPiece('tiro_meta', defendingTeam, 0, gkZ);
        }
      }
    } else {
      // Training mode: bounce off boundaries or evaluate drill attempts!
      if (activeDrill === 'free') {
        if (Math.abs(ballPos.current.x) > HALF_W) {
          ballPos.current.x = Math.sign(ballPos.current.x) * HALF_W;
          ballVel.current.x = -Math.sign(ballPos.current.x) * Math.abs(ballVel.current.x) * 0.65;
        }
        if (boundary.kind === 'endline') {
          ballPos.current.z = boundary.end * HALF_L;
          ballVel.current.z = -boundary.end * Math.abs(ballVel.current.z) * 0.65;
        }
      } else if (trainingResetTimerRef.current <= 0 && trainingStatsRef.current.status === 'playing') {
        // Track drill attempt start & completion
        if (dribblerIdxRef.current === null && !trainingAttemptStartedRef.current && ballVel.current.lengthSq() > 4) {
          trainingAttemptStartedRef.current = true;
        }

        if (activeDrill === 'passing') {
          const curOwnerIdx = dribblerIdxRef.current;
          if (curOwnerIdx !== null) {
            const curOwner = playersRef.current[curOwnerIdx];
            if (curOwner?.team === 'home') {
              if (trainingPassSourceRef.current !== null && trainingPassSourceRef.current !== curOwnerIdx) {
                trainingStatsRef.current.current += 1;
                if (tChallenge && trainingStatsRef.current.current >= tChallenge.targetCount) {
                  trainingStatsRef.current.status = 'success';
                  gameState.completeCareerStage(tChallenge.id);
                  audioManager.playWhistle('long');
                }
                publishTrainingProgress(activeDrill, tChallenge);
              }
              trainingPassSourceRef.current = curOwnerIdx;
            } else if (curOwner?.team === 'away') {
              trainingStatsRef.current.current = 0;
              trainingStatsRef.current.attempts += 1;
              if (tChallenge?.maxAttempts && trainingStatsRef.current.attempts >= tChallenge.maxAttempts) {
                trainingStatsRef.current.status = 'failed';
                audioManager.playWhistle('stop');
              } else {
                trainingResetTimerRef.current = 0.9;
              }
              publishTrainingProgress(activeDrill, tChallenge);
            }
          }
          if (boundary.kind === 'endline' || boundary.kind === 'throw_in') {
            trainingStatsRef.current.current = 0;
            trainingStatsRef.current.attempts += 1;
            if (tChallenge?.maxAttempts && trainingStatsRef.current.attempts >= tChallenge.maxAttempts) {
              trainingStatsRef.current.status = 'failed';
              audioManager.playWhistle('stop');
            } else {
              audioManager.playWhistle('short');
              trainingResetTimerRef.current = 0.9;
            }
            publishTrainingProgress(activeDrill, tChallenge);
          }
        } else {
          // free_kick, corner, penalty, dribbling
          const inGoalNet =
            Math.abs(ballPos.current.z) > HALF_L &&
            Math.abs(ballPos.current.x) < GOAL_HALF_W &&
            ballPos.current.y < GOAL_HEIGHT;
          const outOfBounds =
            !inGoalNet &&
            (trainingAttemptStartedRef.current || activeDrill === 'dribbling') &&
            (boundary.kind === 'endline' || boundary.kind === 'throw_in');
          const awayPickedUp =
            gkHoldRef.current?.team === 'away' ||
            (activeDrill === 'dribbling' &&
              dribblerIdxRef.current !== null &&
              playersRef.current[dribblerIdxRef.current]?.team === 'away');

          if (
            trainingAttemptStartedRef.current &&
            dribblerIdxRef.current === null &&
            (activeDrill === 'free_kick' || activeDrill === 'penalty') &&
            ballVel.current.lengthSq() < 1.0
          ) {
            trainingBallIdleTimerRef.current += dt;
          } else {
            trainingBallIdleTimerRef.current = 0;
          }

          const attemptEnded =
            outOfBounds ||
            awayPickedUp ||
            trainingBallIdleTimerRef.current > 0.85;

          if (attemptEnded) {
            store.setEventBanner({
              label: awayPickedUp ? 'DEFENDEU!' : outOfBounds ? 'PRA FORA!' : 'NA BARREIRA / PAROU!',
              teamShort: homeTeam.shortName,
              color: '#bb3845',
            });
            trainingStatsRef.current.attempts += 1;
            if (tChallenge?.maxAttempts && trainingStatsRef.current.attempts >= tChallenge.maxAttempts) {
              trainingStatsRef.current.status = 'failed';
              audioManager.playWhistle('stop');
            } else {
              audioManager.playWhistle('short');
              trainingResetTimerRef.current = 1.0;
            }
            publishTrainingProgress(activeDrill, tChallenge);
          }
        }
      }
    }

    if (ballRef.current) {
      ballRef.current.position.copy(ballPos.current);
      if (activeDribbler) {
        ballRef.current.rotation.x += dribbleRollDz / BALL_RADIUS;
        ballRef.current.rotation.z -= dribbleRollDx / BALL_RADIUS;
      } else {
        ballRef.current.rotation.x += ballVel.current.z * dt * 1.5;
        ballRef.current.rotation.z -= ballVel.current.x * dt * 1.5;
      }
    }

    // Radar at ~15Hz
    radarTickRef.current += dt;
    if (radarTickRef.current > 0.065) {
      radarTickRef.current = 0;
      const dots: RadarDot[] = playersRef.current
        .filter(
          (p) =>
            !p.sentOff &&
            !(
              isTraining &&
              !isPlayerVisibleInTraining(p, activeDrill, tChallenge?.pressureDefenders ?? 0)
            )
        )
        .map((p) => ({
          x: p.pos.x / HALF_W,
          z: p.pos.z / HALF_L,
          team: p.team,
          isControlled: p.team === 'home' && p.index === controlledIdxRef.current,
        }));
      dots.push({ x: ballPos.current.x / HALF_W, z: ballPos.current.z / HALF_L, team: 'ball' });
      store.setRadarDots(dots);
    }

    // Host broadcasts P2P state at ~30Hz (with full pose, controlled away, owner, stoppage)
    if (isP2PConnected && p2pState.role === 'host') {
      p2pSyncTickRef.current += dt;
      eventsTickRef.current += dt;
      if (p2pSyncTickRef.current > 0.033) {
        p2pSyncTickRef.current = 0;
        const mState = useMatchStore.getState();
        p2pManager.sendHostState({
          t: 'st',
          b: [
            Number(ballPos.current.x.toFixed(2)),
            Number(ballPos.current.y.toFixed(2)),
            Number(ballPos.current.z.toFixed(2)),
          ],
          hs: mState.homeScore,
          as: mState.awayScore,
          es: Math.floor(mState.elapsedSeconds),
          sm: mState.stoppageMinutes,
          h: mState.half,
          ca: controlledAwayIdxRef.current,
          bo: lastBallOwnerGlobalRef.current,
          p: playersRef.current.map((pl, idx) => {
            const g = playerGroupRefs.current[idx];
            return [
              Number(pl.pos.x.toFixed(2)),
              Number(pl.pos.z.toFixed(2)),
              Number(pl.rotY.toFixed(2)),
              pl.isMoving ? 1 : 0,
              Number((g ? g.position.y : 0).toFixed(2)),
              Number((g ? g.rotation.x : 0).toFixed(2)),
              Number((g ? g.rotation.z : 0).toFixed(2)),
            ];
          }),
        });
      }
    }
  });

  return (
    <group>
      <BallMesh ref={ballRef} />
      <BallEffects ballPosRef={ballPos} ballVelRef={ballVel} />
      <MatchEffects
        turfType={options.turfType}
        skyId={options.skyId}
        isMobile={useGameStore.getState().deviceProfile.isMobile}
      />
      <group ref={aimArrowRef} visible={false}>
        <mesh position={[0, 0, 1.8]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 2.6, 8]} />
          <meshBasicMaterial color="#e8b84b" transparent opacity={0.85} />
        </mesh>
        <mesh position={[0, 0, 3.3]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.24, 0.65, 10]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.95} />
        </mesh>
      </group>
      {!isTraining && (
        <Officials
          ballPosRef={ballPos}
          ballVelRef={ballVel}
          players={playersRef.current}
          ballOwnerIndexRef={dribblerIdxRef}
          homeAttackDirRef={homeAttackDirRef}
          isPaused={isPaused}
        />
      )}

      {renderPlayers.map((p, idx) => {
        const kitObj = p.team === 'home' ? homeKit : awayKit;
        const isHome = p.team === 'home';
        const isCtrl = isHome
          ? p.index === controlledIdxState
          : matchMode === '1P_2P' && !isTraining && p.index === controlledAwayIdxState;

        return (
          <group
            key={`${p.team}-${p.index}-${matchNonce}`}
            ref={(el) => {
              playerGroupRefs.current[idx] = el;
            }}
            position={[p.pos.x, 0, p.pos.z]}
            rotation={[0, p.rotY, 0]}
          >
            <PlayerModel
              role={p.isGK ? 'goalkeeper' : 'player'}
              kit={{
                shirt: p.isGK ? kitObj.gkShirt : kitObj.shirt,
                shirtSecondary: kitObj.shirtSecondary,
                shorts: p.isGK ? kitObj.gkShorts : kitObj.shorts,
                socks: kitObj.socks,
                skinTone: p.data.skinTone,
                hairColor: p.data.hairColor,
                crest: isHome ? homeTeam.crest : awayTeam.crest,
                teamShortName: isHome ? homeTeam.shortName : awayTeam.shortName,
                number: p.data.number,
                isGK: p.isGK,
              }}
              pattern={p.isGK ? 'solid' : kitObj.pattern}
              animStateRef={p.animState}
              isControlled={isCtrl}
              hasBall={ballOwnerGlobalIdx === idx}
              playerName={p.data.name}
              playerNumber={p.data.number}
              ringColor={isHome ? '#e8b84b' : '#258a55'}
            />
          </group>
        );
      })}
    </group>
  );
};
