import React, { Suspense, useMemo } from 'react';
import { Trail, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { FOOTBALL_PATHS } from './AssetLoader';

export const BALL_RADIUS = 0.24;

function createSoccerBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#0f172a';
  for (let x = 16; x < 256; x += 48) {
    for (let y = 16; y < 128; y += 44) {
      ctx.beginPath();
      ctx.arc(x + ((y / 44) % 2) * 20, y, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return new THREE.CanvasTexture(canvas);
}

const GLTFSoccerBall: React.FC = () => {
  const gltf = useGLTF(FOOTBALL_PATHS.ball);
  const cloned = useMemo(() => {
    const c = gltf.scene.clone(true);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).castShadow = true;
      }
    });
    return c;
  }, [gltf.scene]);

  const s = BALL_RADIUS / 0.109;
  return <primitive object={cloned} position={[0, -BALL_RADIUS, 0]} scale={[s, s, s]} />;
};

const ProceduralBall: React.FC = () => {
  const texture = useMemo(() => createSoccerBallTexture(), []);
  return (
    <mesh castShadow>
      <sphereGeometry args={[BALL_RADIUS, 20, 20]} />
      <meshStandardMaterial map={texture} roughness={0.35} />
    </mesh>
  );
};

export const BallMesh = React.forwardRef<THREE.Group>((_, ref) => {
  return (
    <Trail
      width={0.45}
      length={5}
      color="#fef08a"
      attenuation={(t) => t * t}
    >
      <group ref={ref} position={[0, BALL_RADIUS, 0]}>
        <Suspense fallback={<ProceduralBall />}>
          <GLTFSoccerBall />
        </Suspense>
      </group>
    </Trail>
  );
});

BallMesh.displayName = 'BallMesh';
