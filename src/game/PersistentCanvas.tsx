import React, { Suspense, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { getSkyById } from '../data/skys';
import { useGameStore } from '../store/gameStore';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Pitch } from './Pitch';
import { Stadium } from './Stadium';
import { MatchEngine } from './MatchEngine';

const _menuTarget = new THREE.Vector3();

const MenuCameraRig: React.FC<{ mode: 'orbit' | 'loading' }> = ({ mode }) => {
  const { camera } = useThree();
  const angleRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (mode === 'loading') {
      angleRef.current += dt * 0.12;
      _menuTarget.set(Math.sin(angleRef.current) * 18, 4.2, Math.cos(angleRef.current) * 24);
      camera.position.lerp(_menuTarget, 0.05);
      camera.lookAt(0, 1.8, 0);
    } else {
      angleRef.current += dt * 0.18;
      _menuTarget.set(Math.cos(angleRef.current) * 52, 24, Math.sin(angleRef.current) * 62);
      camera.position.lerp(_menuTarget, 0.05);
      camera.lookAt(0, 0, 0);
    }
  });

  return null;
};

export const PersistentCanvas: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const returnScreen = useGameStore((s) => s.returnScreen);
  const graphicsQuality = useGameStore((s) => s.options.graphicsQuality);
  const isMobile = useGameStore((s) => s.deviceProfile.isMobile);
  const skyId = useGameStore((s) => s.options.skyId);
  const sky = getSkyById(skyId);
  const [contextLost, setContextLost] = useState(false);

  const isMatchActive =
    screen === 'MATCH' ||
    screen === 'TRAINING' ||
    screen === 'PAUSE' ||
    (screen === 'TEAM_MANAGEMENT' && returnScreen === 'PAUSE');

  const isLoading = screen === 'LOADING';

  return (
    <ErrorBoundary
      fallbackTitle="Renderizador 3D indisponível"
      fallbackMessage="Ocorreu um problema ao inicializar o WebGL. Tente novamente ou reduza a qualidade gráfica."
      onReset={() => setContextLost(false)}
    >
      <div style={{ position: 'fixed', inset: 0, zIndex: 0 }}>
        {contextLost && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 80,
              background: 'rgba(7, 24, 15, 0.92)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
            }}
          >
            <div className="font-display" style={{ fontSize: 22, color: '#e8b84b' }}>
              Contexto 3D perdido
            </div>
            <div style={{ fontSize: 12, color: '#aeb9ad' }}>
              Aguardando recuperação gráfica...
            </div>
            <button
              type="button"
              className="ui-pill ui-pill-primary"
              onClick={() => window.location.reload()}
            >
              Recarregar
            </button>
          </div>
        )}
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
          gl={{
            antialias: !isMobile && graphicsQuality !== 'low',
            powerPreference: isMobile ? 'default' : 'high-performance',
            failIfMajorPerformanceCaveat: false,
            stencil: false,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: graphicsQuality === 'low' ? 1.12 : 1.05,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
          camera={{ position: [-42, 24, 30], fov: 46, near: 0.5, far: 300 }}
          onCreated={({ gl }) => {
            gl.shadowMap.type = THREE.PCFSoftShadowMap;
            const canvas = gl.domElement;
            const handleLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            const handleRestored = () => {
              setContextLost(false);
            };
            canvas.addEventListener('webglcontextlost', handleLost, false);
            canvas.addEventListener('webglcontextrestored', handleRestored, false);
          }}
        >
          <color attach="background" args={[sky.fogColor]} />
          <fog attach="fog" args={[sky.fogColor, 110, 260]} />

          {graphicsQuality !== 'low' && (
            <Suspense fallback={null}>
              <Environment files={sky.file} background />
            </Suspense>
          )}

          <ambientLight intensity={sky.ambientIntensity + (graphicsQuality === 'low' ? 0.35 : 0)} color="#dbeafe" />
          <directionalLight
            position={[35, 55, 25]}
            intensity={sky.sunIntensity}
            color={sky.sunColor}
            castShadow={graphicsQuality !== 'low'}
            shadow-mapSize-width={isMobile ? 512 : graphicsQuality === 'high' ? 2048 : 1024}
            shadow-mapSize-height={isMobile ? 512 : graphicsQuality === 'high' ? 2048 : 1024}
            shadow-camera-left={-44}
            shadow-camera-right={44}
            shadow-camera-top={56}
            shadow-camera-bottom={-56}
            shadow-camera-near={10}
            shadow-camera-far={160}
            shadow-bias={-0.0004}
            shadow-normalBias={0.035}
            shadow-radius={graphicsQuality === 'high' ? 1.5 : 3}
          />
          <hemisphereLight args={['#60a5fa', '#14532d', 0.45]} />

          <Pitch />
          <Stadium />

          {isMatchActive ? (
            <MatchEngine />
          ) : (
            <MenuCameraRig mode={isLoading ? 'loading' : 'orbit'} />
          )}

          {!isMobile && graphicsQuality === 'high' && isMatchActive && (
            <EffectComposer multisampling={0}>
              <Bloom intensity={0.32} luminanceThreshold={0.86} luminanceSmoothing={0.4} />
            </EffectComposer>
          )}
        </Canvas>
      </div>
    </ErrorBoundary>
  );
};
