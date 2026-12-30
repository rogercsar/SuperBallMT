import * as THREE from 'three';

type BonePoseMap = Map<string, { actualName: string; quat: THREE.Quaternion; pos: THREE.Vector3 }>;

interface KeyframePose {
  time: number;
  hipsPosOffset?: [number, number, number];
  rotations: Record<string, [number, number, number]>;
}

function normalizeBoneKey(name: string): string {
  return name.replace(/^mixamorig[:_]?/i, '').toLowerCase();
}

function captureRestPose(root: THREE.Object3D): BonePoseMap {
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

function buildClipFromKeyframes(
  name: string,
  keyframes: KeyframePose[],
  restPose: BonePoseMap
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
    // Mixamo rigs in cm have hips.y around 90-105; rigs in meters around 0.9-1.05
    const posScale = hipsBase.pos.y > 10 ? 100 : 1;
    const posValues: number[] = [];
    keyframes.forEach((kf) => {
      const offset = kf.hipsPosOffset ?? [0, 0, 0];
      posValues.push(
        hipsBase.pos.x + offset[0] * posScale,
        hipsBase.pos.y + offset[1] * posScale,
        hipsBase.pos.z + offset[2] * posScale
      );
    });
    tracks.push(new THREE.VectorKeyframeTrack(`${hipsBase.actualName}.position`, times, posValues));
  }

  return new THREE.AnimationClip(name, times[times.length - 1], tracks);
}

/**
 * Generates soccer-specific AnimationClips (DribbleFeint, HeaderJump, FallDown, KickShot)
 * relative to the model's neutral bind pose, compatible with Mixamo skeletons.
 */
export function createSoccerAnimationClips(modelScene: THREE.Object3D): THREE.AnimationClip[] {
  const restPose = captureRestPose(modelScene);

  const dribbleClip = buildClipFromKeyframes(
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
    restPose
  );

  const headerClip = buildClipFromKeyframes(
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
    restPose
  );

  const fallClip = buildClipFromKeyframes(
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
    restPose
  );

  const kickClip = buildClipFromKeyframes(
    'KickShot',
    [
      { time: 0.0, hipsPosOffset: [0, 0, 0], rotations: {} },
      {
        time: 0.16,
        hipsPosOffset: [-0.08, -0.06, 0],
        rotations: {
          Hips: [-10, -25, -8],
          Spine1: [8, 20, -12],
          LeftUpLeg: [-20, 0, -8],
          LeftLeg: [30, 0, 0],
          RightUpLeg: [45, 0, 10],
          RightLeg: [85, 0, 0],
          LeftArm: [-35, 0, -45],
          RightArm: [30, 0, 20],
        },
      },
      {
        time: 0.34,
        hipsPosOffset: [0.05, -0.04, 0.15],
        rotations: {
          Hips: [15, 30, 10],
          Spine1: [-15, -25, 12],
          LeftUpLeg: [-15, 0, -5],
          LeftLeg: [20, 0, 0],
          RightUpLeg: [-65, -10, 0],
          RightLeg: [10, 0, 0],
          RightFoot: [25, 0, 0],
          LeftArm: [40, 0, -30],
          RightArm: [-40, 0, 35],
        },
      },
      { time: 0.56, hipsPosOffset: [0, 0, 0], rotations: {} },
    ],
    restPose
  );

  return [dribbleClip, headerClip, fallClip, kickClip];
}
