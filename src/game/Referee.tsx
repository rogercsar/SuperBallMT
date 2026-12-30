import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PlayerAnimState, PlayerModel } from './PlayerModel';
import { HALF_L, HALF_W } from './Pitch';
import { useMatchStore } from '../store/matchStore';
import {
  getNearestTeamToBall,
  getSecondLastDefenderZ,
  updateRefereeTarget,
} from './ai/RefereeAI';
import type { TacticalActor } from './ai/TacticalAI';
import { lerpAngle } from './sim/math';

const REFEREE_KIT = {
  shirt: '#0f172a',
  shirtSecondary: '#facc15',
  shorts: '#0f172a',
  socks: '#0f172a',
  skinTone: '#d99b72',
  hairColor: '#1c1917',
};

const LINESMAN_KIT = {
  shirt: '#eab308',
  shirtSecondary: '#0f172a',
  shorts: '#0f172a',
  socks: '#eab308',
  skinTone: '#a86b42',
  hairColor: '#09090b',
};

interface OfficialsProps {
  ballPosRef: React.MutableRefObject<THREE.Vector3>;
  ballVelRef: React.MutableRefObject<THREE.Vector3>;
  players: readonly TacticalActor[];
  ballOwnerIndexRef?: React.MutableRefObject<number | null>;
  homeAttackDirRef?: React.MutableRefObject<1 | -1>;
  isPaused: boolean;
}

export const Officials: React.FC<OfficialsProps> = ({
  ballPosRef,
  ballVelRef,
  players,
  ballOwnerIndexRef,
  homeAttackDirRef,
  isPaused,
}) => {
  const refGroup = useRef<THREE.Group>(null);
  const line1Group = useRef<THREE.Group>(null);
  const line2Group = useRef<THREE.Group>(null);
  const flag1Ref = useRef<THREE.Group>(null);
  const flag2Ref = useRef<THREE.Group>(null);

  const refAnim = useRef<PlayerAnimState>({ isMoving: false, speedRatio: 1, isKicking: false });
  const line1Anim = useRef<PlayerAnimState>({ isMoving: false, speedRatio: 1, isKicking: false });
  const line2Anim = useRef<PlayerAnimState>({ isMoving: false, speedRatio: 1, isKicking: false });
  const refereeTarget = useRef({ x: 0, z: 0 });

  useFrame((_, delta) => {
    if (isPaused) return;
    const dt = Math.min(delta, 0.05);
    const ball = ballPosRef.current;
    const ballVel = ballVelRef.current;
    const flagSide = useMatchStore.getState().offsideFlagSide;
    const attackingTeam = getNearestTeamToBall(
      players,
      ball.x,
      ball.z,
      ballOwnerIndexRef?.current ?? -1
    );
    const homeAttackDir = homeAttackDirRef?.current ?? 1;
    const attackDir: 1 | -1 = attackingTeam === 'home'
      ? homeAttackDir
      : homeAttackDir === 1
        ? -1
        : 1;
    const defendingTeam = attackingTeam === 'home' ? 'away' : 'home';
    const offsideLineZ = Math.max(
      -HALF_L + 1,
      Math.min(HALF_L - 1, getSecondLastDefenderZ(players, defendingTeam, attackDir))
    );

    if (refGroup.current) {
      const position = refGroup.current.position;
      updateRefereeTarget(
        players,
        ball.x,
        ball.z,
        ballVel.x,
        ballVel.z,
        position.x,
        position.z,
        refereeTarget.current
      );
      const dx = refereeTarget.current.x - position.x;
      const dz = refereeTarget.current.z - position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.6) {
        const speed = Math.min(5.8, dist * 2.0);
        position.x += (dx / dist) * speed * dt;
        position.z += (dz / dist) * speed * dt;
        refGroup.current.rotation.y = lerpAngle(
          refGroup.current.rotation.y,
          Math.atan2(dx, dz),
          1 - Math.exp(-10 * dt)
        );
        refAnim.current.isMoving = true;
        refAnim.current.speedRatio = speed / 5.5;
      } else {
        refGroup.current.rotation.y = lerpAngle(
          refGroup.current.rotation.y,
          Math.atan2(ball.x - position.x, ball.z - position.z),
          1 - Math.exp(-8 * dt)
        );
        refAnim.current.isMoving = false;
      }
    }

    if (line1Group.current) {
      const targetZ = offsideLineZ;
      const pos = line1Group.current.position;
      const dz = targetZ - pos.z;
      if (Math.abs(dz) > 0.35) {
        const speed = Math.min(9.5, Math.abs(dz) * 3.5);
        pos.z += Math.sign(dz) * speed * dt;
        line1Group.current.rotation.y = lerpAngle(
          line1Group.current.rotation.y,
          dz > 0 ? 0 : Math.PI,
          1 - Math.exp(-8 * dt)
        );
        line1Anim.current.isMoving = true;
        line1Anim.current.speedRatio = speed / 8;
      } else {
        line1Group.current.rotation.y = lerpAngle(line1Group.current.rotation.y, Math.PI / 2, 1 - Math.exp(-8 * dt));
        line1Anim.current.isMoving = false;
      }
    }

    if (line2Group.current) {
      const targetZ = offsideLineZ;
      const pos = line2Group.current.position;
      const dz = targetZ - pos.z;
      if (Math.abs(dz) > 0.35) {
        const speed = Math.min(9.5, Math.abs(dz) * 3.5);
        pos.z += Math.sign(dz) * speed * dt;
        line2Group.current.rotation.y = lerpAngle(
          line2Group.current.rotation.y,
          dz > 0 ? 0 : Math.PI,
          1 - Math.exp(-8 * dt)
        );
        line2Anim.current.isMoving = true;
        line2Anim.current.speedRatio = speed / 8;
      } else {
        line2Group.current.rotation.y = lerpAngle(line2Group.current.rotation.y, -Math.PI / 2, 1 - Math.exp(-8 * dt));
        line2Anim.current.isMoving = false;
      }
    }

    // Raise assistant referee flag straight up on offside call
    if (flag1Ref.current) {
      flag1Ref.current.rotation.x = flagSide === 'left' ? -1.15 : 0.35;
    }
    if (flag2Ref.current) {
      flag2Ref.current.rotation.x = flagSide === 'right' ? -1.15 : 0.35;
    }
  });

  return (
    <group>
      <group ref={refGroup} position={[-6, 0, -4]}>
        <PlayerModel role="referee" kit={REFEREE_KIT} animStateRef={refAnim} />
      </group>

      <group ref={line1Group} position={[-HALF_W - 1.3, 0, -18]}>
        <PlayerModel role="referee" kit={LINESMAN_KIT} animStateRef={line1Anim} />
        <group ref={flag1Ref} position={[0.36, 1.05, 0.22]} rotation={[0.35, 0, 0]}>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.72, 6]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0.22, 0.58, 0]}>
            <boxGeometry args={[0.44, 0.32, 0.02]} />
            <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.4} />
          </mesh>
        </group>
      </group>

      <group ref={line2Group} position={[HALF_W + 1.3, 0, 18]}>
        <PlayerModel role="referee" kit={LINESMAN_KIT} animStateRef={line2Anim} />
        <group ref={flag2Ref} position={[0.36, 1.05, 0.22]} rotation={[0.35, 0, 0]}>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.72, 6]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0.22, 0.58, 0]}>
            <boxGeometry args={[0.44, 0.32, 0.02]} />
            <meshStandardMaterial color="#ef4444" emissive="#991b1b" emissiveIntensity={0.4} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
