import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FORMATIONS } from '../data/formations';
import { getTeamById, PlayerData } from '../data/teams';
import { useGameStore } from '../store/gameStore';
import { RadarDot, useMatchStore } from '../store/matchStore';
import { audioManager } from '../components/AudioManager';
import { p2pManager, useP2PStore } from '../services/p2pManager';
import { BALL_RADIUS, BallMesh } from './Ball';
import { HALF_L, HALF_W, GOAL_HALF_W, GOAL_HEIGHT } from './Pitch';
import { PlayerAnimState, PlayerModel } from './PlayerModel';
import { Officials } from './Referee';
import { virtualInput } from './virtualInput';

interface SimPlayer {
  index: number;
  team: 'home' | 'away';
  data: PlayerData;
  isGK: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotY: number;
  stamina: number;
  isMoving: boolean;
  speedRatio: number;
  kickTimer: number;
  gkDiveTimer: number;
  gkDiveDir: number;
  dribbleSkillTimer: number;
  slideTimer: number;
  headerTimer: number;
  oneTwoRunTimer: number;
  roleX: number;
  roleZ: number;
  animState: React.MutableRefObject<PlayerAnimState>;
}

export const MatchEngine: React.FC = () => {
  const { camera } = useThree();
  const screen = useGameStore((s) => s.screen);
  const returnScreen = useGameStore((s) => s.returnScreen);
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

  const isTraining = screen === 'TRAINING' || (screen === 'PAUSE' && returnScreen === 'TRAINING');
  const isPaused = screen !== 'MATCH' && screen !== 'TRAINING';

  const homeTeam = useMemo(() => getTeamById(homeTeamId), [homeTeamId]);
  const awayTeam = useMemo(() => getTeamById(awayTeamId), [awayTeamId]);
  const homeKit = homeTeam.kits[homeKitIndex] ?? homeTeam.kits[0];
  const awayKit = awayTeam.kits[awayKitIndex] ?? awayTeam.kits[0];

  const homeSquad = useMemo(() => (squads[homeTeamId] ?? homeTeam.players).slice(0, 11), [squads, homeTeamId, homeTeam]);
  const awaySquad = useMemo(() => (squads[awayTeamId] ?? awayTeam.players).slice(0, 11), [squads, awayTeamId, awayTeam]);

  const ballRef = useRef<THREE.Group>(null);
  const ballPos = useRef(new THREE.Vector3(0, BALL_RADIUS, 0));
  const ballVel = useRef(new THREE.Vector3(0, 0, 0));
  const lastTouchTeam = useRef<'home' | 'away'>('home');
  const lastTouchName = useRef<string>(homeSquad[10]?.name ?? 'Atacante');
  const lastTouchIdxRef = useRef<number>(10);
  const lastTouchWasFootPassRef = useRef<boolean>(false);
  const lastScorerTeamRef = useRef<'home' | 'away'>('home');
  const replayBufferRef = useRef<
    Array<{ ball: [number, number, number]; players: [number, number, number, number][] }>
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
  const playerGroupRefs = useRef<(THREE.Group | null)[]>([]);

  const keysRef = useRef<Record<string, boolean>>({});
  const matchPhaseRef = useRef<'regular' | 'extra' | 'penalties'>('regular');
  const halfTwoStartedRef = useRef<boolean>(false);
  const penaltySimRef = useRef<{
    stage: 'ready' | 'flight' | 'result';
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
  }>({
    stage: 'ready',
    timer: 1.0,
    home: [],
    away: [],
    homeScore: 0,
    awayScore: 0,
    turn: 'home',
    aimX: 0,
    gkDir: 1,
    scoredThisKick: false,
    winner: null,
  });
  const chargeRef = useRef<{ active: boolean; type: 'pass' | 'lob_pass' | 'shoot' | 'cross'; power: number }>({
    active: false,
    type: 'pass',
    power: 0,
  });
  const pendingKickRef = useRef<{
    type: 'pass' | 'lob_pass' | 'shoot' | 'cross';
    power: number;
    timer: number;
  } | null>(null);
  const gkHoldRef = useRef<{ idx: number; team: 'home' | 'away'; timer: number } | null>(null);
  const autoSwitchCooldownRef = useRef<number>(0);
  const p2pSyncTickRef = useRef<number>(0);
  const p2ChargeRef = useRef<{ active: boolean; type: 'pass' | 'shoot' | 'cross'; power: number }>({
    active: false,
    type: 'pass',
    power: 0,
  });

  const dribblerIdxRef = useRef<number | null>(null);
  const kickGraceTimerRef = useRef<number>(0);
  const stealCooldownRef = useRef<number>(0);
  const ballSpinRef = useRef<number>(0);
  const aimInputRef = useRef<{ x: number; z: number; aimSide: number }>({
    x: 0,
    z: 0,
    aimSide: 0,
  });

  const matchClockRef = useRef(0); // real seconds elapsed
  const goalResetTimerRef = useRef(0);
  const setPieceRef = useRef<{
    active: boolean;
    timer: number;
    spot: THREE.Vector3;
    team: 'home' | 'away';
    type: 'lateral' | 'escanteio' | 'tiro_meta' | 'falta';
  }>({
    active: false,
    timer: 0,
    spot: new THREE.Vector3(),
    team: 'home',
    type: 'lateral',
  });
  const kickoffPauseTimerRef = useRef(0);
  const radarTickRef = useRef(0);
  const aiKickCooldownRef = useRef(0);

  // Initialize 22 players
  const initialPlayers = useMemo(() => {
    const homeForm = FORMATIONS[homeFormationId];
    const awayForm = FORMATIONS[awayFormationId];
    const list: SimPlayer[] = [];

    homeForm.slots.forEach((slot, i) => {
      const startZ = i === 10 ? -1.8 : Math.min(-2.5, slot.z * (HALF_L * 0.92));
      const startX = i === 10 ? 0 : slot.x * (HALF_W * 0.88);
      list.push({
        index: i,
        team: 'home',
        data: homeSquad[i] ?? homeTeam.players[i],
        isGK: i === 0,
        pos: new THREE.Vector3(startX, 0, startZ),
        vel: new THREE.Vector3(),
        rotY: 0,
        stamina: 100,
        isMoving: false,
        speedRatio: 1,
        kickTimer: 0,
        gkDiveTimer: 0,
        gkDiveDir: 0,
        dribbleSkillTimer: 0,
        slideTimer: 0,
        headerTimer: 0,
        oneTwoRunTimer: 0,
        roleX: slot.x,
        roleZ: slot.z,
        animState: { current: { isMoving: false, speedRatio: 1, isKicking: false } },
      });
    });

    awayForm.slots.forEach((slot, i) => {
      // Mirror away team: their own goal is +HALF_L, attacking -HALF_L
      const startZ = Math.max(2.5, -slot.z * (HALF_L * 0.92));
      const startX = -slot.x * (HALF_W * 0.88);
      list.push({
        index: i,
        team: 'away',
        data: awaySquad[i] ?? awayTeam.players[i],
        isGK: i === 0,
        pos: new THREE.Vector3(startX, 0, startZ),
        vel: new THREE.Vector3(),
        rotY: Math.PI,
        stamina: 100,
        isMoving: false,
        speedRatio: 1,
        kickTimer: 0,
        gkDiveTimer: 0,
        gkDiveDir: 0,
        dribbleSkillTimer: 0,
        slideTimer: 0,
        headerTimer: 0,
        oneTwoRunTimer: 0,
        roleX: -slot.x,
        roleZ: -slot.z,
        animState: { current: { isMoving: false, speedRatio: 1, isKicking: false } },
      });
    });

    return list;
  }, [homeFormationId, awayFormationId, homeSquad, awaySquad, homeTeam, awayTeam, matchNonce]);

  useEffect(() => {
    playersRef.current = initialPlayers;
    ballPos.current.set(0, BALL_RADIUS, 0);
    ballVel.current.set(0, 0, 0);
    matchClockRef.current = 0;
    matchPhaseRef.current = 'regular';
    halfTwoStartedRef.current = false;
    goalResetTimerRef.current = 0;
    gkHoldRef.current = null;
    controlledIdxRef.current = 10;
    setControlledIdxState(10);
    setBallOwnerGlobalIdx(null);
    lastBallOwnerGlobalRef.current = null;
    useMatchStore.getState().resetMatch();
    if (!isTraining) {
      kickoffPauseTimerRef.current = 1.8;
      useMatchStore.getState().setEventBanner({
        label: 'APITA O ÁRBITRO!',
        teamShort: 'PREPARE-SE',
        color: '#facc15',
      });
      audioManager.playMatchKickoffNarration();
    } else {
      kickoffPauseTimerRef.current = 0;
      audioManager.playWhistle('short');
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.focus();
  }, [initialPlayers]);

  const resetPositionsForKickoff = (kickoffTeam: 'home' | 'away' = 'home') => {
    dribblerIdxRef.current = null;
    ballPos.current.set(0, BALL_RADIUS, 0);
    ballVel.current.set(0, 0, 0);
    const homeForm = FORMATIONS[homeFormationId];
    const awayForm = FORMATIONS[awayFormationId];
    playersRef.current.forEach((p) => {
      const slot = p.team === 'home' ? homeForm.slots[p.index] : awayForm.slots[p.index];
      if (!slot) return;
      if (p.team === 'home') {
        let x = p.index === 10 && kickoffTeam === 'home' ? 0 : slot.x * (HALF_W * 0.88);
        let z =
          p.index === 10 && kickoffTeam === 'home'
            ? -0.95
            : Math.min(-2.8, slot.z * (HALF_L * 0.92));
        // If Away is kicking off, keep all Home players outside the center circle (r >= 10.6m)
        if (kickoffTeam === 'away' && Math.hypot(x, z) < 10.6) {
          z = -10.8;
        }
        p.pos.set(x, 0, z);
        p.rotY = 0;
      } else {
        let x = p.index === 10 && kickoffTeam === 'away' ? 0 : -slot.x * (HALF_W * 0.88);
        let z =
          p.index === 10 && kickoffTeam === 'away'
            ? 0.95
            : Math.max(2.8, -slot.z * (HALF_L * 0.92));
        // If Home is kicking off, keep all Away players outside the center circle (r >= 10.6m)
        if (kickoffTeam === 'home' && Math.hypot(x, z) < 10.6) {
          z = 10.8;
        }
        p.pos.set(x, 0, z);
        p.rotY = Math.PI;
      }
      p.vel.set(0, 0, 0);
      p.isMoving = false;
      p.animState.current.isMoving = false;
    });
    controlledIdxRef.current = 10;
    setControlledIdxState(10);
  };

  // Switch to nearest outfield player to the ball for a team
  const switchPlayerForTeam = (team: 'home' | 'away') => {
    const curRef = team === 'home' ? controlledIdxRef : controlledAwayIdxRef;
    const setFn = team === 'home' ? setControlledIdxState : setControlledAwayIdxState;
    const offset = team === 'home' ? 0 : 11;

    let bestIdx = curRef.current;
    let bestDist = Infinity;
    for (let i = 1; i < 11; i++) {
      if (i === curRef.current) continue;
      const p = playersRef.current[offset + i];
      if (!p) continue;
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

  // Execute kick (pass, lob_pass, cross, one_two, or shoot)
  const executeKick = (
    player: SimPlayer,
    type: 'pass' | 'lob_pass' | 'shoot' | 'cross' | 'one_two',
    power: number
  ): boolean => {
    const horizDist = Math.hypot(
      player.pos.x - ballPos.current.x,
      player.pos.z - ballPos.current.z
    );
    const isDribbler =
      dribblerIdxRef.current !== null && playersRef.current[dribblerIdxRef.current] === player;
    if (!isDribbler && horizDist > 3.2) return false;

    // Header / chest check if ball is in the air
    const isHeaderOrChest = ballPos.current.y >= 0.72 && ballPos.current.y <= 2.95;
    if (isHeaderOrChest) {
      player.headerTimer = 0.42;
    }

    dribblerIdxRef.current = null;
    kickGraceTimerRef.current = 0.28;
    player.kickTimer = 0.25;
    audioManager.playKick(power);
    lastTouchTeam.current = player.team;
    lastTouchName.current = player.data.name;
    const kIdx = playersRef.current.indexOf(player);
    if (kIdx >= 0) lastTouchIdxRef.current = kIdx;
    lastTouchWasFootPassRef.current = !player.isGK && !isHeaderOrChest && type !== 'shoot';

    if (type === 'pass' || type === 'one_two') {
      const facing = new THREE.Vector3(Math.sin(player.rotY), 0, Math.cos(player.rotY));
      let bestTarget: SimPlayer | null = null;
      let bestScore = -Infinity;

      playersRef.current.forEach((mate) => {
        if (mate.team !== player.team || mate.index === player.index) return;
        const toMate = mate.pos.clone().sub(player.pos);
        const dist = toMate.length();
        if (dist < 2 || dist > 55) return;
        toMate.normalize();
        const align = facing.dot(toMate);
        const distPenalty = power > 0.55 ? dist * 0.012 : dist * 0.032;
        const score = align * 2.5 - distPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = mate;
        }
      });

      const dir = bestTarget
        ? (bestTarget as SimPlayer).pos.clone().sub(ballPos.current).setY(0).normalize()
        : facing;

      // Ground pass: short tap = controlled pass, long hold = fast long ground pass
      const speed = 10 + power * 24;
      ballSpinRef.current = 0;
      ballVel.current.set(dir.x * speed, 0.25 + power * 0.9, dir.z * speed);

      if (type === 'one_two' && bestTarget && player.team === 'home') {
        player.oneTwoRunTimer = 2.6;
        controlledIdxRef.current = (bestTarget as SimPlayer).index;
        setControlledIdxState((bestTarget as SimPlayer).index);
      }
    } else if (type === 'lob_pass') {
      // Passe longo alto / lançamento por cima da zaga baseado na força
      const attackDirZ = player.team === 'home' ? 1 : -1;
      const facing = new THREE.Vector3(Math.sin(player.rotY), 0, Math.cos(player.rotY));
      let bestTarget: SimPlayer | null = null;
      let bestScore = -Infinity;

      playersRef.current.forEach((mate) => {
        if (mate.team !== player.team || mate.isGK || mate.index === player.index) return;
        const toMate = mate.pos.clone().sub(player.pos);
        const dist = toMate.length();
        if (dist < 8 || dist > 72) return;
        const ahead = (mate.pos.z - player.pos.z) * attackDirZ;
        toMate.normalize();
        const align = facing.dot(toMate);
        const score = align * 2.2 + ahead * 0.08 + dist * 0.03;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = mate;
        }
      });

      const dir = bestTarget
        ? (bestTarget as SimPlayer).pos
            .clone()
            .add(new THREE.Vector3(0, 0, attackDirZ * 3.5))
            .sub(ballPos.current)
            .setY(0)
            .normalize()
        : facing;

      const speed = 14 + power * 20;
      player.rotY = Math.atan2(dir.x, dir.z);
      ballSpinRef.current = 0;
      ballVel.current.set(dir.x * speed, 7.2 + power * 6.8, dir.z * speed);
    } else if (type === 'cross') {
      // Cruzamento alto na área para cabeceio, escanteios e faltas
      const attackDirZ = player.team === 'home' ? 1 : -1;
      const inAttackingWing =
        Math.abs(player.pos.x) > 7 &&
        (player.team === 'home' ? player.pos.z > 2 : player.pos.z < -2);

      let bestForwardMate: SimPlayer | null = null;
      let bestForwardScore = -Infinity;
      playersRef.current.forEach((mate) => {
        if (mate.team !== player.team || mate.isGK || mate.index === player.index) return;
        const ahead = (mate.pos.z - player.pos.z) * attackDirZ;
        if (ahead > 1 || inAttackingWing) {
          const score = ahead + (inAttackingWing ? (11 - Math.abs(mate.pos.x)) * 2.2 : 0);
          if (score > bestForwardScore) {
            bestForwardScore = score;
            bestForwardMate = mate;
          }
        }
      });

      const boxZ = player.team === 'home' ? HALF_L - 8.5 : -HALF_L + 8.5;
      let targetPoint = new THREE.Vector3(
        inAttackingWing ? 0 : THREE.MathUtils.clamp(player.pos.x * 0.35, -12, 12),
        0,
        inAttackingWing ? boxZ : THREE.MathUtils.clamp(player.pos.z + attackDirZ * 24, -HALF_L + 6, HALF_L - 6)
      );

      if (bestForwardMate) {
        const mate = bestForwardMate as SimPlayer;
        targetPoint = new THREE.Vector3(
          mate.pos.x * (inAttackingWing ? 0.45 : 0.85),
          0,
          THREE.MathUtils.clamp(mate.pos.z + attackDirZ * 3.2, -HALF_L + 5.5, HALF_L - 5.5)
        );
      }

      const toTarget = targetPoint.sub(ballPos.current).setY(0);
      const dist = Math.max(4, toTarget.length());
      const dir = toTarget.normalize();
      const speed = THREE.MathUtils.clamp(dist * (0.56 + power * 0.24), 14, 27);

      player.rotY = Math.atan2(dir.x, dir.z);
      ballSpinRef.current = inAttackingWing ? Math.sign(player.pos.x) * -(2.4 + power * 2.8) : 0;
      ballVel.current.set(dir.x * speed, 7.8 + power * 6.2, dir.z * speed);
    } else {
      // Driven Shot: stronger power = higher horizontal impulse & straighter rocket trajectory
      const targetZ = player.team === 'home' ? HALF_L : -HALF_L;
      const aimSide =
        player.team === 'home' && player.index === controlledIdxRef.current
          ? THREE.MathUtils.clamp(aimInputRef.current.aimSide, -1, 1)
          : (Math.random() - 0.5) * 1.6;

      const aimX = aimSide * (GOAL_HALF_W - 0.32);
      const targetY =
        power < 0.35
          ? 0.28
          : power < 0.72
          ? 0.85 + (power - 0.35) * 1.4
          : Math.min(GOAL_HEIGHT - 0.25, 1.42 + (power - 0.72) * 1.25);

      const dx = aimX - ballPos.current.x;
      const dz = targetZ - ballPos.current.z;
      const horizDist = Math.max(2, Math.hypot(dx, dz));
      const shotStatMult = 0.9 + (player.data.shooting / 100) * 0.26;
      const speed = (18 + power * 25) * shotStatMult;
      const flightTime = horizDist / speed;

      const g = 24;
      const yVel = THREE.MathUtils.clamp(
        (targetY - ballPos.current.y + 0.5 * g * flightTime * flightTime) / flightTime,
        0.35,
        11.5
      );

      player.rotY = Math.atan2(dx, dz);
      ballSpinRef.current = THREE.MathUtils.clamp(-aimSide * (2.6 + power * 3.0), -5.0, 5.0);
      ballVel.current.set((dx / horizDist) * speed, yVel, (dz / horizDist) * speed);
      useMatchStore.getState().addShot(player.team);
    }
    return true;
  };

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        const state = useGameStore.getState();
        if (state.screen === 'MATCH') setScreen('PAUSE', 'MATCH');
        else if (state.screen === 'TRAINING') setScreen('PAUSE', 'TRAINING');
        else if (state.screen === 'PAUSE') {
          setScreen(state.returnScreen === 'TRAINING' ? 'TRAINING' : 'MATCH');
        }
        return;
      }
      const curScreen = useGameStore.getState().screen;
      if (curScreen !== 'MATCH' && curScreen !== 'TRAINING') return;

      if (curScreen === 'TRAINING' && e.code === 'KeyR') {
        dribblerIdxRef.current = null;
        ballPos.current.set(0, BALL_RADIUS, 26);
        ballVel.current.set(0, 0, 0);
        const ctrl = playersRef.current[controlledIdxRef.current];
        if (ctrl) {
          ctrl.pos.set(0, 0, 24.2);
          ctrl.rotY = 0;
        }
        return;
      }

      keysRef.current[e.code] = true;

      if (e.code === 'KeyQ') {
        switchPlayer();
      }
      if (e.code === 'KeyV') {
        const ctrl = playersRef.current[controlledIdxRef.current];
        if (ctrl && ctrl.dribbleSkillTimer <= 0) {
          ctrl.dribbleSkillTimer = 0.36;
          stealCooldownRef.current = 0.45;
          // Quick lateral feint + speed burst
          const sideAngle = ctrl.rotY + (Math.random() > 0.5 ? Math.PI / 3 : -Math.PI / 3);
          ctrl.pos.x = THREE.MathUtils.clamp(ctrl.pos.x + Math.sin(sideAngle) * 1.1, -HALF_W + 0.8, HALF_W - 0.8);
          ctrl.pos.z = THREE.MathUtils.clamp(ctrl.pos.z + Math.cos(sideAngle) * 1.1, -HALF_L + 0.8, HALF_L - 0.8);
        }
      }
      if (e.code === 'KeyC') {
        const cur = useGameStore.getState().options.cameraMode;
        const next =
          cur === 'broadcast' ? 'third_person' : cur === 'third_person' ? 'first_person' : 'broadcast';
        useGameStore.getState().updateOptions({ cameraMode: next });
      }

      if (e.code === 'KeyT') {
        const ctrl = playersRef.current[controlledIdxRef.current];
        if (ctrl) executeKick(ctrl, 'one_two', 0.55);
      }

      if ((e.code === 'Space' || e.code === 'KeyX') && !chargeRef.current.active) {
        const ctrl = playersRef.current[controlledIdxRef.current];
        const curDribbler =
          dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
        const canPass =
          dribblerIdxRef.current === controlledIdxRef.current ||
          (ctrl &&
            ctrl.pos.distanceTo(ballPos.current) < 5.0 &&
            (!curDribbler || curDribbler.team === 'home'));
        if (canPass) {
          chargeRef.current = { active: true, type: 'pass', power: 0.08 };
        } else if (ctrl && stealCooldownRef.current <= 0) {
          const distToBall = ctrl.pos.distanceTo(ballPos.current);
          const toBall = ballPos.current.clone().sub(ctrl.pos).setY(0);
          if (toBall.length() > 0.1) {
            toBall.normalize();
            ctrl.rotY = Math.atan2(toBall.x, toBall.z);
          }
          if (distToBall >= 3.2 && ctrl.slideTimer <= 0) {
            ctrl.slideTimer = 0.44;
          } else {
            if (toBall.length() > 0.1) {
              ctrl.pos.x = THREE.MathUtils.clamp(ctrl.pos.x + toBall.x * 0.9, -HALF_W + 0.6, HALF_W - 0.6);
              ctrl.pos.z = THREE.MathUtils.clamp(ctrl.pos.z + toBall.z * 0.9, -HALF_L + 0.6, HALF_L - 0.6);
            }
            if (ctrl.pos.distanceTo(ballPos.current) < 2.2) {
              dribblerIdxRef.current = controlledIdxRef.current;
              stealCooldownRef.current = 0.4;
              audioManager.playKick(0.35);
            }
          }
        }
      }
      if (e.code === 'KeyG' && !chargeRef.current.active) {
        chargeRef.current = { active: true, type: 'lob_pass', power: 0.08 };
      }
      if ((e.code === 'KeyF' || e.code === 'KeyZ') && !chargeRef.current.active) {
        chargeRef.current = { active: true, type: 'cross', power: 0.08 };
      }
      if ((e.code === 'ShiftLeft' || e.code === 'KeyK') && !chargeRef.current.active) {
        const ctrl = playersRef.current[controlledIdxRef.current];
        const curDribbler =
          dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
        const canShoot =
          dribblerIdxRef.current === controlledIdxRef.current ||
          (ctrl &&
            ctrl.pos.distanceTo(ballPos.current) < 6.5 &&
            (!curDribbler || curDribbler.team === 'home'));
        if (canShoot) {
          chargeRef.current = { active: true, type: 'shoot', power: 0.08 };
        } else if (ctrl && ctrl.slideTimer <= 0) {
          ctrl.slideTimer = 0.42;
          const toBall = ballPos.current.clone().sub(ctrl.pos).setY(0);
          if (toBall.length() > 0.2 && toBall.length() < 5) {
            toBall.normalize();
            ctrl.rotY = Math.atan2(toBall.x, toBall.z);
          }
        }
      }

      // P2 Keyboard Actions (in 1P vs 2P mode)
      if (useGameStore.getState().matchMode === '1P_2P') {
        if (e.code === 'Slash' || e.code === 'Numpad3') {
          switchPlayerForTeam('away');
        }
        if ((e.code === 'KeyM' || e.code === 'Numpad0') && !p2ChargeRef.current.active) {
          p2ChargeRef.current = { active: true, type: 'pass', power: 0.08 };
        }
        if ((e.code === 'Comma' || e.code === 'Numpad1') && !p2ChargeRef.current.active) {
          p2ChargeRef.current = { active: true, type: 'shoot', power: 0.08 };
        }
        if ((e.code === 'Period' || e.code === 'Numpad2') && !p2ChargeRef.current.active) {
          p2ChargeRef.current = { active: true, type: 'cross', power: 0.08 };
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      const fireOrQueueP1 = (type: 'pass' | 'lob_pass' | 'shoot' | 'cross', power: number) => {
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
          // Arm one-timer (chute/passe de primeira) so it fires the instant the player reaches the ball!
          pendingKickRef.current = { type, power, timer: 1.4 };
        }
      };

      if (
        (e.code === 'Space' || e.code === 'KeyX') &&
        chargeRef.current.active &&
        chargeRef.current.type === 'pass'
      ) {
        fireOrQueueP1('pass', chargeRef.current.power);
        chargeRef.current.active = false;
        useMatchStore.getState().setKickPower(0);
      }
      if (
        e.code === 'KeyG' &&
        chargeRef.current.active &&
        chargeRef.current.type === 'lob_pass'
      ) {
        fireOrQueueP1('lob_pass', chargeRef.current.power);
        chargeRef.current.active = false;
        useMatchStore.getState().setKickPower(0);
      }
      if (
        (e.code === 'KeyF' || e.code === 'KeyZ') &&
        chargeRef.current.active &&
        chargeRef.current.type === 'cross'
      ) {
        fireOrQueueP1('cross', chargeRef.current.power);
        chargeRef.current.active = false;
        useMatchStore.getState().setKickPower(0);
      }
      if (
        (e.code === 'ShiftLeft' || e.code === 'KeyK') &&
        chargeRef.current.active &&
        chargeRef.current.type === 'shoot'
      ) {
        fireOrQueueP1('shoot', chargeRef.current.power);
        chargeRef.current.active = false;
        useMatchStore.getState().setKickPower(0);
      }

      // P2 release
      if (useGameStore.getState().matchMode === '1P_2P') {
        const p2 = playersRef.current[11 + controlledAwayIdxRef.current];
        if ((e.code === 'KeyM' || e.code === 'Numpad0') && p2ChargeRef.current.active && p2ChargeRef.current.type === 'pass') {
          if (p2) executeKick(p2, 'pass', p2ChargeRef.current.power);
          p2ChargeRef.current.active = false;
        }
        if ((e.code === 'Comma' || e.code === 'Numpad1') && p2ChargeRef.current.active && p2ChargeRef.current.type === 'shoot') {
          if (p2) executeKick(p2, 'shoot', p2ChargeRef.current.power);
          p2ChargeRef.current.active = false;
        }
        if ((e.code === 'Period' || e.code === 'Numpad2') && p2ChargeRef.current.active && p2ChargeRef.current.type === 'cross') {
          if (p2) executeKick(p2, 'cross', p2ChargeRef.current.power);
          p2ChargeRef.current.active = false;
        }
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
    const ctrlPlayer = playersRef.current[controlledIdxRef.current];
    const camMode = useGameStore.getState().options.cameraMode;

    // Camera tracking (Broadcast, 3rd Person, or 1st Person)
    if (camMode === 'first_person' && ctrlPlayer) {
      const lookDirX = Math.sin(ctrlPlayer.rotY);
      const lookDirZ = Math.cos(ctrlPlayer.rotY);
      const eyePos = new THREE.Vector3(
        ctrlPlayer.pos.x + lookDirX * 0.22,
        1.65,
        ctrlPlayer.pos.z + lookDirZ * 0.22
      );
      camera.position.lerp(eyePos, 0.35);
      camera.lookAt(
        ctrlPlayer.pos.x + lookDirX * 12,
        1.2,
        ctrlPlayer.pos.z + lookDirZ * 12
      );
    } else if (camMode === 'third_person' && ctrlPlayer) {
      // Chase camera behind the controlled player, angled slightly toward opponent goal (+Z)
      const camOffsetZ = -7.5;
      const camTarget = new THREE.Vector3(
        ctrlPlayer.pos.x * 0.88,
        4.2,
        ctrlPlayer.pos.z + camOffsetZ
      );
      camera.position.lerp(camTarget, 0.12);
      const lookX = THREE.MathUtils.lerp(ctrlPlayer.pos.x, ballPos.current.x, 0.35);
      const lookZ = THREE.MathUtils.lerp(ctrlPlayer.pos.z + 6, ballPos.current.z, 0.35);
      camera.lookAt(lookX, 0.9, lookZ);
    } else {
      // Broadcast TV camera tracking BOTH controlled player and ball across the pitch
      const isMobile = useGameStore.getState().deviceProfile.isMobile;
      const focusX = ctrlPlayer
        ? THREE.MathUtils.lerp(ctrlPlayer.pos.x, ballPos.current.x, 0.45)
        : ballPos.current.x;
      const focusZ = ctrlPlayer
        ? THREE.MathUtils.lerp(ctrlPlayer.pos.z, ballPos.current.z, 0.55)
        : ballPos.current.z;

      const camTargetZ = THREE.MathUtils.clamp(focusZ * (isMobile ? 0.88 : 0.78), isMobile ? -44 : -36, isMobile ? 44 : 36);
      const baseDist = isMobile ? -22 : -36;
      const camHeight = isMobile ? 13.5 : 21;
      const camTargetX = THREE.MathUtils.clamp(baseDist + focusX * 0.55, isMobile ? -34 : -52, isMobile ? -10 : -16);
      camera.position.lerp(new THREE.Vector3(camTargetX, camHeight, camTargetZ), 0.12);
      camera.lookAt(focusX * 0.68, 0.6, focusZ * 0.9);
    }

    if (isPaused) return;

    // Pre-kickoff / post-goal whistle pause
    if (kickoffPauseTimerRef.current > 0) {
      kickoffPauseTimerRef.current -= dt;
      if (ballRef.current) ballRef.current.position.copy(ballPos.current);
      playersRef.current.forEach((p, i) => {
        const g = playerGroupRefs.current[i];
        if (g) {
          g.position.copy(p.pos);
          g.rotation.y = p.rotY;
        }
      });
      if (kickoffPauseTimerRef.current <= 0) {
        store.setEventBanner(null);
        audioManager.playWhistle('kickoff');
      }
      return;
    }

    // Goal celebration run (8.0s -> 5.8s) + Goal Replay (5.8s -> 0s)
    if (goalResetTimerRef.current > 0) {
      goalResetTimerRef.current -= dt;

      // Allow skipping only during the Replay phase via Skip button or Enter
      const skipRequested =
        store.skipReplayNonce !== lastSkipNonceRef.current ||
        keysRef.current['Enter'];
      if (skipRequested && goalResetTimerRef.current < 5.2) {
        lastSkipNonceRef.current = store.skipReplayNonce;
        keysRef.current['Enter'] = false;
        goalResetTimerRef.current = 0;
      }

      if (goalResetTimerRef.current > 5.8) {
        // Phase 1: Scorer celebrates, conceding GK lands & walks sadly back to goal, opponents walk head-down
        const scorer = playersRef.current[lastTouchIdxRef.current];
        const cornerX = scorer ? (scorer.pos.x >= 0 ? 1 : -1) * (HALF_W - 4) : HALF_W - 4;
        const cornerZ =
          (scorer?.team ?? lastScorerTeamRef.current) === 'home' ? HALF_L - 4 : -HALF_L + 4;

        playersRef.current.forEach((p, idx) => {
          const g = playerGroupRefs.current[idx];
          if (p.gkDiveTimer > 0) {
            p.gkDiveTimer = Math.max(0, p.gkDiveTimer - dt);
          }
          p.slideTimer = 0;

          let sadBow = 0;
          if (idx === lastTouchIdxRef.current) {
            // Scorer sprints to corner
            const dx = cornerX - p.pos.x;
            const dz = cornerZ - p.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.6) {
              p.pos.x += (dx / d) * 8.2 * dt;
              p.pos.z += (dz / d) * 8.2 * dt;
              p.rotY = Math.atan2(dx, dz);
              p.isMoving = true;
              p.animState.current.isMoving = true;
              p.animState.current.speedRatio = 1.35;
            }
          } else if (p.team === lastScorerTeamRef.current && !p.isGK && scorer) {
            // Teammates run toward scorer
            const dx = scorer.pos.x - p.pos.x;
            const dz = scorer.pos.z - p.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 3.0) {
              p.pos.x += (dx / d) * 5.8 * dt;
              p.pos.z += (dz / d) * 5.8 * dt;
              p.rotY = Math.atan2(dx, dz);
              p.isMoving = true;
              p.animState.current.isMoving = true;
              p.animState.current.speedRatio = 1.05;
            }
          } else if (p.team !== lastScorerTeamRef.current) {
            // Conceding team: GK lands from dive & walks back to goal; outfielders walk head-down to midfield
            sadBow = p.gkDiveTimer > 0 ? 0 : 0.18;
            if (p.gkDiveTimer <= 0) {
              const targetX = p.isGK ? 0 : p.pos.x * 0.7;
              const targetZ = p.isGK ? (p.team === 'home' ? -HALF_L + 1.5 : HALF_L - 1.5) : 0;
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
            const diveArc = p.isGK && p.gkDiveTimer > 0 ? Math.sin((p.gkDiveTimer / 0.55) * Math.PI) * 0.28 : 0;
            g.position.set(p.pos.x, diveArc, p.pos.z);
            g.rotation.y = p.rotY;
            g.rotation.z = p.isGK && p.gkDiveTimer > 0 ? -p.gkDiveDir * 0.65 : 0;
            g.rotation.x = sadBow;
          }
        });

        if (scorer) {
          camera.position.lerp(
            new THREE.Vector3(scorer.pos.x - 10, 4.5, scorer.pos.z - (scorer.team === 'home' ? 8 : -8)),
            0.09
          );
          camera.lookAt(scorer.pos.x, 1.2, scorer.pos.z);
        }
      } else if (goalResetTimerRef.current > 0 && replayBufferRef.current.length > 0) {
        // Phase 2: Slow-motion Goal Replay!
        if (!store.replayActive) store.setReplayActive(true);
        replayPlaybackIdxRef.current = Math.min(
          replayBufferRef.current.length - 1,
          replayPlaybackIdxRef.current + dt * 24
        );
        const frame = replayBufferRef.current[Math.floor(replayPlaybackIdxRef.current)];
        if (frame) {
          ballPos.current.set(frame.ball[0], frame.ball[1], frame.ball[2]);
          if (ballRef.current) ballRef.current.position.copy(ballPos.current);
          frame.players.forEach((pd, i) => {
            const g = playerGroupRefs.current[i];
            const pl = playersRef.current[i];
            if (pl) {
              pl.pos.set(pd[0], 0, pd[1]);
              pl.rotY = pd[2];
              pl.animState.current.isMoving = pd[3] === 1;
            }
            if (g) {
              g.position.set(pd[0], 0, pd[1]);
              g.rotation.y = pd[2];
            }
          });
          camera.position.lerp(
            new THREE.Vector3(ballPos.current.x - 14, 7.5, ballPos.current.z * 0.85),
            0.12
          );
          camera.lookAt(ballPos.current.x, 0.8, ballPos.current.z);
        }
      }

      // Keep ball bouncing inside the goal net during Phase 1
      if (goalResetTimerRef.current > 5.8) {
        ballVel.current.y -= 22 * dt;
        ballPos.current.addScaledVector(ballVel.current, dt);
        if (ballPos.current.y <= BALL_RADIUS) {
          ballPos.current.y = BALL_RADIUS;
          ballVel.current.y = Math.abs(ballVel.current.y) > 1.2 ? -ballVel.current.y * 0.35 : 0;
          ballVel.current.x *= 0.85;
          ballVel.current.z *= 0.85;
        }
        const goalSign = ballPos.current.z >= 0 ? 1 : -1;
        const maxNetZ = HALF_L + 1.85;
        if (Math.abs(ballPos.current.z) > maxNetZ) {
          ballPos.current.z = goalSign * maxNetZ;
          ballVel.current.z = -ballVel.current.z * 0.2;
        }
        if (Math.abs(ballPos.current.x) > GOAL_HALF_W - BALL_RADIUS) {
          ballPos.current.x = Math.sign(ballPos.current.x) * (GOAL_HALF_W - BALL_RADIUS);
          ballVel.current.x = -ballVel.current.x * 0.25;
        }
        if (ballPos.current.y > GOAL_HEIGHT - BALL_RADIUS) {
          ballPos.current.y = GOAL_HEIGHT - BALL_RADIUS;
          ballVel.current.y = -Math.abs(ballVel.current.y) * 0.25;
        }
        if (ballRef.current) {
          ballRef.current.position.copy(ballPos.current);
        }
      }

      if (goalResetTimerRef.current <= 0) {
        store.setReplayActive(false);
        store.clearGoalBanner();
        const kickoffTeam = lastScorerTeamRef.current === 'home' ? 'away' : 'home';
        resetPositionsForKickoff(kickoffTeam);
        kickoffPauseTimerRef.current = 1.4;
        store.setEventBanner({
          label: 'SAÍDA DE BOLA',
          teamShort: kickoffTeam === 'home' ? homeTeam.shortName : awayTeam.shortName,
          color: kickoffTeam === 'home' ? '#facc15' : '#38bdf8',
        });
      }
      return;
    }

    // Set-piece pause (Lateral / Escanteio / Tiro de Meta)
    if (setPieceRef.current.active) {
      const sp = setPieceRef.current;
      sp.timer -= dt;
      ballPos.current.copy(sp.spot);
      ballVel.current.set(0, 0, 0);
      if (ballRef.current) ballRef.current.position.copy(ballPos.current);

      const taker =
        sp.type === 'tiro_meta'
          ? playersRef.current.find((p) => p.team === sp.team && p.isGK)
          : playersRef.current.find((p) => p.team === sp.team && !p.isGK && p.index === 8) ??
            playersRef.current.find((p) => p.team === sp.team && !p.isGK);

      if (taker) {
        taker.pos.set(sp.spot.x, 0, sp.spot.z);
        if (sp.type === 'lateral') {
          taker.animState.current.isThrowIn = true;
          ballPos.current.set(
            taker.pos.x + Math.sin(taker.rotY) * 0.1,
            1.92,
            taker.pos.z + Math.cos(taker.rotY) * 0.1
          );
          if (ballRef.current) ballRef.current.position.copy(ballPos.current);
        } else {
          taker.animState.current.isThrowIn = false;
        }
        if (sp.team === 'home') {
          // Allow player to aim the set piece with movement stick / keys
          const keys = keysRef.current;
          const p1Scheme = useGameStore.getState().options.p1Scheme;
          let rawUpDown = 0;
          let rawLeftRight = 0;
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

          if (Math.abs(rawUpDown) > 0.1 || Math.abs(rawLeftRight) > 0.1) {
            let aimX = rawUpDown;
            let aimZ = rawLeftRight;
            if (camMode !== 'broadcast') {
              const camDir = new THREE.Vector3();
              camera.getWorldDirection(camDir);
              camDir.y = 0;
              if (camDir.lengthSq() < 0.001) camDir.set(0, 0, 1);
              camDir.normalize();
              const camRight = new THREE.Vector3(-camDir.z, 0, camDir.x);
              aimX = camDir.x * rawUpDown + camRight.x * rawLeftRight;
              aimZ = camDir.z * rawUpDown + camRight.z * rawLeftRight;
            }
            taker.rotY = Math.atan2(aimX, aimZ);
          }

          // Charge power from virtualInput or keyboard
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
            chargeRef.current = { active: true, type, power: 0.15 };
          }
          if (chargeRef.current.active) {
            chargeRef.current.power = Math.min(1, chargeRef.current.power + dt * 1.05);
            store.setKickPower(chargeRef.current.power);
          }

          // Check manual release (virtual or keyboard)
          const manualRelease =
            virtualInput.passJustReleased ||
            virtualInput.lobPassJustReleased ||
            virtualInput.shootJustReleased ||
            virtualInput.crossJustReleased;

          if (manualRelease) {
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

            const pwr = chargeRef.current.active ? chargeRef.current.power : 0.65;
            chargeRef.current.active = false;
            store.setKickPower(0);

            sp.active = false;
            store.setEventBanner(null);
            audioManager.playWhistle(false);

            // Launch set-piece kick or two-handed throw-in along aimed direction
            const dirX = Math.sin(taker.rotY);
            const dirZ = Math.cos(taker.rotY);
            const wasThrowIn = sp.type === 'lateral';
            taker.animState.current.isThrowIn = false;
            taker.kickTimer = wasThrowIn ? 0 : 0.28;
            audioManager.playKick(wasThrowIn ? 0.35 : pwr);
            lastTouchTeam.current = 'home';
            lastTouchName.current = taker.data.name;
            const tIdx = playersRef.current.indexOf(taker);
            if (tIdx >= 0) lastTouchIdxRef.current = tIdx;

            if (wasThrowIn) {
              ballPos.current.set(taker.pos.x + dirX * 0.45, 1.85, taker.pos.z + dirZ * 0.45);
              const spd = 10 + pwr * 12;
              ballVel.current.set(dirX * spd, 3.8 + pwr * 2.4, dirZ * spd);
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

      // Update player visuals while waiting on set piece
      playersRef.current.forEach((p, i) => {
        const g = playerGroupRefs.current[i];
        if (g) {
          g.position.copy(p.pos);
          g.rotation.y = p.rotY;
        }
      });

      if (sp.timer <= 0) {
        sp.active = false;
        chargeRef.current.active = false;
        store.setKickPower(0);
        store.setEventBanner(null);
        audioManager.playWhistle(false);

        if (taker) {
          taker.animState.current.isThrowIn = false;
          const inXDir = sp.spot.x > 0 ? -1 : 1;
          const inZDir = sp.team === 'home' ? 1 : -1;
          if (sp.type === 'escanteio') {
            ballVel.current.set(inXDir * 14, 8.5, -Math.sign(sp.spot.z) * 10);
          } else if (sp.type === 'tiro_meta') {
            ballVel.current.set((Math.random() - 0.5) * 8, 7.0, inZDir * 22);
          } else if (sp.type === 'lateral') {
            ballPos.current.set(taker.pos.x + inXDir * 0.45, 1.85, taker.pos.z);
            ballVel.current.set(inXDir * 11, 4.2, inZDir * 6);
          } else {
            ballVel.current.set(inXDir * 11, 2.5, inZDir * 6);
          }
          kickGraceTimerRef.current = 0.25;
        }
      }
      return;
    }

    // Match Clock (paused in Training mode)
    if (!isTraining) {
      const totalRealSeconds = options.matchDurationMinutes * 60;

      if (matchPhaseRef.current === 'penalties') {
        const pen = penaltySimRef.current;
        pen.timer -= dt;
        const gk = playersRef.current.find((p) => p.team === 'away' && p.isGK);
        const kicker = playersRef.current.find((p) => p.team === (pen.turn === 'home' ? 'home' : 'away') && !p.isGK);

        if (pen.stage === 'ready') {
          ballPos.current.set(0, BALL_RADIUS, HALF_L - 11);
          ballVel.current.set(0, 0, 0);
          if (gk) {
            gk.pos.set(0, 0, HALF_L - 0.65);
            gk.rotY = Math.PI;
            gk.gkDiveTimer = 0;
          }
          if (kicker) {
            kicker.pos.set(0, 0, HALF_L - 12.2);
            kicker.rotY = 0;
          }

          const manualKick =
            pen.turn === 'home' &&
            (keysRef.current['ShiftLeft'] || keysRef.current['KeyK'] || keysRef.current['Space']);

          if (manualKick || pen.timer <= 0) {
            const aimChoices = [-2.45, -1.35, 0, 1.35, 2.45];
            pen.aimX = aimChoices[Math.floor(Math.random() * aimChoices.length)];
            pen.gkDir = Math.random() < 0.5 ? -1 : 1;
            const speed = 26 + Math.random() * 5;
            const dx = pen.aimX;
            const dz = 11;
            const len = Math.hypot(dx, dz);
            ballVel.current.set((dx / len) * speed, 2.4 + Math.random() * 1.4, (dz / len) * speed);
            audioManager.playKick(0.85);
            if (gk) {
              gk.gkDiveTimer = 0.75;
              gk.gkDiveDir = pen.gkDir;
            }
            if (kicker) {
              kicker.kickTimer = 0.35;
            }
            pen.stage = 'flight';
            pen.timer = 0.95;
            pen.scoredThisKick = false;
          }
        } else if (pen.stage === 'flight') {
          ballVel.current.y -= 14 * dt;
          ballPos.current.addScaledVector(ballVel.current, dt);
          if (ballPos.current.y < BALL_RADIUS) {
            ballPos.current.y = BALL_RADIUS;
            ballVel.current.y = Math.abs(ballVel.current.y) * 0.4;
          }
          if (gk && gk.gkDiveTimer > 0) {
            gk.gkDiveTimer = Math.max(0, gk.gkDiveTimer - dt);
            gk.pos.x = THREE.MathUtils.clamp(gk.pos.x + gk.gkDiveDir * 5.2 * dt, -GOAL_HALF_W + 0.5, GOAL_HALF_W - 0.5);
          }

          if (ballPos.current.z >= HALF_L - 0.4 && !pen.scoredThisKick) {
            const gkSaved = gk && Math.abs(ballPos.current.x - gk.pos.x) < 1.15;
            const inGoal = Math.abs(ballPos.current.x) < GOAL_HALF_W - 0.2 && !gkSaved;
            pen.scoredThisKick = true;

            if (inGoal) {
              if (pen.turn === 'home') {
                pen.home.push('goal');
                pen.homeScore++;
              } else {
                pen.away.push('goal');
                pen.awayScore++;
              }
              audioManager.playGoalRoar(pen.turn === 'home');
              store.setEventBanner({
                label: 'GOL DE PÊNALTI!',
                teamShort: pen.turn === 'home' ? homeTeam.shortName : awayTeam.shortName,
                color: '#4ade80',
              });
            } else {
              if (pen.turn === 'home') pen.home.push('miss');
              else pen.away.push('miss');
              audioManager.playWhistle(false);
              store.setEventBanner({
                label: gkSaved ? 'DEFENDEU O GOLEIRO!' : 'PRA FORA!',
                teamShort: pen.turn === 'home' ? homeTeam.shortName : awayTeam.shortName,
                color: '#ef4444',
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

            store.setPenalties({
              home: [...pen.home],
              away: [...pen.away],
              homeScore: pen.homeScore,
              awayScore: pen.awayScore,
              turn: pen.turn,
              winner: pen.winner,
            });
            pen.stage = 'result';
            pen.timer = 1.4;
          } else if (pen.timer <= 0) {
            pen.stage = 'result';
            pen.timer = 1.1;
          }
        } else if (pen.stage === 'result') {
          if (pen.timer <= 0) {
            if (pen.winner) {
              audioManager.playWhistle(true);
              setScreen('POST_MATCH');
              return;
            }
            pen.turn = pen.turn === 'home' ? 'away' : 'home';
            pen.stage = 'ready';
            pen.timer = 1.2;
            store.setEventBanner({
              label: `PÊNALTI • ${pen.turn === 'home' ? homeTeam.shortName : awayTeam.shortName}`,
              teamShort: pen.turn === 'home' ? homeTeam.shortName : awayTeam.shortName,
              color: pen.turn === 'home' ? '#facc15' : '#38bdf8',
            });
          }
        }

        if (ballRef.current) {
          ballRef.current.position.copy(ballPos.current);
        }
        playersRef.current.forEach((p, i) => {
          const g = playerGroupRefs.current[i];
          if (g) {
            g.position.copy(p.pos);
            g.rotation.y = p.rotY;
          }
        });
        return;
      }

      matchClockRef.current += dt;

      if (matchPhaseRef.current === 'regular') {
        const targetVirtualTotal = options.matchHalves === 1 ? 45 * 60 : 90 * 60;
        const virtualSeconds = (matchClockRef.current / totalRealSeconds) * targetVirtualTotal;
        const half: 1 | 2 = options.matchHalves === 2 && virtualSeconds >= 45 * 60 ? 2 : 1;
        store.setElapsedSeconds(virtualSeconds, half);

        if (half === 2 && !halfTwoStartedRef.current) {
          halfTwoStartedRef.current = true;
          audioManager.playWhistle('long');
          resetPositionsForKickoff();
          kickoffPauseTimerRef.current = 1.7;
          store.setEventBanner({ label: '2º TEMPO', teamShort: 'PREPARE-SE', color: '#facc15' });
          return;
        }

        if (matchClockRef.current >= totalRealSeconds) {
          const isTied = store.homeScore === store.awayScore;
          if (isTied && options.extraTimeEnabled) {
            matchPhaseRef.current = 'extra';
            matchClockRef.current = 0;
            audioManager.playWhistle('long');
            resetPositionsForKickoff();
            kickoffPauseTimerRef.current = 1.7;
            store.setEventBanner({ label: 'PRORROGAÇÃO', teamShort: 'PREPARE-SE', color: '#facc15' });
            return;
          }
          if (isTied && options.penaltiesEnabled) {
            matchPhaseRef.current = 'penalties';
            penaltySimRef.current = {
              stage: 'ready',
              timer: 1.4,
              home: [],
              away: [],
              homeScore: 0,
              awayScore: 0,
              turn: 'home',
              aimX: 0,
              gkDir: 1,
              scoredThisKick: false,
              winner: null,
            };
            store.setElapsedSeconds(virtualSeconds, 'PEN');
            store.setPenalties({
              home: [],
              away: [],
              homeScore: 0,
              awayScore: 0,
              turn: 'home',
              winner: null,
            });
            audioManager.playWhistle(true);
            store.setEventBanner({ label: 'DISPUTA DE PÊNALTIS', teamShort: homeTeam.shortName, color: '#38bdf8' });
            return;
          }
          audioManager.playWhistle(true);
          setScreen('POST_MATCH');
          return;
        }
      } else if (matchPhaseRef.current === 'extra') {
        const extraDuration = Math.max(25, totalRealSeconds * 0.35);
        const virtualSeconds = 90 * 60 + (matchClockRef.current / extraDuration) * (30 * 60);
        const half: 3 | 4 = virtualSeconds >= 105 * 60 ? 4 : 3;
        store.setElapsedSeconds(virtualSeconds, half);

        if (matchClockRef.current >= extraDuration) {
          const isTied = store.homeScore === store.awayScore;
          if (isTied && options.penaltiesEnabled) {
            matchPhaseRef.current = 'penalties';
            penaltySimRef.current = {
              stage: 'ready',
              timer: 1.4,
              home: [],
              away: [],
              homeScore: 0,
              awayScore: 0,
              turn: 'home',
              aimX: 0,
              gkDir: 1,
              scoredThisKick: false,
              winner: null,
            };
            store.setElapsedSeconds(virtualSeconds, 'PEN');
            store.setPenalties({
              home: [],
              away: [],
              homeScore: 0,
              awayScore: 0,
              turn: 'home',
              winner: null,
            });
            audioManager.playWhistle(true);
            store.setEventBanner({ label: 'DISPUTA DE PÊNALTIS', teamShort: homeTeam.shortName, color: '#38bdf8' });
            return;
          }
          audioManager.playWhistle(true);
          setScreen('POST_MATCH');
          return;
        }
      }
    }

    // Smooth kick power charge (0.08 -> 1.0 in ~0.9s for fine sensitivity)
    if (chargeRef.current.active) {
      chargeRef.current.power = Math.min(1, chargeRef.current.power + dt * 1.02);
      store.setKickPower(chargeRef.current.power);
    }
    if (p2ChargeRef.current.active) {
      p2ChargeRef.current.power = Math.min(1, p2ChargeRef.current.power + dt * 1.02);
    }

    // Pending one-timer (chute / passe / cabeceio de primeira ao chegar na bola usando distância horizontal XZ)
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

    // Read keyboard + Gamepad input (P1 and optional P2 in 1P_2P mode)
    const keys = keysRef.current;
    const is2P = useGameStore.getState().matchMode === '1P_2P' && !isTraining;
    const p1Scheme = useGameStore.getState().options.p1Scheme;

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

    // Merge Mobile Virtual Analog Stick (walking vs outer-edge sprint)
    if (Math.abs(virtualInput.moveX) > 0.05 || Math.abs(virtualInput.moveY) > 0.05) {
      rawLeftRight += virtualInput.moveX;
      rawUpDown += virtualInput.moveY;
    }
    if (virtualInput.sprint) {
      sprint = true;
    }

    // Process Mobile PS2 Pad Buttons
    if (virtualInput.switchJustPressed) {
      virtualInput.switchJustPressed = false;
      switchPlayer();
    }
    if (virtualInput.dribbleJustPressed) {
      virtualInput.dribbleJustPressed = false;
      const ctrl = playersRef.current[controlledIdxRef.current];
      if (ctrl && ctrl.dribbleSkillTimer <= 0) {
        ctrl.dribbleSkillTimer = 0.36;
        stealCooldownRef.current = 0.45;
      }
    }
    if (virtualInput.oneTwoJustPressed) {
      virtualInput.oneTwoJustPressed = false;
      const ctrl = playersRef.current[controlledIdxRef.current];
      if (ctrl) executeKick(ctrl, 'one_two', 0.55);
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
          Math.hypot(ctrl.pos.x - ballPos.current.x, ctrl.pos.z - ballPos.current.z) < 5.0 &&
          (!curDribbler || curDribbler.team === 'home'));

      if (type === 'pass' && !nearBall && ctrl && stealCooldownRef.current <= 0) {
        const distToBall = ctrl.pos.distanceTo(ballPos.current);
        const toBall = ballPos.current.clone().sub(ctrl.pos).setY(0);
        if (toBall.length() > 0.1) {
          toBall.normalize();
          ctrl.rotY = Math.atan2(toBall.x, toBall.z);
        }
        if (distToBall >= 3.2 && ctrl.slideTimer <= 0) {
          ctrl.slideTimer = 0.44;
        } else {
          if (toBall.length() > 0.1) {
            ctrl.pos.x = THREE.MathUtils.clamp(ctrl.pos.x + toBall.x * 0.9, -HALF_W + 0.6, HALF_W - 0.6);
            ctrl.pos.z = THREE.MathUtils.clamp(ctrl.pos.z + toBall.z * 0.9, -HALF_L + 0.6, HALF_L - 0.6);
          }
          if (ctrl.pos.distanceTo(ballPos.current) < 2.2) {
            dribblerIdxRef.current = controlledIdxRef.current;
            stealCooldownRef.current = 0.4;
            audioManager.playKick(0.35);
          }
        }
        virtualInput.passHeld = false;
      } else if (type === 'shoot' && !nearBall && ctrl && ctrl.slideTimer <= 0) {
        ctrl.slideTimer = 0.42;
      } else {
        chargeRef.current = { active: true, type, power: 0.08 };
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
      if (chargeRef.current.active && chargeRef.current.type === relType) {
        const p = playersRef.current[controlledIdxRef.current];
        if (p) {
          const fired = executeKick(p, relType, chargeRef.current.power);
          if (!fired && Math.hypot(p.pos.x - ballPos.current.x, p.pos.z - ballPos.current.z) < 12) {
            pendingKickRef.current = { type: relType, power: chargeRef.current.power, timer: 1.4 };
          }
        }
        chargeRef.current.active = false;
        store.setKickPower(0);
      }
    }

    let p2UpDown = 0;
    let p2LeftRight = 0;
    let p2Sprint = Boolean(keys['ShiftRight']);
    const p2pState = useP2PStore.getState();
    const isP2PConnected = p2pState.connectionStatus === 'connected' && !isTraining;

    if (isP2PConnected && p2pState.role === 'guest') {
      let kickType: 'pass' | 'shoot' | 'cross' | 'lob_pass' | 'switch' | undefined;
      if (virtualInput.switchJustPressed) {
        virtualInput.switchJustPressed = false;
        kickType = 'switch';
      } else if (virtualInput.shootJustReleased) {
        virtualInput.shootJustReleased = false;
        kickType = 'shoot';
      } else if (virtualInput.crossJustReleased) {
        virtualInput.crossJustReleased = false;
        kickType = 'cross';
      } else if (virtualInput.lobPassJustReleased) {
        virtualInput.lobPassJustReleased = false;
        kickType = 'lob_pass';
      } else if (virtualInput.passJustReleased) {
        virtualInput.passJustReleased = false;
        kickType = 'pass';
      }

      p2pManager.sendGuestInput({
        t: 'in',
        u: rawUpDown,
        l: rawLeftRight,
        s: sprint,
        k: kickType,
        p: 0.7,
      });

      const hs = p2pManager.latestHostState;
      if (hs) {
        ballPos.current.set(hs.b[0], hs.b[1], hs.b[2]);
        if (ballRef.current) ballRef.current.position.copy(ballPos.current);
        store.setElapsedSeconds(hs.es, hs.h);
        if (hs.hs !== store.homeScore || hs.as !== store.awayScore) {
          useMatchStore.setState({ homeScore: hs.hs, awayScore: hs.as });
        }
        hs.p.forEach((pd, i) => {
          const pl = playersRef.current[i];
          if (!pl) return;
          pl.pos.set(pd[0], 0, pd[1]);
          pl.rotY = pd[2];
          pl.animState.current.isMoving = pd[3] === 1;
          const g = playerGroupRefs.current[i];
          if (g) {
            g.position.set(pd[0], 0, pd[1]);
            g.rotation.y = pd[2];
          }
        });
      }
      return;
    }

    if (isP2PConnected && p2pState.role === 'host') {
      const gi = p2pManager.latestGuestInput;
      p2UpDown = gi.u;
      p2LeftRight = gi.l;
      p2Sprint = gi.s;
      if (p2pManager.pendingGuestKick) {
        const gk = p2pManager.pendingGuestKick;
        p2pManager.pendingGuestKick = null;
        if (gk.type === 'switch') {
          switchPlayerForTeam('away');
        } else {
          const p2 = playersRef.current[11 + controlledAwayIdxRef.current];
          if (p2) executeKick(p2, gk.type, gk.power);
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

    // USB / Bluetooth Gamepad API support
    const gameOpts = useGameStore.getState().options;
    const gp = gameOpts.inputDevice !== 'keyboard' ? navigator.getGamepads?.()[0] : null;
    if (gp && gp.connected) {
      const dz = gameOpts.gamepadDeadzone ?? 0.18;
      if (Math.abs(gp.axes[0]) > dz) rawLeftRight += gp.axes[0];
      if (Math.abs(gp.axes[1]) > dz) rawUpDown -= gp.axes[1];
      // D-Pad support (buttons 12=Up, 13=Down, 14=Left, 15=Right)
      if (gp.buttons[12]?.pressed) rawUpDown += 1;
      if (gp.buttons[13]?.pressed) rawUpDown -= 1;
      if (gp.buttons[14]?.pressed) rawLeftRight -= 1;
      if (gp.buttons[15]?.pressed) rawLeftRight += 1;

      if (gp.buttons[7]?.pressed || gp.buttons[5]?.pressed) sprint = true;
      if (gp.buttons[4]?.pressed && autoSwitchCooldownRef.current <= 0) {
        switchPlayer();
      }

      const p = playersRef.current[controlledIdxRef.current];
      if (p && aiKickCooldownRef.current <= 0) {
        const isClassic = gameOpts.gamepadPreset === 'classic_pes';
        const passBtn = gp.buttons[0]?.pressed; // ✕ / A
        const crossBtn = isClassic ? gp.buttons[3]?.pressed : gp.buttons[1]?.pressed; // ◯ / B
        const shootBtn = gp.buttons[2]?.pressed; // □ / X
        const lobBtn = isClassic ? gp.buttons[1]?.pressed : gp.buttons[3]?.pressed; // △ / Y

        if (shootBtn || passBtn || crossBtn || lobBtn) {
          const kType = shootBtn ? 'shoot' : crossBtn ? 'cross' : lobBtn ? 'lob_pass' : 'pass';
          executeKick(p, kType, 0.72);
          aiKickCooldownRef.current = 0.35;
        }
      }
    }

    // Map input relative to active camera mode
    let inX = 0;
    let inZ = 0;
    if (camMode === 'broadcast') {
      inX = rawUpDown;
      inZ = rawLeftRight;
    } else {
      // 3rd / 1st person: Up/W moves along camera's horizontal forward vector
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      camDir.y = 0;
      if (camDir.lengthSq() < 0.001) camDir.set(0, 0, 1);
      camDir.normalize();
      const camRight = new THREE.Vector3(-camDir.z, 0, camDir.x);
      inX = camDir.x * rawUpDown + camRight.x * rawLeftRight;
      inZ = camDir.z * rawUpDown + camRight.z * rawLeftRight;
    }

    const aimSide = camMode === 'broadcast' ? rawUpDown : -rawLeftRight;
    aimInputRef.current = { x: inX, z: inZ, aimSide };
    store.setSprinting(sprint);

    // Find closest AI player to ball per team (Home AI only presses if user isn't already near/holding ball)
    let closestHomeAI = -1;
    let closestHomeDist = Infinity;
    let closestAwayAI = -1;
    let closestAwayDist = Infinity;

    const controlledDistToBall = ctrlPlayer ? ctrlPlayer.pos.distanceTo(ballPos.current) : Infinity;
    const dribblerOwner = dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
    const homeHasBall = dribblerOwner?.team === 'home';

    if (autoSwitchCooldownRef.current > 0) {
      autoSwitchCooldownRef.current = Math.max(0, autoSwitchCooldownRef.current - dt);
    }

    playersRef.current.forEach((p, idx) => {
      if (p.isGK) return;
      if (isTraining && (p.team === 'away' || p.index < 8)) return;
      const d = p.pos.distanceTo(ballPos.current);
      if (
        p.team === 'home' &&
        p.index !== controlledIdxRef.current &&
        d < closestHomeDist
      ) {
        closestHomeDist = d;
        closestHomeAI = idx;
      }
      if (p.team === 'away' && (!is2P || p.index !== controlledAwayIdxRef.current) && d < closestAwayDist) {
        closestAwayDist = d;
        closestAwayAI = idx;
      }
    });

    // Troca automática para o jogador mais próximo da bola (ou recebedor do passe)
    if (!chargeRef.current.active && autoSwitchCooldownRef.current <= 0) {
      if (
        dribblerOwner &&
        dribblerOwner.team === 'home' &&
        !dribblerOwner.isGK &&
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

    // Update all 22 players
    let currentBallOwnerIdx: number | null = null;
    let currentBallOwnerDist = 1.35;

    playersRef.current.forEach((p, idx) => {
      const isHiddenInTraining = isTraining && ((p.team === 'away' && !p.isGK) || (p.team === 'home' && p.index < 8));
      if (isHiddenInTraining) {
        const g = playerGroupRefs.current[idx];
        if (g) g.visible = false;
        return;
      } else {
        const g = playerGroupRefs.current[idx];
        if (g && !g.visible) g.visible = true;
      }

      if (p.kickTimer > 0) p.kickTimer -= dt;
      if (p.gkDiveTimer > 0) p.gkDiveTimer -= dt;
      if (p.dribbleSkillTimer > 0) p.dribbleSkillTimer -= dt;
      if (p.slideTimer > 0) p.slideTimer -= dt;
      if (p.headerTimer > 0) p.headerTimer -= dt;
      if (p.oneTwoRunTimer > 0) p.oneTwoRunTimer -= dt;

      const isControlled = p.team === 'home' && p.index === controlledIdxRef.current;
      const isControlledP2 = is2P && p.team === 'away' && p.index === controlledAwayIdxRef.current;
      const baseSpeed = 4.2 + (p.data.speed / 100) * 1.6;

      let moveX = 0;
      let moveZ = 0;
      let targetSpeed = baseSpeed;

      if (isControlled || isControlledP2) {
        const uX = isControlled ? inX : p2UpDown;
        const uZ = isControlled ? inZ : p2LeftRight;
        const uSprint = isControlled ? sprint : p2Sprint;
        if (p.slideTimer > 0) {
          // Slide tackle burst along facing direction
          moveX = Math.sin(p.rotY);
          moveZ = Math.cos(p.rotY);
          targetSpeed = baseSpeed * 1.65;
          if (p.pos.distanceTo(ballPos.current) < 2.25 && stealCooldownRef.current <= 0) {
            dribblerIdxRef.current = null;
            kickGraceTimerRef.current = 0.25;
            stealCooldownRef.current = 0.5;
            ballVel.current.set(moveX * 14, 1.5, moveZ * 14);
            audioManager.playKick(0.5);
          }
        } else {
          const len = Math.hypot(uX, uZ);
          if (len > 0.05) {
            moveX = uX / len;
            moveZ = uZ / len;
            if (uSprint && p.stamina > 5) {
              targetSpeed *= 1.38;
              p.stamina = Math.max(0, p.stamina - dt * 22);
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
        // 1-2 pass runner sprints forward into attacking space
        moveX = 0;
        moveZ = p.team === 'home' ? 1 : -1;
        targetSpeed = baseSpeed * 1.32;
      } else if (p.isGK) {
        // Active Goalkeeper: picks up loose balls in the box & distributes, rushes 1v1, and dives!
        const ownGoalZ = p.team === 'home' ? -HALF_L : HALF_L;
        const distBallToGoal = Math.abs(ballPos.current.z - ownGoalZ);
        const ballInBox = distBallToGoal < 19 && Math.abs(ballPos.current.x) < 22;
        const looseInBox =
          ballInBox && dribblerOwner === null && ballPos.current.y < 1.8 && ballVel.current.length() < 12;
        const oppHasBallInBox =
          ballInBox &&
          (dribblerOwner === null || dribblerOwner.team !== p.team);

        if (gkHoldRef.current && gkHoldRef.current.idx === idx) {
          p.gkDiveTimer = 0;
          gkHoldRef.current.timer -= dt;
          if (p.team === 'home' && (Math.abs(inX) > 0.1 || Math.abs(inZ) > 0.1)) {
            p.rotY = Math.atan2(inX, inZ);
          } else if (gkHoldRef.current.timer > (p.team === 'home' ? 4.3 : 2.0)) {
            p.rotY = p.team === 'home' ? 0 : Math.PI;
          }
          ballPos.current.set(
            p.pos.x + Math.sin(p.rotY) * 0.55,
            0.95,
            p.pos.z + Math.cos(p.rotY) * 0.55
          );
          ballVel.current.set(0, 0, 0);

          const manualDistribute =
            p.team === 'home' &&
            (keys['Space'] ||
              keys['KeyX'] ||
              keys['KeyG'] ||
              keys['KeyF'] ||
              keys['KeyZ'] ||
              keys['ShiftLeft'] ||
              keys['KeyK'] ||
              virtualInput.passJustReleased ||
              virtualInput.lobPassJustReleased ||
              virtualInput.crossJustReleased ||
              virtualInput.shootJustReleased);

          if (manualDistribute || gkHoldRef.current.timer <= 0) {
            const useLob =
              keys['KeyG'] ||
              keys['KeyF'] ||
              keys['KeyZ'] ||
              keys['ShiftLeft'] ||
              keys['KeyK'] ||
              virtualInput.lobPassJustReleased ||
              virtualInput.crossJustReleased ||
              virtualInput.shootJustReleased ||
              (!manualDistribute && Math.random() < 0.5);
            virtualInput.passJustReleased = false;
            virtualInput.lobPassJustReleased = false;
            virtualInput.crossJustReleased = false;
            virtualInput.shootJustReleased = false;
            gkHoldRef.current = null;
            aiKickCooldownRef.current = 0.75;
            kickGraceTimerRef.current = 0.35;
            executeKick(p, useLob ? 'lob_pass' : 'pass', 0.6 + Math.random() * 0.3);
          }
        } else {
          let targetX = THREE.MathUtils.clamp(ballPos.current.x * 0.62, -GOAL_HALF_W + 0.35, GOAL_HALF_W - 0.35);
          let targetZ = ownGoalZ + (p.team === 'home' ? 2.2 : -2.2);

          if (looseInBox) {
            targetX = THREE.MathUtils.clamp(ballPos.current.x, -20, 20);
            targetZ = ballPos.current.z;
            if (p.pos.distanceTo(ballPos.current) < 1.45 && kickGraceTimerRef.current <= 0 && aiKickCooldownRef.current <= 0) {
              const isFootBackpass = lastTouchTeam.current === p.team && lastTouchWasFootPassRef.current;
              if (isFootBackpass) {
                // Regra do recuo com os pés: goleiro não pode pegar com as mãos, só rebate/toca com os pés!
                aiKickCooldownRef.current = 0.65;
                kickGraceTimerRef.current = 0.3;
                lastTouchWasFootPassRef.current = false;
                executeKick(p, Math.random() < 0.5 ? 'pass' : 'lob_pass', 0.65);
              } else {
                gkHoldRef.current = { idx, team: p.team, timer: p.team === 'home' ? 4.5 : 2.2 };
                p.gkDiveTimer = 0;
                dribblerIdxRef.current = idx;
                ballVel.current.set(0, 0, 0);
              }
            }
          } else if (oppHasBallInBox && distBallToGoal < 14) {
            targetX = THREE.MathUtils.clamp(ballPos.current.x, -14, 14);
            targetZ = THREE.MathUtils.lerp(ownGoalZ, ballPos.current.z, 0.72);
          } else if (ballInBox) {
            targetZ = ownGoalZ + (p.team === 'home' ? 5.2 : -5.2);
          }

          const dx = targetX - p.pos.x;
          const dz = targetZ - p.pos.z;
          const dist = Math.hypot(dx, dz);

          const headingToGoal = p.team === 'home' ? ballVel.current.z < -9 : ballVel.current.z > 9;
          if (
            headingToGoal &&
            distBallToGoal < 24 &&
            p.gkDiveTimer <= 0 &&
            Math.abs(ballPos.current.x - p.pos.x) > 0.5
          ) {
            p.gkDiveTimer = 0.55;
            p.gkDiveDir = Math.sign(ballPos.current.x - p.pos.x);
          }

          if (p.gkDiveTimer > 0) {
            moveX = p.gkDiveTimer > 0.18 ? p.gkDiveDir : 0;
            moveZ = 0;
            targetSpeed = baseSpeed * 1.55;
          } else if (dist > 0.18) {
            moveX = dx / dist;
            moveZ = dz / dist;
            targetSpeed = looseInBox || oppHasBallInBox ? baseSpeed * 1.3 : baseSpeed * 1.08;
          }
        }
      } else {
        // Outfield AI: if own GK is holding the ball, spread out toward midfield to receive!
        const gkHoldingTeam = gkHoldRef.current?.team ?? null;
        const isChaser =
          p.team !== gkHoldingTeam &&
          (idx === closestAwayAI ||
            (!homeHasBall && controlledDistToBall > 5.5 && idx === closestHomeAI && closestHomeDist < 12));
        if (isChaser) {
          const dx = ballPos.current.x - p.pos.x;
          const dz = ballPos.current.z - p.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.5) {
            moveX = dx / dist;
            moveZ = dz / dist;
            targetSpeed = baseSpeed * (p.team === 'away' ? diffMult : 0.94);
          }
          // Away AI kick/pass/shoot decision
          if (p.team === 'away' && dist < 1.25 && aiKickCooldownRef.current <= 0) {
            const distToHomeGoal = p.pos.z - -HALF_L;
            if (distToHomeGoal < 28) {
              executeKick(p, 'shoot', 0.65 + Math.random() * 0.3);
            } else {
              executeKick(p, 'pass', 0.55 + Math.random() * 0.25);
            }
            aiKickCooldownRef.current = 0.65;
          }
        } else {
          // Tactical positioning (spread wide & push out of own box when GK holds ball)
          const ownGkHolding = gkHoldingTeam === p.team;
          const anchorX = ownGkHolding
            ? p.roleX * (HALF_W * 0.92)
            : p.roleX * (HALF_W * 0.84) + ballPos.current.x * 0.22;
          const anchorZ = ownGkHolding
            ? p.team === 'home'
              ? Math.max(-22, p.roleZ * (HALF_L * 0.72) + 14)
              : Math.min(22, p.roleZ * (HALF_L * 0.72) - 14)
            : p.roleZ * (HALF_L * 0.82) + ballPos.current.z * 0.38;
          const clampedX = THREE.MathUtils.clamp(anchorX, -HALF_W + 2, HALF_W - 2);
          const clampedZ = THREE.MathUtils.clamp(anchorZ, -HALF_L + 3, HALF_L - 3);
          const dx = clampedX - p.pos.x;
          const dz = clampedZ - p.pos.z;
          const dist = Math.hypot(dx, dz);
          const stopThreshold = p.isMoving ? 0.65 : 1.75;
          if (dist > stopThreshold) {
            moveX = dx / dist;
            moveZ = dz / dist;
            targetSpeed = baseSpeed * 0.82;
          }
        }
      }

      if (moveX !== 0 || moveZ !== 0) {
        p.pos.x = THREE.MathUtils.clamp(p.pos.x + moveX * targetSpeed * dt, -HALF_W + 0.6, HALF_W - 0.6);
        p.pos.z = THREE.MathUtils.clamp(p.pos.z + moveZ * targetSpeed * dt, -HALF_L + 0.6, HALF_L - 0.6);
        p.rotY = Math.atan2(moveX, moveZ);
        p.isMoving = true;
        p.speedRatio = targetSpeed / 7.5;
      } else {
        p.isMoving = false;
      }

      p.animState.current.isMoving =
        p.isMoving && !(p.isGK && p.gkDiveTimer > 0) && p.slideTimer <= 0;
      p.animState.current.speedRatio = p.speedRatio;
      p.animState.current.isKicking = p.kickTimer > 0;

      // Dribble / Ball contact & possession lock
      const distBall = p.pos.distanceTo(ballPos.current);
      if (distBall < currentBallOwnerDist && ballPos.current.y < 1.5) {
        currentBallOwnerDist = distBall;
        currentBallOwnerIdx = idx;
      }

      // Goalkeeper active save hitbox (catches & holds shots/headers, or clears foot back-passes with feet!)
      if (p.isGK && aiKickCooldownRef.current <= 0 && kickGraceTimerRef.current <= 0 && !gkHoldRef.current) {
        const gkDx = Math.abs(p.pos.x - ballPos.current.x);
        const gkDz = Math.abs(p.pos.z - ballPos.current.z);
        if (gkDx < 1.8 && gkDz < 1.5 && ballPos.current.y < 2.55) {
          const isFootBackpass = lastTouchTeam.current === p.team && lastTouchWasFootPassRef.current;
          lastTouchTeam.current = p.team;
          lastTouchName.current = p.data.name;
          lastTouchWasFootPassRef.current = false;
          aiKickCooldownRef.current = 0.65;
          p.gkDiveTimer = 0;
          if (!isFootBackpass && ballVel.current.length() < 28) {
            // Catch and hold the ball before distributing
            gkHoldRef.current = { idx, team: p.team, timer: p.team === 'home' ? 4.5 : 2.2 };
            dribblerIdxRef.current = idx;
            ballVel.current.set(0, 0, 0);
            audioManager.playKick(0.35);
          } else {
            // Clear with feet (foot back-pass or extreme rocket shot)
            dribblerIdxRef.current = null;
            kickGraceTimerRef.current = 0.25;
            const clearDirZ = p.team === 'home' ? 1 : -1;
            const sideClear = (ballPos.current.x >= 0 ? 1 : -1) * (4 + Math.random() * 6);
            ballSpinRef.current = 0;
            ballVel.current.set(sideClear, 5.5, clearDirZ * 20);
            audioManager.playKick(0.8);
          }
        }
      }

      // Foul detection on reckless slide tackles hitting an opponent
      if (!isTraining && p.slideTimer > 0 && !p.isGK && stealCooldownRef.current <= 0) {
        const victim = playersRef.current.find(
          (opp) =>
            opp.team !== p.team &&
            !opp.isGK &&
            opp.pos.distanceTo(p.pos) < 1.35 &&
            opp.pos.distanceTo(ballPos.current) > 1.25
        );
        if (victim) {
          p.slideTimer = 0;
          dribblerIdxRef.current = null;
          stealCooldownRef.current = 1.0;
          audioManager.playWhistle('foul');
          const spotX = THREE.MathUtils.clamp(victim.pos.x, -HALF_W + 2, HALF_W - 2);
          const spotZ = THREE.MathUtils.clamp(victim.pos.z, -HALF_L + 3, HALF_L - 3);
          const taker = playersRef.current.find((t) => t.team === victim.team && !t.isGK && t.index === 8) ?? victim;
          taker.pos.set(spotX, 0, spotZ);
          taker.rotY = victim.team === 'home' ? 0 : Math.PI;
          if (victim.team === 'home') {
            controlledIdxRef.current = taker.index;
            setControlledIdxState(taker.index);
          }
          store.setEventBanner({
            label: victim.team === 'home' ? 'FALTA • COBRE' : 'FALTA',
            teamShort: victim.team === 'home' ? homeTeam.shortName : awayTeam.shortName,
            color: victim.team === 'home' ? '#facc15' : '#38bdf8',
          });
          setPieceRef.current = {
            active: true,
            timer: victim.team === 'home' ? 15.0 : 1.8,
            spot: new THREE.Vector3(spotX, BALL_RADIUS, spotZ),
            team: victim.team,
            type: 'falta',
          };
          return;
        }
      }

      if (distBall < 1.05 && ballPos.current.y < 1.25 && kickGraceTimerRef.current <= 0) {
        lastTouchTeam.current = p.team;
        lastTouchName.current = p.data.name;
        lastTouchIdxRef.current = idx;
        lastTouchWasFootPassRef.current = false;
        store.recordPossession(p.team);

        if (!p.isGK) {
          const curDribbler =
            dribblerIdxRef.current !== null ? playersRef.current[dribblerIdxRef.current] : null;
          if (!curDribbler) {
            dribblerIdxRef.current = idx;
          } else if (curDribbler !== p && curDribbler.team !== p.team && stealCooldownRef.current <= 0) {
            dribblerIdxRef.current = idx;
            stealCooldownRef.current = 0.45;
          }

          // Auto-switch control to teammate who takes the ball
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

      // Sync group transform (including GK dive, header jump, slide tackle, and dribble spin)
      const g = playerGroupRefs.current[idx];
      if (g) {
        const diveArc = p.isGK && p.gkDiveTimer > 0 ? Math.sin((p.gkDiveTimer / 0.55) * Math.PI) * 0.28 : 0;
        const headerArc = p.headerTimer > 0 ? Math.sin((p.headerTimer / 0.42) * Math.PI) * 0.68 : 0;
        g.position.set(p.pos.x, diveArc + headerArc, p.pos.z);
        const skillSpin = p.dribbleSkillTimer > 0 ? (p.dribbleSkillTimer / 0.36) * Math.PI * 2 : 0;
        g.rotation.y = p.rotY + skillSpin;
        g.rotation.z = p.isGK && p.gkDiveTimer > 0 ? -p.gkDiveDir * 0.65 : 0;
        g.rotation.x = p.slideTimer > 0 ? -1.1 : 0;
      }
    });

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

    // Ball Physics (either glued smoothly to dribbler's foot or free physics)
    const activeDribbler =
      dribblerIdxRef.current !== null && kickGraceTimerRef.current <= 0
        ? playersRef.current[dribblerIdxRef.current]
        : null;

    if (activeDribbler) {
      const footX = activeDribbler.pos.x + Math.sin(activeDribbler.rotY) * 0.68;
      const footZ = activeDribbler.pos.z + Math.cos(activeDribbler.rotY) * 0.68;
      ballPos.current.x = THREE.MathUtils.lerp(ballPos.current.x, footX, 0.55);
      ballPos.current.z = THREE.MathUtils.lerp(ballPos.current.z, footZ, 0.55);
      ballPos.current.y = BALL_RADIUS;
      ballVel.current.set(0, 0, 0);
    } else {
      ballVel.current.y -= 22 * dt; // Gravity
      // Apply lateral Magnus curve (efeito) in flight
      if (ballPos.current.y > BALL_RADIUS + 0.05 && Math.abs(ballSpinRef.current) > 0.05) {
        ballVel.current.x += ballSpinRef.current * dt * 2.2;
      }
      ballPos.current.addScaledVector(ballVel.current, dt);

      // Ground bounce & friction
      if (ballPos.current.y <= BALL_RADIUS) {
        ballPos.current.y = BALL_RADIUS;
        if (ballVel.current.y < -1.5) {
          ballVel.current.y = -ballVel.current.y * 0.55;
        } else {
          ballVel.current.y = 0;
        }
        ballVel.current.x *= Math.pow(0.28, dt);
        ballVel.current.z *= Math.pow(0.28, dt);
      } else {
        ballVel.current.x *= Math.pow(0.85, dt);
        ballVel.current.z *= Math.pow(0.85, dt);
      }
    }

    // Check Goal Scored vs Set Pieces (Escanteio / Tiro de Meta / Lateral)
    const inGoalX = Math.abs(ballPos.current.x) < GOAL_HALF_W - 0.15;
    const underCrossbar = ballPos.current.y < GOAL_HEIGHT;

    // Record ~30Hz replay frames
    replayTickRef.current += dt;
    if (replayTickRef.current > 0.033) {
      replayTickRef.current = 0;
      replayBufferRef.current.push({
        ball: [ballPos.current.x, ballPos.current.y, ballPos.current.z],
        players: playersRef.current.map((pl) => [pl.pos.x, pl.pos.z, pl.rotY, pl.isMoving ? 1 : 0]),
      });
      if (replayBufferRef.current.length > 135) {
        replayBufferRef.current.shift();
      }
    }

    if (ballPos.current.z > HALF_L && inGoalX && underCrossbar) {
      // Home Goal!
      dribblerIdxRef.current = null;
      lastScorerTeamRef.current = 'home';
      replayPlaybackIdxRef.current = 0;
      lastSkipNonceRef.current = store.skipReplayNonce;
      audioManager.playWhistle('long');
      audioManager.playGoalRoar(true);
      store.addGoal('home', lastTouchName.current, homeTeam.name);
      goalResetTimerRef.current = 8.0;
    } else if (ballPos.current.z < -HALF_L && inGoalX && underCrossbar) {
      // Away Goal!
      dribblerIdxRef.current = null;
      lastScorerTeamRef.current = 'away';
      replayPlaybackIdxRef.current = 0;
      lastSkipNonceRef.current = store.skipReplayNonce;
      audioManager.playWhistle('long');
      audioManager.playGoalRoar(false);
      store.addGoal('away', lastTouchName.current, awayTeam.name);
      goalResetTimerRef.current = 8.0;
    } else if (!isTraining) {
      // Match Set-Piece Rules: Lateral, Escanteio, Tiro de Meta, Falta
      const triggerSetPiece = (
        type: 'lateral' | 'escanteio' | 'tiro_meta' | 'falta',
        team: 'home' | 'away',
        spotX: number,
        spotZ: number
      ) => {
        dribblerIdxRef.current = null;
        chargeRef.current.active = false;
        store.setKickPower(0);
        audioManager.playWhistle(type === 'falta' ? 'foul' : 'stop');

        const taker =
          type === 'tiro_meta'
            ? playersRef.current.find((p) => p.team === team && p.isGK)
            : playersRef.current.find((p) => p.team === team && !p.isGK && p.index === 8) ??
              playersRef.current.find((p) => p.team === team && !p.isGK);

        if (taker) {
          taker.pos.set(spotX, 0, spotZ);
          const inXDir = spotX > 0 ? -1 : 1;
          const inZDir = type === 'escanteio' ? -Math.sign(spotZ) : team === 'home' ? 1 : -1;
          taker.rotY = Math.atan2(inXDir * 0.8, inZDir);
          if (team === 'home' && !taker.isGK) {
            controlledIdxRef.current = taker.index;
            setControlledIdxState(taker.index);
          }
        }

        const baseLabel =
          type === 'escanteio'
            ? 'ESCANTEIO'
            : type === 'tiro_meta'
              ? 'TIRO DE META'
              : type === 'falta'
                ? 'FALTA'
                : 'LATERAL';
        const label = team === 'home' ? `${baseLabel} • COBRE` : baseLabel;
        const tShort = team === 'home' ? homeTeam.shortName : awayTeam.shortName;
        store.setEventBanner({
          label,
          teamShort: tShort,
          color: team === 'home' ? '#facc15' : '#38bdf8',
        });
        setPieceRef.current = {
          active: true,
          timer: team === 'home' ? 15.0 : 1.8,
          spot: new THREE.Vector3(spotX, BALL_RADIUS, spotZ),
          team,
          type,
        };
      };

      if (Math.abs(ballPos.current.x) > HALF_W) {
        const oppTeam = lastTouchTeam.current === 'home' ? 'away' : 'home';
        const sideX = Math.sign(ballPos.current.x) * (HALF_W - 0.6);
        const clampedZ = THREE.MathUtils.clamp(ballPos.current.z, -HALF_L + 2, HALF_L - 2);
        triggerSetPiece('lateral', oppTeam, sideX, clampedZ);
      } else if (ballPos.current.z > HALF_L && !inGoalX) {
        // Ball crossed Away goal line (+HALF_L)
        if (lastTouchTeam.current === 'away') {
          const cornerX = ballPos.current.x >= 0 ? HALF_W - 0.8 : -HALF_W + 0.8;
          triggerSetPiece('escanteio', 'home', cornerX, HALF_L - 0.8);
        } else {
          triggerSetPiece('tiro_meta', 'away', 0, HALF_L - 5.5);
        }
      } else if (ballPos.current.z < -HALF_L && !inGoalX) {
        // Ball crossed Home goal line (-HALF_L)
        if (lastTouchTeam.current === 'home') {
          const cornerX = ballPos.current.x >= 0 ? HALF_W - 0.8 : -HALF_W + 0.8;
          triggerSetPiece('escanteio', 'away', cornerX, -HALF_L + 0.8);
        } else {
          triggerSetPiece('tiro_meta', 'home', 0, -HALF_L + 5.5);
        }
      }
    } else {
      // Training mode: keep ball inside pitch by bouncing off boundaries
      if (ballPos.current.x > HALF_W) {
        ballPos.current.x = HALF_W;
        ballVel.current.x = -Math.abs(ballVel.current.x) * 0.65;
      } else if (ballPos.current.x < -HALF_W) {
        ballPos.current.x = -HALF_W;
        ballVel.current.x = Math.abs(ballVel.current.x) * 0.65;
      }
      if (ballPos.current.z > HALF_L && !inGoalX) {
        ballPos.current.z = HALF_L;
        ballVel.current.z = -Math.abs(ballVel.current.z) * 0.65;
      } else if (ballPos.current.z < -HALF_L && !inGoalX) {
        ballPos.current.z = -HALF_L;
        ballVel.current.z = Math.abs(ballVel.current.z) * 0.65;
      }
    }

    if (ballRef.current) {
      ballRef.current.position.copy(ballPos.current);
      ballRef.current.rotation.x += ballVel.current.z * dt * 1.5;
      ballRef.current.rotation.z -= ballVel.current.x * dt * 1.5;
    }

    // Update Radar at ~15Hz
    radarTickRef.current += dt;
    if (radarTickRef.current > 0.065) {
      radarTickRef.current = 0;
      const dots: RadarDot[] = playersRef.current
        .filter((p) => !(isTraining && ((p.team === 'away' && !p.isGK) || (p.team === 'home' && p.index < 8))))
        .map((p) => ({
          x: p.pos.x / HALF_W,
          z: p.pos.z / HALF_L,
          team: p.team,
          isControlled: p.team === 'home' && p.index === controlledIdxRef.current,
        }));
      dots.push({
        x: ballPos.current.x / HALF_W,
        z: ballPos.current.z / HALF_L,
        team: 'ball',
      });
      store.setRadarDots(dots);
    }

    // Host broadcasts P2P state at ~30Hz
    if (isP2PConnected && p2pState.role === 'host') {
      p2pSyncTickRef.current += dt;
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
          h: mState.half,
          p: playersRef.current.map((pl) => [
            Number(pl.pos.x.toFixed(2)),
            Number(pl.pos.z.toFixed(2)),
            Number(pl.rotY.toFixed(2)),
            pl.isMoving ? 1 : 0,
          ]),
        });
      }
    }
  });

  return (
    <group>
      <BallMesh ref={ballRef} />
      {!isTraining && <Officials ballPosRef={ballPos} isPaused={isPaused} />}

      {initialPlayers.map((p, idx) => {
        const kitObj = p.team === 'home' ? homeKit : awayKit;
        const isHome = p.team === 'home';
        const isCtrl = isHome
          ? p.index === controlledIdxState
          : useGameStore.getState().matchMode === '1P_2P' &&
            !isTraining &&
            p.index === controlledAwayIdxState;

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
              }}
              pattern={p.isGK ? 'solid' : kitObj.pattern}
              animStateRef={p.animState}
              isControlled={isCtrl}
              hasBall={ballOwnerGlobalIdx === idx}
              playerName={p.data.name}
              playerNumber={p.data.number}
              ringColor={isHome ? '#facc15' : '#38bdf8'}
            />
          </group>
        );
      })}
    </group>
  );
};
