import React, { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { KitData } from '../data/teams';
import { PlayerModel } from '../game/PlayerModel';

const SpinningPlayer: React.FC<{ kit: KitData }> = ({ kit }) => {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.85;
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.95, 0]}>
      <PlayerModel
        role="player"
        kit={{
          shirt: kit.shirt,
          shirtSecondary: kit.shirtSecondary,
          shorts: kit.shorts,
          socks: kit.socks,
          skinTone: '#d99b72',
          hairColor: '#1c1917',
        }}
        pattern={kit.pattern}
        isMoving={false}
        scale={1.1}
      />
      {/* Subtle circular ring under feet */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.55, 0.62, 32]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

export const KitPreview3D: React.FC<{ kit: KitData }> = ({ kit }) => {
  return (
    <div style={{ width: '100%', height: '100%', minHeight: 200 }}>
      <Canvas camera={{ position: [0, 0.7, 3.0], fov: 42 }}>
        <ambientLight intensity={0.85} />
        <directionalLight position={[3, 5, 4]} intensity={1.5} />
        <directionalLight position={[-3, 2, -2]} intensity={0.6} color="#60a5fa" />
        <SpinningPlayer kit={kit} />
      </Canvas>
    </div>
  );
};
