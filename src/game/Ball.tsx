import React, { Suspense, useMemo } from 'react';
import { Trail, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getStadiumTheme } from '../data/stadiums';
import { useGameStore } from '../store/gameStore';
import { FOOTBALL_PATHS } from './AssetLoader';

export const BALL_RADIUS = 0.24;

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

const GLTFSoccerBall: React.FC<{ tint: string }> = ({ tint }) => {
  const gltf = useGLTF(FOOTBALL_PATHS.ball);
  const cloned = useMemo(() => {
    const c = gltf.scene.clone(true);
    const tintCol = new THREE.Color(tint);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        mesh.castShadow = true;
        if (mesh.material) {
          const mat = (mesh.material as THREE.Material).clone() as THREE.MeshStandardMaterial;
          if (mat.color) {
            mat.color.lerp(tintCol, 0.35);
          }
          mesh.material = mat;
        }
      }
    });
    return c;
  }, [gltf.scene, tint]);

  const s = BALL_RADIUS / 0.109;
  return <primitive object={cloned} position={[0, -BALL_RADIUS, 0]} scale={[s, s, s]} />;
};

const ProceduralBall: React.FC<{ tint: string; trailColor: string }> = ({ tint, trailColor }) => {
  const texture = useMemo(() => createSoccerBallTexture(tint, trailColor), [tint, trailColor]);
  return (
    <mesh castShadow>
      <sphereGeometry args={[BALL_RADIUS, 20, 20]} />
      <meshStandardMaterial map={texture} roughness={0.35} />
    </mesh>
  );
};

export const BallMesh = React.forwardRef<THREE.Group>((_, ref) => {
  const selectedStadium = useGameStore((s) => s.options.selectedStadium);
  const theme = useMemo(() => getStadiumTheme(selectedStadium), [selectedStadium]);

  return (
    <Trail
      width={0.45}
      length={5}
      color={theme.ballTrailColor}
      attenuation={(t) => t * t}
    >
      <group ref={ref} position={[0, BALL_RADIUS, 0]}>
        <Suspense fallback={<ProceduralBall tint={theme.ballTint} trailColor={theme.ballTrailColor} />}>
          <GLTFSoccerBall tint={theme.ballTint} />
        </Suspense>
      </group>
    </Trail>
  );
});

BallMesh.displayName = 'BallMesh';
