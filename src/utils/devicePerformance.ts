import type { GraphicsQuality } from '../store/gameStore';

export interface DeviceProfile {
  isMobile: boolean;
  cpuCores: number;
  memoryGB: number | null;
  gpuRenderer: string;
  maxTextureSize: number;
  tier: 'low' | 'medium' | 'high';
  recommendedQuality: GraphicsQuality;
  label: string;
  details: string;
}

function probeWebGL(): { gpuRenderer: string; maxTextureSize: number } {
  if (typeof document === 'undefined') {
    return { gpuRenderer: 'Unknown', maxTextureSize: 4096 };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      return { gpuRenderer: 'No WebGL', maxTextureSize: 2048 };
    }

    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    let gpuRenderer = 'WebGL GPU';

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugExt) {
      const raw = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
      if (typeof raw === 'string' && raw.trim()) {
        gpuRenderer = raw.trim();
      }
    }

    // Never call WEBGL_lose_context.loseContext() here: on mobile browsers it can
    // taint or block subsequent WebGL context creation for the main 3D Canvas.
    canvas.width = 0;
    canvas.height = 0;

    return { gpuRenderer, maxTextureSize };
  } catch {
    return { gpuRenderer: 'WebGL Fallback', maxTextureSize: 4096 };
  }
}

export function detectDevicePerformance(): DeviceProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isMobile: false,
      cpuCores: 4,
      memoryGB: null,
      gpuRenderer: 'SSR',
      maxTextureSize: 4096,
      tier: 'high',
      recommendedQuality: 'high',
      label: 'Desktop',
      details: 'Configuração padrão',
    };
  }

  const ua = navigator.userAgent || '';
  const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMobile =
    isIOS ||
    coarsePointer ||
    /Android|Mobile|Opera Mini|IEMobile/i.test(ua) ||
    (navigator.maxTouchPoints > 1 && Math.min(window.innerWidth, window.innerHeight) <= 1024);

  const cpuCores = navigator.hardwareConcurrency || 4;
  const navWithMem = navigator as Navigator & { deviceMemory?: number };
  const memoryGB = typeof navWithMem.deviceMemory === 'number' ? navWithMem.deviceMemory : null;

  const { gpuRenderer, maxTextureSize } = probeWebGL();
  const gpuLower = gpuRenderer.toLowerCase();

  const isSoftwareGpu = /swiftshader|llvmpipe|software|microsoft basic render/i.test(gpuLower);
  const isWeakMobileGpu = /adreno\s*\(tm\)\s*[345]\d\d|adreno\s*\(tm\)\s*61\d|mali-g3\d|mali-g5[12]|mali-t|powervr/i.test(gpuLower);
  const isStrongMobileGpu = /adreno\s*\(tm\)\s*7\d\d|adreno\s*\(tm\)\s*6[5689]\d|mali-g7[1289]\d?|immortalis|apple gpu/i.test(gpuLower);
  const isStrongDesktopGpu = /nvidia|geforce|rtx|gtx|radeon rx|apple m\d|arc a\d/i.test(gpuLower);

  let tier: 'low' | 'medium' | 'high' = 'medium';

  if (isSoftwareGpu || maxTextureSize < 4096) {
    tier = 'low';
  } else if (isIOS && isMobile) {
    // Safari on iOS hides RAM and reports generic "Apple GPU".
    // @2x iPhones (XR, 11, SE) have 3-4GB RAM -> 'low' avoids WebGL memory reloads; @3x Pro models -> 'medium'.
    const dpr = window.devicePixelRatio || 2;
    tier = dpr <= 2 ? 'low' : 'medium';
  } else if (isMobile) {
    if (
      (memoryGB !== null && memoryGB <= 3) ||
      cpuCores <= 4 ||
      isWeakMobileGpu
    ) {
      tier = 'low';
    } else if (
      (memoryGB === null || memoryGB >= 6) &&
      cpuCores >= 6 &&
      maxTextureSize >= 8192 &&
      isStrongMobileGpu
    ) {
      tier = 'high';
    } else {
      tier = 'medium';
    }
  } else {
    if ((memoryGB !== null && memoryGB <= 2) || cpuCores <= 2) {
      tier = 'low';
    } else if (isStrongDesktopGpu || (cpuCores >= 6 && (memoryGB === null || memoryGB >= 8))) {
      tier = 'high';
    } else {
      tier = 'medium';
    }
  }

  // On mobile, even mid-range phones benefit from 'medium' (shadows without heavy Bloom)
  const recommendedQuality: GraphicsQuality = tier;

  const label = isMobile
    ? tier === 'low'
      ? 'Celular Básico'
      : tier === 'medium'
        ? 'Celular Intermediário'
        : 'Celular Potente'
    : tier === 'low'
      ? 'PC Básico'
      : tier === 'medium'
        ? 'PC Intermediário'
        : 'PC Potente';

  const memStr = memoryGB ? `${memoryGB}GB RAM` : '';
  const coreStr = `${cpuCores} núcleos`;
  const parts = [coreStr, memStr].filter(Boolean).join(' • ');

  return {
    isMobile,
    cpuCores,
    memoryGB,
    gpuRenderer,
    maxTextureSize,
    tier,
    recommendedQuality,
    label,
    details: parts,
  };
}

let cachedProfile: DeviceProfile | null = null;

export function getDeviceProfile(): DeviceProfile {
  if (!cachedProfile) {
    cachedProfile = detectDevicePerformance();
  }
  return cachedProfile;
}
