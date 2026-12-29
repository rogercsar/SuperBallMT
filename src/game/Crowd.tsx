import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { HALF_L, HALF_W } from './Pitch';
import { useMatchStore } from '../store/matchStore';
import { useGameStore } from '../store/gameStore';

interface SpectatorData {
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
  speed: number;
  scale: number;
}

const PEOPLE_MODELS = [
  './models/pessoas/business-man.glb',
  './models/pessoas/man-in-flannel-shirt.glb',
  './models/pessoas/man-in-hoodie.glb',
  './models/pessoas/man-in-polo-shirt.glb',
  './models/pessoas/man-in-shorts-and-cap.glb',
  './models/pessoas/man-with-backpack.glb',
  './models/pessoas/older-man-in-cardigan.glb',
  './models/pessoas/woman-in-denim-jacket.glb',
  './models/pessoas/woman-in-dungarees.glb',
  './models/pessoas/woman-in-oversized-sweater.glb',
  './models/pessoas/woman-in-puffer-jacket.glb',
  './models/pessoas/woman-in-summer-dress.glb',
  './models/pessoas/woman-in-tracksuit.glb',
];

const CrowdModelBatch: React.FC<{
  url: string;
  spectators: SpectatorData[];
}> = ({ url, spectators }) => {
  const gltf = useGLTF(url);
  const goalBanner = useMatchStore((s) => s.goalBanner);

  const parts = useMemo(() => {
    const list: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; localMatrix: THREE.Matrix4 }[] = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        list.push({
          geometry: mesh.geometry,
          material: mesh.material,
          localMatrix: mesh.matrixWorld.clone(),
        });
      }
    });
    return list;
  }, [gltf.scene]);

  const meshRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const finalMat = useMemo(() => new THREE.Matrix4(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const excite = goalBanner?.active ? 3.2 : 1.0;

    for (let i = 0; i < spectators.length; i++) {
      const s = spectators[i];
      const jump =
        Math.max(0, Math.sin(t * s.speed * excite + s.phase)) *
        (goalBanner?.active ? 0.45 : 0.12);

      dummy.position.set(s.x, s.y + jump, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();

      for (let p = 0; p < parts.length; p++) {
        const inst = meshRefs.current[p];
        if (!inst) continue;
        finalMat.multiplyMatrices(dummy.matrix, parts[p].localMatrix);
        inst.setMatrixAt(i, finalMat);
      }
    }

    for (let p = 0; p < parts.length; p++) {
      const inst = meshRefs.current[p];
      if (inst) inst.instanceMatrix.needsUpdate = true;
    }
  });

  if (spectators.length === 0) return null;

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={pIdx}
          ref={(el) => {
            meshRefs.current[pIdx] = el;
          }}
          args={[part.geometry, part.material, spectators.length]}
          frustumCulled={false}
        />
      ))}
    </group>
  );
};

const CrowdContent: React.FC = () => {
  const graphicsQuality = useGameStore((s) => s.options.graphicsQuality);

  const buckets = useMemo(() => {
    const map: SpectatorData[][] = PEOPLE_MODELS.map(() => []);
    let counter = 0;

    const maxRows = graphicsQuality === 'low' ? 2 : graphicsQuality === 'medium' ? 3 : 4;
    const step = graphicsQuality === 'low' ? 3.8 : graphicsQuality === 'medium' ? 2.4 : 1.65;

    const pushSpectator = (x: number, y: number, z: number, rotY: number) => {
      const bucketIdx = counter % PEOPLE_MODELS.length;
      counter++;
      map[bucketIdx].push({
        x,
        y,
        z,
        rotY,
        phase: Math.random() * Math.PI * 2,
        speed: 2.6 + Math.random() * 2.2,
        scale: 0.95 + Math.random() * 0.12,
      });
    };

    // East & West stands (top of each tier is 1.4 + row * 2.6)
    for (const side of [-1, 1]) {
      for (let row = 0; row < maxRows; row++) {
        const x = side * (HALF_W + 10.5 + row * 2.1);
        const y = 1.42 + row * 2.6;
        for (let z = -HALF_L + 3; z <= HALF_L - 3; z += step) {
          if (Math.random() < 0.04) continue;
          pushSpectator(
            x + (Math.random() - 0.5) * 0.35,
            y,
            z + (Math.random() - 0.5) * 0.35,
            side === -1 ? Math.PI / 2 : -Math.PI / 2
          );
        }
      }
    }

    // North & South stands behind goals (top of each tier is 1.4 + row * 2.6)
    for (const end of [-1, 1]) {
      for (let row = 0; row < maxRows; row++) {
        const z = end * (HALF_L + 10.5 + row * 2.1);
        const y = 1.42 + row * 2.6;
        for (let x = -HALF_W + 3; x <= HALF_W - 3; x += step) {
          if (Math.random() < 0.04) continue;
          pushSpectator(
            x + (Math.random() - 0.5) * 0.35,
            y,
            z + (Math.random() - 0.5) * 0.35,
            end === -1 ? 0 : Math.PI
          );
        }
      }
    }

    return map;
  }, [graphicsQuality]);

  return (
    <group>
      {PEOPLE_MODELS.map((url, idx) => (
        <CrowdModelBatch key={url} url={url} spectators={buckets[idx]} />
      ))}
    </group>
  );
};

export const Crowd: React.FC = () => (
  <Suspense fallback={null}>
    <CrowdContent />
  </Suspense>
);
