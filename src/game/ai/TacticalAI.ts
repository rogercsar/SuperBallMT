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

    target.x = player.roleX * (HALF_W * 0.82) + ballX * (hasBall ? 0.28 : 0.22);
    target.z = player.roleZ * (HALF_L * 0.8) + ballZ * (hasBall ? 0.38 : 0.3);

    if (hasBall) {
      const advance = position === 'ATA' ? 6.2 : position === 'MEI' ? 3.8 : 1.8;
      target.z += attackDir * advance;

      if (position === 'ATA' && Number.isFinite(secondDefender)) {
        const desiredProgress = Math.max(target.z * attackDir, ballProgress + 3.5);
        const onsideLimit = Math.min(ballProgress + 7, secondDefender - 1.4);
        target.z = attackDir * Math.min(desiredProgress, onsideLimit);
      }

      if (Math.abs(player.roleX) > 0.45) {
        const width = Math.max(Math.abs(target.x), 17.5);
        target.x = Math.sign(player.roleX) * width;
      }
    } else {
      const retreat = position === 'ATA' ? 5.2 : position === 'MEI' ? 3.1 : 1.4;
      target.z -= attackDir * retreat;

      if (position === 'DEF') {
        const progress = target.z * attackDir;
        if (progress > 5) target.z = attackDir * 5;
      }
      target.x *= position === 'DEF' ? 0.88 : 0.94;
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
      const force = ((3.5 - dist) / dist) * 0.14;
      repelX += dx * force;
      repelZ += dz * force;
    }

    target.x = Math.max(-HALF_W + 2, Math.min(HALF_W - 2, target.x + repelX));
    target.z = Math.max(-HALF_L + 3, Math.min(HALF_L - 3, target.z + repelZ));
  }
}