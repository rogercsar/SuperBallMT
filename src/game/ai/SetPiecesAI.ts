import { HALF_L, HALF_W } from '../sim/physics';
import { getActorPosition } from './TacticalAI';
import type { TacticalActor, TacticalSide, TacticalTarget } from './TacticalAI';

export type SetPieceKind = 'lateral' | 'escanteio' | 'tiro_meta' | 'falta' | 'penalti';
export type MatchFlowPhase =
  | 'PLAYING'
  | 'KICKOFF'
  | 'THROW_IN'
  | 'CORNER'
  | 'GOAL_KICK'
  | 'FREE_KICK'
  | 'PENALTY'
  | 'GOAL_CELEBRATION';

export interface SetPieceActor extends TacticalActor {
  rotY: number;
}

export interface BallVelocityTarget {
  x: number;
  y: number;
  z: number;
}

export function getAutomaticRestartDelay(type: SetPieceKind): number {
  if (type === 'lateral') return 1;
  if (type === 'escanteio') return 1.5;
  if (type === 'tiro_meta') return 1.2;
  if (type === 'penalti') return 2.5;
  return 1.6;
}

export function getKickoffPosition(
  side: TacticalSide,
  kickoffTeam: TacticalSide,
  index: number,
  slotX: number,
  slotZ: number,
  homeAttackDir: 1 | -1,
  target: TacticalTarget
): void {
  const attackDir = side === 'home' ? homeAttackDir : -homeAttackDir;
  let x = side === 'home' ? slotX * HALF_W * 0.88 * homeAttackDir : -slotX * HALF_W * 0.88 * homeAttackDir;
  let z = slotZ * HALF_L * 0.92 * attackDir;
  if (attackDir === 1) z = Math.min(-2.8, z);
  else z = Math.max(2.8, z);

  if (index === 10 && kickoffTeam === side) {
    x = 0;
    z = -attackDir * 0.95;
  } else if (kickoffTeam !== side && Math.hypot(x, z) < 10.6) {
    z = -attackDir * 10.8;
  }
  target.x = x;
  target.z = z;
}

export function arrangeSetPiecePositions(
  players: readonly SetPieceActor[],
  takingTeam: TacticalSide,
  type: SetPieceKind,
  spotX: number,
  spotZ: number,
  attackDir: 1 | -1,
  takerIndex: number
): void {
  if (type === 'escanteio') {
    const side = spotX >= 0 ? 1 : -1;
    for (let i = 0; i < players.length; i++) {
      const player = players[i];
      if (player.sentOff) continue;
      const teamAttackDir = player.team === takingTeam ? attackDir : -attackDir;
      const goalZ = teamAttackDir * HALF_L;
      if (player.isGK) {
        if (player.team !== takingTeam) {
          player.pos.x = 0;
          player.pos.z = goalZ - teamAttackDir * 1.5;
          player.rotY = Math.atan2(spotX, spotZ - player.pos.z);
        }
        continue;
      }
      if (player.team === takingTeam && player.index === takerIndex) continue;
      if (player.team === takingTeam) {
        if (player.index === 9) {
          player.pos.x = side * 3.5;
          player.pos.z = goalZ - teamAttackDir * 10.5;
        } else if (player.index === 10) {
          player.pos.x = -side * 2;
          player.pos.z = goalZ - teamAttackDir * 8.5;
        }
        else if (player.index === 2 || player.index === 3) {
          player.pos.x = (player.index === 2 ? -1 : 1) * 4.5;
          player.pos.z = goalZ - teamAttackDir * 13.5;
        } else if (player.index === 5) {
          player.pos.x = 0;
          player.pos.z = goalZ - teamAttackDir * 23;
        }
      } else if (getActorPosition(player) === 'DEF' && player.index <= 4) {
        const lane = player.index - 2.5;
        player.pos.x = lane * 2.5;
        player.pos.z = goalZ - teamAttackDir * 5.2;
        player.rotY = Math.atan2(spotX - player.pos.x, spotZ - player.pos.z);
      } else if (getActorPosition(player) === 'ATA') {
        player.pos.x = 0;
        player.pos.z = goalZ - teamAttackDir * 25;
      }
    }
    return;
  }

  if (type === 'tiro_meta') {
    const ownGoalZ = -attackDir * HALF_L;
    let defenderLane = 0;
    for (let i = 0; i < players.length; i++) {
      const player = players[i];
      if (player.sentOff || player.isGK) continue;
      if (player.team === takingTeam && getActorPosition(player) === 'DEF' && player.index !== takerIndex) {
        const lane = defenderLane++;
        const direction = lane % 2 === 0 ? -1 : 1;
        player.pos.x = direction * (9 + Math.floor(lane / 2) * 3);
        player.pos.z = ownGoalZ + attackDir * 12;
      } else if (player.team !== takingTeam) {
        const posRole = getActorPosition(player);
        if (posRole === 'ATA') {
          player.pos.z = ownGoalZ + attackDir * 19;
        } else if (posRole === 'MEI') {
          player.pos.z = ownGoalZ + attackDir * 36;
        } else {
          // DEF drops back into own half so they never abandon defense on a goal kick
          player.pos.z = ownGoalZ + attackDir * 68;
        }
      }
    }
  }

  if (type === 'lateral') {
    const xBase = spotX > 0 ? spotX - 5 : spotX + 5;
    for (let i = 0; i < players.length; i++) {
      const player = players[i];
      if (player.team !== takingTeam || player.sentOff || player.isGK || player.index === takerIndex) continue;
      if (player.index === 9 || player.index === 10 || (getActorPosition(player) === 'MEI' && player.index === 7)) {
        const lane = player.index === 9 ? -1 : player.index === 10 ? 1 : 0;
        player.pos.x = xBase + lane * 4;
        player.pos.z = spotZ + attackDir * (getActorPosition(player) === 'ATA' ? 8 : 5);
      }
    }

    // Keep opponents marking receivers from a realistic distance (no wall right on the throw-in)
    let assignedMarkers = 0;
    for (let i = 0; i < players.length; i++) {
      const marker = players[i];
      if (marker.team === takingTeam || marker.sentOff || marker.isGK) continue;
      if (assignedMarkers < 2) {
        const receiverIdx = assignedMarkers === 0 ? 9 : 10;
        const receiver = players.find((p) => p.team === takingTeam && p.index === receiverIdx);
        if (receiver) {
          const dx = receiver.pos.x - spotX;
          const dz = receiver.pos.z - spotZ;
          const len = Math.max(1, Math.hypot(dx, dz));
          marker.pos.x = receiver.pos.x - (dx / len) * 2.5;
          marker.pos.z = receiver.pos.z - (dz / len) * 2.5;
          assignedMarkers++;
          continue;
        }
      }
      // Push any opponent away from the throw-in spot by at least 5m so they never form a wall
      const dxSpot = marker.pos.x - spotX;
      const dzSpot = marker.pos.z - spotZ;
      const distSpot = Math.hypot(dxSpot, dzSpot);
      if (distSpot < 5.0) {
        const nx = distSpot > 0.1 ? dxSpot / distSpot : spotX > 0 ? -1 : 1;
        const nz = distSpot > 0.1 ? dzSpot / distSpot : 0;
        marker.pos.x = spotX + nx * 5.2;
        marker.pos.z = spotZ + nz * 5.2;
      }
    }
    return;
  }
}

export function chooseAutomaticRestartTarget(
  players: readonly SetPieceActor[],
  takingTeam: TacticalSide,
  type: SetPieceKind,
  spotX: number,
  spotZ: number,
  attackDir: 1 | -1,
  takerIndex: number,
  target: TacticalTarget
): number {
  let bestIndex = -1;
  let bestScore = -Infinity;
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.team !== takingTeam || player.sentOff || player.isGK || player.index === takerIndex) continue;
    const dx = player.pos.x - spotX;
    const dz = player.pos.z - spotZ;
    const distance = Math.hypot(dx, dz);
    const progress = (player.pos.z - spotZ) * attackDir;
    const score = type === 'escanteio'
      ? -Math.abs(player.pos.x) * 0.45 - distance * 0.04
      : progress * 0.12 - distance * 0.025;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  if (bestIndex >= 0) {
    target.x = players[bestIndex].pos.x;
    target.z = players[bestIndex].pos.z;
  } else {
    target.x = 0;
    target.z = spotZ + attackDir * 20;
  }
  return bestIndex;
}

export function updateAutomaticRestartVelocity(
  type: SetPieceKind,
  spotX: number,
  spotZ: number,
  targetX: number,
  targetZ: number,
  attackDir: 1 | -1,
  velocity: BallVelocityTarget
): void {
  const dx = targetX - spotX;
  const dz = targetZ - spotZ;
  const distance = Math.max(1, Math.hypot(dx, dz));
  const directionX = dx / distance;
  const directionZ = dz / distance;

  if (type === 'escanteio') {
    velocity.x = directionX * 17;
    velocity.y = 9;
    velocity.z = directionZ * 17;
  } else if (type === 'tiro_meta') {
    velocity.x = directionX * 24;
    velocity.y = 8.5;
    velocity.z = directionZ * 24;
  } else if (type === 'lateral') {
    velocity.x = directionX * 11;
    velocity.y = 4.2;
    velocity.z = directionZ * 11;
  } else {
    velocity.x = directionX * 13;
    velocity.y = 2.5;
    velocity.z = directionZ * 13;
  }
  if (Math.abs(velocity.z) < 1) velocity.z = attackDir * 1;
}

export function findSetPieceTakerIndex(
  players: readonly SetPieceActor[],
  takingTeam: TacticalSide,
  type: SetPieceKind,
  spotX: number,
  spotZ: number,
  preferredIndex = -1
): number {
  let bestIndex = -1;
  let bestDistance = Infinity;
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.team !== takingTeam || player.sentOff) continue;
    if (type === 'tiro_meta' && player.isGK) return i;
    if (player.isGK) continue;
    if (player.index === preferredIndex) return i;
    const dx = player.pos.x - spotX;
    const dz = player.pos.z - spotZ;
    const distance = dx * dx + dz * dz;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }
  return bestIndex;
}

export function positionDefensiveWall(
  players: readonly SetPieceActor[],
  takingTeam: TacticalSide,
  spotX: number,
  spotZ: number,
  targetGoalZ: number
): void {
  let nearest1 = -1;
  let nearest2 = -1;
  let nearest3 = -1;
  let dist1 = Infinity;
  let dist2 = Infinity;
  let dist3 = Infinity;
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.team === takingTeam || player.isGK || player.sentOff) continue;
    const dx = player.pos.x - spotX;
    const dz = player.pos.z - spotZ;
    const distance = dx * dx + dz * dz;
    if (distance < dist1) {
      dist3 = dist2; nearest3 = nearest2;
      dist2 = dist1; nearest2 = nearest1;
      dist1 = distance; nearest1 = i;
    } else if (distance < dist2) {
      dist3 = dist2; nearest3 = nearest2;
      dist2 = distance; nearest2 = i;
    } else if (distance < dist3) {
      dist3 = distance; nearest3 = i;
    }
  }

  const dx = -spotX;
  const dz = targetGoalZ - spotZ;
  const distance = Math.max(1, Math.hypot(dx, dz));
  const forwardX = dx / distance;
  const forwardZ = dz / distance;
  const rightX = -forwardZ;
  const rightZ = forwardX;
  const wallDistance = Math.min(9.2, distance - 2);
  const centerX = spotX + forwardX * wallDistance;
  const centerZ = spotZ + forwardZ * wallDistance;
  for (let i = 0; i < 3; i++) {
    const playerIndex = i === 0 ? nearest1 : i === 1 ? nearest2 : nearest3;
    if (playerIndex < 0) continue;
    const offset = (i - 1) * 0.95;
    const defender = players[playerIndex];
    defender.pos.x = Math.max(-HALF_W + 1, Math.min(HALF_W - 1, centerX + rightX * offset));
    defender.pos.z = Math.max(-HALF_L + 1, Math.min(HALF_L - 1, centerZ + rightZ * offset));
    defender.rotY = Math.atan2(spotX - defender.pos.x, spotZ - defender.pos.z);
  }
}

export function getSetPiecePhase(type: SetPieceKind): MatchFlowPhase {
  if (type === 'lateral') return 'THROW_IN';
  if (type === 'escanteio') return 'CORNER';
  if (type === 'tiro_meta') return 'GOAL_KICK';
  if (type === 'penalti') return 'PENALTY';
  return 'FREE_KICK';
}