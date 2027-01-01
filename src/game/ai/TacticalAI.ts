import { HALF_L, HALF_W } from '../sim/physics';

export type TacticalSide = 'home' | 'away';

export interface TacticalActor {
  team: TacticalSide;
  index: number;
  isGK: boolean;
  sentOff: boolean;
  roleX: number;
  roleZ: number;
  position?: 'GOL' | 'DEF' | 'MEI' | 'ATA';
  pos: { x: number; z: number };
}

export interface TacticalTarget {
  x: number;
  z: number;
}

export function getActorPosition(player: TacticalActor): 'GOL' | 'DEF' | 'MEI' | 'ATA' {
  return player.position ?? (player.isGK ? 'GOL' : player.index <= 4 ? 'DEF' : player.index <= 8 ? 'MEI' : 'ATA');
}

export function createTacticalTargetBuffer(count: number): TacticalTarget[] {
  const targets: TacticalTarget[] = [];
  for (let i = 0; i < count; i++) targets.push({ x: 0, z: 0 });
  return targets;
}

export function getSecondDefenderProgress(
  players: readonly TacticalActor[],
  defendingTeam: TacticalSide,
  attackDir: 1 | -1
): number {
  let first = -Infinity;
  let second = -Infinity;
  for (let i = 0; i < players.length; i++) {
    const defender = players[i];
    if (defender.team !== defendingTeam || defender.sentOff) continue;
    const progress = defender.pos.z * attackDir;
    if (progress > first) {
      second = first;
      first = progress;
    } else if (progress > second) {
      second = progress;
    }
  }
  return second;
}

export function isActorOffside(
  receiver: TacticalActor,
  players: readonly TacticalActor[],
  ballZ: number,
  attackDir: 1 | -1
): boolean {
  if (receiver.isGK) return false;
  const receiverProgress = receiver.pos.z * attackDir;
  if (receiverProgress <= 0.1 || (receiver.pos.z - ballZ) * attackDir <= 0.35) return false;
  const secondDefender = getSecondDefenderProgress(
    players,
    receiver.team === 'home' ? 'away' : 'home',
    attackDir
  );
  if (!Number.isFinite(secondDefender)) return false;
  return receiverProgress > secondDefender + 0.35;
}

export function updateTacticalAnchors(
  players: readonly TacticalActor[],
  targets: TacticalTarget[],
  ballX: number,
  ballZ: number,
  homeAttackDir: 1 | -1,
  possessionTeam: TacticalSide | null
): void {
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    const target = targets[i];
    if (!target || player.isGK || player.sentOff) continue;

    const position = getActorPosition(player);
    const attackDir: 1 | -1 = player.team === 'home' ? homeAttackDir : homeAttackDir === 1 ? -1 : 1;
    const hasBall = player.team === possessionTeam;
    const ballProgress = ballZ * attackDir;
    const secondDefender = getSecondDefenderProgress(
      players,
      player.team === 'home' ? 'away' : 'home',
      attackDir
    );

    // Longitudinal follow 32–42%, lateral 22–28%: the block slides with the ball
    // without every line abandoning its formation.
    // Multiply roleX/roleZ by homeAttackDir so 2nd-half side swaps flip anchors properly!
    target.x = player.roleX * homeAttackDir * (HALF_W * 0.82) + ballX * (hasBall ? 0.28 : 0.22);
    target.z = player.roleZ * homeAttackDir * (HALF_L * 0.8) + ballZ * (hasBall ? 0.4 : 0.34);

    if (hasBall) {
      const advance = position === 'ATA' ? 6.2 : position === 'MEI' ? 2.2 : 0.8;
      target.z += attackDir * advance;

      // Defenders hold the defensive line, stay goal-side of opponent strikers,
      // and never abandon the backline when the team attacks.
      if (position === 'DEF') {
        const oppTeam: TacticalSide = player.team === 'home' ? 'away' : 'home';
        let deepestOppProgress = Infinity;
        for (let oi = 0; oi < players.length; oi++) {
          const opp = players[oi];
          if (opp.team !== oppTeam || opp.isGK || opp.sentOff) continue;
          const oppProg = opp.pos.z * attackDir;
          if (oppProg < deepestOppProgress) deepestOppProgress = oppProg;
        }
        const isFullback = Math.abs(player.roleX) > 0.48;
        const baseCap = isFullback
          ? Math.min(8, Math.max(-24, ballProgress - 20))
          : Math.min(-2, Math.max(-28, ballProgress - 28));
        const markCap = Number.isFinite(deepestOppProgress)
          ? Math.max(-HALF_L + 8, deepestOppProgress - 2.0)
          : baseCap;
        const maxDefProgress = Math.min(baseCap, markCap);
        if (target.z * attackDir > maxDefProgress) {
          target.z = attackDir * maxDefProgress;
        }
      }

      const onWingInFinalThird = Math.abs(ballX) > 10 && ballProgress > HALF_L - 24;
      if (onWingInFinalThird && (position === 'ATA' || position === 'MEI')) {
        const wingSign = Math.sign(ballX) || 1;
        const sameSide = Math.sign(player.roleX || 0) === wingSign;
        if (position === 'ATA') {
          // Strikers attack near post & far post inside the penalty box
          target.x = sameSide ? wingSign * 4.5 : -wingSign * 6.0;
          target.z = attackDir * (sameSide ? HALF_L - 6.5 : HALF_L - 8.0);
        } else if (Math.abs(player.roleX) < 0.42) {
          // Central midfielder attacks the penalty spot
          target.x = -wingSign * 1.5;
          target.z = attackDir * (HALF_L - 11.5);
        } else if (!sameSide) {
          // Opposite winger crashes the far post
          target.x = -wingSign * 8.5;
          target.z = attackDir * (HALF_L - 9.5);
        } else {
          // Same-side midfielder holds the edge of the box for a cutback
          target.x = wingSign * 7.5;
          target.z = attackDir * (HALF_L - 17.5);
        }
      }

      if (position === 'ATA' && Number.isFinite(secondDefender)) {
        // Diagonal "facão" run in behind the defensive line for through-balls
        if (!onWingInFinalThird && ballProgress > -8 && Math.abs(player.roleX) > 0.15) {
          const runSign = ballX >= 0 ? -1 : 1;
          if (Math.sign(player.roleX) === runSign) {
            target.x = target.x + (runSign * 5.5 - target.x) * 0.45;
          }
        }
        const desiredProgress = Math.max(target.z * attackDir, ballProgress + 4.5);
        const onsideLimit = Math.max(ballProgress - 0.5, Math.min(ballProgress + 7.5, secondDefender - 1.3));
        target.z = attackDir * Math.min(desiredProgress, onsideLimit);
      }

      // Central midfielders sit just behind the ball as a safe square pass (unless crashing the box for a cross).
      if (position === 'MEI' && Math.abs(player.roleX) < 0.42 && !onWingInFinalThird) {
        const safeProgress = ballProgress - 4.2;
        if (target.z * attackDir > safeProgress) target.z = attackDir * safeProgress;
      }

      if (Math.abs(player.roleX) > 0.45 && !onWingInFinalThird) {
        const width = Math.max(Math.abs(target.x), position === 'DEF' ? 16.5 : 18.5);
        target.x = Math.sign(player.roleX || 1) * width;
      }
    } else {
      const retreat = position === 'ATA' ? 6.4 : position === 'MEI' ? 4.2 : 2.2;
      target.z -= attackDir * retreat;

      const oppOnWingDeep = Math.abs(ballX) > 10 && ballProgress < -HALF_L + 24;
      if (position === 'DEF') {
        if (oppOnWingDeep) {
          // Drop into the box to track cross targets (near post, center, far post)
          const boxDepth = Math.abs(player.roleX) < 0.35 ? -HALF_L + 7.5 : -HALF_L + 10.5;
          target.z = attackDir * Math.max(-HALF_L + 5.5, Math.min(boxDepth, ballProgress + 4.5));
          target.x = Math.max(-13.5, Math.min(13.5, ballX * 0.25 + player.roleX * 11));
        } else {
          // Stay on the edge of the box unless the ball is already in this half.
          const boxMouth = -HALF_L + 20;
          let maxProgress = boxMouth;
          if (ballProgress < 8) maxProgress = Math.min(-6, ballProgress - 4);
          if (ballProgress < -8) maxProgress = Math.min(4, ballProgress + 6);
          const progress = target.z * attackDir;
          if (progress > maxProgress) target.z = attackDir * maxProgress;
          const minPair = -HALF_L + 8;
          if (target.z * attackDir < minPair) target.z = attackDir * minPair;
          target.x *= 0.78;
        }
      } else {
        if (oppOnWingDeep && position === 'MEI') {
          target.z = attackDir * Math.max(-HALF_L + 13, Math.min(-HALF_L + 20, target.z * attackDir));
        }
        target.x *= position === 'MEI' ? 0.86 : 0.92;
      }
    }

    target.x = Math.max(-HALF_W + 2, Math.min(HALF_W - 2, target.x));
    target.z = Math.max(-HALF_L + 3, Math.min(HALF_L - 3, target.z));
  }

  applySeparationForce(players, targets);
}

function applySeparationForce(players: readonly TacticalActor[], targets: TacticalTarget[]): void {
  const minDistanceSq = 3.5 * 3.5;
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    const target = targets[i];
    if (!target || player.isGK || player.sentOff) continue;
    let repelX = 0;
    let repelZ = 0;

    for (let j = 0; j < players.length; j++) {
      if (i === j) continue;
      const teammate = players[j];
      if (teammate.team !== player.team || teammate.isGK || teammate.sentOff) continue;
      const dx = player.pos.x - teammate.pos.x;
      const dz = player.pos.z - teammate.pos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDistanceSq || distSq < 1e-6) continue;
      const dist = Math.sqrt(distSq);
      const force = ((3.5 - dist) / dist) * 0.42;
      repelX += dx * force;
      repelZ += dz * force;
    }

    target.x = Math.max(-HALF_W + 2, Math.min(HALF_W - 2, target.x + repelX));
    target.z = Math.max(-HALF_L + 3, Math.min(HALF_L - 3, target.z + repelZ));
  }

  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    const target = targets[i];
    if (!target || player.isGK || player.sentOff) continue;
    let repelX = 0;
    let repelZ = 0;
    for (let j = 0; j < players.length; j++) {
      if (i === j) continue;
      const teammate = players[j];
      const other = targets[j];
      if (!other || teammate.team !== player.team || teammate.isGK || teammate.sentOff) continue;
      const dx = target.x - other.x;
      const dz = target.z - other.z;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDistanceSq || distSq < 1e-6) continue;
      const dist = Math.sqrt(distSq);
      const force = ((3.5 - dist) / dist) * 0.55;
      repelX += dx * force;
      repelZ += dz * force;
    }
    target.x = Math.max(-HALF_W + 2, Math.min(HALF_W - 2, target.x + repelX));
    target.z = Math.max(-HALF_L + 3, Math.min(HALF_L - 3, target.z + repelZ));
  }
}