import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { SkyId } from '../data/skys';
import type { TurfType } from '../store/gameStore';

const MAX_TURF_PARTICLES = 28;
const _dummy = new THREE.Object3D();

interface TurfParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

const turfPool: TurfParticle[] = Array.from({ length: MAX_TURF_PARTICLES }, () => ({
  active: false,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  life: 0,
  maxLife: 0.5,
  scale: 0.08,
}));

let nextParticleIdx = 0;

export function emitTurfBurst(x: number, z: number, count = 6, spread = 2.6): void {
  for (let i = 0; i < count; i++) {
    const p = turfPool[nextParticleIdx];
    nextParticleIdx = (nextParticleIdx + 1) % MAX_TURF_PARTICLES;
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.8 + Math.random() * spread;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.35;
    p.y = 0.08;
    p.z = z + (Math.random() - 0.5) * 0.35;
    p.vx = Math.cos(angle) * speed;
    p.vy = 1.6 + Math.random() * 2.2;
    p.vz = Math.sin(angle) * speed;
    p.life = 0;
    p.maxLife = 0.35 + Math.random() * 0.25;
    p.scale = 0.06 + Math.random() * 0.06;
  }
}

export const MatchEffects: React.FC<{
  turfType: TurfType;
  skyId: SkyId;
  isMobile: boolean;
}> = ({ turfType, skyId, isMobile }) => {
  const turfMeshRef = useRef<THREE.InstancedMesh>(null);
  const rainMeshRef = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();

  const isRainy = skyId === 'grey-overcast';
  const rainCount = isMobile ? 80 : 140;

  const rainDrops = useMemo(
    () =>
      Array.from({ length: rainCount }, () => ({
        ox: (Math.random() - 0.5) * 38,
        oy: Math.random() * 18,
        oz: (Math.random() - 0.5) * 38,
        speed: 17 + Math.random() * 6,
      })),
    [rainCount]
  );

  useEffect(() => {
    for (const p of turfPool) p.active = false;
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (turfMeshRef.current) {
      for (let i = 0; i < MAX_TURF_PARTICLES; i++) {
        const p = turfPool[i];
        if (!p.active) {
          _dummy.position.set(0, -10, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          turfMeshRef.current.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          _dummy.position.set(0, -10, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          turfMeshRef.current.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        p.vy -= 9.8 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.02, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const fade = 1 - p.life / p.maxLife;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 6, p.life * 4, 0);
        _dummy.scale.setScalar(p.scale * fade);
        _dummy.updateMatrix();
        turfMeshRef.current.setMatrixAt(i, _dummy.matrix);
      }
      turfMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (isRainy && rainMeshRef.current) {
      const cx = camera.position.x * 0.45;
      const cz = camera.position.z * 0.65;
      for (let i = 0; i < rainDrops.length; i++) {
        const d = rainDrops[i];
        d.oy -= d.speed * dt;
        if (d.oy < 0) d.oy = 18;
        _dummy.position.set(cx + d.ox, d.oy, cz + d.oz);
        _dummy.rotation.set(0, 0, 0.08);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        rainMeshRef.current.setMatrixAt(i, _dummy.matrix);
      }
      rainMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const particleColor = turfType === 'worn' ? '#a16207' : '#22c55e';

  return (
    <>
      <instancedMesh ref={turfMeshRef} args={[undefined, undefined, MAX_TURF_PARTICLES]} frustumCulled={false}>
        <boxGeometry args={[1, 0.6, 1]} />
        <meshStandardMaterial color={particleColor} roughness={0.9} />
      </instancedMesh>

      {isRainy && (
        <instancedMesh ref={rainMeshRef} args={[undefined, undefined, rainCount]} frustumCulled={false}>
          <boxGeometry args={[0.02, 0.55, 0.02]} />
          <meshBasicMaterial color="#bae6fd" transparent opacity={0.35} depthWrite={false} />
        </instancedMesh>
      )}
    </>
  );
};
