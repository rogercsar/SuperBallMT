import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getTeamById } from '../data/teams';
import { HALF_L, HALF_W } from './Pitch';
import { useMatchStore, type CrowdReactionState } from '../store/matchStore';
import { useGameStore } from '../store/gameStore';
import { createSeededRng } from './sim/math';

type CrowdSectorTeam = 'home' | 'away' | 'neutral';

interface SpectatorData {
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
  speed: number;
  scale: number;
  enthusiasm: number;
  angle: number;
  team: CrowdSectorTeam;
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
  teamColor: THREE.Color,
  isNeutral: boolean
): THREE.Material {
  const cloned = mat.clone();
  const std = cloned as THREE.MeshStandardMaterial;
  const label = `${meshName} ${std.name || ''}`.toLowerCase();

  // Preserve skin, hair, eyes, and shoes; tint shirts/jackets/dresses in team or neutral colors
  const isBodyOrShoe = /skin|face|head|hair|eye|shoe|boot|sneaker|hand|arm|leg|pant|short|jean/i.test(
    label
  );
  if (!isBodyOrShoe && std.color) {
    std.color.lerp(teamColor, isNeutral ? 0.25 : 0.74);
  }
  return cloned;
}

const CrowdModelBatch: React.FC<{
  url: string;
  spectators: SpectatorData[];
  teamColorHex: string;
  team: CrowdSectorTeam;
  isMobile: boolean;
}> = ({ url, spectators, teamColorHex, team, isMobile }) => {
  const gltf = useGLTF(url);

  const { parts, disposableMats } = useMemo(() => {
    const list: {
      geometry: THREE.BufferGeometry;
      material: THREE.Material | THREE.Material[];
      localMatrix: THREE.Matrix4;
    }[] = [];
    const mats: THREE.Material[] = [];
    const teamColor = new THREE.Color(teamColorHex);
    const isNeutral = team === 'neutral';
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const tintedMat = Array.isArray(mesh.material)
          ? mesh.material.map((m) => {
              const c = tintSpectatorMaterial(m, mesh.name, teamColor, isNeutral);
              mats.push(c);
              return c;
            })
          : (() => {
              const c = tintSpectatorMaterial(mesh.material, mesh.name, teamColor, isNeutral);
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
  }, [gltf.scene, teamColorHex, team]);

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
    const updateInterval = isMobile ? 0.075 : 0.04;
    if (initializedRef.current) {
      if (!isLive) return;
      accumRef.current += delta;
      if (accumRef.current < updateInterval) return;
      accumRef.current = 0;
    }
    initializedRef.current = true;

    const t = clock.getElapsedTime();
    const { goalBanner, ballOwner, crowdReaction } = useMatchStore.getState();

    // Determine effective reaction state without React re-renders
    const nowMs = performance.now();
    let reaction: CrowdReactionState = 'IDLE';
    let reactionTeam: 'home' | 'away' | null = null;
    let danger = crowdReaction.dangerLevel;

    if (goalBanner?.active) {
      reaction = 'GOAL_CELEBRATION';
      reactionTeam = goalBanner.team;
    } else if (crowdReaction.until === 0 || nowMs < crowdReaction.until) {
      reaction = crowdReaction.state;
      reactionTeam = crowdReaction.team;
    }

    const isCelebrating =
      reaction === 'GOAL_CELEBRATION' &&
      (team === reactionTeam || (team === 'neutral' && reactionTeam === 'home'));
    const isDisappointed =
      reaction === 'GOAL_CELEBRATION' && reactionTeam !== null && team !== reactionTeam && team !== 'neutral';
    const isExcited = reaction === 'EXCITED';
    const isNearMiss = reaction === 'NEAR_MISS';
    const isWave = reaction === 'WAVE';
    const isPossessing = ballOwner?.team === team;

    const nearMissPulse =
      isNearMiss && crowdReaction.until > nowMs
        ? Math.sin(Math.min(1, (crowdReaction.until - nowMs) / 1100) * Math.PI)
        : 0;

    for (let i = 0; i < spectators.length; i++) {
      const s = spectators[i];
      let liftY = 0;
      let swayX = 0;
      let swayZ = 0;
      let yawOffset = Math.sin(t * 1.3 + s.phase) * 0.07;

      if (isCelebrating) {
        // Explosion of high desynchronized jumps and arm/body cheering
        const jumpFreq = s.speed * 2.6;
        liftY = Math.max(0, Math.sin(t * jumpFreq + s.phase)) * (0.42 + s.enthusiasm * 0.24);
        swayX = Math.sin(t * 6.5 + s.phase) * 0.14;
        swayZ = Math.cos(t * 5.2 + s.phase) * 0.1;
        yawOffset = Math.sin(t * 3.8 + s.phase) * 0.18;
      } else if (isDisappointed) {
        // Rival fans slump slightly and stay mostly still
        liftY = -0.08;
        swayX = 0.08;
        yawOffset = Math.sin(t * 0.7 + s.phase) * 0.03;
      } else if (isNearMiss) {
        // Collective startled jump & drop ("Uuuuh!")
        liftY = nearMissPulse * (0.28 + s.enthusiasm * 0.18) - 0.04;
        swayX = nearMissPulse * 0.12;
      } else if (isWave) {
        // Stadium ola traveling smoothly around perimeter by angle
        const waveVal = Math.max(0, Math.sin(s.angle * 2 - t * 3.6));
        liftY = waveVal * waveVal * 0.45;
        swayX = -waveVal * 0.12;
      } else if (isExcited) {
        // Rising tension & frequent cheering as ball approaches goal
        const baseStand = 0.08 + danger * 0.14;
        const jump =
          s.enthusiasm > 0.22
            ? Math.max(0, Math.sin(t * s.speed * (1.4 + danger * 0.9) + s.phase)) *
              (0.16 + danger * 0.22)
            : 0;
        liftY = baseStand + jump;
        swayZ = Math.sin(t * (2.8 + danger * 2.2) + s.phase) * (0.08 + danger * 0.08);
        swayX = Math.cos(t * 2.2 + s.phase) * 0.06;
        yawOffset = Math.sin(t * 2.0 + s.phase) * 0.14;
      } else {
        // IDLE: lively desynchronized stadium sway & rhythmic bounce
        const sway = Math.sin(t * (1.5 + s.speed * 0.22) + s.phase);
        swayZ = sway * 0.065;
        swayX = Math.cos(t * 1.3 + s.phase) * 0.045;
        yawOffset = Math.sin(t * 1.1 + s.phase) * 0.12;
        const occasional =
          s.enthusiasm > 0.48 || isPossessing
            ? Math.max(0, Math.sin(t * s.speed * 1.05 + s.phase)) * (isPossessing ? 0.14 : 0.085)
            : Math.max(0, Math.sin(t * 1.8 + s.phase)) * 0.03;
        liftY = occasional;
      }

      dummy.position.set(s.x, s.y + liftY, s.z);
      dummy.rotation.set(swayX, s.rotY + yawOffset, swayZ);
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
  const isMobile = useGameStore((s) => s.deviceProfile.isMobile);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const homeKitIndex = useGameStore((s) => s.homeKitIndex);
  const awayKitIndex = useGameStore((s) => s.awayKitIndex);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);
  const homeColor = homeTeam.kits[homeKitIndex]?.shirt ?? homeTeam.kits[0].shirt;
  const awayColor = awayTeam.kits[awayKitIndex]?.shirt ?? awayTeam.kits[0].shirt;
  const neutralColor = '#cbd5e1';

  const activeModels = useMemo(() => {
    if (graphicsQuality === 'low') return PEOPLE_MODELS.slice(0, 2);
    if (graphicsQuality === 'medium') return PEOPLE_MODELS.slice(0, isMobile ? 4 : 6);
    return isMobile ? PEOPLE_MODELS.slice(0, 6) : PEOPLE_MODELS;
  }, [graphicsQuality, isMobile]);

  const { homeBuckets, awayBuckets, neutralBuckets } = useMemo(() => {
    if (activeModels.length === 0) {
      return {
        homeBuckets: [] as SpectatorData[][],
        awayBuckets: [] as SpectatorData[][],
        neutralBuckets: [] as SpectatorData[][],
      };
    }
    const rng = createSeededRng(202607);
    const hMap: SpectatorData[][] = activeModels.map(() => []);
    const aMap: SpectatorData[][] = activeModels.map(() => []);
    const nMap: SpectatorData[][] = activeModels.map(() => []);
    let counter = 0;

    const baseRows = graphicsQuality === 'low' ? 2 : graphicsQuality === 'medium' ? 3 : 4;
    const maxRows = isMobile ? Math.max(1, Math.ceil(baseRows * 0.7)) : baseRows;
    const baseStep = graphicsQuality === 'low' ? 4.2 : graphicsQuality === 'medium' ? 2.0 : 1.55;
    const step = isMobile ? baseStep * 1.45 : baseStep;

    const pushSpectator = (
      x: number,
      y: number,
      z: number,
      rotY: number,
      sectorTeam: 'home' | 'away'
    ) => {
      const bucketIdx = counter % activeModels.length;
      counter++;
      const actualTeam: CrowdSectorTeam = rng() < 0.18 ? 'neutral' : sectorTeam;
      const item: SpectatorData = {
        x,
        y,
        z,
        rotY,
        phase: rng() * Math.PI * 2,
        speed: 2.4 + rng() * 2.4,
        scale: 0.94 + rng() * 0.13,
        enthusiasm: rng(),
        angle: Math.atan2(z, x),
        team: actualTeam,
      };
      if (actualTeam === 'home') hMap[bucketIdx].push(item);
      else if (actualTeam === 'away') aMap[bucketIdx].push(item);
      else nMap[bucketIdx].push(item);
    };

    // East & West stands: mostly Home (~75%), visitor corner on South-East/West (z > 22)
    for (const side of [-1, 1]) {
      for (let row = 0; row < maxRows; row++) {
        const x = side * (HALF_W + 10.5 + row * 2.1);
        const y = 1.42 + row * 2.6;
        for (let z = -HALF_L + 3; z <= HALF_L - 3; z += step) {
          if (rng() < 0.04) continue;
          const team: 'home' | 'away' = z > HALF_L * 0.48 ? 'away' : 'home';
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

    // North stand (-HALF_L) = Home end, South stand (+HALF_L) = Away visitor end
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

    return { homeBuckets: hMap, awayBuckets: aMap, neutralBuckets: nMap };
  }, [graphicsQuality, activeModels, isMobile]);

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
            isMobile={isMobile}
          />
          <CrowdModelBatch
            url={url}
            spectators={awayBuckets[idx]}
            teamColorHex={awayColor}
            team="away"
            isMobile={isMobile}
          />
          <CrowdModelBatch
            url={url}
            spectators={neutralBuckets[idx]}
            teamColorHex={neutralColor}
            team="neutral"
            isMobile={isMobile}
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
