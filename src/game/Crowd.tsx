import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getTeamById } from '../data/teams';
import { HALF_L, HALF_W } from './Pitch';
import { useMatchStore } from '../store/matchStore';
import { useGameStore } from '../store/gameStore';
import { createSeededRng } from './sim/math';

interface SpectatorData {
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
  speed: number;
  scale: number;
  team: 'home' | 'away';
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

function tintSpectatorMaterial(
  mat: THREE.Material,
  meshName: string,
  teamColor: THREE.Color
): THREE.Material {
  const cloned = mat.clone();
  const std = cloned as THREE.MeshStandardMaterial;
  const label = `${meshName} ${std.name || ''}`.toLowerCase();

  // Preserve skin, hair, eyes, and shoes; tint shirts/jackets/dresses in team colors
  const isBodyOrShoe = /skin|face|head|hair|eye|shoe|boot|sneaker|hand|arm|leg|pant|short|jean/i.test(
    label
  );
  if (!isBodyOrShoe && std.color) {
    std.color.lerp(teamColor, 0.72);
  }
  return cloned;
}

const CrowdModelBatch: React.FC<{
  url: string;
  spectators: SpectatorData[];
  teamColorHex: string;
  team: 'home' | 'away';
}> = ({ url, spectators, teamColorHex, team }) => {
  const gltf = useGLTF(url);

  const { parts, disposableMats } = useMemo(() => {
    const list: {
      geometry: THREE.BufferGeometry;
      material: THREE.Material | THREE.Material[];
      localMatrix: THREE.Matrix4;
    }[] = [];
    const mats: THREE.Material[] = [];
    const teamColor = new THREE.Color(teamColorHex);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const tintedMat = Array.isArray(mesh.material)
          ? mesh.material.map((m) => {
              const c = tintSpectatorMaterial(m, mesh.name, teamColor);
              mats.push(c);
              return c;
            })
          : (() => {
              const c = tintSpectatorMaterial(mesh.material, mesh.name, teamColor);
              mats.push(c);
              return c;
            })();

        list.push({
          geometry: mesh.geometry,
          material: tintedMat,
          localMatrix: mesh.matrixWorld.clone(),
        });
      }
    });
    return { parts: list, disposableMats: mats };
  }, [gltf.scene, teamColorHex]);

  useEffect(() => {
    return () => {
      disposableMats.forEach((m) => m.dispose());
    };
  }, [disposableMats]);

  const meshRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const finalMat = useMemo(() => new THREE.Matrix4(), []);
  const accumRef = useRef(0);
  const initializedRef = useRef(false);

  useFrame(({ clock }, delta) => {
    const screen = useGameStore.getState().screen;
    const isLive = screen === 'MATCH' || screen === 'TRAINING';
    // Populate once immediately, then throttle updates and freeze while paused/in menus
    if (initializedRef.current) {
      if (!isLive) return;
      accumRef.current += delta;
      if (accumRef.current < 0.04) return;
      accumRef.current = 0;
    }
    initializedRef.current = true;

    const t = clock.getElapsedTime();
    const { goalBanner, ballOwner } = useMatchStore.getState();

    const isCelebratingGoal = goalBanner?.active && goalBanner.team === team;
    const isRivalGoal = goalBanner?.active && goalBanner.team !== team;
    const isPossessing = ballOwner?.team === team;

    const speedMult = isCelebratingGoal ? 3.4 : isRivalGoal ? 0.35 : isPossessing ? 1.35 : 0.85;
    const jumpAmp = isCelebratingGoal ? 0.52 : isRivalGoal ? 0.015 : isPossessing ? 0.16 : 0.06;

    for (let i = 0; i < spectators.length; i++) {
      const s = spectators[i];
      // Sector wave + individual phase so fans don't jump identically
      const wave = 0.5 + 0.5 * Math.sin(t * 1.4 + s.x * 0.09 + s.z * 0.09);
      const jump =
        Math.max(0, Math.sin(t * s.speed * speedMult + s.phase)) *
        jumpAmp *
        (isCelebratingGoal ? 1.0 : 0.45 + wave * 0.75);

      dummy.position.set(s.x, s.y + jump, s.z);
      dummy.rotation.set(
        isCelebratingGoal ? Math.sin(t * 6 + s.phase) * 0.12 : 0,
        s.rotY + Math.sin(t * 1.5 + s.phase) * 0.08,
        isPossessing || isCelebratingGoal ? Math.sin(t * 3.5 + s.phase) * 0.06 : 0
      );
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
          key={`${team}-${pIdx}`}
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
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const homeKitIndex = useGameStore((s) => s.homeKitIndex);
  const awayKitIndex = useGameStore((s) => s.awayKitIndex);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);
  const homeColor = homeTeam.kits[homeKitIndex]?.shirt ?? homeTeam.kits[0].shirt;
  const awayColor = awayTeam.kits[awayKitIndex]?.shirt ?? awayTeam.kits[0].shirt;

  const activeModels = useMemo(() => {
    if (graphicsQuality === 'low') return PEOPLE_MODELS.slice(0, 2);
    if (graphicsQuality === 'medium') return PEOPLE_MODELS.slice(0, 6);
    return PEOPLE_MODELS;
  }, [graphicsQuality]);

  const { homeBuckets, awayBuckets } = useMemo(() => {
    if (activeModels.length === 0) {
      return { homeBuckets: [] as SpectatorData[][], awayBuckets: [] as SpectatorData[][] };
    }
    const rng = createSeededRng(202607);
    const hMap: SpectatorData[][] = activeModels.map(() => []);
    const aMap: SpectatorData[][] = activeModels.map(() => []);
    let counter = 0;

    const maxRows = graphicsQuality === 'low' ? 2 : graphicsQuality === 'medium' ? 3 : 4;
    const step = graphicsQuality === 'low' ? 4.2 : graphicsQuality === 'medium' ? 2.0 : 1.55;

    const pushSpectator = (
      x: number,
      y: number,
      z: number,
      rotY: number,
      team: 'home' | 'away'
    ) => {
      const bucketIdx = counter % activeModels.length;
      counter++;
      const item: SpectatorData = {
        x,
        y,
        z,
        rotY,
        phase: rng() * Math.PI * 2,
        speed: 2.6 + rng() * 2.2,
        scale: 0.95 + rng() * 0.12,
        team,
      };
      if (team === 'home') hMap[bucketIdx].push(item);
      else aMap[bucketIdx].push(item);
    };

    // East & West stands: North half (z <= 0) cheers Home, South half (z > 0) cheers Away
    for (const side of [-1, 1]) {
      for (let row = 0; row < maxRows; row++) {
        const x = side * (HALF_W + 10.5 + row * 2.1);
        const y = 1.42 + row * 2.6;
        for (let z = -HALF_L + 3; z <= HALF_L - 3; z += step) {
          if (rng() < 0.04) continue;
          const team: 'home' | 'away' = z <= 0 ? 'home' : 'away';
          pushSpectator(
            x + (rng() - 0.5) * 0.35,
            y,
            z + (rng() - 0.5) * 0.35,
            side === -1 ? Math.PI / 2 : -Math.PI / 2,
            team
          );
        }
      }
    }

    // North stand (-HALF_L) = Home end, South stand (+HALF_L) = Away end
    for (const end of [-1, 1]) {
      const team: 'home' | 'away' = end === -1 ? 'home' : 'away';
      for (let row = 0; row < maxRows; row++) {
        const z = end * (HALF_L + 10.5 + row * 2.1);
        const y = 1.42 + row * 2.6;
        for (let x = -HALF_W + 3; x <= HALF_W - 3; x += step) {
          if (rng() < 0.04) continue;
          pushSpectator(
            x + (rng() - 0.5) * 0.35,
            y,
            z + (rng() - 0.5) * 0.35,
            end === -1 ? 0 : Math.PI,
            team
          );
        }
      }
    }

    return { homeBuckets: hMap, awayBuckets: aMap };
  }, [graphicsQuality, activeModels]);

  if (activeModels.length === 0) return null;

  return (
    <group>
      {activeModels.map((url, idx) => (
        <React.Fragment key={url}>
          <CrowdModelBatch
            url={url}
            spectators={homeBuckets[idx]}
            teamColorHex={homeColor}
            team="home"
          />
          <CrowdModelBatch
            url={url}
            spectators={awayBuckets[idx]}
            teamColorHex={awayColor}
            team="away"
          />
        </React.Fragment>
      ))}
    </group>
  );
};

export const Crowd: React.FC = () => (
  <Suspense fallback={null}>
    <CrowdContent />
  </Suspense>
);
