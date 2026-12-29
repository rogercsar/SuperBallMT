import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PlayerAnimState, PlayerModel } from './PlayerModel';
import { HALF_L, HALF_W } from './Pitch';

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
  isPaused: boolean;
}

export const Officials: React.FC<OfficialsProps> = ({ ballPosRef, isPaused }) => {
  const refGroup = useRef<THREE.Group>(null);
  const line1Group = useRef<THREE.Group>(null);
  const line2Group = useRef<THREE.Group>(null);

  const refAnim = useRef<PlayerAnimState>({ isMoving: false, speedRatio: 1, isKicking: false });
  const line1Anim = useRef<PlayerAnimState>({ isMoving: false, speedRatio: 1, isKicking: false });
  const line2Anim = useRef<PlayerAnimState>({ isMoving: false, speedRatio: 1, isKicking: false });

  useFrame((_, delta) => {
    if (isPaused) return;
    const dt = Math.min(delta, 0.05);
    const ball = ballPosRef.current;

    // Main Referee: follows play smoothly and faces movement/ball
    if (refGroup.current) {
      const targetX = THREE.MathUtils.clamp(ball.x + (ball.x > 0 ? -7 : 7), -HALF_W + 3, HALF_W - 3);
      const targetZ = THREE.MathUtils.clamp(ball.z - 6, -HALF_L + 4, HALF_L - 4);
      const pos = refGroup.current.position;
      const dx = targetX - pos.x;
      const dz = targetZ - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.6) {
        const speed = Math.min(5.8, dist * 2.0);
        pos.x += (dx / dist) * speed * dt;
        pos.z += (dz / dist) * speed * dt;
        const targetRot = Math.atan2(dx, dz);
        refGroup.current.rotation.y = targetRot;
        refAnim.current.isMoving = true;
        refAnim.current.speedRatio = speed / 5.5;
      } else {
        refGroup.current.rotation.y = Math.atan2(ball.x - pos.x, ball.z - pos.z);
        refAnim.current.isMoving = false;
      }
    }

    // Assistant Referee 1 (Left touchline, turns toward running direction!)
    if (line1Group.current) {
      const targetZ = THREE.MathUtils.clamp(ball.z, -HALF_L + 1, 0);
      const pos = line1Group.current.position;
      const dz = targetZ - pos.z;
      if (Math.abs(dz) > 0.35) {
        const speed = Math.min(6.2, Math.abs(dz) * 2.8);
        pos.z += Math.sign(dz) * speed * dt;
        // Turn toward +Z (0) or -Z (PI) while running along touchline
        line1Group.current.rotation.y = dz > 0 ? 0 : Math.PI;
        line1Anim.current.isMoving = true;
        line1Anim.current.speedRatio = speed / 5.5;
      } else {
        // Face pitch (+X) when watching play
        line1Group.current.rotation.y = Math.PI / 2;
        line1Anim.current.isMoving = false;
      }
    }

    // Assistant Referee 2 (Right touchline, turns toward running direction!)
    if (line2Group.current) {
      const targetZ = THREE.MathUtils.clamp(ball.z, 0, HALF_L - 1);
      const pos = line2Group.current.position;
      const dz = targetZ - pos.z;
      if (Math.abs(dz) > 0.35) {
        const speed = Math.min(6.2, Math.abs(dz) * 2.8);
        pos.z += Math.sign(dz) * speed * dt;
        line2Group.current.rotation.y = dz > 0 ? 0 : Math.PI;
        line2Anim.current.isMoving = true;
        line2Anim.current.speedRatio = speed / 5.5;
      } else {
        // Face pitch (-X) when watching play
        line2Group.current.rotation.y = -Math.PI / 2;
        line2Anim.current.isMoving = false;
      }
    }
  });

  return (
    <group>
      {/* Main Referee (no overhead name) */}
      <group ref={refGroup} position={[-6, 0, -4]}>
        <PlayerModel role="referee" kit={REFEREE_KIT} animStateRef={refAnim} />
      </group>

      {/* Linesman 1 (Left Touchline, no overhead name) */}
      <group ref={line1Group} position={[-HALF_W - 1.3, 0, -18]}>
        <PlayerModel role="referee" kit={LINESMAN_KIT} animStateRef={line1Anim} />
        <group position={[0.36, 1.05, 0.22]} rotation={[0.35, 0, 0]}>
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

      {/* Linesman 2 (Right Touchline, no overhead name) */}
      <group ref={line2Group} position={[HALF_W + 1.3, 0, 18]}>
        <PlayerModel role="referee" kit={LINESMAN_KIT} animStateRef={line2Anim} />
        <group position={[0.36, 1.05, 0.22]} rotation={[0.35, 0, 0]}>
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
