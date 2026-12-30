import { GOAL_HALF_W, HALF_L } from '../sim/physics';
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
  homeRunner: number;
  awaySupport: number;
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
    homeRunner: -1,
    awaySupport: -1,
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
  assignments.homeRunner = -1;
  assignments.awaySupport = -1;
  assignments.awayRunner = -1;

  let homePressDistance = Infinity;
  let homeCoverDistance = Infinity;
  let awayPressDistance = Infinity;
  let awayCoverDistance = Infinity;
  let homeSupportDistance = Infinity;
  let awaySupportDistance = Infinity;
  let homeRunnerProgress = -Infinity;
  let awayRunnerProgress = -Infinity;

  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.isGK || player.sentOff) continue;
    const dx = player.pos.x - ballX;
    const dz = player.pos.z - ballZ;
    const distance = dx * dx + dz * dz;

    if (player.team === 'home') {
      if (player.index !== controlledHomeIndex) {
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
          homeSupportDistance = distance;
          assignments.homeSupport = i;
        }
        const progress = player.roleZ * homeAttackDir;
        if (getActorPosition(player) === 'ATA' && progress > homeRunnerProgress) {
          homeRunnerProgress = progress;
          assignments.homeRunner = i;
        }
      }
    } else {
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
          awaySupportDistance = distance;
          assignments.awaySupport = i;
        }
        const progress = player.roleZ * -homeAttackDir;
        if (getActorPosition(player) === 'ATA' && progress > awayRunnerProgress) {
          awayRunnerProgress = progress;
          assignments.awayRunner = i;
        }
      }
    }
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
  const runnerIndex = player.team === 'home' ? assignments.homeRunner : assignments.awayRunner;
  const owner = players[ballOwnerIndex];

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
    const runProgress = Math.min(ballProgress + 6, secondDefender - 1.5);
    target.z = attackDir * Math.max(target.z * attackDir, runProgress);
    if (Math.abs(ballX) < 12) target.x += Math.sign(player.roleX || 1) * 3.2;
    target.x = Math.max(-32, Math.min(32, target.x));
    target.z = Math.max(-47, Math.min(47, target.z));
    return;
  }

  if (playerIndex === supportIndex && owner) {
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
    if (nearestOpponent) {
      const side = target.x >= nearestOpponent.pos.x ? 1 : -1;
      target.x += side * 2.8;
    }
    target.z += attackDir * 1.8;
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
    const score = ahead * 0.11 - distance * 0.025 + (Math.abs(other.pos.x) < Math.abs(actor.pos.x) ? 0.25 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestTarget = i;
    }
  }

  const pressureDistance = Math.sqrt(pressure);
  if (distanceToGoal < 22 && Math.abs(actor.pos.x) < GOAL_HALF_W + 11) {
    decision.state = 'ATTACK';
    decision.action = 'shoot';
  } else if (distanceToGoal < 28 && Math.abs(actor.pos.x) > 17 && bestTarget >= 0) {
    decision.state = 'ATTACK';
    decision.action = 'cross';
    decision.targetIndex = bestTarget;
  } else if (bestTarget >= 0 && (pressureDistance < 3 || bestScore > 1.25 || distanceToGoal < 35)) {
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