import React, { Suspense, useEffect, useMemo } from 'react';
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
