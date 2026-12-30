import { HALF_L, HALF_W } from './physics';

export interface SimplePlayerRef {
  team: 'home' | 'away';
  isGK: boolean;
  index: number;
  pos: { x: number; z: number };
}

/**
 * Checks whether coordinates lie inside the specified goal's 18-yard penalty box.
 * `defendingEnd` is +1 for the +HALF_L goal, -1 for the -HALF_L goal.
 */
export function isInsidePenaltyBox(
  x: number,
  z: number,
  defendingEnd: 1 | -1
): boolean {
  if (Math.abs(x) > 20.16) return false;
  const distFromGoalLine = defendingEnd === 1 ? HALF_L - z : z - -HALF_L;
  return distFromGoalLine >= 0 && distFromGoalLine <= 16.5;
}

/**
 * Returns the Z coordinate of the penalty spot for a given defending end.
 */
export function getPenaltySpotZ(defendingEnd: 1 | -1): number {
  return defendingEnd === 1 ? HALF_L - 11 : -HALF_L + 11;
}

/**
 * Returns true if `receiver` is in an offside position at the moment of the pass.
 * Considers opponent half, ahead of the ball, and ahead of the second-last opponent defender.
 */
export function isOffsidePosition(
  receiver: SimplePlayerRef,
  ballZ: number,
  allPlayers: SimplePlayerRef[],
  attackDir: 1 | -1
): boolean {
  if (receiver.isGK) return false;
  // Must be in opponent's half
  if (receiver.pos.z * attackDir <= 0.1) return false;
  // Must be ahead of the ball
  if ((receiver.pos.z - ballZ) * attackDir <= 0.35) return false;

  const opponents = allPlayers.filter((p) => p.team !== receiver.team);
  if (opponents.length < 2) return false;

  // Sort opponents from deepest (closest to their own goal) outward
  const sortedZ = opponents
    .map((o) => o.pos.z * attackDir)
    .sort((a, b) => b - a);
  const secondLastDefenderZ = sortedZ[1];

  return receiver.pos.z * attackDir > secondLastDefenderZ + 0.35;
}

/**
 * Computes the Z coordinate of the offside line (second-last defending player) for assistant referees.
 */
export function getOffsideLineZ(
  defendingTeam: 'home' | 'away',
  allPlayers: SimplePlayerRef[],
  attackDirOfAttacker: 1 | -1
): number {
  const defenders = allPlayers.filter((p) => p.team === defendingTeam);
  if (defenders.length < 2) return 0;
  const sorted = defenders
    .map((d) => d.pos.z)
    .sort((a, b) => (attackDirOfAttacker === 1 ? b - a : a - b));
  return sorted[1];
}

/**
 * Clamps a throw-in aim angle so the ball is always thrown onto the pitch (inward).
 */
export function clampThrowInRotation(rotY: number, spotX: number): number {
  // sin(rotY) is X direction. On right touchline (+HALF_W), must point -X (sin <= -0.18).
  // On left touchline (-HALF_W), must point +X (sin >= 0.18).
  let dx = Math.sin(rotY);
  const dz = Math.cos(rotY);
  if (spotX > 0 && dx > -0.22) {
    dx = -0.22;
  } else if (spotX < 0 && dx < 0.22) {
    dx = 0.22;
  }
  return Math.atan2(dx, dz);
}

/**
 * Pushes opposing players away from a set-piece spot to respect minimum distance
 * (9.15m for free kicks / corners, 2.5m for throw-ins).
 */
export function enforceSetPieceDistance(
  players: SimplePlayerRef[],
  takingTeam: 'home' | 'away',
  spotX: number,
  spotZ: number,
  minDistance: number
): void {
  for (const p of players) {
    if (p.team === takingTeam || p.isGK) continue;
    const dx = p.pos.x - spotX;
    const dz = p.pos.z - spotZ;
    const dist = Math.hypot(dx, dz);
    if (dist < minDistance) {
      const safeDist = Math.max(0.01, dist);
      const nx = dist < 0.01 ? (spotX >= 0 ? -1 : 1) : dx / safeDist;
      const nz = dist < 0.01 ? 0 : dz / safeDist;
      p.pos.x = Math.max(-HALF_W + 1, Math.min(HALF_W - 1, spotX + nx * minDistance));
      p.pos.z = Math.max(-HALF_L + 1, Math.min(HALF_L - 1, spotZ + nz * minDistance));
    }
  }
}

/**
 * Picks the best set-piece taker from a team (nearest non-GK to the spot, or GK for goal kick).
 */
export function selectSetPieceTaker<T extends SimplePlayerRef>(
  players: T[],
  team: 'home' | 'away',
  type: 'lateral' | 'escanteio' | 'tiro_meta' | 'falta' | 'penalti',
  spotX: number,
  spotZ: number,
  preferredIdx?: number
): T | undefined {
  if (type === 'tiro_meta') {
    return players.find((p) => p.team === team && p.isGK);
  }
  if (preferredIdx !== undefined) {
    const pref = players.find((p) => p.team === team && !p.isGK && p.index === preferredIdx);
    if (pref) return pref;
  }
  let best: T | undefined;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.team !== team || p.isGK) continue;
    const d = Math.hypot(p.pos.x - spotX, p.pos.z - spotZ);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/**
 * Computes defending wall coordinates for a free kick outside the penalty box.
 */
export function computeWallPositions(
  spotX: number,
  spotZ: number,
  targetGoalZ: number,
  count = 3
): Array<{ x: number; z: number }> {
  const dx = -spotX;
  const dz = targetGoalZ - spotZ;
  const dist = Math.max(1, Math.hypot(dx, dz));
  const fx = dx / dist;
  const fz = dz / dist;
  // Perpendicular to line toward goal
  const rx = -fz;
  const rz = fx;
  const wallDist = Math.min(9.2, dist - 2);
  const cx = spotX + fx * wallDist;
  const cz = spotZ + fz * wallDist;
  const slots: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < count; i++) {
    const offset = (i - (count - 1) / 2) * 0.95;
    slots.push({
      x: Math.max(-HALF_W + 1, Math.min(HALF_W - 1, cx + rx * offset)),
      z: Math.max(-HALF_L + 1, Math.min(HALF_L - 1, cz + rz * offset)),
    });
  }
  return slots;
}
