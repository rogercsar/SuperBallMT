import { GOAL_HALF_W, HALF_L } from '../sim/physics';
import { passLaneClearance, passLanePenalty } from '../sim/contest';
import { getActorPosition } from './TacticalAI';
import type { TacticalActor, TacticalSide, TacticalTarget } from './TacticalAI';

export type TeamRole = 'SHAPE' | 'PRESS' | 'COVER' | 'SUPPORT' | 'RUNNER';
export type CpuAction = 'none' | 'pass' | 'lob_pass' | 'cross' | 'shoot';
export type CpuState = 'DEFEND' | 'PRESS' | 'COVER' | 'BUILD_UP' | 'ATTACK';

export interface TeamAssignments {
  homePress: number;
  awayPress: number;
  homeCover: number;
  awayCover: number;
  homeSupport: number;
  homeSupportB: number;
  homeSupportC: number;
  homeRunner: number;
  awaySupport: number;
  awaySupportB: number;
  awaySupportC: number;
  awayRunner: number;
}

export interface CpuDecision {
  state: CpuState;
  action: CpuAction;
  targetIndex: number;
}

export interface RandomState {
  value: number;
}

export function createTeamAssignments(): TeamAssignments {
  return {
    homePress: -1,
    awayPress: -1,
    homeCover: -1,
    awayCover: -1,
    homeSupport: -1,
    homeSupportB: -1,
    homeSupportC: -1,
    homeRunner: -1,
    awaySupport: -1,
    awaySupportB: -1,
    awaySupportC: -1,
    awayRunner: -1,
  };
}

export function nextDeterministicRandom(state: RandomState): number {
  let value = (state.value += 0x6d2b79f5);
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}

export function updateTeamAssignments(
  players: readonly TacticalActor[],
  ballX: number,
  ballZ: number,
  possessionTeam: TacticalSide | null,
  ballOwnerIndex: number,
  controlledHomeIndex: number,
  controlledAwayIndex: number,
  isTwoPlayer: boolean,
  homeAttackDir: 1 | -1,
  assignments: TeamAssignments
): void {
  assignments.homePress = -1;
  assignments.awayPress = -1;
  assignments.homeCover = -1;
  assignments.awayCover = -1;
  assignments.homeSupport = -1;
  assignments.homeSupportB = -1;
  assignments.homeSupportC = -1;
  assignments.homeRunner = -1;
  assignments.awaySupport = -1;
  assignments.awaySupportB = -1;
  assignments.awaySupportC = -1;
  assignments.awayRunner = -1;

  let homePressDistance = Infinity;
  let homeCoverDistance = Infinity;
  let awayPressDistance = Infinity;
  let awayCoverDistance = Infinity;
  let homeSupportDistance = Infinity;
  let homeSupportDistanceB = Infinity;
  let homeSupportDistanceC = Infinity;
  let awaySupportDistance = Infinity;
  let awaySupportDistanceB = Infinity;
  let awaySupportDistanceC = Infinity;
  let homeRunnerProgress = -Infinity;
  let awayRunnerProgress = -Infinity;
  let controlledHomeDistSq = Infinity;
  let controlledAwayDistSq = Infinity;
  let controlledHomeZ = ballZ;
  let controlledAwayZ = ballZ;

  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.isGK || player.sentOff) continue;
    const dx = player.pos.x - ballX;
    const dz = player.pos.z - ballZ;
    const distance = dx * dx + dz * dz;

    if (player.team === 'home') {
      if (player.index === controlledHomeIndex) {
        controlledHomeDistSq = distance;
        controlledHomeZ = player.pos.z;
      } else {
        if (distance < homePressDistance) {
          homeCoverDistance = homePressDistance;
          assignments.homeCover = assignments.homePress;
          homePressDistance = distance;
          assignments.homePress = i;
        } else if (distance < homeCoverDistance) {
          homeCoverDistance = distance;
          assignments.homeCover = i;
        }
      }
      if (possessionTeam === 'home' && i !== ballOwnerIndex && player.index !== controlledHomeIndex) {
        if (distance < homeSupportDistance) {
          homeSupportDistanceC = homeSupportDistanceB;
          assignments.homeSupportC = assignments.homeSupportB;
          homeSupportDistanceB = homeSupportDistance;
          assignments.homeSupportB = assignments.homeSupport;
          homeSupportDistance = distance;
          assignments.homeSupport = i;
        } else if (distance < homeSupportDistanceB) {
          homeSupportDistanceC = homeSupportDistanceB;
          assignments.homeSupportC = assignments.homeSupportB;
          homeSupportDistanceB = distance;
          assignments.homeSupportB = i;
        } else if (distance < homeSupportDistanceC) {
          homeSupportDistanceC = distance;
          assignments.homeSupportC = i;
        }
        const progress = player.roleZ * homeAttackDir;
        if (getActorPosition(player) === 'ATA' && progress > homeRunnerProgress) {
          homeRunnerProgress = progress;
          assignments.homeRunner = i;
        }
      }
    } else {
      if (isTwoPlayer && player.index === controlledAwayIndex) {
        controlledAwayDistSq = distance;
        controlledAwayZ = player.pos.z;
      }
      if (!isTwoPlayer || player.index !== controlledAwayIndex) {
        if (distance < awayPressDistance) {
          awayCoverDistance = awayPressDistance;
          assignments.awayCover = assignments.awayPress;
          awayPressDistance = distance;
          assignments.awayPress = i;
        } else if (distance < awayCoverDistance) {
          awayCoverDistance = distance;
          assignments.awayCover = i;
        }
      }
      if (possessionTeam === 'away' && i !== ballOwnerIndex && (!isTwoPlayer || player.index !== controlledAwayIndex)) {
        if (distance < awaySupportDistance) {
          awaySupportDistanceC = awaySupportDistanceB;
          assignments.awaySupportC = assignments.awaySupportB;
          awaySupportDistanceB = awaySupportDistance;
          assignments.awaySupportB = assignments.awaySupport;
          awaySupportDistance = distance;
          assignments.awaySupport = i;
        } else if (distance < awaySupportDistanceB) {
          awaySupportDistanceC = awaySupportDistanceB;
          assignments.awaySupportC = assignments.awaySupportB;
          awaySupportDistanceB = distance;
          assignments.awaySupportB = i;
        } else if (distance < awaySupportDistanceC) {
          awaySupportDistanceC = distance;
          assignments.awaySupportC = i;
        }
        const progress = player.roleZ * -homeAttackDir;
        if (getActorPosition(player) === 'ATA' && progress > awayRunnerProgress) {
          awayRunnerProgress = progress;
          assignments.awayRunner = i;
        }
      }
    }
  }

  // Só suprime a pressão dos companheiros se o jogador selecionado estiver muito perto (<= 3.8m)
  // ou entre a bola e o próprio gol (<= 8.5m). Se estiver correndo ATRÁS do adversário,
  // o zagueiro da frente continua dando o bote normalmente em vez de recuar.
  const homeGoalSide = (ballZ - controlledHomeZ) * homeAttackDir >= -2.0;
  if (
    controlledHomeDistSq <= 3.8 * 3.8 ||
    (controlledHomeDistSq <= 8.5 * 8.5 && homeGoalSide)
  ) {
    assignments.homePress = -1;
    assignments.homeCover = -1;
  }
  const awayGoalSide = (ballZ - controlledAwayZ) * -homeAttackDir >= -2.0;
  if (
    isTwoPlayer &&
    (controlledAwayDistSq <= 3.8 * 3.8 ||
      (controlledAwayDistSq <= 8.5 * 8.5 && awayGoalSide))
  ) {
    assignments.awayPress = -1;
    assignments.awayCover = -1;
  }
}

export function applySupportBehavior(
  players: readonly TacticalActor[],
  playerIndex: number,
  ballOwnerIndex: number,
  attackDir: 1 | -1,
  ballX: number,
  ballZ: number,
  assignments: TeamAssignments,
  target: TacticalTarget
): void {
  const player = players[playerIndex];
  if (!player) return;
  const supportIndex = player.team === 'home' ? assignments.homeSupport : assignments.awaySupport;
  const supportB = player.team === 'home' ? assignments.homeSupportB : assignments.awaySupportB;
  const supportC = player.team === 'home' ? assignments.homeSupportC : assignments.awaySupportC;
  const runnerIndex = player.team === 'home' ? assignments.homeRunner : assignments.awayRunner;
  const owner = players[ballOwnerIndex];

  const onWingInFinalThird = Math.abs(ballX) > 10 && ballZ * attackDir > 26;

  if (playerIndex === runnerIndex && getActorPosition(player) === 'ATA') {
    let firstDefender = -Infinity;
    let secondDefender = -Infinity;
    for (let i = 0; i < players.length; i++) {
      const defender = players[i];
      if (defender.team === player.team || defender.sentOff || defender.isGK) continue;
      const progress = defender.pos.z * attackDir;
      if (progress > firstDefender) {
        secondDefender = firstDefender;
        firstDefender = progress;
      } else if (progress > secondDefender) {
        secondDefender = progress;
      }
    }
    const ballProgress = ballZ * attackDir;
    const onsideCap = Math.max(ballProgress - 0.5, secondDefender - 1.3);
    const runProgress = onWingInFinalThird
      ? Math.min(43.5, onsideCap)
      : Math.min(ballProgress + 6, onsideCap);
    target.z = attackDir * Math.max(target.z * attackDir, runProgress);
    if (onWingInFinalThird) {
      target.x = Math.sign(player.roleX || -Math.sign(ballX) || 1) * 5.2;
    } else if (Math.abs(ballX) < 12) {
      target.x += Math.sign(player.roleX || 1) * 3.2;
    }
    target.x = Math.max(-32, Math.min(32, target.x));
    target.z = Math.max(-47, Math.min(47, target.z));
    return;
  }

  const supportSlot =
    playerIndex === supportIndex ? 0 : playerIndex === supportB ? 1 : playerIndex === supportC ? 2 : -1;
  if (supportSlot >= 0 && owner) {
    if (getActorPosition(player) === 'DEF' && ballZ * attackDir > 6) {
      return;
    }
    if (onWingInFinalThird && getActorPosition(player) !== 'DEF') {
      const wingSign = Math.sign(ballX) || 1;
      if (supportSlot === 0) {
        // Near-post / penalty-spot option
        target.x = wingSign * 4.0;
        target.z = attackDir * 41.5;
      } else if (supportSlot === 1) {
        // Far-post run
        target.x = -wingSign * 6.5;
        target.z = attackDir * 41.0;
      } else {
        // Edge of box cutback option
        target.x = wingSign * 7.5;
        target.z = attackDir * 32.5;
      }
      target.x = Math.max(-32, Math.min(32, target.x));
      target.z = Math.max(-47, Math.min(47, target.z));
      return;
    }
    let nearestOpponent: TacticalActor | null = null;
    let nearestDistance = 64;
    for (let i = 0; i < players.length; i++) {
      const opponent = players[i];
      if (opponent.team === player.team || opponent.sentOff || opponent.isGK) continue;
      const dx = opponent.pos.x - target.x;
      const dz = opponent.pos.z - target.z;
      const distance = dx * dx + dz * dz;
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestOpponent = opponent;
      }
    }
    const openSide = nearestOpponent
      ? target.x >= nearestOpponent.pos.x ? 1 : -1
      : Math.sign(player.roleX || (supportSlot === 1 ? -1 : 1));
    const lane = supportSlot === 1 ? -openSide : openSide;
    target.x += lane * (2.8 + supportSlot * 1.6);
    target.z = ballZ + attackDir * (supportSlot === 0 ? 1.6 : supportSlot === 1 ? -1.4 : -4.6);
    target.x = Math.max(-32, Math.min(32, target.x));
    target.z = Math.max(-47, Math.min(47, target.z));
    return;
  }

  target.x = Math.max(-32, Math.min(32, target.x));
  target.z = Math.max(-47, Math.min(47, target.z));
}

export function updateCoverTarget(
  players: readonly TacticalActor[],
  coverIndex: number,
  pressIndex: number,
  attackDir: 1 | -1,
  target: TacticalTarget
): boolean {
  const presser = players[pressIndex];
  if (!presser || coverIndex < 0) return false;
  target.x = presser.pos.x * 0.58;
  target.z = presser.pos.z - attackDir * 4.5;
  target.x = Math.max(-32, Math.min(32, target.x));
  target.z = Math.max(-47, Math.min(47, target.z));
  return true;
}

export function applyDefensiveZone(
  players: readonly TacticalActor[],
  playerIndex: number,
  attackDir: 1 | -1,
  pressIndex: number,
  target: TacticalTarget
): void {
  const player = players[playerIndex];
  if (!player || player.isGK || playerIndex === pressIndex) return;

  let marker: TacticalActor | null = null;
  let bestLane = Infinity;
  const laneX = player.roleX * 26;
  for (let i = 0; i < players.length; i++) {
    const opponent = players[i];
    if (opponent.team === player.team || opponent.sentOff || opponent.isGK) continue;
    const lane = Math.abs(opponent.pos.x - laneX);
    const depth = (opponent.pos.z - player.pos.z) * attackDir;
    if (depth < -16) continue;
    const score = lane + Math.max(0, -depth) * 0.35;
    if (score < bestLane) {
      bestLane = score;
      marker = opponent;
    }
  }
  if (!marker || bestLane > 18) return;

  const coverX = marker.pos.x * 0.62 + laneX * 0.38;
  const coverZ = marker.pos.z - attackDir * (getActorPosition(player) === 'DEF' ? 3.4 : 2.4);
  target.x = target.x * 0.35 + coverX * 0.65;
  target.z = target.z * 0.4 + coverZ * 0.6;
  target.x = Math.max(-32, Math.min(32, target.x));
  target.z = Math.max(-47, Math.min(47, target.z));
}

/** Minimum viewing angle of the goal mouth (radians) for a shot to be worth taking. */
export const SHOOT_MIN_ANGLE = 0.26;

/**
 * Angle (radians) opened by the goal mouth as seen from the ball position.
 * Central and close positions give a big angle; wide or far positions give a small one.
 */
export function getGoalAngle(ballX: number, ballZ: number, attackDir: 1 | -1): number {
  const goalZ = attackDir * HALF_L;
  const forward = (goalZ - ballZ) * attackDir;
  if (forward <= 0.5) return 0;
  const left = Math.atan2(-GOAL_HALF_W - ballX, forward);
  const right = Math.atan2(GOAL_HALF_W - ballX, forward);
  return Math.abs(left - right);
}

export function chooseCpuAction(
  players: readonly TacticalActor[],
  actorIndex: number,
  attackDir: 1 | -1,
  decision: CpuDecision
): void {
  const actor = players[actorIndex];
  decision.state = 'BUILD_UP';
  decision.action = 'none';
  decision.targetIndex = -1;
  if (!actor) return;

  const distanceToGoal = HALF_L - actor.pos.z * attackDir;
  let pressure = Infinity;
  let bestTarget = -1;
  let bestScore = -Infinity;

  const opponents: Array<{ x: number; z: number; radius: number; isGK: boolean }> = [];
  for (let i = 0; i < players.length; i++) {
    const o = players[i];
    if (o.team === actor.team || o.sentOff) continue;
    opponents.push({ x: o.pos.x, z: o.pos.z, radius: 0.4, isGK: o.isGK });
  }

  for (let i = 0; i < players.length; i++) {
    const other = players[i];
    if (other.sentOff || other.index === actor.index && other.team === actor.team) continue;
    const dx = other.pos.x - actor.pos.x;
    const dz = other.pos.z - actor.pos.z;
    const distanceSq = dx * dx + dz * dz;
    if (other.team !== actor.team && !other.isGK && distanceSq < pressure) pressure = distanceSq;
    if (other.team !== actor.team || other.isGK || other.index === actor.index) continue;

    const distance = Math.sqrt(distanceSq);
    const ahead = dz * attackDir;
    if (distance < 3 || distance > 30 || ahead < -2) continue;

    // Avoid passes whose lane is blocked by an opponent
    const laneClearance = passLaneClearance(
      actor.pos.x,
      actor.pos.z,
      other.pos.x,
      other.pos.z,
      opponents
    );
    // Avoid passing to a tightly marked teammate
    let receiverPenalty = 0;
    for (let k = 0; k < opponents.length; k++) {
      const marker = opponents[k];
      if (marker.isGK) continue;
      const markDist = Math.hypot(marker.x - other.pos.x, marker.z - other.pos.z);
      if (markDist < 2.5) {
        receiverPenalty = Math.min(receiverPenalty, -(2.5 - markDist) * 1.4);
      }
    }

    const score =
      ahead * 0.11 -
      distance * 0.025 +
      (Math.abs(other.pos.x) < Math.abs(actor.pos.x) ? 0.25 : 0) +
      passLanePenalty(laneClearance) +
      receiverPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestTarget = i;
    }
  }

  const pressureDistance = Math.sqrt(pressure);
  const goalAngle = getGoalAngle(actor.pos.x, actor.pos.z, attackDir);
  // A pass with a very negative score is blocked or heavily marked: keep the ball instead.
  const hasClearPass = bestTarget >= 0 && bestScore > -1.6;

  if (distanceToGoal < 22 && goalAngle >= SHOOT_MIN_ANGLE) {
    decision.state = 'ATTACK';
    decision.action = 'shoot';
  } else if (distanceToGoal < 28 && Math.abs(actor.pos.x) > 17 && hasClearPass) {
    decision.state = 'ATTACK';
    decision.action = 'cross';
    decision.targetIndex = bestTarget;
  } else if (
    hasClearPass &&
    (pressureDistance < 3 || bestScore > 1.25 || distanceToGoal < 35)
  ) {
    decision.state = 'BUILD_UP';
    decision.action = 'pass';
    decision.targetIndex = bestTarget;
  } else if (pressureDistance < 4) {
    decision.state = 'PRESS';
  }
}

export function randomCpuPassPower(state: RandomState, distance: number): number {
  const variation = nextDeterministicRandom(state) * 0.12;
  return Math.max(0.52, Math.min(0.86, 0.54 + distance * 0.006 + variation));
}

export function getTeamAIState(
  team: TacticalSide,
  possessionTeam: TacticalSide | null,
  playerIndex: number,
  ballOwnerIndex: number,
  pressIndex: number,
  coverIndex: number,
  distanceToGoal: number
): CpuState {
  if (team === possessionTeam) {
    return playerIndex === ballOwnerIndex && distanceToGoal < 22 ? 'ATTACK' : 'BUILD_UP';
  }
  if (playerIndex === pressIndex) return 'PRESS';
  if (playerIndex === coverIndex) return 'COVER';
  return 'DEFEND';
}