import assert from 'node:assert/strict';
import {
  BALL_RADIUS,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  HALF_L,
  HALF_W,
  classifyBallBoundary,
  clampThrowInRotation,
  computeWallPositions,
  enforceSetPieceDistance,
  isInsidePenaltyBox,
  isOffsidePosition,
  isSafeRadioUrl,
  resolveGoalFrameCollision,
  solveShotVerticalVelocity,
  stepBallPhysics,
} from './index';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('ball flying over crossbar triggers endline (not soft-lock)', () => {
  const res = classifyBallBoundary({ x: 0.5, y: GOAL_HEIGHT + 1.2, z: HALF_L + 0.5 }, 1);
  assert.equal(res.kind, 'endline');
});

test('ball inside frame under crossbar triggers goal for correct team', () => {
  const homeGoal = classifyBallBoundary({ x: 1.0, y: 1.2, z: HALF_L + 0.3 }, 1);
  assert.deepEqual(homeGoal, { kind: 'goal', scoringTeam: 'home', goalEnd: 1 });

  // After halftime side swap (homeAttackDir = -1), +HALF_L is away goal!
  const awayGoal = classifyBallBoundary({ x: 0, y: 1.0, z: HALF_L + 0.3 }, -1);
  assert.deepEqual(awayGoal, { kind: 'goal', scoringTeam: 'away', goalEnd: 1 });
});

test('goalpost collision bounces ball back into play', () => {
  const pos = { x: GOAL_HALF_W - 0.1, y: 1.0, z: HALF_L - 0.1 };
  const vel = { x: 0, y: 0, z: 18 };
  const hit = resolveGoalFrameCollision(pos, vel);
  assert.equal(hit.hitPost, true);
  assert.ok(vel.z < 10, `expected bounce, got vz=${vel.z}`);
});

test('Magnus curve acts perpendicular to horizontal velocity and decays', () => {
  const pos = { x: 0, y: 2.0, z: 0 };
  const vel = { x: 15, y: 2.0, z: 0 };
  const res = stepBallPhysics(pos, vel, 4.0, 0.1, 'classic');
  // Perpendicular to (+15, 0) is (0, +15), so vz should become positive
  assert.ok(vel.z > 0, `expected perpendicular curve in Z, got vz=${vel.z}`);
  assert.ok(res.spin < 4.0, 'expected spin decay in air');
});

test('shot solver increases vertical velocity with distance', () => {
  const shortVy = solveShotVerticalVelocity(BALL_RADIUS, 1.5, 10, 26);
  const longVy = solveShotVerticalVelocity(BALL_RADIUS, 1.5, 28, 26);
  assert.ok(longVy > shortVy);
});

test('penalty box detection respects both ends', () => {
  assert.equal(isInsidePenaltyBox(0, HALF_L - 5, 1), true);
  assert.equal(isInsidePenaltyBox(0, HALF_L - 25, 1), false);
  assert.equal(isInsidePenaltyBox(0, -HALF_L + 5, -1), true);
});

test('offside detection triggers only past second-last defender in opp half', () => {
  const players = [
    { team: 'away' as const, isGK: true, index: 0, pos: { x: 0, z: 48 } },
    { team: 'away' as const, isGK: false, index: 1, pos: { x: 0, z: 32 } },
    { team: 'home' as const, isGK: false, index: 9, pos: { x: 2, z: 36 } },
    { team: 'home' as const, isGK: false, index: 10, pos: { x: -2, z: 25 } },
  ];
  assert.equal(isOffsidePosition(players[2], 20, players, 1), true);
  assert.equal(isOffsidePosition(players[3], 20, players, 1), false);
});

test('throw-in rotation clamps inward onto pitch', () => {
  const rightRot = clampThrowInRotation(Math.PI / 2, HALF_W - 0.6); // pointing outward +X
  assert.ok(Math.sin(rightRot) < 0, 'right touchline throw-in must point inward (-X)');
  const leftRot = clampThrowInRotation(-Math.PI / 2, -HALF_W + 0.6);
  assert.ok(Math.sin(leftRot) > 0, 'left touchline throw-in must point inward (+X)');
});

test('set-piece distance pushes opponents back', () => {
  const players = [
    { team: 'away' as const, isGK: false, index: 2, pos: { x: 2, z: 1 } },
    { team: 'home' as const, isGK: false, index: 8, pos: { x: 0, z: 0 } },
  ];
  enforceSetPieceDistance(players, 'home', 0, 0, 9.15);
  assert.ok(Math.hypot(players[0].pos.x, players[0].pos.z) >= 9.14);
});

test('free-kick wall generates 3 spaced positions', () => {
  const wall = computeWallPositions(0, 22, HALF_L, 3);
  assert.equal(wall.length, 3);
  assert.ok(Math.abs(wall[2].x - wall[0].x) > 1.5);
});

test('radio URL validator allows only HTTPS', () => {
  assert.equal(isSafeRadioUrl('https://stream.example.com/radio.mp3'), true);
  assert.equal(isSafeRadioUrl('http://insecure.example.com/radio.mp3'), false);
  assert.equal(isSafeRadioUrl('javascript:alert(1)'), false);
});

console.log(`\nAll ${passed} simulation tests passed.`);
