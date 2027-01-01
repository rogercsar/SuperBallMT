import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getStadiumTheme } from '../data/stadiums';
import { getBallOption } from '../data/balls';
import { useGameStore } from '../store/gameStore';
import { BALL_RADIUS } from './sim/physics';

export { BALL_RADIUS };

function createSoccerBallTexture(baseTint: string, patchColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseTint;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = patchColor;
  for (let x = 16; x < 256; x += 48) {
    for (let y = 16; y < 128; y += 44) {
      ctx.beginPath();
      ctx.arc(x + ((y / 44) % 2) * 20, y, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return new THREE.CanvasTexture(canvas);
}

const GLTFSoccerBall: React.FC<{ url: string; tint: string; isDefault: boolean }> = ({
  url,
  tint,
  isDefault,
}) => {
  const gltf = useGLTF(url);

  const { cloned, scale, offset, createdMats } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const tintCol = new THREE.Color(tint);
    const mats: THREE.Material[] = [];

    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        mesh.castShadow = true;
        if (mesh.material) {
          const mat = (mesh.material as THREE.Material).clone() as THREE.MeshStandardMaterial;
          if (mat.color && isDefault) mat.color.lerp(tintCol, 0.35);
          mesh.material = mat;
          mats.push(mat);
        }
      }
    });

    const box = new THREE.Box3().setFromObject(c);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(0.01, size.x, size.y, size.z);
    const computedScale = (BALL_RADIUS * 2) / maxDim;

    return {
      cloned: c,
      scale: computedScale,
      offset: [-center.x * computedScale, -center.y * computedScale, -center.z * computedScale] as [
        number,
        number,
        number,
      ],
      createdMats: mats,
    };
  }, [gltf.scene, tint, isDefault]);

  useEffect(() => {
    return () => {
      createdMats.forEach((m) => m.dispose());
    };
  }, [createdMats]);

  return (
    <primitive
      object={cloned}
      position={offset}
      scale={[scale, scale, scale]}
    />
  );
};

const ProceduralBall: React.FC<{ tint: string; trailColor: string }> = ({
  tint,
  trailColor,
}) => {
  const texture = useMemo(() => createSoccerBallTexture(tint, trailColor), [tint, trailColor]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <mesh castShadow>
      <sphereGeometry args={[BALL_RADIUS, 20, 20]} />
      <meshStandardMaterial map={texture} roughness={0.35} />
    </mesh>
  );
};

export const BallMesh = React.forwardRef<THREE.Group>((_, ref) => {
  const selectedStadium = useGameStore((s) => s.options.selectedStadium);
  const selectedBallId = useGameStore((s) => s.options.selectedBallId);
  const theme = useMemo(() => getStadiumTheme(selectedStadium), [selectedStadium]);
  const ballOption = useMemo(() => getBallOption(selectedBallId), [selectedBallId]);

  return (
    <group ref={ref} position={[0, BALL_RADIUS, 0]}>
      <Suspense
        fallback={<ProceduralBall tint={theme.ballTint} trailColor={theme.ballTrailColor} />}
      >
        <GLTFSoccerBall
          key={ballOption.url}
          url={ballOption.url}
          tint={theme.ballTint}
          isDefault={ballOption.id === 'default'}
        />
      </Suspense>
    </group>
  );
});

BallMesh.displayName = 'BallMesh';

function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export const BallEffects: React.FC<{
  ballPosRef: React.MutableRefObject<THREE.Vector3>;
  ballVelRef: React.MutableRefObject<THREE.Vector3>;
}> = ({ ballPosRef, ballVelRef }) => {
  const selectedStadium = useGameStore((s) => s.options.selectedStadium);
  const theme = useMemo(() => getStadiumTheme(selectedStadium), [selectedStadium]);
  const shadowRef = useRef<THREE.Mesh>(null);
  const shadowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const trailRef = useRef<THREE.Group>(null);
  const trailMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const shadowTex = useMemo(() => createSoftShadowTexture(), []);

  useEffect(() => {
    return () => {
      shadowTex.dispose();
    };
  }, [shadowTex]);

  useFrame(() => {
    const pos = ballPosRef.current;
    const vel = ballVelRef.current;
    const heightAboveGround = Math.max(0, pos.y - BALL_RADIUS);

    if (shadowRef.current && shadowMatRef.current) {
      shadowRef.current.position.set(pos.x, 0.032, pos.z);
      const scale = Math.max(0.45, 1 - heightAboveGround * 0.08);
      shadowRef.current.scale.setScalar(scale);
      shadowMatRef.current.opacity = Math.max(0.15, 0.9 - heightAboveGround * 0.12);
    }

    if (trailRef.current && trailMatRef.current) {
      const speed = vel.length();
      if (speed > 21.5) {
        trailRef.current.visible = true;
        const len = Math.min(0.85, (speed - 21.5) * 0.09);
        trailRef.current.position.set(
          pos.x - (vel.x / speed) * (len * 0.5),
          pos.y - (vel.y / speed) * (len * 0.5),
          pos.z - (vel.z / speed) * (len * 0.5)
        );
        trailRef.current.lookAt(pos.x + vel.x, pos.y + vel.y, pos.z + vel.z);
        trailRef.current.scale.set(1, 1, len);
        trailMatRef.current.opacity = Math.min(0.16, (speed - 21.5) * 0.02);
      } else {
        trailRef.current.visible = false;
      }
    }
  });

  return (
    <>
      <mesh ref={shadowRef} position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.82, 0.82]} />
        <meshBasicMaterial ref={shadowMatRef} map={shadowTex} transparent depthWrite={false} />
      </mesh>
      <group ref={trailRef} visible={false}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, BALL_RADIUS * 0.72, 1, 10, 1, true]} />
          <meshBasicMaterial
            ref={trailMatRef}
            color={theme.ballTrailColor}
            transparent
            opacity={0.14}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </>
  );
};
