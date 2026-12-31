import { useEffect, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { CrestData } from '../data/teams';

export type CharacterAssetRole = 'player' | 'goalkeeper' | 'referee';

export const MODEL_PATHS: Record<CharacterAssetRole, string> = {
  player: './models/personagens/studio-mannequin.glb',
  goalkeeper: './models/personagens/studio-mannequin.glb',
  referee: './models/personagens/studio-mannequin.glb',
};

export type UniformAssetKey = 'sports-jersey' | 't-shirt' | 'athletic-shorts' | 'football-cleat';

export const UNIFORM_PATHS: Record<UniformAssetKey, string> = {
  'sports-jersey': './models/uniformes/sports-jersey.glb',
  't-shirt': './models/uniformes/t-shirt.glb',
  'athletic-shorts': './models/uniformes/athletic-shorts.glb',
  'football-cleat': './models/uniformes/football-cleat.glb',
};

export const FOOTBALL_PATHS = {
  ball: './models/football/soccer-ball.glb',
  goal: './models/football/soccer-goal.glb',
  substitutionBoard: './models/football/substitution-board.glb',
};

const availabilityCache: Partial<Record<CharacterAssetRole, boolean>> = {};
const pendingChecks: Partial<Record<CharacterAssetRole, Promise<boolean>>> = {};

/**
 * Checks if a local .glb file exists in public/models/personagens/
 * without throwing unhandled errors if the user hasn't copied their assets yet.
 */
export async function checkModelAvailable(role: CharacterAssetRole): Promise<boolean> {
  if (typeof availabilityCache[role] === 'boolean') {
    return availabilityCache[role]!;
  }
  if (pendingChecks[role]) {
    return pendingChecks[role]!;
  }

  const url = MODEL_PATHS[role];
  const checkPromise = (async () => {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      // Vite returns index.html (text/html) for missing files in SPA mode
      const isBinaryOrGltf =
        res.ok &&
        !contentType.includes('text/html') &&
        !contentType.includes('text/plain');
      availabilityCache[role] = isBinaryOrGltf;
      if (isBinaryOrGltf) {
        useGLTF.preload(url);
      }
      return isBinaryOrGltf;
    } catch {
      availabilityCache[role] = false;
      return false;
    }
  })();

  pendingChecks[role] = checkPromise;
  return checkPromise;
}

/**
 * Preloads / checks all character assets during the Splash screen.
 */
export async function preloadCharacterAssets(
  onProgress?: (progress: number, label: string) => void
): Promise<void> {
  const roles: CharacterAssetRole[] = ['player', 'goalkeeper', 'referee'];
  const checkedUrls = new Set<string>();
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const url = MODEL_PATHS[role];
    const fileLabel = url.split('/').pop() || `${role}.glb`;
    if (checkedUrls.has(url)) {
      availabilityCache[role] = availabilityCache['player'];
      onProgress?.(((i + 1) / roles.length) * 100, `Asset ${role} pronto`);
      continue;
    }
    checkedUrls.add(url);
    onProgress?.(((i + 0.5) / roles.length) * 100, `Verificando modelo: ${fileLabel}`);
    await checkModelAvailable(role);
    onProgress?.(((i + 1) / roles.length) * 100, `Asset ${role} pronto`);
  }
  Object.values(UNIFORM_PATHS).forEach((url) => {
    useGLTF.preload(url);
  });
  Object.values(FOOTBALL_PATHS).forEach((url) => {
    useGLTF.preload(url);
  });
}

export function useModelAvailability(role: CharacterAssetRole): boolean {
  const [available, setAvailable] = useState<boolean>(Boolean(availabilityCache[role]));

  useEffect(() => {
    let mounted = true;
    checkModelAvailable(role).then((ok) => {
      if (mounted) setAvailable(ok);
    });
    return () => {
      mounted = false;
    };
  }, [role]);

  return available;
}

export interface KitColors {
  shirt: string;
  shirtSecondary: string;
  shorts: string;
  socks: string;
  skinTone?: string;
  hairColor?: string;
  crest?: CrestData;
  teamShortName?: string;
}

const crestTextureCache = new Map<string, THREE.CanvasTexture>();

function getCrestTexture(crest: CrestData, shortName?: string): THREE.CanvasTexture {
  const key = `${crest.shape}-${crest.primary}-${crest.secondary}-${crest.accent}-${crest.pattern}-${shortName || ''}`;
  const cached = crestTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.beginPath();
  if (crest.shape === 'circle') {
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
  } else if (crest.shape === 'diamond') {
    ctx.moveTo(64, 8);
    ctx.lineTo(118, 64);
    ctx.lineTo(64, 120);
    ctx.lineTo(10, 64);
    ctx.closePath();
  } else if (crest.shape === 'banner') {
    ctx.moveTo(16, 12);
    ctx.lineTo(112, 12);
    ctx.lineTo(112, 92);
    ctx.lineTo(64, 118);
    ctx.lineTo(16, 92);
    ctx.closePath();
  } else {
    // shield
    ctx.moveTo(16, 12);
    ctx.lineTo(112, 12);
    ctx.lineTo(112, 68);
    ctx.quadraticCurveTo(112, 104, 64, 120);
    ctx.quadraticCurveTo(16, 104, 16, 68);
    ctx.closePath();
  }
  ctx.clip();

  ctx.fillStyle = crest.primary;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = crest.secondary;
  if (crest.pattern === 'stripes') {
    for (let x = 16; x < 128; x += 28) {
      ctx.fillRect(x, 0, 14, 128);
    }
  } else if (crest.pattern === 'halves') {
    ctx.fillRect(64, 0, 64, 128);
  } else if (crest.pattern === 'sash') {
    ctx.beginPath();
    ctx.moveTo(0, 100);
    ctx.lineTo(100, 0);
    ctx.lineTo(128, 28);
    ctx.lineTo(28, 128);
    ctx.closePath();
    ctx.fill();
  } else if (crest.pattern === 'cross') {
    ctx.fillRect(52, 0, 24, 128);
    ctx.fillRect(0, 48, 128, 24);
  }
  ctx.restore();

  // Borda externa do brasão
  ctx.strokeStyle = crest.accent;
  ctx.lineWidth = 6;
  ctx.stroke();

  if (shortName) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(22, 48, 84, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Russo One", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortName.slice(0, 3).toUpperCase(), 64, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  crestTextureCache.set(key, tex);
  return tex;
}

/**
 * Recolors a cloned uniform GLB (sports-jersey.glb, t-shirt.glb, athletic-shorts.glb)
 * to match the team's kit colors.
 */
export function recolorUniformScene(
  scene: THREE.Object3D,
  kit: KitColors,
  createdMats?: THREE.Material[]
): void {
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const recolorMat = (m: THREE.Material): THREE.Material => {
        const cloned = m.clone();
        createdMats?.push(cloned);
        const name = (cloned.name || '').toLowerCase();
        if ('color' in cloned) {
          const std = cloned as THREE.MeshStandardMaterial;
          if (name.includes('mesh_red') || name.includes('tee_blue')) {
            std.color.set(kit.shirt);
          } else if (name.includes('trim_white') || name.includes('rib_blue') || name.includes('stripe_white')) {
            std.color.set(kit.shirtSecondary);
          } else if (name.includes('trim_navy') || name.includes('nylon')) {
            std.color.set(kit.shorts);
          } else if (name.includes('cord')) {
            std.color.set('#ffffff');
          }
        }
        return cloned;
      };

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(recolorMat);
      } else if (mesh.material) {
        mesh.material = recolorMat(mesh.material);
      }
    }
  });
}

const trimmedGeometryCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/**
 * Removes static T-pose sleeve triangles beyond maxAbsX from a cloned jersey mesh
 * and caches the trimmed geometry per source BufferGeometry to reduce GPU memory.
 */
function trimStaticJerseySleeves(scene: THREE.Object3D, maxAbsX = 0.21): void {
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      let geom = trimmedGeometryCache.get(mesh.geometry);
      if (!geom) {
        geom = mesh.geometry.clone();
        const pos = geom.getAttribute('position');
        const index = geom.getIndex();
        if (pos && index) {
          const arr = index.array;
          const kept: number[] = [];
          for (let i = 0; i < arr.length; i += 3) {
            const a = arr[i];
            const b = arr[i + 1];
            const c = arr[i + 2];
            if (
              Math.abs(pos.getX(a)) <= maxAbsX &&
              Math.abs(pos.getX(b)) <= maxAbsX &&
              Math.abs(pos.getX(c)) <= maxAbsX
            ) {
              kept.push(a, b, c);
            }
          }
          geom.setIndex(kept);
        }
        trimmedGeometryCache.set(mesh.geometry, geom);
      }
      mesh.geometry = geom;
    }
  });
}

/**
 * Keeps the studio-mannequin avatar in its original default colors and attaches
 * the downloaded 3D jersey & shorts GLBs (plus animated sleeves, socks & boots) to its skeleton bones.
 * Returns a cleanup callback that disposes per-instance materials and geometries.
 */
export function attachUniformGLBToMannequin(
  mannequinScene: THREE.Object3D,
  jerseyScene: THREE.Object3D | null,
  shortsScene: THREE.Object3D | null,
  cleatScene: THREE.Object3D | null,
  kit: KitColors
): () => void {
  const disposableMats: THREE.Material[] = [];
  const disposableGeoms: THREE.BufferGeometry[] = [];

  mannequinScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  const shirtMat = new THREE.MeshStandardMaterial({
    color: kit.shirt,
    roughness: 0.55,
    metalness: 0.05,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: kit.shirtSecondary,
    roughness: 0.5,
    metalness: 0.05,
  });
  const socksMat = new THREE.MeshStandardMaterial({
    color: kit.socks,
    roughness: 0.65,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.35,
    metalness: 0.15,
  });
  disposableMats.push(shirtMat, secondaryMat, socksMat, bootMat);

  // 1. Camisa GLB no osso Spine (sem mangas estáticas em T-pose, gola proporcional)
  const spine = mannequinScene.getObjectByName('Spine');
  if (spine && jerseyScene) {
    const jerseyClone = jerseyScene.clone(true);
    trimStaticJerseySleeves(jerseyClone, 0.21);
    recolorUniformScene(jerseyClone, kit, disposableMats);
    jerseyClone.position.set(0, -0.05, 0);
    jerseyClone.scale.set(0.76, 0.70, 1.12);
    spine.add(jerseyClone);
  }

  // 1a. Brasão do time no peito esquerdo
  if (spine && kit.crest) {
    const crestTex = getCrestTexture(kit.crest, kit.teamShortName);
    const crestGeom = new THREE.PlaneGeometry(0.085, 0.085);
    const crestMat = new THREE.MeshStandardMaterial({
      map: crestTex,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.4,
    });
    disposableGeoms.push(crestGeom);
    disposableMats.push(crestMat);
    const crestMesh = new THREE.Mesh(crestGeom, crestMat);
    crestMesh.position.set(0.08, 0.25, 0.135);
    spine.add(crestMesh);
  }

  // 1b. Mangas curtas alinhadas ao eixo X dos ossos LeftArm (+X) e RightArm (-X)
  const sleeveGeom = new THREE.CylinderGeometry(0.068, 0.075, 0.16, 12);
  const cuffGeom = new THREE.CylinderGeometry(0.07, 0.07, 0.022, 12);
  disposableGeoms.push(sleeveGeom, cuffGeom);
  for (const [armName, dir] of [
    ['LeftArm', 1],
    ['RightArm', -1],
  ] as const) {
    const arm = mannequinScene.getObjectByName(armName);
    if (arm) {
      const sleeve = new THREE.Mesh(sleeveGeom, shirtMat);
      sleeve.rotation.z = Math.PI / 2;
      sleeve.position.set(dir * 0.075, 0, 0);
      sleeve.castShadow = true;
      arm.add(sleeve);

      const cuff = new THREE.Mesh(cuffGeom, secondaryMat);
      cuff.rotation.z = Math.PI / 2;
      cuff.position.set(dir * 0.15, 0, 0);
      arm.add(cuff);
    }
  }

  // 2. Short GLB no osso Hips
  const hips = mannequinScene.getObjectByName('Hips');
  if (hips && shortsScene) {
    const shortsClone = shortsScene.clone(true);
    recolorUniformScene(shortsClone, kit, disposableMats);
    shortsClone.position.set(0, -0.34, 0.01);
    shortsClone.scale.set(1.04, 1.0, 1.12);
    hips.add(shortsClone);
  }

  // 3. Meiões (LeftLeg / RightLeg)
  const sockGeom = new THREE.CylinderGeometry(0.072, 0.062, 0.27, 14);
  const sockBandGeom = new THREE.CylinderGeometry(0.074, 0.073, 0.035, 14);
  disposableGeoms.push(sockGeom, sockBandGeom);
  for (const shinName of ['LeftLeg', 'RightLeg']) {
    const shin = mannequinScene.getObjectByName(shinName);
    if (shin) {
      const sock = new THREE.Mesh(sockGeom, socksMat);
      sock.position.set(0, -0.22, 0);
      sock.castShadow = true;
      shin.add(sock);

      const sockBand = new THREE.Mesh(sockBandGeom, secondaryMat);
      sockBand.position.set(0, -0.095, 0);
      shin.add(sockBand);
    }
  }

  // 4. Chuteiras (football-cleat.glb no LeftFoot / RightFoot)
  const bootGeom = cleatScene ? null : new THREE.BoxGeometry(0.105, 0.08, 0.23);
  if (bootGeom) disposableGeoms.push(bootGeom);
  for (const footName of ['LeftFoot', 'RightFoot']) {
    const foot = mannequinScene.getObjectByName(footName);
    if (foot) {
      if (cleatScene) {
        const cleat = cleatScene.clone(true);
        cleat.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            (obj as THREE.Mesh).castShadow = true;
          }
        });
        cleat.position.set(0, -0.095, 0.045);
        cleat.scale.setScalar(0.92);
        foot.add(cleat);
      } else if (bootGeom) {
        const boot = new THREE.Mesh(bootGeom, bootMat);
        boot.position.set(0, -0.035, 0.055);
        boot.castShadow = true;
        foot.add(boot);
      }
    }
  }

  return () => {
    disposableMats.forEach((m) => m.dispose());
    disposableGeoms.forEach((g) => g.dispose());
  };
}

/**
 * Keeps the studio-mannequin avatar in its original default colors and attaches
 * fitted 3D uniform meshes (jersey, shorts, socks, boots) directly to its bones.
 */
export function applyKitToGLTFScene(
  scene: THREE.Object3D,
  kit: KitColors,
  pattern: 'solid' | 'stripes' | 'hoops' | 'sash' = 'solid'
): void {
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  const shirtMat = new THREE.MeshStandardMaterial({
    color: kit.shirt,
    roughness: 0.55,
    metalness: 0.05,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: kit.shirtSecondary,
    roughness: 0.5,
    metalness: 0.05,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: kit.shorts,
    roughness: 0.6,
  });
  const socksMat = new THREE.MeshStandardMaterial({
    color: kit.socks,
    roughness: 0.65,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.35,
    metalness: 0.15,
  });

  // 1. Camisa simples no tronco (Spine1) - sem ombreiras nos braços
  const spine1 = scene.getObjectByName('Spine1');
  if (spine1) {
    const jerseyGroup = new THREE.Group();
    jerseyGroup.name = 'Kit_Jersey';

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.165, 0.36, 18), shirtMat);
    torso.position.set(0, 0.05, 0);
    torso.scale.set(1.16, 1, 0.86);
    torso.castShadow = true;
    jerseyGroup.add(torso);

    // Detalhe simples do padrão da camisa
    if (pattern === 'stripes') {
      for (const sx of [-0.085, 0.085]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.29), secondaryMat);
        stripe.position.set(sx, 0.05, 0);
        jerseyGroup.add(stripe);
      }
    } else if (pattern === 'hoops') {
      const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.194, 0.18, 0.09, 18), secondaryMat);
      hoop.position.set(0, 0.08, 0);
      hoop.scale.set(1.165, 1, 0.865);
      jerseyGroup.add(hoop);
    } else if (pattern === 'sash') {
      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.295), secondaryMat);
      sash.position.set(0, 0.05, 0);
      sash.rotation.z = -0.58;
      jerseyGroup.add(sash);
    }

    spine1.add(jerseyGroup);
  }

  // 2. Short (cintura no Hips + pernas do calção no LeftUpLeg / RightUpLeg)
  const hips = scene.getObjectByName('Hips');
  if (hips) {
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.178, 0.15, 18), shortsMat);
    waist.position.set(0, -0.02, 0);
    waist.scale.set(1.16, 1, 0.9);
    waist.castShadow = true;
    hips.add(waist);
  }

  for (const legName of ['LeftUpLeg', 'RightUpLeg']) {
    const upLeg = scene.getObjectByName(legName);
    if (upLeg) {
      const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.092, 0.22, 14), shortsMat);
      shortLeg.position.set(0, -0.11, 0);
      shortLeg.castShadow = true;
      upLeg.add(shortLeg);
    }
  }

  // 3. Meião (LeftLeg / RightLeg)
  for (const shinName of ['LeftLeg', 'RightLeg']) {
    const shin = scene.getObjectByName(shinName);
    if (shin) {
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.27, 14), socksMat);
      sock.position.set(0, -0.22, 0);
      sock.castShadow = true;
      shin.add(sock);

      const sockBand = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.073, 0.035, 14), secondaryMat);
      sockBand.position.set(0, -0.095, 0);
      shin.add(sockBand);
    }
  }

  // 4. Chuteiras (LeftFoot / RightFoot)
  for (const footName of ['LeftFoot', 'RightFoot']) {
    const foot = scene.getObjectByName(footName);
    if (foot) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.08, 0.23), bootMat);
      boot.position.set(0, -0.035, 0.055);
      boot.castShadow = true;
      foot.add(boot);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.02, 0.235), secondaryMat);
      sole.position.set(0, -0.072, 0.055);
      foot.add(sole);
    }
  }
}
