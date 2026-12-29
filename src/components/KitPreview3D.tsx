import React, { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { KitData } from '../data/teams';
import { PlayerModel } from '../game/PlayerModel';

const SpinningPlayer: React.FC<{ kit: KitData }> = ({ kit }) => {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.9;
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
      {/* Pedestal */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <cylinderGeometry args={[0.75, 0.85, 0.1, 24]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
};

export const KitPreview3D: React.FC<{ kit: KitData }> = ({ kit }) => {
  return (
    <div
      style={{
        width: '100%',
        height: 260,
        borderRadius: 10,
        overflow: 'hidden',
        background: 'radial-gradient(circle at center, rgba(30,41,59,0.9), rgba(2,6,23,0.95))',
        border: '1px solid rgba(250,204,21,0.3)',
      }}
    >
      <Canvas camera={{ position: [0, 0.7, 3.1], fov: 42 }}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[3, 5, 4]} intensity={1.6} />
        <directionalLight position={[-3, 2, -2]} intensity={0.6} color="#60a5fa" />
        <SpinningPlayer kit={kit} />
      </Canvas>
    </div>
  );
};
