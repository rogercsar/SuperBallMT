import assert from 'node:assert/strict';
import {
  BALL_RADIUS,
  computeStealChance,
  getDefendingStat,
  gkReactionSeconds,
  gkReachByHeight,
  passLaneClearance,
  passLanePenalty,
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
import {
  createTacticalTargetBuffer,
  getSecondDefenderProgress,
  updateTacticalAnchors,
} from '../ai/TacticalAI';
import {
  chooseCpuAction,
  createTeamAssignments,
  getGoalAngle,
  getTeamAIState,
  updateTeamAssignments,
} from '../ai/TeamAI';
import { getAssistantTargetZ, getNearestTeamToBall, updateRefereeTarget } from '../ai/RefereeAI';
import {
  arrangeSetPiecePositions,
  chooseAutomaticRestartTarget,
  findSetPieceTakerIndex,
  getAutomaticRestartDelay,
  getKickoffPosition,
  getSetPiecePhase,
  updateAutomaticRestartVelocity,
} from '../ai/SetPiecesAI';
import type { TacticalActor } from '../ai/TacticalAI';
import type { SetPieceActor } from '../ai/SetPiecesAI';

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

test('attacking anchors advance while forwards remain onside', () => {
  const players: TacticalActor[] = [
    { team: 'home', index: 1, isGK: false, sentOff: false, roleX: -0.3, roleZ: -0.6, position: 'DEF', pos: { x: -8, z: -25 } },
    { team: 'home', index: 9, isGK: false, sentOff: false, roleX: 0, roleZ: 0.4, position: 'ATA', pos: { x: 0, z: 12 } },
    { team: 'away', index: 0, isGK: true, sentOff: false, roleX: 0, roleZ: 0.9, position: 'GOL', pos: { x: 0, z: 48 } },
    { team: 'away', index: 2, isGK: false, sentOff: false, roleX: 0, roleZ: 0.6, position: 'DEF', pos: { x: 2, z: 32 } },
    { team: 'away', index: 3, isGK: false, sentOff: false, roleX: 0, roleZ: 0.5, position: 'DEF', pos: { x: -2, z: 28 } },
  ];
  const targets = createTacticalTargetBuffer(players.length);
  updateTacticalAnchors(players, targets, 0, 15, 1, 'home');
  assert.ok(targets[1].z > 15, 'striker should offer a run beyond the ball');
  assert.ok(targets[1].z <= 22, 'striker should stay behind the second-last defender and ball limit');
  assert.ok(getSecondDefenderProgress(players, 'away', 1) === 32);
});

test('team assignment chooses one presser and a distinct cover player', () => {
  const players: TacticalActor[] = [
    { team: 'home', index: 2, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'DEF', pos: { x: 2, z: 1 } },
    { team: 'home', index: 3, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'DEF', pos: { x: -5, z: 1 } },
    { team: 'home', index: 10, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'ATA', pos: { x: 0, z: 8 } },
    { team: 'away', index: 9, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'ATA', pos: { x: 0, z: 0 } },
  ];
  const assignments = createTeamAssignments();
  updateTeamAssignments(players, 0, 0, 'away', 3, 10, 10, false, 1, assignments);
  assert.equal(assignments.homePress, 0);
  assert.equal(assignments.homeCover, 1);
  assert.notEqual(assignments.homePress, assignments.homeCover);
  assert.equal(getTeamAIState('home', 'away', 0, 3, 0, 1, 25), 'PRESS');
  assert.equal(getTeamAIState('home', 'away', 1, 3, 0, 1, 25), 'COVER');
  assert.equal(getTeamAIState('home', 'away', 2, 3, 0, 1, 25), 'DEFEND');
  assert.equal(getTeamAIState('away', 'away', 3, 3, 0, 1, 18), 'ATTACK');
});

test('CPU selects a shot in the central danger area', () => {
  const players: TacticalActor[] = [
    { team: 'away', index: 9, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'ATA', pos: { x: 0, z: -35 } },
    { team: 'home', index: 2, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'DEF', pos: { x: 8, z: -40 } },
  ];
  const decision = { state: 'BUILD_UP' as const, action: 'none' as const, targetIndex: -1 };
  chooseCpuAction(players, 0, -1, decision);
  assert.equal(decision.action, 'shoot');
  assert.equal(decision.state, 'ATTACK');
});

test('referee keeps a playable diagonal distance and avoids a nearby player', () => {
  const blocker: TacticalActor = {
    team: 'away', index: 6, isGK: false, sentOff: false, roleX: 0, roleZ: 0,
    position: 'MEI', pos: { x: -8.5, z: 2.8 },
  };
  const target = { x: 0, z: 0 };
  updateRefereeTarget([blocker], 0, 0, 1, 0, 0, 0, target);
  const distanceToBall = Math.hypot(target.x, target.z);
  assert.ok(Math.hypot(target.x - blocker.pos.x, target.z - blocker.pos.z) > 4);
  assert.ok(distanceToBall >= 8 && distanceToBall <= 16);
});

test('assistants track the second-last defender line in their half', () => {
  const players: TacticalActor[] = [
    { team: 'away', index: 0, isGK: true, sentOff: false, roleX: 0, roleZ: 0, position: 'GOL', pos: { x: 0, z: 48 } },
    { team: 'away', index: 2, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'DEF', pos: { x: 0, z: 31 } },
    { team: 'away', index: 3, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'DEF', pos: { x: 0, z: 26 } },
  ];
  assert.equal(getAssistantTargetZ(players, 'away', 1, 0, HALF_L - 1), 31);
  assert.equal(getNearestTeamToBall(players, 0, 31), 'away');
  assert.equal(getNearestTeamToBall(players, 0, 31, 0), 'away');
});

test('automatic corner finds a receiver and launches an arcing cross', () => {
  const players: SetPieceActor[] = [
    { team: 'home', index: 0, isGK: true, sentOff: false, roleX: 0, roleZ: 0, position: 'GOL', pos: { x: 0, z: -48 }, rotY: 0 },
    { team: 'home', index: 9, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'ATA', pos: { x: 3, z: 39 }, rotY: 0 },
    { team: 'home', index: 10, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'ATA', pos: { x: -2, z: 41 }, rotY: 0 },
    { team: 'away', index: 2, isGK: false, sentOff: false, roleX: 0, roleZ: 0, position: 'DEF', pos: { x: 0, z: 45 }, rotY: 0 },
  ];
  const taker = findSetPieceTakerIndex(players, 'home', 'escanteio', 31, 48);
  assert.equal(taker, 1);
  arrangeSetPiecePositions(players, 'home', 'escanteio', 31, 48, 1, players[taker].index);
  const target = { x: 0, z: 0 };
  assert.equal(chooseAutomaticRestartTarget(players, 'home', 'escanteio', 31, 48, 1, players[taker].index, target), 2);
  const velocity = { x: 0, y: 0, z: 0 };
  updateAutomaticRestartVelocity('escanteio', 31, 48, target.x, target.z, 1, velocity);
  assert.ok(velocity.y > 7);
  assert.ok(velocity.z < 0, 'cross should travel from the corner toward the goal area');
  assert.equal(getAutomaticRestartDelay('escanteio'), 1.5);
});

test('kickoff placer centers the taker and keeps the opposition behind the circle', () => {
  const target = { x: 0, z: 0 };
  getKickoffPosition('home', 'home', 10, 0.2, 0.35, 1, target);
  assert.equal(target.x, 0);
  assert.ok(Math.abs(target.z) < 1);
  getKickoffPosition('away', 'home', 10, 0.2, -0.35, 1, target);
  assert.ok(target.z > 10);
  assert.equal(getSetPiecePhase('lateral'), 'THROW_IN');
  assert.equal(getSetPiecePhase('escanteio'), 'CORNER');
  assert.equal(getSetPiecePhase('tiro_meta'), 'GOAL_KICK');
});

test('steal chance grows with defending attribute and is bounded', () => {
  const weak = computeStealChance(55, 85);
  const strong = computeStealChance(90, 85);
  assert.ok(strong > weak, 'higher defending must steal more often');
  assert.ok(computeStealChance(99, 50, 1.55) <= 0.85);
  assert.ok(computeStealChance(30, 99) >= 0.06);
  assert.equal(getDefendingStat({ ovr: 80, defending: 77 }), 77);
  assert.equal(getDefendingStat({ ovr: 80 }), 76);
});

test('pass lane clearance flags a blocked lane and penalises it', () => {
  const opponents = [{ x: 5, z: 5, radius: 0.4 }];
  const blocked = passLaneClearance(0, 0, 10, 10, opponents);
  const open = passLaneClearance(0, 0, 10, -10, opponents);
  assert.ok(blocked < 0.5, `expected blocked lane, got ${blocked}`);
  assert.ok(open > 5, `expected open lane, got ${open}`);
  assert.ok(passLanePenalty(blocked) < passLanePenalty(open));
  assert.equal(passLanePenalty(open), 0);
  assert.equal(passLaneClearance(0, 0, 10, 0, []), Infinity);
});

test('goalkeeper reaction time drops with rating and never hits zero', () => {
  const slow = gkReactionSeconds(65, 65);
  const fast = gkReactionSeconds(90, 92);
  assert.ok(fast < slow, 'better keeper must react faster');
  assert.ok(slow <= 0.42 && fast >= 0.16);
  assert.ok(fast > 0.2, 'keepers must not react instantly');
});

test('goalkeeper reach shrinks for high balls and grows when diving', () => {
  const lowStand = gkReachByHeight(80, 0.3, false);
  const highStand = gkReachByHeight(80, 2.3, false);
  const lowDive = gkReachByHeight(80, 0.3, true);
  assert.ok(lowStand > highStand, 'high balls are harder to reach standing');
  assert.ok(lowDive > lowStand, 'diving extends the reach');
  assert.equal(gkReachByHeight(80, GOAL_HEIGHT + 0.5, true), 0);
});

test('goal angle rewards central close positions over tight angles', () => {
  const central = getGoalAngle(0, 30, 1);
  const wide = getGoalAngle(14, 44, 1);
  const far = getGoalAngle(0, 0, 1);
  assert.ok(central > wide && wide > 0);
  assert.ok(far < central);
  assert.equal(getGoalAngle(0, 55, 1), 0);
});

test('CPU skips blocked lane and marked mate to pass to the open teammate', () => {
  const mk = (team: 'home' | 'away', index: number, x: number, z: number): TacticalActor => ({
    team, index, isGK: false, sentOff: false, roleX: 0, roleZ: 0, pos: { x, z },
  });
  const players: TacticalActor[] = [
    mk('away', 10, 0, 20),
    mk('away', 9, 0, 32),
    mk('away', 8, 12, 28),
    mk('home', 4, 0, 26),
  ];
  const decision = { state: 'BUILD_UP' as const, action: 'none' as const, targetIndex: -1 };
  chooseCpuAction(players, 0, 1, decision);
  assert.equal(decision.action, 'pass');
  assert.equal(decision.targetIndex, 2);
});

test('CPU refuses a pass when the only mate is heavily marked', () => {
  const mk = (team: 'home' | 'away', index: number, x: number, z: number): TacticalActor => ({
    team, index, isGK: false, sentOff: false, roleX: 0, roleZ: 0, pos: { x, z },
  });
  const players: TacticalActor[] = [
    mk('away', 10, 0, 20),
    mk('away', 9, 0, 32),
    mk('home', 4, 0, 26),
  ];
  const decision = { state: 'BUILD_UP' as const, action: 'none' as const, targetIndex: -1 };
  chooseCpuAction(players, 0, 1, decision);
  assert.equal(decision.action, 'none');
  assert.equal(decision.targetIndex, -1);
});

console.log(`\nAll ${passed} simulation tests passed.`);
