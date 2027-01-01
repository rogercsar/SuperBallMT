import * as THREE from 'three';

export type BonePoseMap = Map<
  string,
  { actualName: string; quat: THREE.Quaternion; pos: THREE.Vector3 }
>;

export interface KeyframePose {
  time: number;
  hipsPosOffset?: [number, number, number];
  rotations: Record<string, [number, number, number]>;
}

export type DiveSide = 'left' | 'right';
export type DiveHeight = 'high' | 'low';
export type ThrowStyle = 'overarm' | 'underarm';
export type LimbSide = 'right' | 'left';

function normalizeBoneKey(name: string): string {
  return name.replace(/^mixamorig[:_]?/i, '').toLowerCase();
}

export function captureRestPose(root: THREE.Object3D): BonePoseMap {
  const map: BonePoseMap = new Map();
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      map.set(normalizeBoneKey(obj.name), {
        actualName: obj.name,
        quat: obj.quaternion.clone(),
        pos: obj.position.clone(),
      });
    }
  });
  return map;
}

function detectRigUnitScale(restPose: BonePoseMap): number {
  const hips = restPose.get('hips');
  if (!hips) return 1;
  return Math.abs(hips.pos.y) > 10 ? 100 : 1;
}

export function buildClipFromKeyframes(
  name: string,
  keyframes: KeyframePose[],
  restPose: BonePoseMap,
  unitScale = 1
): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  const times = keyframes.map((k) => k.time);

  const boneNames = new Set<string>();
  keyframes.forEach((kf) => Object.keys(kf.rotations).forEach((b) => boneNames.add(b)));

  boneNames.forEach((boneName) => {
    const base = restPose.get(normalizeBoneKey(boneName));
    if (!base) return;

    const values: number[] = [];
    keyframes.forEach((kf) => {
      const deg = kf.rotations[boneName] ?? [0, 0, 0];
      const deltaEuler = new THREE.Euler(
        THREE.MathUtils.degToRad(deg[0]),
        THREE.MathUtils.degToRad(deg[1]),
        THREE.MathUtils.degToRad(deg[2]),
        'XYZ'
      );
      const deltaQuat = new THREE.Quaternion().setFromEuler(deltaEuler);
      const finalQuat = base.quat.clone().multiply(deltaQuat);
      values.push(finalQuat.x, finalQuat.y, finalQuat.z, finalQuat.w);
    });

    tracks.push(new THREE.QuaternionKeyframeTrack(`${base.actualName}.quaternion`, times, values));
  });

  const hipsBase = restPose.get('hips');
  if (hipsBase) {
    const posValues: number[] = [];
    keyframes.forEach((kf) => {
      const offset = kf.hipsPosOffset ?? [0, 0, 0];
      posValues.push(
        hipsBase.pos.x + offset[0] * unitScale,
        hipsBase.pos.y + offset[1] * unitScale,
        hipsBase.pos.z + offset[2] * unitScale
      );
    });
    tracks.push(new THREE.VectorKeyframeTrack(`${hipsBase.actualName}.position`, times, posValues));
  }

  return new THREE.AnimationClip(name, times[times.length - 1], tracks);
}

export function createDribbleFeintClip(restPose: BonePoseMap, unitScale = 1): THREE.AnimationClip {
  return buildClipFromKeyframes(
    'DribbleFeint',
    [
      { time: 0.0, hipsPosOffset: [0, 0, 0], rotations: {} },
      {
        time: 0.22,
        hipsPosOffset: [-0.14, -0.11, 0.05],
        rotations: {
          Hips: [10, -20, -12],
          Spine1: [12, -15, -15],
          LeftUpLeg: [-35, 0, -15],
          LeftLeg: [55, 0, 0],
          RightUpLeg: [-15, 0, 20],
          RightLeg: [25, 0, 0],
          LeftArm: [0, 0, -35],
          RightArm: [0, 0, 45],
        },
      },
      {
        time: 0.48,
        hipsPosOffset: [0.2, -0.07, 0.1],
        rotations: {
          Hips: [12, 25, 15],
          Spine1: [10, 20, 18],
          RightUpLeg: [-40, 0, 15],
          RightLeg: [60, 0, 0],
          LeftUpLeg: [-10, 0, -22],
          LeftLeg: [20, 0, 0],
          LeftArm: [0, 0, -50],
          RightArm: [0, 0, 30],
        },
      },
      { time: 0.72, hipsPosOffset: [0, 0, 0], rotations: {} },
    ],
    restPose,
    unitScale
  );
}

export function createHeaderJumpClip(restPose: BonePoseMap, unitScale = 1): THREE.AnimationClip {
  return buildClipFromKeyframes(
    'HeaderJump',
    [
      { time: 0.0, hipsPosOffset: [0, 0, 0], rotations: {} },
      {
        time: 0.14,
        hipsPosOffset: [0, -0.18, -0.04],
        rotations: {
          Hips: [15, 0, 0],
          Spine1: [15, 0, 0],
          LeftUpLeg: [-40, 0, 0],
          LeftLeg: [75, 0, 0],
          RightUpLeg: [-40, 0, 0],
          RightLeg: [75, 0, 0],
          LeftArm: [35, 0, -25],
          RightArm: [35, 0, 25],
        },
      },
      {
        time: 0.34,
        hipsPosOffset: [0, 0.42, 0.08],
        rotations: {
          Spine: [-20, 0, 0],
          Spine2: [-25, 0, 0],
          Neck: [-20, 0, 0],
          Head: [-15, 0, 0],
          LeftUpLeg: [15, 0, 0],
          LeftLeg: [35, 0, 0],
          RightUpLeg: [-20, 0, 0],
          RightLeg: [45, 0, 0],
          LeftArm: [-30, 0, -55],
          RightArm: [-30, 0, 55],
        },
      },
      {
        time: 0.5,
        hipsPosOffset: [0, 0.32, 0.18],
        rotations: {
          Spine: [20, 0, 0],
          Spine2: [28, 0, 0],
          Neck: [25, 0, 0],
          Head: [25, 0, 0],
          LeftUpLeg: [-25, 0, 0],
          RightUpLeg: [-25, 0, 0],
          LeftArm: [25, 0, -35],
          RightArm: [25, 0, 35],
        },
      },
      { time: 0.72, hipsPosOffset: [0, 0, 0], rotations: {} },
    ],
    restPose,
    unitScale
  );
}

export function createFallDownClip(restPose: BonePoseMap, unitScale = 1): THREE.AnimationClip {
  return buildClipFromKeyframes(
    'FallDown',
    [
      { time: 0.0, hipsPosOffset: [0, 0, 0], rotations: {} },
      {
        time: 0.25,
        hipsPosOffset: [0, -0.15, 0.22],
        rotations: {
          Hips: [35, 0, 10],
          Spine1: [25, 0, 0],
          LeftUpLeg: [-50, 0, 0],
          LeftLeg: [70, 0, 0],
          RightUpLeg: [25, 0, 0],
          LeftArm: [-65, 0, -30],
          RightArm: [-65, 0, 30],
        },
      },
      {
        time: 0.6,
        hipsPosOffset: [0, -0.76, 0.58],
        rotations: {
          Hips: [82, 0, 25],
          Spine1: [10, 0, -10],
          Head: [-35, -20, 0],
          LeftUpLeg: [-20, 0, -10],
          LeftLeg: [30, 0, 0],
          RightUpLeg: [-10, 0, 15],
          RightLeg: [15, 0, 0],
          LeftArm: [-85, 0, -20],
          LeftForeArm: [0, -45, 0],
          RightArm: [-70, 0, 40],
        },
      },
      {
        time: 0.95,
        hipsPosOffset: [0, -0.8, 0.62],
        rotations: {
          Hips: [88, 0, 25],
          Spine1: [5, 0, -10],
          Head: [-30, -25, 0],
          LeftArm: [-80, 0, -25],
          RightArm: [-65, 0, 45],
        },
      },
    ],
    restPose,
    unitScale
  );
}

export function createKickShotClip(
  restPose: BonePoseMap,
  foot: LimbSide = 'right',
  unitScale = 1
): THREE.AnimationClip {
  const dir = foot === 'right' ? 1 : -1;
  const clipName = foot === 'right' ? 'KickShot_Right' : 'KickShot_Left';

  return buildClipFromKeyframes(
    clipName,
    [
      // 1. Preparação / Armação (WIND_UP - 0% a 30%)
      {
        time: 0.0,
        hipsPosOffset: [0, 0, 0],
        rotations: {
          LeftArm: [8, 0, -66],
          RightArm: [8, 0, 66],
          LeftForeArm: [0, -82, 0],
          RightForeArm: [0, 82, 0],
        },
      },
      {
        time: 0.14,
        hipsPosOffset: [0, -0.025, 0.02],
        rotations: {
          Hips: [-4, -dir * 12, 0],
          Spine1: [-6, dir * 14, 0],
          LeftUpLeg: foot === 'right' ? [-22, 0, 0] : [42, 0, 0],
          LeftLeg: foot === 'right' ? [18, 0, 0] : [68, 0, 0],
          RightUpLeg: foot === 'left' ? [-22, 0, 0] : [42, 0, 0],
          RightLeg: foot === 'left' ? [18, 0, 0] : [68, 0, 0],
          LeftArm: foot === 'right' ? [-22, 0, -62] : [16, 0, -62],
          RightArm: foot === 'right' ? [16, 0, 62] : [-22, 0, 62],
          LeftForeArm: [0, -85, 0],
          RightForeArm: [0, 85, 0],
        },
      },
      // 2. Aceleração / Impacto (STRIKE - ~42% da animação)
      {
        time: 0.22,
        hipsPosOffset: [0, -0.015, 0.05],
        rotations: {
          Hips: [4, dir * 10, 0],
          Spine1: [10, -dir * 12, 0],
          LeftUpLeg: foot === 'left' ? [-32, 0, 0] : [-18, 0, 0],
          LeftLeg: foot === 'left' ? [12, 0, 0] : [16, 0, 0],
          RightUpLeg: foot === 'right' ? [-32, 0, 0] : [-18, 0, 0],
          RightLeg: foot === 'right' ? [12, 0, 0] : [16, 0, 0],
          LeftArm: foot === 'right' ? [10, 0, -64] : [-16, 0, -64],
          RightArm: foot === 'right' ? [-16, 0, 64] : [10, 0, 64],
          LeftForeArm: [0, -85, 0],
          RightForeArm: [0, 85, 0],
        },
      },
      // 3. Continuidade / Acompanhamento (FOLLOW_THROUGH - 50% a 80%)
      {
        time: 0.34,
        hipsPosOffset: [0, 0.02, 0.08],
        rotations: {
          Hips: [6, dir * 18, 0],
          Spine1: [8, -dir * 18, 0],
          LeftUpLeg: foot === 'left' ? [-58, 8, 0] : [-14, 0, 0],
          LeftLeg: foot === 'left' ? [8, 0, 0] : [14, 0, 0],
          LeftFoot: foot === 'left' ? [20, 0, 0] : [0, 0, 0],
          RightUpLeg: foot === 'right' ? [-58, -8, 0] : [-14, 0, 0],
          RightLeg: foot === 'right' ? [8, 0, 0] : [14, 0, 0],
          RightFoot: foot === 'right' ? [20, 0, 0] : [0, 0, 0],
          LeftArm: foot === 'right' ? [18, 0, -62] : [-24, 0, -62],
          RightArm: foot === 'right' ? [-24, 0, 62] : [18, 0, 62],
          LeftForeArm: [0, -85, 0],
          RightForeArm: [0, 85, 0],
        },
      },
      // 4. Recuperação (RECOVERY - 80% a 100%)
      {
        time: 0.5,
        hipsPosOffset: [0, 0, 0],
        rotations: {
          LeftArm: [8, 0, -66],
          RightArm: [8, 0, 66],
          LeftForeArm: [0, -82, 0],
          RightForeArm: [0, 82, 0],
        },
      },
    ],
    restPose,
    unitScale
  );
}

export function createGoalkeeperDiveClip(
  restPose: BonePoseMap,
  side: DiveSide,
  height: DiveHeight = 'high',
  unitScale = 1
): THREE.AnimationClip {
  const dir = side === 'right' ? 1 : -1;
  const isHigh = height === 'high';
  const clipName = `GoalkeeperDive_${side === 'right' ? 'Right' : 'Left'}_${isHigh ? 'High' : 'Low'}`;

  const jumpY = isHigh ? 0.45 : -0.28;
  const reachX = dir * 0.25; // Physics in MatchEngine already translates p.pos.x laterally
  const landY = -0.8;
  const landX = dir * 0.3;

  return buildClipFromKeyframes(
    clipName,
    [
      {
        time: 0.0,
        hipsPosOffset: [0, -0.08, 0],
        rotations: {
          Spine1: [12, 0, 0],
          LeftUpLeg: [-20, 0, -10],
          LeftLeg: [35, 0, 0],
          RightUpLeg: [-20, 0, 10],
          RightLeg: [35, 0, 0],
          LeftArm: [-35, 0, -35],
          LeftForeArm: [0, -45, 0],
          RightArm: [-35, 0, 35],
          RightForeArm: [0, 45, 0],
        },
      },
      {
        time: 0.14,
        hipsPosOffset: [dir * 0.1, -0.18, 0.04],
        rotations: {
          Hips: [15, dir * 15, dir * 20],
          Spine1: [15, dir * 10, dir * 15],
          LeftUpLeg: side === 'left' ? [-45, 0, -25] : [-15, 0, -15],
          LeftLeg: side === 'left' ? [75, 0, 0] : [20, 0, 0],
          RightUpLeg: side === 'right' ? [-45, 0, 25] : [-15, 0, 15],
          RightLeg: side === 'right' ? [75, 0, 0] : [20, 0, 0],
          LeftArm: [-55, 0, -25],
          RightArm: [-55, 0, 25],
        },
      },
      {
        time: 0.34,
        hipsPosOffset: [reachX, jumpY, 0.08],
        rotations: {
          Hips: [10, dir * 20, dir * 82],
          Spine: [0, 0, dir * 8],
          Spine2: [-10, 0, dir * 10],
          Neck: [-15, -dir * 25, -dir * 20],
          Head: [-10, -dir * 20, -dir * 15],
          LeftArm: [-135, 0, dir === -1 ? -15 : -35],
          LeftForeArm: [0, -10, 0],
          RightArm: [-135, 0, dir === 1 ? 15 : 35],
          RightForeArm: [0, 10, 0],
          LeftUpLeg: side === 'right' ? [-25, 0, -10] : [5, 0, -5],
          LeftLeg: side === 'right' ? [40, 0, 0] : [10, 0, 0],
          RightUpLeg: side === 'left' ? [-25, 0, 10] : [5, 0, 5],
          RightLeg: side === 'left' ? [40, 0, 0] : [10, 0, 0],
        },
      },
      {
        time: 0.55,
        hipsPosOffset: [landX, landY, 0.12],
        rotations: {
          Hips: [18, dir * 15, dir * 88],
          Spine1: [10, 0, -dir * 5],
          Head: [-8, -dir * 12, -dir * 35],
          LeftArm: [-78, 0, -28],
          LeftForeArm: [0, -55, 0],
          RightArm: [-78, 0, 28],
          RightForeArm: [0, 55, 0],
          LeftUpLeg: [-20, 0, -12],
          LeftLeg: [30, 0, 0],
          RightUpLeg: [-20, 0, 12],
          RightLeg: [30, 0, 0],
        },
      },
    ],
    restPose,
    unitScale
  );
}

export function createGoalkeeperGetUpClip(
  restPose: BonePoseMap,
  side: DiveSide,
  unitScale = 1
): THREE.AnimationClip {
  const dir = side === 'right' ? 1 : -1;
  const clipName = `GetUpFromDive_${side === 'right' ? 'Right' : 'Left'}`;

  return buildClipFromKeyframes(
    clipName,
    [
      {
        time: 0.0,
        hipsPosOffset: [dir * 0.2, -0.8, 0.12],
        rotations: {
          Hips: [18, dir * 15, dir * 88],
          Head: [-8, -dir * 12, -dir * 35],
          LeftArm: [-78, 0, -28],
          LeftForeArm: [0, -55, 0],
          RightArm: [-78, 0, 28],
          RightForeArm: [0, 55, 0],
          LeftUpLeg: [-20, 0, -12],
          LeftLeg: [30, 0, 0],
          RightUpLeg: [-20, 0, 12],
          RightLeg: [30, 0, 0],
        },
      },
      {
        time: 0.24,
        hipsPosOffset: [0, -0.68, 0.22],
        rotations: {
          Hips: [65, dir * 10, dir * 35],
          Spine1: [20, 0, 0],
          Head: [-35, 0, 0],
          LeftArm: [-80, 0, -25],
          LeftForeArm: [0, -40, 0],
          RightArm: [-80, 0, 25],
          RightForeArm: [0, 40, 0],
          LeftUpLeg: [-35, 0, -10],
          LeftLeg: [55, 0, 0],
          RightUpLeg: [-35, 0, 10],
          RightLeg: [55, 0, 0],
        },
      },
      {
        time: 0.5,
        hipsPosOffset: [0, -0.35, 0.1],
        rotations: {
          Hips: [35, 0, dir * 10],
          Spine1: [25, 0, 0],
          Head: [-20, 0, 0],
          LeftUpLeg: side === 'right' ? [-75, 0, -10] : [-25, 0, -10],
          LeftLeg: side === 'right' ? [105, 0, 0] : [50, 0, 0],
          RightUpLeg: side === 'left' ? [-75, 0, 10] : [-25, 0, 10],
          RightLeg: side === 'left' ? [105, 0, 0] : [50, 0, 0],
          LeftArm: [-35, 0, -30],
          RightArm: [-35, 0, 30],
        },
      },
      {
        time: 0.78,
        hipsPosOffset: [0, 0, 0],
        rotations: {},
      },
    ],
    restPose,
    unitScale
  );
}

export function createGoalkeeperThrowClip(
  restPose: BonePoseMap,
  style: ThrowStyle = 'overarm',
  hand: LimbSide = 'right',
  unitScale = 1
): THREE.AnimationClip {
  const dir = hand === 'right' ? 1 : -1;
  const isOverarm = style === 'overarm';
  const clipName = `GoalkeeperThrow_${isOverarm ? 'Overarm' : 'Underarm'}_${hand === 'right' ? 'Right' : 'Left'}`;

  return buildClipFromKeyframes(
    clipName,
    [
      {
        time: 0.0,
        hipsPosOffset: [0, -0.04, 0],
        rotations: {
          Spine1: [8, 0, 0],
          LeftArm: [-45, 0, -25],
          LeftForeArm: [0, -85, 0],
          RightArm: [-45, 0, 25],
          RightForeArm: [0, 85, 0],
        },
      },
      {
        time: 0.24,
        hipsPosOffset: [0, -0.08, 0.12],
        rotations: {
          Hips: [5, dir * 35, 0],
          Spine1: [isOverarm ? -12 : 18, dir * 30, -dir * 10],
          Head: [0, -dir * 30, 0],
          LeftUpLeg: hand === 'right' ? [-35, 0, -5] : [20, 0, -5],
          LeftLeg: hand === 'right' ? [45, 0, 0] : [25, 0, 0],
          RightUpLeg: hand === 'left' ? [-35, 0, 5] : [20, 0, 5],
          RightLeg: hand === 'left' ? [45, 0, 0] : [25, 0, 0],
          RightArm: hand === 'right' ? (isOverarm ? [45, 0, 65] : [65, 0, 20]) : [-65, 0, 35],
          RightForeArm: hand === 'right' ? [0, isOverarm ? 45 : 15, 0] : [0, 20, 0],
          LeftArm: hand === 'left' ? (isOverarm ? [45, 0, -65] : [65, 0, -20]) : [-65, 0, -35],
          LeftForeArm: hand === 'left' ? [0, isOverarm ? -45 : -15, 0] : [0, -20, 0],
        },
      },
      {
        time: 0.45,
        hipsPosOffset: [0, isOverarm ? -0.05 : -0.22, 0.24],
        rotations: {
          Hips: [12, -dir * 25, 0],
          Spine1: [isOverarm ? 22 : 42, -dir * 25, dir * 12],
          Head: [-10, dir * 15, 0],
          LeftUpLeg: hand === 'right' ? [-45, 0, -5] : [30, 0, -5],
          LeftLeg: hand === 'right' ? [60, 0, 0] : [20, 0, 0],
          RightUpLeg: hand === 'left' ? [-45, 0, 5] : [30, 0, 5],
          RightLeg: hand === 'left' ? [60, 0, 0] : [20, 0, 0],
          RightArm: hand === 'right' ? (isOverarm ? [-145, 0, 25] : [-35, 0, 15]) : [35, 0, 35],
          RightForeArm: hand === 'right' ? [0, 10, 0] : [0, 35, 0],
          LeftArm: hand === 'left' ? (isOverarm ? [-145, 0, -25] : [-35, 0, -15]) : [35, 0, -35],
          LeftForeArm: hand === 'left' ? [0, -10, 0] : [0, -35, 0],
        },
      },
      {
        time: 0.72,
        hipsPosOffset: [0, 0, 0],
        rotations: {},
      },
    ],
    restPose,
    unitScale
  );
}

export function createGoalkeeperPuntClip(
  restPose: BonePoseMap,
  foot: LimbSide = 'right',
  unitScale = 1
): THREE.AnimationClip {
  const dir = foot === 'right' ? 1 : -1;
  const clipName = `GoalkeeperPunt_${foot === 'right' ? 'Right' : 'Left'}`;

  return buildClipFromKeyframes(
    clipName,
    [
      {
        time: 0.0,
        hipsPosOffset: [0, -0.04, 0],
        rotations: {
          Spine1: [10, 0, 0],
          LeftArm: [-55, 0, -20],
          LeftForeArm: [0, -70, 0],
          RightArm: [-55, 0, 20],
          RightForeArm: [0, 70, 0],
        },
      },
      {
        time: 0.25,
        hipsPosOffset: [-dir * 0.08, -0.08, 0.22],
        rotations: {
          Hips: [-8, -dir * 25, -dir * 10],
          Spine1: [5, dir * 20, -dir * 12],
          LeftUpLeg: foot === 'right' ? [-25, 0, -8] : [50, 0, 8],
          LeftLeg: foot === 'right' ? [35, 0, 0] : [90, 0, 0],
          RightUpLeg: foot === 'left' ? [-25, 0, 8] : [50, 0, -8],
          RightLeg: foot === 'left' ? [35, 0, 0] : [90, 0, 0],
          LeftArm: [-45, 0, -45],
          RightArm: [-45, 0, 45],
        },
      },
      {
        time: 0.45,
        hipsPosOffset: [0, 0.04, 0.34],
        rotations: {
          Hips: [22, dir * 30, dir * 14],
          Spine: [-18, 0, 0],
          Spine1: [-22, -dir * 25, dir * 15],
          Head: [-15, 0, 0],
          LeftUpLeg: foot === 'left' ? [-85, -10, 0] : [-10, 0, -5],
          LeftLeg: foot === 'left' ? [8, 0, 0] : [15, 0, 0],
          LeftFoot: foot === 'left' ? [30, 0, 0] : [0, 0, 0],
          RightUpLeg: foot === 'right' ? [-85, 10, 0] : [-10, 0, 5],
          RightLeg: foot === 'right' ? [8, 0, 0] : [15, 0, 0],
          RightFoot: foot === 'right' ? [30, 0, 0] : [0, 0, 0],
          LeftArm: foot === 'right' ? [45, 0, -40] : [-55, 0, -45],
          RightArm: foot === 'right' ? [-55, 0, 45] : [45, 0, 40],
        },
      },
      {
        time: 0.72,
        hipsPosOffset: [0, 0, 0],
        rotations: {},
      },
    ],
    restPose,
    unitScale
  );
}

export function createVolleyKickClip(
  restPose: BonePoseMap,
  unitScale = 1
): THREE.AnimationClip {
  return buildClipFromKeyframes(
    'VolleyKick',
    [
      { time: 0.0, hipsPosOffset: [0, 0, 0], rotations: {} },
      {
        time: 0.2,
        hipsPosOffset: [-0.08, 0.28, 0],
        rotations: {
          Hips: [10, -25, -42],
          Spine1: [10, 15, -18],
          LeftUpLeg: [-25, 0, -15],
          LeftLeg: [55, 0, 0],
          RightUpLeg: [25, 0, 35],
          RightLeg: [75, 0, 0],
          LeftArm: [-35, 0, -55],
          RightArm: [20, 0, 45],
        },
      },
      {
        time: 0.38,
        hipsPosOffset: [0.05, 0.32, 0.12],
        rotations: {
          Hips: [15, 35, -48],
          Spine1: [-10, -20, 10],
          RightUpLeg: [-78, -25, 25],
          RightLeg: [12, 0, 0],
          RightFoot: [25, 0, 0],
          LeftUpLeg: [-15, 0, -15],
          LeftLeg: [30, 0, 0],
          LeftArm: [25, 0, -45],
          RightArm: [-45, 0, 50],
        },
      },
      { time: 0.72, hipsPosOffset: [0, 0, 0], rotations: {} },
    ],
    restPose,
    unitScale
  );
}

export function createBicycleKickClip(
  restPose: BonePoseMap,
  unitScale = 1
): THREE.AnimationClip {
  return buildClipFromKeyframes(
    'BicycleKick',
    [
      { time: 0.0, hipsPosOffset: [0, 0, 0], rotations: {} },
      {
        time: 0.18,
        hipsPosOffset: [0, 0.42, -0.08],
        rotations: {
          Hips: [-55, 0, 0],
          Spine1: [-25, 0, 0],
          Head: [-25, 0, 0],
          LeftUpLeg: [-65, 0, -10],
          LeftLeg: [35, 0, 0],
          RightUpLeg: [30, 0, 10],
          RightLeg: [75, 0, 0],
          LeftArm: [-65, 0, -45],
          RightArm: [-65, 0, 45],
        },
      },
      {
        time: 0.4,
        hipsPosOffset: [0, 0.56, -0.15],
        rotations: {
          Hips: [-112, 10, 12],
          Spine1: [-20, 0, 0],
          Head: [-30, 0, 0],
          LeftUpLeg: [15, 0, -10],
          LeftLeg: [25, 0, 0],
          RightUpLeg: [-95, 0, 8],
          RightLeg: [10, 0, 0],
          RightFoot: [28, 0, 0],
          LeftArm: [-80, 0, -60],
          RightArm: [-80, 0, 60],
        },
      },
      {
        time: 0.65,
        hipsPosOffset: [0, -0.45, -0.2],
        rotations: {
          Hips: [-78, 0, 18],
          Spine1: [15, 0, 0],
          LeftUpLeg: [-25, 0, -10],
          RightUpLeg: [-35, 0, 10],
          LeftArm: [-50, 0, -35],
          RightArm: [-50, 0, 35],
        },
      },
      { time: 0.88, hipsPosOffset: [0, 0, 0], rotations: {} },
    ],
    restPose,
    unitScale
  );
}

export function createQuickPassClip(
  restPose: BonePoseMap,
  foot: LimbSide = 'right',
  unitScale = 1
): THREE.AnimationClip {
  const dir = foot === 'right' ? 1 : -1;
  const clipName = `QuickPass_${foot === 'right' ? 'Right' : 'Left'}`;

  return buildClipFromKeyframes(
    clipName,
    [
      {
        time: 0.0,
        hipsPosOffset: [0, 0, 0],
        rotations: {
          LeftArm: [8, 0, -66],
          RightArm: [8, 0, 66],
          LeftForeArm: [0, -18, 0],
          RightForeArm: [0, 18, 0],
        },
      },
      {
        time: 0.14,
        hipsPosOffset: [0, -0.02, 0],
        rotations: {
          Hips: [-3, -dir * 8, 0],
          Spine1: [4, dir * 6, 0],
          LeftUpLeg: foot === 'right' ? [-10, 0, -4] : [18, 0, -6],
          LeftLeg: foot === 'right' ? [16, 0, 0] : [35, 0, 0],
          RightUpLeg: foot === 'left' ? [-10, 0, 4] : [18, 0, 6],
          RightLeg: foot === 'left' ? [16, 0, 0] : [35, 0, 0],
          LeftArm: [-8, 0, -64],
          RightArm: [12, 0, 64],
          LeftForeArm: [0, -20, 0],
          RightForeArm: [0, 20, 0],
        },
      },
      {
        time: 0.28,
        hipsPosOffset: [0, -0.01, 0.04],
        rotations: {
          Hips: [4, dir * 10, 0],
          Spine1: [-3, -dir * 8, 0],
          LeftUpLeg: foot === 'left' ? [-32, 12, -4] : [-8, 0, -4],
          LeftLeg: foot === 'left' ? [18, 0, 0] : [12, 0, 0],
          RightUpLeg: foot === 'right' ? [-32, -12, 4] : [-8, 0, 4],
          RightLeg: foot === 'right' ? [18, 0, 0] : [12, 0, 0],
          LeftArm: [14, 0, -64],
          RightArm: [-8, 0, 64],
          LeftForeArm: [0, -20, 0],
          RightForeArm: [0, 20, 0],
        },
      },
      {
        time: 0.42,
        hipsPosOffset: [0, 0, 0],
        rotations: {
          LeftArm: [8, 0, -66],
          RightArm: [8, 0, 66],
          LeftForeArm: [0, -18, 0],
          RightForeArm: [0, 18, 0],
        },
      },
    ],
    restPose,
    unitScale
  );
}

/**
 * Generates all 21 soccer & goalkeeper AnimationClips compatible with Mixamo skeletons.
 */
export function createSoccerAnimationClips(modelScene: THREE.Object3D): THREE.AnimationClip[] {
  const restPose = captureRestPose(modelScene);
  const unitScale = detectRigUnitScale(restPose);

  return [
    createDribbleFeintClip(restPose, unitScale),
    createHeaderJumpClip(restPose, unitScale),
    createFallDownClip(restPose, unitScale),
    createKickShotClip(restPose, 'right', unitScale),
    createKickShotClip(restPose, 'left', unitScale),
    createQuickPassClip(restPose, 'right', unitScale),
    createQuickPassClip(restPose, 'left', unitScale),
    createVolleyKickClip(restPose, unitScale),
    createBicycleKickClip(restPose, unitScale),
    createGoalkeeperDiveClip(restPose, 'right', 'high', unitScale),
    createGoalkeeperDiveClip(restPose, 'left', 'high', unitScale),
    createGoalkeeperDiveClip(restPose, 'right', 'low', unitScale),
    createGoalkeeperDiveClip(restPose, 'left', 'low', unitScale),
    createGoalkeeperGetUpClip(restPose, 'right', unitScale),
    createGoalkeeperGetUpClip(restPose, 'left', unitScale),
    createGoalkeeperThrowClip(restPose, 'overarm', 'right', unitScale),
    createGoalkeeperThrowClip(restPose, 'overarm', 'left', unitScale),
    createGoalkeeperThrowClip(restPose, 'underarm', 'right', unitScale),
    createGoalkeeperThrowClip(restPose, 'underarm', 'left', unitScale),
    createGoalkeeperPuntClip(restPose, 'right', unitScale),
    createGoalkeeperPuntClip(restPose, 'left', unitScale),
  ];
}
