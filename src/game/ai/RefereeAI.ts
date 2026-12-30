import { HALF_L, HALF_W } from '../sim/physics';
import type { TacticalActor, TacticalSide, TacticalTarget } from './TacticalAI';

export function getNearestTeamToBall(
  players: readonly TacticalActor[],
  ballX: number,
  ballZ: number,
  ownerIndex = -1
): TacticalSide {
  const owner = players[ownerIndex];
  if (owner && !owner.sentOff) return owner.team;

  let homeDistance = Infinity;
  let awayDistance = Infinity;
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.sentOff) continue;
    const dx = player.pos.x - ballX;
    const dz = player.pos.z - ballZ;
    const distance = dx * dx + dz * dz;
    if (player.team === 'home' && distance < homeDistance) homeDistance = distance;
    else if (player.team === 'away' && distance < awayDistance) awayDistance = distance;
  }
  return homeDistance <= awayDistance ? 'home' : 'away';
}

export function updateRefereeTarget(
  players: readonly TacticalActor[],
  ballX: number,
  ballZ: number,
  ballVelX: number,
  ballVelZ: number,
  refereeX: number,
  refereeZ: number,
  target: TacticalTarget
): void {
  let flowX = ballVelX;
  let flowZ = ballVelZ;
  let speed = Math.hypot(flowX, flowZ);
  if (speed < 1.2) {
    flowX = 0;
    flowZ = ballZ >= 0 ? 1 : -1;
    speed = 1;
  }
  flowX /= speed;
  flowZ /= speed;

  const perpendicularX = -flowZ;
  const perpendicularZ = flowX;
  target.x = ballX - flowX * 11 + perpendicularX * 2.8;
  target.z = ballZ - flowZ * 11 + perpendicularZ * 2.8;

  let nearestPlayerDistSq = Infinity;
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.sentOff) continue;
    const dx = player.pos.x - target.x;
    const dz = player.pos.z - target.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < nearestPlayerDistSq) nearestPlayerDistSq = distSq;
  }

  if (nearestPlayerDistSq < 16) {
    const currentSide = (refereeX - target.x) * perpendicularX + (refereeZ - target.z) * perpendicularZ;
    const evadeSide = currentSide >= 0 ? -1 : 1;
    target.x += perpendicularX * 6 * evadeSide;
    target.z += perpendicularZ * 6 * evadeSide;
  }

  target.x = Math.max(-HALF_W + 2, Math.min(HALF_W - 2, target.x));
  target.z = Math.max(-HALF_L + 2, Math.min(HALF_L - 2, target.z));
}

export function getSecondLastDefenderZ(
  players: readonly TacticalActor[],
  defendingTeam: TacticalSide,
  attackDir: 1 | -1
): number {
  let first = -Infinity;
  let second = -Infinity;
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.team !== defendingTeam || player.sentOff) continue;
    const progress = player.pos.z * attackDir;
    if (progress > first) {
      second = first;
      first = progress;
    } else if (progress > second) {
      second = progress;
    }
  }
  return Number.isFinite(second) ? second * attackDir : 0;
}

export function getAssistantTargetZ(
  players: readonly TacticalActor[],
  defendingTeam: TacticalSide,
  attackDir: 1 | -1,
  minZ: number,
  maxZ: number,
  ballZ = Number.NaN
): number {
  const lineZ = getSecondLastDefenderZ(players, defendingTeam, attackDir);
  let effective = lineZ;
  if (Number.isFinite(ballZ)) {
    // The flag line is whichever of the ball and the penultimate defender
    // is closer to the goal being attacked.
    effective = attackDir === 1 ? Math.max(lineZ, ballZ) : Math.min(lineZ, ballZ);
  }
  return Math.max(minZ, Math.min(maxZ, effective));
}