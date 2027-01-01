import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { getSkyById } from '../data/skys';
import { getTeamById } from '../data/teams';
import { useGameStore } from '../store/gameStore';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Pitch } from './Pitch';
import { PlayerModel } from './PlayerModel';
import { Stadium } from './Stadium';
import { MatchEngine } from './MatchEngine';

const _menuTarget = new THREE.Vector3();

export const kitShowcaseDragRef = {
  homeRotOffset: 0,
  awayRotOffset: 0,
  isDragging: false,
};

const MenuCameraRig: React.FC<{ mode: 'orbit' | 'loading' | 'kit_select' }> = ({ mode }) => {
  const { camera } = useThree();
  const angleRef = useRef(0);
  const prevModeRef = useRef(mode);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (mode === 'kit_select') {
      _menuTarget.set(6.5, 1.85, 14);
      if (prevModeRef.current !== 'kit_select') {
        camera.position.copy(_menuTarget);
        kitShowcaseDragRef.homeRotOffset = 0;
        kitShowcaseDragRef.awayRotOffset = 0;
      } else {
        camera.position.lerp(_menuTarget, 0.25);
      }
      camera.lookAt(0, 1.02, 14);
    } else if (mode === 'loading') {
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
    prevModeRef.current = mode;
  });

  return null;
};

const KitSelectShowcase3D: React.FC = () => {
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const homeKitIndex = useGameStore((s) => s.homeKitIndex);
  const awayKitIndex = useGameStore((s) => s.awayKitIndex);
  const size = useThree((s) => s.size);

  const aspect = size.width / Math.max(1, size.height);
  const halfVisibleW = Math.tan(THREE.MathUtils.degToRad(23)) * 6.5 * aspect;
  const sideOffset = THREE.MathUtils.clamp(halfVisibleW * 0.5, 0.92, 2.45);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);
  const homeKit = homeTeam.kits[homeKitIndex] ?? homeTeam.kits[0];
  const awayKit = awayTeam.kits[awayKitIndex] ?? awayTeam.kits[0];

  const homeStar = homeTeam.players.find((p) => p.number === 10) ?? homeTeam.players[homeTeam.players.length - 1];
  const awayStar = awayTeam.players.find((p) => p.number === 10) ?? awayTeam.players[awayTeam.players.length - 1];

  const homeRef = useRef<THREE.Group>(null);
  const awayRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const idleWobble = kitShowcaseDragRef.isDragging ? 0 : Math.sin(t * 0.7) * 0.22;
    if (homeRef.current) {
      homeRef.current.rotation.y = Math.PI / 2 + kitShowcaseDragRef.homeRotOffset + idleWobble;
    }
    if (awayRef.current) {
      awayRef.current.rotation.y =
        Math.PI / 2 + kitShowcaseDragRef.awayRotOffset + (kitShowcaseDragRef.isDragging ? 0 : Math.sin(t * 0.7 + 0.6) * 0.22);
    }
  });

  return (
    <group>
      <group ref={homeRef} position={[0, 0, 14 + sideOffset]}>
        <PlayerModel
          role="player"
          kit={{
            shirt: homeKit.shirt,
            shirtSecondary: homeKit.shirtSecondary,
            shorts: homeKit.shorts,
            socks: homeKit.socks,
            skinTone: homeStar?.skinTone,
            hairColor: homeStar?.hairColor,
            crest: homeTeam.crest,
            teamShortName: homeTeam.shortName,
            number: homeStar?.number ?? 10,
          }}
          pattern={homeKit.pattern}
          isControlled={false}
          ringColor="#e8b84b"
        />
      </group>
      <group ref={awayRef} position={[0, 0, 14 - sideOffset]}>
        <PlayerModel
          role="player"
          kit={{
            shirt: awayKit.shirt,
            shirtSecondary: awayKit.shirtSecondary,
            shorts: awayKit.shorts,
            socks: awayKit.socks,
            skinTone: awayStar?.skinTone,
            hairColor: awayStar?.hairColor,
            crest: awayTeam.crest,
            teamShortName: awayTeam.shortName,
            number: awayStar?.number ?? 10,
          }}
          pattern={awayKit.pattern}
          isControlled={false}
          ringColor="#258a55"
        />
      </group>
    </group>
  );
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

  useEffect(() => {
    let t1: number | undefined;
    let t2: number | undefined;
    let t3: number | undefined;
    const syncViewport = () => {
      document.documentElement.style.height = `${window.innerHeight}px`;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      t1 = window.setTimeout(() => {
        document.documentElement.style.height = `${window.innerHeight}px`;
        window.dispatchEvent(new Event('resize'));
      }, 60);
      t2 = window.setTimeout(() => {
        document.documentElement.style.height = `${window.innerHeight}px`;
        window.dispatchEvent(new Event('resize'));
      }, 240);
      t3 = window.setTimeout(() => {
        document.documentElement.style.height = `${window.innerHeight}px`;
        window.dispatchEvent(new Event('resize'));
      }, 520);
    };
    syncViewport();
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, []);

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
          <directionalLight
            position={[-28, 18, -32]}
            intensity={skyId === 'full-moon-night' || skyId === 'milky-way-night' ? 0.65 : 0.24}
            color="#bae6fd"
          />

          <Pitch />
          <Stadium />

          {isMatchActive ? (
            <MatchEngine />
          ) : (
            <>
              <MenuCameraRig
                mode={screen === 'KIT_SELECT' ? 'kit_select' : isLoading ? 'loading' : 'orbit'}
              />
              {screen === 'KIT_SELECT' && (
                <Suspense fallback={null}>
                  <KitSelectShowcase3D />
                </Suspense>
              )}
            </>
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
