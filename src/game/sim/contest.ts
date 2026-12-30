import { GOAL_HEIGHT } from './physics';

/**
 * Pure helpers for ball contests (steals / tackles), pass-lane safety and goalkeeping.
 */

export interface DefendingStats {
  defending?: number;
  ovr: number;
}

/**
 * Returns the defending attribute. Old saved squads without `defending`
 * fall back to a value derived from the overall rating.
 */
export function getDefendingStat(data: DefendingStats): number {
  if (typeof data.defending === 'number' && Number.isFinite(data.defending)) {
    return Math.max(1, Math.min(99, data.defending));
  }
  return Math.max(1, Math.min(99, data.ovr - 4));
}

/**
 * Probability (0..1) that a defender wins the ball from the carrier.
 * `bonus` > 1 is used for slide tackles, which are riskier but stronger.
 */
export function computeStealChance(defending: number, carrierSkill: number, bonus = 1): number {
  const base = 0.2 + (defending - carrierSkill) * 0.012;
  return Math.max(0.06, Math.min(0.85, base * bonus));
}

export interface LaneObstacle {
  x: number;
  z: number;
  /** Extra clearance added to the opponent's body radius. */
  radius?: number;
}

/**
 * Smallest distance between any opponent and the straight pass line
 * from (fromX, fromZ) to (toX, toZ). Returns Infinity when there are no opponents.
 */
export function passLaneClearance(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  opponents: ReadonlyArray<LaneObstacle>
): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const lenSq = dx * dx + dz * dz;
  let best = Infinity;
  for (let i = 0; i < opponents.length; i++) {
    const opp = opponents[i];
    let t = 0;
    if (lenSq > 1e-6) {
      t = ((opp.x - fromX) * dx + (opp.z - fromZ) * dz) / lenSq;
      t = Math.max(0, Math.min(1, t));
    }
    const cx = fromX + dx * t;
    const cz = fromZ + dz * t;
    const d = Math.hypot(opp.x - cx, opp.z - cz) - (opp.radius ?? 0);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Score penalty for a pass target based on how close opponents are to the lane.
 * Clear lanes (>= 2.6m) get 0; heavily blocked lanes get -5.
 */
export function passLanePenalty(clearance: number): number {
  if (!Number.isFinite(clearance) || clearance >= 2.6) return 0;
  if (clearance <= 1.0) return -5;
  return -5 * ((2.6 - clearance) / 1.6);
}

/**
 * Delay (seconds) before a goalkeeper reacts to an incoming shot.
 * Better keepers react faster, but nobody reacts instantly.
 */
export function gkReactionSeconds(ovr: number, defending?: number): number {
  const skill = Math.max(1, Math.min(99, (ovr + (defending ?? ovr)) / 2));
  return Math.max(0.16, Math.min(0.42, 0.36 - (skill - 50) * 0.0022));
}

/**
 * Horizontal save reach for a goalkeeper, in metres, at ball height `ballY`.
 * Low balls are easy to reach, high balls need a dive, and diving extends the reach.
 */
export function gkReachByHeight(ovr: number, ballY: number, diving: boolean): number {
  if (ballY > GOAL_HEIGHT + 0.15) return 0;
  const base = 0.95 + (ovr / 100) * 0.55;
  let heightFactor: number;
  if (ballY <= 0.9) {
    heightFactor = 1;
  } else if (ballY <= 1.5) {
    heightFactor = 1 - ((ballY - 0.9) / 0.6) * 0.18;
  } else {
    heightFactor = 0.82 - Math.min(1, (ballY - 1.5) / (GOAL_HEIGHT - 1.5)) * 0.42;
  }
  return base * heightFactor * (diving ? 1.55 : 1);
}
