export const PITCH_WIDTH = 64;
export const PITCH_LENGTH = 100;
export const HALF_W = PITCH_WIDTH / 2;
export const HALF_L = PITCH_LENGTH / 2;
export const GOAL_WIDTH = 7.32;
export const GOAL_HALF_W = GOAL_WIDTH / 2;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.2;
export const BALL_RADIUS = 0.24;
export const GOAL_POST_RADIUS = 0.085;

export const GRAVITY = 22;
export const AIR_DRAG_PER_SEC = 0.85;
export const MAGNUS_FACTOR = 3.6;
export const SPIN_DECAY_AIR = 0.76;
export const SPIN_DECAY_BOUNCE = 0.45;
export const BOUNCE_RESTITUTION = 0.56;

export type TurfSurface = 'classic' | 'striped' | 'checkered' | 'worn';

export const TURF_GROUND_FRICTION: Record<TurfSurface, number> = {
  classic: 0.28,
  striped: 0.25,
  checkered: 0.26,
  worn: 0.36, // terrão slows the ball noticeably
};

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BallPhysicsResult {
  hitGround: boolean;
  hitPost: boolean;
  hitCrossbar: boolean;
  hitNet: boolean;
  impactSpeed: number;
  spin: number;
}

/**
 * Applies Magnus curve perpendicular to horizontal velocity (-vz, 0, vx),
 * vertical gravity, air drag, ground bounce, and spin decay.
 */
export function stepBallPhysics(
  pos: Vec3,
  vel: Vec3,
  spin: number,
  dt: number,
  turf: TurfSurface = 'classic',
  wetTurf = false
): BallPhysicsResult {
  const speed = Math.hypot(vel.x, vel.y, vel.z);
  const steps = Math.min(4, Math.max(1, Math.ceil((speed * dt) / (BALL_RADIUS * 0.85))));
  const subDt = dt / steps;
  const agg: BallPhysicsResult = {
    hitGround: false,
    hitPost: false,
    hitCrossbar: false,
    hitNet: false,
    impactSpeed: 0,
    spin,
  };
  for (let s = 0; s < steps; s++) {
    const sub = stepBallPhysicsSub(pos, vel, agg.spin, subDt, turf, wetTurf);
    agg.spin = sub.spin;
    if (sub.hitGround) agg.hitGround = true;
    if (sub.hitPost) agg.hitPost = true;
    if (sub.hitCrossbar) agg.hitCrossbar = true;
    if (sub.hitNet) agg.hitNet = true;
    if (sub.impactSpeed > agg.impactSpeed) agg.impactSpeed = sub.impactSpeed;
  }
  return agg;
}

function stepBallPhysicsSub(
  pos: Vec3,
  vel: Vec3,
  spin: number,
  dt: number,
  turf: TurfSurface = 'classic',
  wetTurf = false
): BallPhysicsResult {
  const result: BallPhysicsResult = {
    hitGround: false,
    hitPost: false,
    hitCrossbar: false,
    hitNet: false,
    impactSpeed: 0,
    spin,
  };

  vel.y -= GRAVITY * dt;

  // Perpendicular Magnus acceleration in XZ plane
  if (pos.y > BALL_RADIUS + 0.05 && Math.abs(spin) > 0.05) {
    const hSpeed = Math.hypot(vel.x, vel.z);
    if (hSpeed > 0.5) {
      const nx = -vel.z / hSpeed;
      const nz = vel.x / hSpeed;
      const accel = spin * MAGNUS_FACTOR;
      vel.x += nx * accel * dt;
      vel.z += nz * accel * dt;
    }
    result.spin *= Math.pow(SPIN_DECAY_AIR, dt);
  }

  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;

  // Ground collision & turf-dependent rolling friction
  if (pos.y <= BALL_RADIUS) {
    pos.y = BALL_RADIUS;
    if (vel.y < -1.5) {
      result.hitGround = true;
      result.impactSpeed = Math.abs(vel.y);
      vel.y = -vel.y * BOUNCE_RESTITUTION;
      result.spin *= SPIN_DECAY_BOUNCE;
    } else {
      vel.y = 0;
      result.spin *= Math.pow(0.15, dt);
    }
    const friction = wetTurf ? Math.min(0.62, TURF_GROUND_FRICTION[turf] + 0.28) : TURF_GROUND_FRICTION[turf];
    const gDrag = Math.pow(friction, dt);
    vel.x *= gDrag;
    vel.z *= gDrag;
  } else {
    const aDrag = Math.pow(AIR_DRAG_PER_SEC, dt);
    vel.x *= aDrag;
    vel.y *= Math.pow(0.96, dt);
    vel.z *= aDrag;
  }

  // Live goalpost and crossbar collisions for both goals
  const postCollision = resolveGoalFrameCollision(pos, vel);
  result.hitPost = postCollision.hitPost;
  result.hitCrossbar = postCollision.hitCrossbar;
  result.hitNet = postCollision.hitNet;
  if (postCollision.impactSpeed > result.impactSpeed) {
    result.impactSpeed = postCollision.impactSpeed;
  }

  return result;
}

function bounceOffSphere(
  pos: Vec3,
  vel: Vec3,
  cx: number,
  cy: number,
  cz: number,
  minDist: number,
  restitution = 0.72
): number {
  const dx = pos.x - cx;
  const dy = pos.y - cy;
  const dz = pos.z - cz;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= minDist * minDist || distSq < 1e-8) return 0;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;
  const overlap = minDist - dist;
  pos.x += nx * overlap;
  pos.y += ny * overlap;
  pos.z += nz * overlap;

  const vn = vel.x * nx + vel.y * ny + vel.z * nz;
  if (vn < 0) {
    vel.x -= (1 + restitution) * vn * nx;
    vel.y -= (1 + restitution) * vn * ny;
    vel.z -= (1 + restitution) * vn * nz;
    return Math.abs(vn);
  }
  return 0;
}

/**
 * Checks collisions against both vertical posts, crossbars, and outer side/back netting.
 */
export function resolveGoalFrameCollision(
  pos: Vec3,
  vel: Vec3
): { hitPost: boolean; hitCrossbar: boolean; hitNet: boolean; impactSpeed: number } {
  let hitPost = false;
  let hitCrossbar = false;
  let hitNet = false;
  let impactSpeed = 0;

  const minDist = BALL_RADIUS + GOAL_POST_RADIUS;

  for (const side of [-1, 1] as const) {
    const gz = side * HALF_L;

    // Quick Z reject (wide enough to catch fast shots before clamping to net)
    if (Math.abs(pos.z - gz) > GOAL_DEPTH + 4.0) continue;

    // Vertical posts (clamped Y along [0, GOAL_HEIGHT])
    if (pos.y <= GOAL_HEIGHT + minDist) {
      const cy = Math.max(0, Math.min(GOAL_HEIGHT, pos.y));
      for (const px of [-GOAL_HALF_W, GOAL_HALF_W]) {
        const hit = bounceOffSphere(pos, vel, px, cy, gz, minDist, 0.78);
        if (hit > 0) {
          hitPost = true;
          impactSpeed = Math.max(impactSpeed, hit);
        }
      }
    }

    // Crossbar (clamped X along [-GOAL_HALF_W, GOAL_HALF_W])
    if (Math.abs(pos.x) <= GOAL_HALF_W + minDist) {
      const cx = Math.max(-GOAL_HALF_W, Math.min(GOAL_HALF_W, pos.x));
      const hit = bounceOffSphere(pos, vel, cx, GOAL_HEIGHT, gz, minDist, 0.75);
      if (hit > 0) {
        hitCrossbar = true;
        impactSpeed = Math.max(impactSpeed, hit);
      }
    }

    // Outer net back/sides when ball is behind goal line
    const pastLine = side === 1 ? pos.z > HALF_L : pos.z < -HALF_L;
    if (pastLine && Math.abs(pos.x) < GOAL_HALF_W && pos.y < GOAL_HEIGHT) {
      const maxNetZ = HALF_L + GOAL_DEPTH - BALL_RADIUS;
      if (Math.abs(pos.z) > maxNetZ) {
        pos.z = side * maxNetZ;
        if (Math.abs(vel.z) > 0.6) {
          hitNet = true;
          impactSpeed = Math.max(impactSpeed, Math.abs(vel.z));
        }
        vel.z = -vel.z * 0.14;
        vel.x *= 0.52;
        vel.y *= 0.45;
      }
      if (Math.abs(pos.x) > GOAL_HALF_W - BALL_RADIUS) {
        pos.x = Math.sign(pos.x) * (GOAL_HALF_W - BALL_RADIUS);
        if (Math.abs(vel.x) > 0.5) hitNet = true;
        vel.x = -vel.x * 0.18;
      }
      if (pos.y > GOAL_HEIGHT - BALL_RADIUS) {
        pos.y = GOAL_HEIGHT - BALL_RADIUS;
        vel.y = -Math.abs(vel.y) * 0.25;
      }
    }
  }

  return { hitPost, hitCrossbar, hitNet, impactSpeed };
}

/**
 * Computes initial vertical velocity to reach targetY at horizDist
 * accounting for unified gravity and approximate horizontal air drag.
 */
export function solveShotVerticalVelocity(
  startY: number,
  targetY: number,
  horizDist: number,
  speed: number
): number {
  const safeDist = Math.max(2, horizDist);
  const safeSpeed = Math.max(5, speed);
  // Compensate slightly for horizontal air drag slowing the ball down in flight
  const avgSpeed = safeSpeed * 0.94;
  const flightTime = safeDist / avgSpeed;
  const rawVy = (targetY - startY + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
  return Math.max(0.35, Math.min(12.2, rawVy));
}

export type BoundaryEvent =
  | { kind: 'none' }
  | { kind: 'goal'; scoringTeam: 'home' | 'away'; goalEnd: 1 | -1 }
  | { kind: 'throw_in'; endX: number; z: number }
  | { kind: 'endline'; end: 1 | -1; x: number };

/**
 * Classifies ball position against pitch boundaries.
 * Properly sends balls flying ABOVE the crossbar between the posts to 'endline' (corner / goal kick).
 */
export function classifyBallBoundary(
  pos: Vec3,
  homeAttackDir: 1 | -1 = 1
): BoundaryEvent {
  const inGoalX = Math.abs(pos.x) < GOAL_HALF_W - 0.12;
  const underCrossbar = pos.y < GOAL_HEIGHT - 0.04;

  if (pos.z > HALF_L) {
    if (inGoalX && underCrossbar) {
      return {
        kind: 'goal',
        scoringTeam: homeAttackDir === 1 ? 'home' : 'away',
        goalEnd: 1,
      };
    }
    return { kind: 'endline', end: 1, x: pos.x };
  }

  if (pos.z < -HALF_L) {
    if (inGoalX && underCrossbar) {
      return {
        kind: 'goal',
        scoringTeam: homeAttackDir === -1 ? 'home' : 'away',
        goalEnd: -1,
      };
    }
    return { kind: 'endline', end: -1, x: pos.x };
  }

  if (Math.abs(pos.x) > HALF_W) {
    return {
      kind: 'throw_in',
      endX: Math.sign(pos.x),
      z: Math.max(-HALF_L + 2, Math.min(HALF_L - 2, pos.z)),
    };
  }

  return { kind: 'none' };
}
