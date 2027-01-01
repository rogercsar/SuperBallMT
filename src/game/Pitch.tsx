import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { TurfType, useGameStore } from '../store/gameStore';
import { getStadiumTheme } from '../data/stadiums';
import { FOOTBALL_PATHS } from './AssetLoader';
import {
  PITCH_WIDTH,
  PITCH_LENGTH,
  HALF_W,
  HALF_L,
  GOAL_WIDTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  GOAL_DEPTH,
} from './sim/physics';

export {
  PITCH_WIDTH,
  PITCH_LENGTH,
  HALF_W,
  HALF_L,
  GOAL_WIDTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  GOAL_DEPTH,
};

const goalNetRipple: { end: -1 | 1 | 0; timer: number } = { end: 0, timer: 0 };

export function triggerGoalNetRipple(goalEnd: -1 | 1): void {
  goalNetRipple.end = goalEnd;
  goalNetRipple.timer = 0.75;
}

const LINE_Y = 0.02;
const LINE_THICK = 0.16;

function createPitchTexture(turfType: TurfType): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  if (turfType === 'checkered') {
    const cols = 8;
    const rows = 14;
    const cw = canvas.width / cols;
    const rh = canvas.height / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#1e8c3a' : '#28aa49';
        ctx.fillRect(c * cw, r * rh, cw + 1, rh + 1);
      }
    }
  } else if (turfType === 'worn') {
    const stripes = 12;
    const stripeH = canvas.height / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3f6212' : '#4d7c0f';
      ctx.fillRect(0, i * stripeH, canvas.width, stripeH + 1);
    }
    // Sandy/terrão patches in center & goal mouths
    ctx.fillStyle = 'rgba(161, 98, 7, 0.25)';
    ctx.beginPath();
    ctx.ellipse(canvas.width / 2, canvas.height / 2, 70, 90, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(canvas.width / 2, 65, 95, 55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(canvas.width / 2, canvas.height - 65, 95, 55, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const stripes = turfType === 'striped' ? 20 : 14;
    const stripeH = canvas.height / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle =
        turfType === 'striped'
          ? i % 2 === 0
            ? '#15803d'
            : '#258a55'
          : i % 2 === 0
          ? '#1e8c3a'
          : '#25a346';
      ctx.fillRect(0, i * stripeH, canvas.width, stripeH + 1);
    }
  }

  // Subtle realistic turf wear in goal mouths, penalty spots & center circle
  if (turfType !== 'worn') {
    const wearGrad = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
      g.addColorStop(0, `rgba(120, 95, 40, ${alpha})`);
      g.addColorStop(1, 'rgba(120, 95, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    wearGrad(canvas.width / 2, 42, 62, 34, 0.22);
    wearGrad(canvas.width / 2, canvas.height - 42, 62, 34, 0.22);
    wearGrad(canvas.width / 2, 108, 16, 16, 0.16);
    wearGrad(canvas.width / 2, canvas.height - 108, 16, 16, 0.16);
    wearGrad(canvas.width / 2, canvas.height / 2, 42, 42, 0.12);
  }

  // Subtle turf grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function createPitchBumpTexture(turfType: TurfType): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (turfType !== 'worn') {
    const stripes = turfType === 'striped' ? 20 : 14;
    const stripeH = canvas.height / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#747474' : '#8c8c8c';
      ctx.fillRect(0, i * stripeH, canvas.width, stripeH + 1);
    }
  }

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)';
    ctx.fillRect(x, y, 1, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

const GoalStructure: React.FC<{
  zPos: number;
  flip?: boolean;
  postColor?: string;
  netColor?: string;
}> = ({ zPos, flip = false, postColor = '#f4f0e2', netColor = '#e6e1d3' }) => {
  const dir = flip ? -1 : 1;
  const backZ = zPos + dir * GOAL_DEPTH;

  return (
    <group>
      {/* Left Post */}
      <mesh position={[-GOAL_HALF_W, GOAL_HEIGHT / 2, zPos]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, GOAL_HEIGHT, 12]} />
        <meshStandardMaterial color={postColor} roughness={0.3} metalness={0.2} />
      </mesh>
      {/* Right Post */}
      <mesh position={[GOAL_HALF_W, GOAL_HEIGHT / 2, zPos]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, GOAL_HEIGHT, 12]} />
        <meshStandardMaterial color={postColor} roughness={0.3} metalness={0.2} />
      </mesh>
      {/* Crossbar */}
      <mesh position={[0, GOAL_HEIGHT, zPos]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, GOAL_WIDTH + 0.16, 12]} />
        <meshStandardMaterial color={postColor} roughness={0.3} metalness={0.2} />
      </mesh>

      {/* Back Support Poles */}
      <mesh position={[-GOAL_HALF_W, GOAL_HEIGHT / 2, backZ]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, GOAL_HEIGHT, 8]} />
        <meshStandardMaterial color="#d6d3c4" />
      </mesh>
      <mesh position={[GOAL_HALF_W, GOAL_HEIGHT / 2, backZ]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, GOAL_HEIGHT, 8]} />
        <meshStandardMaterial color="#d6d3c4" />
      </mesh>

      {/* Net Back */}
      <mesh position={[0, GOAL_HEIGHT / 2, backZ]}>
        <planeGeometry args={[GOAL_WIDTH, GOAL_HEIGHT, 14, 6]} />
        <meshBasicMaterial color={netColor} wireframe transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
      {/* Net Top */}
      <mesh position={[0, GOAL_HEIGHT, zPos + dir * (GOAL_DEPTH / 2)]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[GOAL_WIDTH, GOAL_DEPTH, 14, 4]} />
        <meshBasicMaterial color={netColor} wireframe transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
      {/* Net Left */}
      <mesh position={[-GOAL_HALF_W, GOAL_HEIGHT / 2, zPos + dir * (GOAL_DEPTH / 2)]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[GOAL_DEPTH, GOAL_HEIGHT, 4, 6]} />
        <meshBasicMaterial color={netColor} wireframe transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
      {/* Net Right */}
      <mesh position={[GOAL_HALF_W, GOAL_HEIGHT / 2, zPos + dir * (GOAL_DEPTH / 2)]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[GOAL_DEPTH, GOAL_HEIGHT, 4, 6]} />
        <meshBasicMaterial color={netColor} wireframe transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

const GLTFGoal: React.FC<{
  zPos: number;
  flip?: boolean;
  postColor?: string;
  netColor?: string;
}> = ({ zPos, flip = false, postColor = '#f4f0e2', netColor = '#e6e1d3' }) => {
  const gltf = useGLTF(FOOTBALL_PATHS.goal);
  const goalEnd: -1 | 1 = zPos >= 0 ? 1 : -1;
  const groupRef = useRef<THREE.Group>(null);
  const { cloned, mats, netMeshes } = useMemo(() => {
    const c = gltf.scene.clone(true);
    const pCol = new THREE.Color(postColor);
    const nCol = new THREE.Color(netColor);
    const created: THREE.Material[] = [];
    const nets: THREE.Mesh[] = [];
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        mesh.castShadow = true;
        if (mesh.material) {
          const mat = (mesh.material as THREE.Material).clone() as THREE.MeshStandardMaterial;
          const isNet = /net|rede/i.test(mesh.name) || mat.transparent || mat.wireframe;
          if (isNet) nets.push(mesh);
          if (mat.color) {
            mat.color.lerp(isNet ? nCol : pCol, 0.55);
          }
          mesh.material = mat;
          created.push(mat);
        }
      }
    });
    return { cloned: c, mats: created, netMeshes: nets };
  }, [gltf.scene, postColor, netColor]);

  useFrame((_, delta) => {
    if (goalNetRipple.end !== goalEnd) return;
    if (goalNetRipple.timer > 0) {
      goalNetRipple.timer = Math.max(0, goalNetRipple.timer - Math.min(delta, 0.05));
      const elapsed = 0.75 - goalNetRipple.timer;
      const wave = Math.sin(elapsed * 26) * Math.exp(-elapsed * 4.5) * 0.16;
      for (const m of netMeshes) {
        m.scale.z = 1 + Math.abs(wave) * 1.2;
        m.position.z = wave;
      }
      if (groupRef.current) {
        groupRef.current.position.z = zPos + wave * 0.35;
        groupRef.current.rotation.x = wave * 0.14;
      }
    } else {
      for (const m of netMeshes) {
        m.scale.z = 1;
        m.position.z = 0;
      }
      if (groupRef.current) {
        groupRef.current.position.z = zPos;
        groupRef.current.rotation.x = 0;
      }
    }
  });

  useEffect(() => {
    return () => {
      mats.forEach((m) => m.dispose());
    };
  }, [mats]);

  return (
    <group ref={groupRef} position={[0, 0, zPos]} rotation={[0, flip ? Math.PI : 0, 0]}>
      <primitive object={cloned} />
    </group>
  );
};

const GoalWrapper: React.FC<{
  zPos: number;
  flip?: boolean;
  postColor?: string;
  netColor?: string;
}> = (props) => (
  <Suspense fallback={<GoalStructure {...props} />}>
    <GLTFGoal {...props} />
  </Suspense>
);

const SubstitutionBoardProp: React.FC = () => {
  const gltf = useGLTF(FOOTBALL_PATHS.substitutionBoard);
  const cloned = useMemo(() => {
    const c = gltf.scene.clone(true);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).castShadow = true;
      }
    });
    return c;
  }, [gltf.scene]);

  return (
    <group position={[-HALF_W - 2.1, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
      {/* Small touchline table stand */}
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.9, 0.9, 0.35]} />
        <meshStandardMaterial color="#10291b" />
      </mesh>
      <primitive object={cloned} position={[0, 0.9, 0]} scale={[1.25, 1.25, 1.25]} />
    </group>
  );
};

const CornerFlag: React.FC<{
  x: number;
  z: number;
  flagColor: string;
  poleColor: string;
}> = ({ x, z, flagColor, poleColor }) => {
  const clothRef = useRef<THREE.Mesh>(null);
  const phase = useMemo(() => (x * 0.37 + z * 0.19), [x, z]);

  useFrame(() => {
    if (!clothRef.current) return;
    const t = performance.now() * 0.004 + phase;
    clothRef.current.rotation.y = Math.sin(t) * 0.24;
    clothRef.current.rotation.z = Math.cos(t * 1.3) * 0.06;
  });

  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.85, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.035, 1.7, 8]} />
        <meshStandardMaterial color={poleColor} />
      </mesh>
      <mesh ref={clothRef} position={[0.26, 1.52, 0]}>
        <boxGeometry args={[0.52, 0.34, 0.025]} />
        <meshStandardMaterial color={flagColor} emissive={flagColor} emissiveIntensity={0.22} />
      </mesh>
    </group>
  );
};

export const Pitch: React.FC = () => {
  const turfType = useGameStore((s) => s.options.turfType);
  const selectedStadium = useGameStore((s) => s.options.selectedStadium);
  const stadiumTheme = useMemo(() => getStadiumTheme(selectedStadium), [selectedStadium]);
  const grassTexture = useMemo(() => createPitchTexture(turfType), [turfType]);
  const grassBumpTexture = useMemo(() => createPitchBumpTexture(turfType), [turfType]);

  // Share a single MeshBasicMaterial instance across all pitch markings
  const lineMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#f4f0e2', side: THREE.DoubleSide }),
    []
  );

  useEffect(() => {
    return () => {
      grassTexture.dispose();
      grassBumpTexture.dispose();
    };
  }, [grassTexture, grassBumpTexture]);

  useEffect(() => {
    return () => {
      lineMaterial.dispose();
    };
  }, [lineMaterial]);

  // Penalty arc angle outside 18-yard box (distance from spot to box line = 5.5m, radius = 9.15m)
  const arcHalfAngle = Math.acos(5.5 / 9.15);

  const renderPenaltyArea = (side: -1 | 1) => {
    const goalZ = side * HALF_L;
    const boxZ = goalZ - side * 16.5;
    const sixZ = goalZ - side * 5.5;
    const spotZ = goalZ - side * 11;

    return (
      <group key={side}>
        {/* 18-yard box */}
        <mesh position={[0, LINE_Y, boxZ]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
          <planeGeometry args={[40.32, LINE_THICK]} />
        </mesh>
        <mesh position={[-20.16, LINE_Y, (goalZ + boxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
          <planeGeometry args={[LINE_THICK, 16.5]} />
        </mesh>
        <mesh position={[20.16, LINE_Y, (goalZ + boxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
          <planeGeometry args={[LINE_THICK, 16.5]} />
        </mesh>

        {/* 6-yard box */}
        <mesh position={[0, LINE_Y, sixZ]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
          <planeGeometry args={[18.32, LINE_THICK]} />
        </mesh>
        <mesh position={[-9.16, LINE_Y, (goalZ + sixZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
          <planeGeometry args={[LINE_THICK, 5.5]} />
        </mesh>
        <mesh position={[9.16, LINE_Y, (goalZ + sixZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
          <planeGeometry args={[LINE_THICK, 5.5]} />
        </mesh>

        {/* Penalty spot */}
        <mesh position={[0, LINE_Y, spotZ]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
          <circleGeometry args={[0.22, 16]} />
        </mesh>

        {/* Penalty arc ("meia-lua") */}
        <mesh
          position={[0, LINE_Y, spotZ]}
          rotation={[-Math.PI / 2, 0, side === 1 ? Math.PI / 2 - arcHalfAngle : -Math.PI / 2 - arcHalfAngle]}
          material={lineMaterial}
        >
          <ringGeometry args={[9.0, 9.16, 24, 1, 0, arcHalfAngle * 2]} />
        </mesh>
      </group>
    );
  };

  return (
    <group>
      {/* Surrounding Grass Apron */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[PITCH_WIDTH + 16, PITCH_LENGTH + 16]} />
        <meshStandardMaterial color="#166534" roughness={0.95} />
      </mesh>

      {/* Main Regulation Pitch */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[PITCH_WIDTH, PITCH_LENGTH]} />
        <meshStandardMaterial
          map={grassTexture}
          bumpMap={grassBumpTexture}
          bumpScale={0.035}
          roughness={0.92}
          metalness={0}
          envMapIntensity={0.28}
        />
      </mesh>

      {/* Touchlines */}
      <mesh position={[-HALF_W, LINE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
        <planeGeometry args={[LINE_THICK, PITCH_LENGTH + LINE_THICK]} />
      </mesh>
      <mesh position={[HALF_W, LINE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
        <planeGeometry args={[LINE_THICK, PITCH_LENGTH + LINE_THICK]} />
      </mesh>

      {/* Goal lines */}
      <mesh position={[0, LINE_Y, -HALF_L]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
        <planeGeometry args={[PITCH_WIDTH, LINE_THICK]} />
      </mesh>
      <mesh position={[0, LINE_Y, HALF_L]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
        <planeGeometry args={[PITCH_WIDTH, LINE_THICK]} />
      </mesh>

      {/* Halfway line */}
      <mesh position={[0, LINE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
        <planeGeometry args={[PITCH_WIDTH, LINE_THICK]} />
      </mesh>

      {/* Center Circle & Spot */}
      <mesh position={[0, LINE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
        <ringGeometry args={[9.0, 9.16, 48]} />
      </mesh>
      <mesh position={[0, LINE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMaterial}>
        <circleGeometry args={[0.28, 16]} />
      </mesh>

      {/* Corner Arcs */}
      {[
        { x: -HALF_W, z: -HALF_L, start: 0 },
        { x: HALF_W, z: -HALF_L, start: Math.PI / 2 },
        { x: HALF_W, z: HALF_L, start: Math.PI },
        { x: -HALF_W, z: HALF_L, start: (Math.PI * 3) / 2 },
      ].map((c, idx) => (
        <mesh key={idx} position={[c.x, LINE_Y, c.z]} rotation={[-Math.PI / 2, 0, c.start]} material={lineMaterial}>
          <ringGeometry args={[0.92, 1.06, 12, 1, 0, Math.PI / 2]} />
        </mesh>
      ))}

      {renderPenaltyArea(-1)}
      {renderPenaltyArea(1)}

      {/* Goals (net extends toward -Z by default, so flip +HALF_L goal) */}
      <GoalWrapper
        zPos={-HALF_L}
        postColor={stadiumTheme.goalPostColor}
        netColor={stadiumTheme.goalNetColor}
      />
      <GoalWrapper
        zPos={HALF_L}
        flip
        postColor={stadiumTheme.goalPostColor}
        netColor={stadiumTheme.goalNetColor}
      />

      {/* Touchline Substitution Board */}
      <Suspense fallback={null}>
        <SubstitutionBoardProp />
      </Suspense>

      {/* Corner Flags */}
      <CornerFlag x={-HALF_W} z={-HALF_L} flagColor={stadiumTheme.flagColor} poleColor={stadiumTheme.poleColor} />
      <CornerFlag x={HALF_W} z={-HALF_L} flagColor={stadiumTheme.flagColor} poleColor={stadiumTheme.poleColor} />
      <CornerFlag x={-HALF_W} z={HALF_L} flagColor={stadiumTheme.flagColor} poleColor={stadiumTheme.poleColor} />
      <CornerFlag x={HALF_W} z={HALF_L} flagColor={stadiumTheme.flagColor} poleColor={stadiumTheme.poleColor} />
    </group>
  );
};
