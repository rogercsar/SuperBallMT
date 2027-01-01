import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { getStadiumTheme } from '../data/stadiums';
import { getTeamById } from '../data/teams';
import { useGameStore } from '../store/gameStore';
import { HALF_L, HALF_W, PITCH_LENGTH, PITCH_WIDTH } from './Pitch';
import { Crowd } from './Crowd';

function makeSponsorTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.fillStyle = fg;
  ctx.font = 'bold 34px "Russo One", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function makeBrandSponsorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#e8b84b';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  const texture = new THREE.CanvasTexture(canvas);
  const logo = new Image();
  logo.onload = () => {
    ctx.drawImage(logo, 10, 5, 86, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Russo One", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SUPERBALL MT', 304, 48);
    texture.needsUpdate = true;
  };
  logo.src = '/images/logo.png';
  texture.anisotropy = 4;
  return texture;
}

function createFloodlightHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(254, 249, 195, 0.85)');
  grad.addColorStop(0.4, 'rgba(254, 240, 138, 0.32)');
  grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const FloodlightTower: React.FC<{
  x: number;
  z: number;
  towerColor: string;
  glowTex?: THREE.CanvasTexture | null;
}> = ({ x, z, towerColor, glowTex }) => (
  <group position={[x, 0, z]}>
    <mesh position={[0, 14, 0]} castShadow>
      <cylinderGeometry args={[0.4, 0.65, 28, 8]} />
      <meshStandardMaterial color={towerColor} metalness={0.6} roughness={0.4} />
    </mesh>
    <mesh position={[0, 28, 0]}>
      <boxGeometry args={[5.5, 2.8, 0.8]} />
      <meshStandardMaterial color="#10291b" />
    </mesh>
    <mesh position={[0, 28, z < 0 ? 0.45 : -0.45]}>
      <planeGeometry args={[5.0, 2.3]} />
      <meshBasicMaterial color="#fef9c3" />
    </mesh>
    {glowTex && (
      <sprite position={[0, 28, z < 0 ? 0.7 : -0.7]} scale={[15, 11, 1]}>
        <spriteMaterial
          map={glowTex}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>
    )}
  </group>
);

export const Stadium: React.FC = () => {
  const selectedStadium = useGameStore((s) => s.options.selectedStadium);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const skyId = useGameStore((s) => s.options.skyId);
  const isNight = skyId === 'full-moon-night' || skyId === 'milky-way-night';
  const theme = useMemo(() => getStadiumTheme(selectedStadium), [selectedStadium]);
  const homeTeam = useMemo(() => getTeamById(homeTeamId), [homeTeamId]);
  const awayTeam = useMemo(() => getTeamById(awayTeamId), [awayTeamId]);
  const glowTex = useMemo(() => (isNight ? createFloodlightHaloTexture() : null), [isNight]);

  useEffect(() => {
    return () => {
      glowTex?.dispose();
    };
  }, [glowTex]);

  const sponsorTextures = useMemo(
    () => theme.sponsors.map((s) => makeSponsorTexture(s.text, s.bg, s.fg)),
    [theme]
  );
  const brandSponsorTexture = useMemo(() => makeBrandSponsorTexture(), []);

  useEffect(() => {
    return () => {
      sponsorTextures.forEach((t) => t.dispose());
      brandSponsorTexture.dispose();
    };
  }, [sponsorTextures, brandSponsorTexture]);

  const boardPositions = useMemo(() => {
    const items: Array<{ x: number; z: number; rotY: number; texIdx: number; useLogo: boolean }> = [];
    for (let i = 0; i < 8; i++) {
      const z = -HALF_L + 7 + i * 12.2;
      items.push({ x: -HALF_W - 4.2, z, rotY: Math.PI / 2, texIdx: i % sponsorTextures.length, useLogo: i % 4 === 1 });
      items.push({ x: HALF_W + 4.2, z, rotY: -Math.PI / 2, texIdx: (i + 2) % sponsorTextures.length, useLogo: i % 4 === 2 });
    }
    for (let i = 0; i < 5; i++) {
      const x = -HALF_W + 7 + i * 12.5;
      items.push({ x, z: -HALF_L - 4.2, rotY: 0, texIdx: (i + 1) % sponsorTextures.length, useLogo: i === 1 });
      items.push({ x, z: HALF_L + 4.2, rotY: Math.PI, texIdx: (i + 3) % sponsorTextures.length, useLogo: i === 3 });
    }
    return items;
  }, [sponsorTextures.length]);

  return (
    <group>
      {/* Stadium Concrete Ground */}
      <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[180, 220]} />
        <meshStandardMaterial color={theme.groundColor} roughness={0.95} />
      </mesh>

      {/* Advertising Boards */}
      {boardPositions.map((b, idx) => (
        <mesh key={`${theme.id}-${idx}`} position={[b.x, 0.75, b.z]} rotation={[0, b.rotY, 0]}>
          <boxGeometry args={[10.5, 1.35, 0.25]} />
          <meshStandardMaterial map={b.useLogo ? brandSponsorTexture : sponsorTextures[b.texIdx]} roughness={0.4} />
        </mesh>
      ))}

      {/* East & West Grandstands */}
      {[-1, 1].map((side) => (
        <group key={`stand-ew-${side}`}>
          {/* Mureta frontal de separação */}
          <mesh position={[side * (HALF_W + 9.0), 0.7, 0]} receiveShadow>
            <boxGeometry args={[0.35, 1.4, PITCH_LENGTH + 14]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
          </mesh>
          {[0, 1, 2, 3].map((tier) => (
            <mesh
              key={tier}
              position={[side * (HALF_W + 10.5 + tier * 2.1), 0.7 + tier * 1.3, 0]}
              receiveShadow
            >
              <boxGeometry args={[2.2, 1.4 + tier * 2.6, PITCH_LENGTH + 14]} />
              <meshStandardMaterial
                color={tier % 2 === 0 ? theme.standEvenColor : theme.standOddColor}
                roughness={0.85}
              />
            </mesh>
          ))}
          {/* Escadarias de acesso na arquibancada */}
          {[-34, 0, 34].map((sz) => (
            <mesh
              key={`stair-${side}-${sz}`}
              position={[side * (HALF_W + 13.6), 4.8, sz]}
              rotation={[0, 0, side * 0.56]}
            >
              <boxGeometry args={[9.4, 0.2, 1.6]} />
              <meshStandardMaterial color="#e8b84b" roughness={0.8} />
            </mesh>
          ))}
          {/* Cobertura metálica + pilares apenas na arquibancada Leste (oposta à câmera TV) */}
          {side === 1 && (
            <>
              <mesh
                position={[side * (HALF_W + 14.5), 15.2, 0]}
                rotation={[0, 0, side * -0.14]}
              >
                <boxGeometry args={[10.5, 0.35, PITCH_LENGTH + 14]} />
                <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.45} />
              </mesh>
              {[-42, -14, 14, 42].map((pz) => (
                <mesh
                  key={`pillar-${side}-${pz}`}
                  position={[side * (HALF_W + 18.8), 7.6, pz]}
                >
                  <cylinderGeometry args={[0.25, 0.3, 15.2, 8]} />
                  <meshStandardMaterial color={theme.towerColor} metalness={0.5} roughness={0.45} />
                </mesh>
              ))}
            </>
          )}
        </group>
      ))}

      {/* North & South Grandstands */}
      {[-1, 1].map((end) => (
        <group key={`stand-ns-${end}`}>
          <mesh position={[0, 0.7, end * (HALF_L + 9.0)]} receiveShadow>
            <boxGeometry args={[PITCH_WIDTH + 14, 1.4, 0.35]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
          </mesh>
          {[0, 1, 2, 3].map((tier) => (
            <mesh
              key={tier}
              position={[0, 0.7 + tier * 1.3, end * (HALF_L + 10.5 + tier * 2.1)]}
              receiveShadow
            >
              <boxGeometry args={[PITCH_WIDTH + 14, 1.4 + tier * 2.6, 2.2]} />
              <meshStandardMaterial
                color={tier % 2 === 0 ? theme.standEvenColor : theme.standOddColor}
                roughness={0.85}
              />
            </mesh>
          ))}
          {/* Faixas da torcida com as cores dos times atrás de cada gol */}
          {[-14, 0, 14].map((bx, bIdx) => {
            const t = end === -1 ? homeTeam : awayTeam;
            const col = bIdx % 2 === 0 ? t.crest.primary : t.crest.secondary;
            return (
              <mesh key={`banner-${end}-${bIdx}`} position={[bx, 6.2, end * (HALF_L + 15.6)]}>
                <boxGeometry args={[9.5, 1.2, 0.2]} />
                <meshStandardMaterial color={col} roughness={0.6} />
              </mesh>
            );
          })}
        </group>
      ))}

      {/* Floodlight Towers */}
      <FloodlightTower x={-HALF_W - 14} z={-HALF_L - 14} towerColor={theme.towerColor} glowTex={glowTex} />
      <FloodlightTower x={HALF_W + 14} z={-HALF_L - 14} towerColor={theme.towerColor} glowTex={glowTex} />
      <FloodlightTower x={-HALF_W - 14} z={HALF_L + 14} towerColor={theme.towerColor} glowTex={glowTex} />
      <FloodlightTower x={HALF_W + 14} z={HALF_L + 14} towerColor={theme.towerColor} glowTex={glowTex} />

      {/* Animated Instanced 3D People Crowd */}
      <Crowd />
    </group>
  );
};
