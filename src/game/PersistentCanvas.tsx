import React, { Suspense, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { getSkyById } from '../data/skys';
import { useGameStore } from '../store/gameStore';
import { Pitch } from './Pitch';
import { Stadium } from './Stadium';
import { MatchEngine } from './MatchEngine';

const MenuCameraRig: React.FC<{ mode: 'orbit' | 'loading' }> = ({ mode }) => {
  const { camera } = useThree();
  const angleRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (mode === 'loading') {
      angleRef.current += dt * 0.12;
      camera.position.lerp(
        new THREE.Vector3(Math.sin(angleRef.current) * 18, 4.2, Math.cos(angleRef.current) * 24),
        0.05
      );
      camera.lookAt(0, 1.8, 0);
    } else {
      angleRef.current += dt * 0.18;
      camera.position.lerp(
        new THREE.Vector3(Math.cos(angleRef.current) * 52, 24, Math.sin(angleRef.current) * 62),
        0.05
      );
      camera.lookAt(0, 0, 0);
    }
  });

  return null;
};

export const PersistentCanvas: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const graphicsQuality = useGameStore((s) => s.options.graphicsQuality);
  const isMobile = useGameStore((s) => s.deviceProfile.isMobile);
  const skyId = useGameStore((s) => s.options.skyId);
  const sky = getSkyById(skyId);

  const isMatchActive =
    screen === 'MATCH' ||
    screen === 'TRAINING' ||
    screen === 'PAUSE' ||
    (screen === 'TEAM_MANAGEMENT' && useGameStore.getState().returnScreen === 'PAUSE');

  const isLoading = screen === 'LOADING';

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 0 }}>
      <Canvas
        shadows={graphicsQuality !== 'low'}
        dpr={
          isMobile
            ? graphicsQuality === 'high'
              ? [1, 1.25]
              : 1
            : graphicsQuality === 'high'
              ? [1, 1.5]
              : graphicsQuality === 'medium'
                ? [1, 1.25]
                : 1
        }
        camera={{ position: [-42, 24, 30], fov: 46, near: 0.5, far: 300 }}
      >
        <color attach="background" args={[sky.fogColor]} />
        <fog attach="fog" args={[sky.fogColor, 110, 260]} />

        {/* HDR Skybox Environment */}
        <Suspense fallback={null}>
          <Environment files={sky.file} background />
        </Suspense>

        {/* Stadium Lighting */}
        <ambientLight intensity={sky.ambientIntensity} color="#dbeafe" />
        <directionalLight
          position={[35, 55, 25]}
          intensity={sky.sunIntensity}
          color={sky.sunColor}
          castShadow={graphicsQuality !== 'low'}
          shadow-mapSize-width={graphicsQuality === 'high' ? 2048 : isMobile ? 512 : 1024}
          shadow-mapSize-height={graphicsQuality === 'high' ? 2048 : isMobile ? 512 : 1024}
          shadow-camera-left={-55}
          shadow-camera-right={55}
          shadow-camera-top={65}
          shadow-camera-bottom={-65}
        />
        <hemisphereLight args={['#60a5fa', '#14532d', 0.45]} />

        <Pitch />
        <Stadium />

        {isMatchActive ? (
          <MatchEngine />
        ) : (
          <MenuCameraRig mode={isLoading ? 'loading' : 'orbit'} />
        )}

        {graphicsQuality === 'high' && (
          <EffectComposer>
            <Bloom intensity={0.35} luminanceThreshold={0.85} luminanceSmoothing={0.4} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
};
