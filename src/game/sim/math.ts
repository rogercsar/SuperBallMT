import { HALF_L, HALF_W } from './physics';

/**
 * Deterministic PRNG (Mulberry32) so crowd layout stays stable across quality/kit changes.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Separates overlapping players gently in the XZ plane.
 */
export function separatePlayers(
  players: Array<{
    pos: { x: number; z: number };
    isGK?: boolean;
    hidden?: boolean;
    sentOff?: boolean;
    team?: 'home' | 'away';
    index?: number;
  }>,
  minRadius = 0.85,
  training = false
): void {
  const n = players.length;
  for (let i = 0; i < n; i++) {
    const a = players[i];
    if (
      a.hidden || a.sentOff ||
      (training && ((a.team === 'away' && !a.isGK) || (a.team === 'home' && (a.index ?? -1) < 8)))
    ) continue;
    for (let j = i + 1; j < n; j++) {
      const b = players[j];
      if (
        b.hidden || b.sentOff ||
        (training && ((b.team === 'away' && !b.isGK) || (b.team === 'home' && (b.index ?? -1) < 8)))
      ) continue;
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minRadius * minRadius || distSq < 1e-6) continue;
      const dist = Math.sqrt(distSq);
      const push = (minRadius - dist) * 0.5;
      const nx = dx / dist;
      const nz = dz / dist;
      a.pos.x = Math.max(-HALF_W + 0.5, Math.min(HALF_W - 0.5, a.pos.x - nx * push));
      a.pos.z = Math.max(-HALF_L + 0.5, Math.min(HALF_L - 0.5, a.pos.z - nz * push));
      b.pos.x = Math.max(-HALF_W + 0.5, Math.min(HALF_W - 0.5, b.pos.x + nx * push));
      b.pos.z = Math.max(-HALF_L + 0.5, Math.min(HALF_L - 0.5, b.pos.z + nz * push));
    }
  }
}

/**
 * Smoothly moves a 2D velocity toward a target velocity with acceleration/deceleration.
 */
export function approachVelocity(
  cur: { x: number; z: number },
  targetX: number,
  targetZ: number,
  rate: number,
  dt: number
): void {
  const alpha = 1 - Math.exp(-rate * dt);
  cur.x += (targetX - cur.x) * alpha;
  cur.z += (targetZ - cur.z) * alpha;
}

/**
 * Shortest-angle interpolation (in radians).
 */
export function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Returns a readable text color ('#020617' or '#ffffff') against a hex background color.
 */
export function getReadableTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#020617' : '#ffffff';
}

/**
 * Validates that a user-provided radio URL uses HTTPS (blocks javascript:, file:, http: mixed content).
 */
export function isSafeRadioUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
