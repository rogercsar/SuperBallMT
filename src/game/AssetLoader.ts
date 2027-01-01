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

export const PERSON_HEAD_PATHS = [
  './models/pessoas/man-in-flannel-shirt.glb',
  './models/pessoas/man-in-hoodie.glb',
  './models/pessoas/man-in-polo-shirt.glb',
  './models/pessoas/man-with-backpack.glb',
] as const;

PERSON_HEAD_PATHS.forEach((p) => useGLTF.preload(p));
Object.values(UNIFORM_PATHS).forEach((p) => useGLTF.preload(p));

export interface ExtractedHeadAsset {
  headGroup: THREE.Group;
  skinColor: THREE.Color;
}

const headAssetCache = new Map<string, ExtractedHeadAsset>();

/**
 * Extracts only the head/face/hair geometry above the Head bone from a person GLB
 * and captures its Skin_* material color so the mannequin body matches seamlessly.
 */
export function extractHeadAndSkinFromPersonGLB(
  personScene: THREE.Object3D,
  cacheKey: string
): ExtractedHeadAsset {
  const cached = headAssetCache.get(cacheKey);
  if (cached) return cached;

  personScene.updateMatrixWorld(true);
  const headBone = personScene.getObjectByName('Head');
  const headWorldPos = new THREE.Vector3(0, 1.56, 0);
  if (headBone) {
    headBone.getWorldPosition(headWorldPos);
  }

  const skinColor = new THREE.Color('#d99b72');
  const headGroup = new THREE.Group();
  const minY = headWorldPos.y - 0.075;
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  const nC = new THREE.Vector3();

  personScene.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const matName = (mat?.name || '').toLowerCase();

    if (matName.startsWith('skin') && (mat as THREE.MeshStandardMaterial).color) {
      skinColor.copy((mat as THREE.MeshStandardMaterial).color);
    }

    const isHeadMaterial =
      matName.startsWith('skin') || matName.startsWith('face') || matName.startsWith('hair');
    if (!isHeadMaterial) return;

    const geom = mesh.geometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr) return;
    const normAttr = geom.getAttribute('normal');
    const uvAttr = geom.getAttribute('uv');
    const index = geom.getIndex();

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];

    const triCount = index ? index.count / 3 : posAttr.count / 3;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(mesh.matrixWorld);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(mesh.matrixWorld);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(mesh.matrixWorld);

      if (vA.y < minY && vB.y < minY && vC.y < minY) continue;

      positions.push(
        vA.x - headWorldPos.x,
        vA.y - headWorldPos.y,
        vA.z - headWorldPos.z,
        vB.x - headWorldPos.x,
        vB.y - headWorldPos.y,
        vB.z - headWorldPos.z,
        vC.x - headWorldPos.x,
        vC.y - headWorldPos.y,
        vC.z - headWorldPos.z
      );

      if (normAttr) {
        nA.fromBufferAttribute(normAttr, i0).applyMatrix3(normalMatrix).normalize();
        nB.fromBufferAttribute(normAttr, i1).applyMatrix3(normalMatrix).normalize();
        nC.fromBufferAttribute(normAttr, i2).applyMatrix3(normalMatrix).normalize();
        normals.push(nA.x, nA.y, nA.z, nB.x, nB.y, nB.z, nC.x, nC.y, nC.z);
      }

      if (uvAttr) {
        uvs.push(
          uvAttr.getX(i0),
          uvAttr.getY(i0),
          uvAttr.getX(i1),
          uvAttr.getY(i1),
          uvAttr.getX(i2),
          uvAttr.getY(i2)
        );
      }
    }

    if (positions.length === 0) return;

    const headGeom = new THREE.BufferGeometry();
    headGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (normals.length > 0) {
      headGeom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    } else {
      headGeom.computeVertexNormals();
    }
    if (uvs.length > 0) {
      headGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    }

    const headMesh = new THREE.Mesh(headGeom, mat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headGroup.add(headMesh);
  });

  headGroup.scale.setScalar(1.04);

  // Realça olhos, sobrancelhas, nariz e boca para ficarem nítidos na câmera do jogo e nos uniformes
  if (headGroup.children.length > 0) {
    const scleraGeom = new THREE.SphereGeometry(0.014, 8, 8);
    const pupilGeom = new THREE.SphereGeometry(0.0085, 8, 8);
    const browGeom = new THREE.BoxGeometry(0.032, 0.007, 0.012);
    const noseGeom = new THREE.BoxGeometry(0.016, 0.034, 0.022);
    const mouthGeom = new THREE.BoxGeometry(0.036, 0.008, 0.012);

    const scleraMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const pupilMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const browMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.85 });
    const noseMat = new THREE.MeshStandardMaterial({
      color: skinColor.clone().multiplyScalar(0.88),
      roughness: 0.65,
    });
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#8c4a42', roughness: 0.6 });

    for (const side of [-1, 1]) {
      const sclera = new THREE.Mesh(scleraGeom, scleraMat);
      sclera.position.set(side * 0.033, 0.088, 0.112);
      headGroup.add(sclera);

      const pupil = new THREE.Mesh(pupilGeom, pupilMat);
      pupil.position.set(side * 0.033, 0.088, 0.121);
      headGroup.add(pupil);

      const brow = new THREE.Mesh(browGeom, browMat);
      brow.position.set(side * 0.033, 0.112, 0.116);
      brow.rotation.z = side * -0.06;
      headGroup.add(brow);
    }

    const nose = new THREE.Mesh(noseGeom, noseMat);
    nose.position.set(0, 0.056, 0.124);
    headGroup.add(nose);

    const mouth = new THREE.Mesh(mouthGeom, mouthMat);
    mouth.position.set(0, 0.018, 0.116);
    headGroup.add(mouth);
  }

  const result = { headGroup, skinColor };
  headAssetCache.set(cacheKey, result);
  return result;
}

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
  number?: number;
  isGK?: boolean;
}

const numberTextureCache = new Map<string, THREE.CanvasTexture>();

function getJerseyNumberTexture(num: number, color: string): THREE.CanvasTexture {
  const key = `${num}-${color}`;
  const cached = numberTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.font = 'bold 88px "Russo One", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 8;
  ctx.strokeText(String(num), 64, 66);
  ctx.fillStyle = color;
  ctx.fillText(String(num), 64, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  numberTextureCache.set(key, tex);
  return tex;
}

const CLEAT_PALETTE = [
  '#f97316',
  '#38bdf8',
  '#facc15',
  '#ec4899',
  '#22c55e',
  '#ef4444',
  '#f8fafc',
  '#a855f7',
  '#14b8a6',
];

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
let cachedFabricBump: THREE.CanvasTexture | null = null;

function getFabricBumpTexture(): THREE.CanvasTexture {
  if (cachedFabricBump) return cachedFabricBump;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, 128, 1);
  }
  for (let x = 0; x < 128; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, 0, 1, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  cachedFabricBump = tex;
  return tex;
}

export function recolorUniformScene(
  scene: THREE.Object3D,
  kit: KitColors,
  createdMats?: THREE.Material[]
): void {
  const fabricBump = getFabricBumpTexture();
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
          std.bumpMap = fabricBump;
          std.bumpScale = 0.015;
          std.roughness = 0.72;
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
  kit: KitColors,
  headAsset?: ExtractedHeadAsset | null
): () => void {
  const disposableMats: THREE.Material[] = [];
  const disposableGeoms: THREE.BufferGeometry[] = [];

  mannequinScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      if (headAsset) {
        if (mesh.material) {
          const clonedMat = (mesh.material as THREE.Material).clone() as THREE.MeshStandardMaterial;
          if (clonedMat.color) {
            clonedMat.color.copy(headAsset.skinColor);
          }
          clonedMat.roughness = 0.65;
          clonedMat.metalness = 0.02;
          mesh.material = clonedMat;
          disposableMats.push(clonedMat);
        }

        // Esconde a cabeça original do manequim e afina levemente tronco/ombros dentro da camisa
        const skinned = mesh as THREE.SkinnedMesh;
        if (skinned.isSkinnedMesh && skinned.skeleton) {
          const bones = skinned.skeleton.bones;
          const headBoneIdx = bones.findIndex((b) => b.name === 'Head');
          const topBoneIdx = bones.findIndex((b) => b.name === 'HeadTop_End');
          const torsoSet = new Set<number>();
          const pelvisSet = new Set<number>();
          bones.forEach((b, bi) => {
            if (/Spine|Shoulder/i.test(b.name)) torsoSet.add(bi);
            if (/Hips|UpLeg/i.test(b.name)) pelvisSet.add(bi);
          });
          const skinIndexAttr = skinned.geometry.getAttribute('skinIndex');
          const skinWeightAttr = skinned.geometry.getAttribute('skinWeight');
          const posAttr = skinned.geometry.getAttribute('position');
          if (headBoneIdx >= 0 && skinIndexAttr && skinWeightAttr && posAttr) {
            const gClone = skinned.geometry.clone();
            const gPos = gClone.getAttribute('position');
            for (let i = 0; i < gPos.count; i++) {
              let headWeight = 0;
              let torsoWeight = 0;
              let pelvisWeight = 0;
              for (let k = 0; k < 4; k++) {
                const bi = skinIndexAttr.getComponent(i, k);
                const w = skinWeightAttr.getComponent(i, k);
                if (bi === headBoneIdx || bi === topBoneIdx) headWeight += w;
                if (torsoSet.has(bi)) torsoWeight += w;
                if (pelvisSet.has(bi)) pelvisWeight += w;
              }
              if (headWeight > 0.35) {
                gPos.setY(i, gPos.getY(i) - 0.32);
                gPos.setX(i, gPos.getX(i) * 0.2);
                gPos.setZ(i, gPos.getZ(i) * 0.2);
              } else if (torsoWeight > 0.45) {
                gPos.setX(i, gPos.getX(i) * 0.88);
                gPos.setZ(i, gPos.getZ(i) * 0.88);
              } else if (pelvisWeight > 0.45) {
                gPos.setX(i, gPos.getX(i) * 0.84);
                gPos.setZ(i, gPos.getZ(i) * 0.84);
              }
            }
            gPos.needsUpdate = true;
            skinned.geometry = gClone;
            disposableGeoms.push(gClone);
          }
        }
      }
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
    jerseyClone.position.set(0, 0.015, 0.005);
    jerseyClone.scale.set(0.76, 0.65, 1.14);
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
    crestMesh.position.set(0.08, 0.25, 0.165);
    spine.add(crestMesh);
  }

  // 1b. Número do jogador nas costas da camisa
  if (spine && kit.number !== undefined) {
    const numTex = getJerseyNumberTexture(kit.number, kit.shirtSecondary);
    const numGeom = new THREE.PlaneGeometry(0.21, 0.21);
    const numMat = new THREE.MeshStandardMaterial({
      map: numTex,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    disposableGeoms.push(numGeom);
    disposableMats.push(numMat);
    const numMesh = new THREE.Mesh(numGeom, numMat);
    numMesh.position.set(0, 0.19, -0.175);
    numMesh.rotation.y = Math.PI;
    spine.add(numMesh);
  }

  // 1c. Luvas de goleiro nas mãos
  if (kit.isGK) {
    const gloveGeom = new THREE.BoxGeometry(0.085, 0.11, 0.045);
    const wristGeom = new THREE.CylinderGeometry(0.036, 0.04, 0.045, 8);
    const gloveMat = new THREE.MeshStandardMaterial({
      color: kit.shirtSecondary,
      roughness: 0.45,
    });
    disposableGeoms.push(gloveGeom, wristGeom);
    disposableMats.push(gloveMat);
    for (const handName of ['LeftHand', 'RightHand']) {
      const hand = mannequinScene.getObjectByName(handName);
      if (hand) {
        const glove = new THREE.Mesh(gloveGeom, gloveMat);
        glove.position.set(0, 0.05, 0);
        glove.castShadow = true;
        hand.add(glove);

        const wrist = new THREE.Mesh(wristGeom, bootMat);
        wrist.position.set(0, -0.015, 0);
        hand.add(wrist);
      }
    }
  }

  // 1d. Cabeça 3D real extraída dos modelos de pessoas (ou fallback de olhos/cabelo)
  const head = mannequinScene.getObjectByName('Head');
  if (head) {
    if (headAsset && headAsset.headGroup.children.length > 0) {
      const neckGeom = new THREE.CylinderGeometry(0.048, 0.058, 0.14, 12);
      const neckMat = new THREE.MeshStandardMaterial({
        color: headAsset.skinColor,
        roughness: 0.62,
      });
      disposableGeoms.push(neckGeom);
      disposableMats.push(neckMat);
      const neckMesh = new THREE.Mesh(neckGeom, neckMat);
      neckMesh.position.set(0, -0.008, -0.005);
      neckMesh.castShadow = true;
      neckMesh.receiveShadow = true;
      head.add(neckMesh);

      const headClone = headAsset.headGroup.clone(true);
      headClone.position.y = 0.068;
      head.add(headClone);
    } else {
      const eyeGeom = new THREE.SphereGeometry(0.016, 8, 8);
      const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
      const hairMat = new THREE.MeshStandardMaterial({
        color: kit.hairColor || '#1c1917',
        roughness: 0.82,
      });
      disposableGeoms.push(eyeGeom);
      disposableMats.push(eyeMat, hairMat);

      const leftEye = new THREE.Mesh(eyeGeom, eyeMat);
      leftEye.position.set(0.038, 0.145, 0.122);
      head.add(leftEye);

      const rightEye = new THREE.Mesh(eyeGeom, eyeMat);
      rightEye.position.set(-0.038, 0.145, 0.122);
      head.add(rightEye);

      const hairStyle = (kit.number ?? 1) % 3;
      if (hairStyle === 1) {
        const crestHair = new THREE.BoxGeometry(0.05, 0.065, 0.16);
        disposableGeoms.push(crestHair);
        const hairMesh = new THREE.Mesh(crestHair, hairMat);
        hairMesh.position.set(0, 0.275, 0.015);
        head.add(hairMesh);
      } else if (hairStyle === 2) {
        const afroGeom = new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65);
        disposableGeoms.push(afroGeom);
        const hairMesh = new THREE.Mesh(afroGeom, hairMat);
        hairMesh.position.set(0, 0.175, 0.005);
        head.add(hairMesh);
      } else {
        const capGeom = new THREE.SphereGeometry(0.124, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
        disposableGeoms.push(capGeom);
        const hairMesh = new THREE.Mesh(capGeom, hairMat);
        hairMesh.position.set(0, 0.172, 0.005);
        head.add(hairMesh);
      }
    }
  }

  // 1b. Ombros e mangas curtas alinhadas ao eixo X dos ossos LeftArm (+X) e RightArm (-X)
  const shoulderCapGeom = new THREE.SphereGeometry(0.088, 10, 10);
  const sleeveGeom = new THREE.CylinderGeometry(0.082, 0.086, 0.18, 12);
  const cuffGeom = new THREE.CylinderGeometry(0.084, 0.084, 0.022, 12);
  disposableGeoms.push(shoulderCapGeom, sleeveGeom, cuffGeom);
  for (const [armName, dir] of [
    ['LeftArm', 1],
    ['RightArm', -1],
  ] as const) {
    const arm = mannequinScene.getObjectByName(armName);
    if (arm) {
      const shoulderCap = new THREE.Mesh(shoulderCapGeom, shirtMat);
      shoulderCap.position.set(0, 0, 0);
      shoulderCap.castShadow = true;
      arm.add(shoulderCap);

      const sleeve = new THREE.Mesh(sleeveGeom, shirtMat);
      sleeve.rotation.z = Math.PI / 2;
      sleeve.position.set(dir * 0.085, 0, 0);
      sleeve.castShadow = true;
      arm.add(sleeve);

      const cuff = new THREE.Mesh(cuffGeom, secondaryMat);
      cuff.rotation.z = Math.PI / 2;
      cuff.position.set(dir * 0.175, 0, 0);
      arm.add(cuff);
    }
  }

  // 2. Short GLB com skinning nos ossos Hips, LeftUpLeg e RightUpLeg para acompanhar as pernas
  const hips = mannequinScene.getObjectByName('Hips') as THREE.Bone | undefined;
  const leftUpLeg = mannequinScene.getObjectByName('LeftUpLeg') as THREE.Bone | undefined;
  const rightUpLeg = mannequinScene.getObjectByName('RightUpLeg') as THREE.Bone | undefined;
  if (hips && shortsScene) {
    const shortsClone = shortsScene.clone(true);
    recolorUniformScene(shortsClone, kit, disposableMats);
    shortsClone.position.set(0, -0.31, 0.008);
    shortsClone.scale.set(1.04, 0.98, 1.1);
    shortsClone.updateMatrixWorld(true);
    mannequinScene.updateMatrixWorld(true);

    if (leftUpLeg && rightUpLeg) {
      const leftSign = leftUpLeg.position.x < 0 ? -1 : 1;
      const shortsSkeleton = new THREE.Skeleton([hips, leftUpLeg, rightUpLeg]);
      const bindMat = hips.matrixWorld.clone();

      shortsClone.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const m = obj as THREE.Mesh;
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        g.computeBoundingBox();
        const box = g.boundingBox;
        const posAttr = g.getAttribute('position');
        if (box && posAttr) {
          const crotchY = box.min.y + (box.max.y - box.min.y) * 0.56;
          const vCount = posAttr.count;
          const skinIndices = new Uint16Array(vCount * 4);
          const skinWeights = new Float32Array(vCount * 4);
          for (let i = 0; i < vCount; i++) {
            const vx = posAttr.getX(i);
            const vy = posAttr.getY(i);
            if (vy >= crotchY + 0.03) {
              skinIndices[i * 4] = 0;
              skinWeights[i * 4] = 1;
            } else {
              const legBlend = Math.min(1, (crotchY + 0.03 - vy) / 0.06);
              const legIdx = vx * leftSign >= 0 ? 1 : 2;
              skinIndices[i * 4] = 0;
              skinIndices[i * 4 + 1] = legIdx;
              skinWeights[i * 4] = 1 - legBlend;
              skinWeights[i * 4 + 1] = legBlend;
            }
          }
          g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
          g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        }
        disposableGeoms.push(g);
        const skinnedShorts = new THREE.SkinnedMesh(g, m.material);
        skinnedShorts.castShadow = true;
        skinnedShorts.receiveShadow = true;
        skinnedShorts.frustumCulled = false;
        hips.add(skinnedShorts);
        skinnedShorts.bind(shortsSkeleton, bindMat);
      });
    } else {
      hips.add(shortsClone);
    }
  }

  // 3. Meiões (LeftLeg / RightLeg)
  const sockGeom = new THREE.CylinderGeometry(0.058, 0.048, 0.24, 14);
  const sockBandGeom = new THREE.CylinderGeometry(0.06, 0.059, 0.03, 14);
  disposableGeoms.push(sockGeom, sockBandGeom);
  for (const shinName of ['LeftLeg', 'RightLeg']) {
    const shin = mannequinScene.getObjectByName(shinName);
    if (shin) {
      const sock = new THREE.Mesh(sockGeom, socksMat);
      sock.position.set(0, -0.23, 0);
      sock.castShadow = true;
      shin.add(sock);

      const sockBand = new THREE.Mesh(sockBandGeom, secondaryMat);
      sockBand.position.set(0, -0.115, 0);
      shin.add(sockBand);
    }
  }

  // 4. Chuteiras (football-cleat.glb no LeftFoot / RightFoot)
  const cleatSeed = (kit.number ?? 1) * 3 + (kit.teamShortName?.charCodeAt(0) ?? 0);
  const cleatTint = new THREE.Color(CLEAT_PALETTE[cleatSeed % CLEAT_PALETTE.length]);
  const bootGeom = cleatScene ? null : new THREE.BoxGeometry(0.105, 0.08, 0.23);
  if (bootGeom) disposableGeoms.push(bootGeom);
  for (const footName of ['LeftFoot', 'RightFoot']) {
    const foot = mannequinScene.getObjectByName(footName);
    if (foot) {
      if (cleatScene) {
        const cleat = cleatScene.clone(true);
        cleat.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            if (mesh.material) {
              const mat = (mesh.material as THREE.Material).clone() as THREE.MeshStandardMaterial;
              const isSole = /sole|stud|trava|sola/i.test(`${mesh.name} ${mat.name}`);
              if (!isSole && mat.color) {
                mat.color.lerp(cleatTint, 0.88);
                if (mat.emissive) {
                  mat.emissive.copy(cleatTint);
                  mat.emissiveIntensity = 0.08;
                }
              }
              mesh.material = mat;
              disposableMats.push(mat);
            }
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
