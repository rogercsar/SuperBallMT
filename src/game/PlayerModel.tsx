import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  CharacterAssetRole,
  KitColors,
  MODEL_PATHS,
  PERSON_HEAD_PATHS,
  UNIFORM_PATHS,
  attachUniformGLBToMannequin,
  extractHeadAndSkinFromPersonGLB,
  useModelAvailability,
} from './AssetLoader';
import { createSoccerAnimationClips } from './soccerAnimations';

export interface PlayerAnimState {
  isMoving: boolean;
  speedRatio: number;
  isKicking: boolean;
  kickFoot?: 'left' | 'right';
  kickPower?: number;
  isShortPass?: boolean;
  aerialType?: 'volley' | 'bicycle' | null;
  isThrowIn?: boolean;
  kickProgress?: number;
  isHeading?: boolean;
  headProgress?: number;
  slideProgress?: number;
  isDribbling?: boolean;
  isFalling?: boolean;
  turnLean?: number;
  gkIsDiving?: boolean;
  gkDiveSide?: 'left' | 'right';
  gkDiveHeight?: 'high' | 'low';
  gkIsGettingUp?: boolean;
  gkDistributeStyle?: 'overarm' | 'underarm' | 'punt' | null;
  celebrateMode?: 'jump' | 'dance' | null;
}

export function getSlideBlend(progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  const edge = clamped < 0.2 ? clamped / 0.2 : clamped > 0.8 ? (1 - clamped) / 0.2 : 1;
  return edge * edge * (3 - 2 * edge);
}

export interface PlayerModelProps {
  role?: CharacterAssetRole;
  kit: KitColors;
  pattern?: 'solid' | 'stripes' | 'hoops' | 'sash';
  isMoving?: boolean;
  speedRatio?: number;
  isKicking?: boolean;
  animStateRef?: React.MutableRefObject<PlayerAnimState>;
  isControlled?: boolean;
  hasBall?: boolean;
  playerName?: string;
  playerNumber?: number;
  ringColor?: string;
  scale?: number;
}

const nameTextureCache = new Map<string, THREE.CanvasTexture>();
const MAX_NAME_TEXTURES = 80;

function getNameTexture(label: string, accent: string, highlighted: boolean): THREE.CanvasTexture {
  const key = `v2|${label}|${accent}|${highlighted ? '1' : '0'}`;
  const cached = nameTextureCache.get(key);
  if (cached) {
    // Refresh insertion order for simple LRU behavior
    nameTextureCache.delete(key);
    nameTextureCache.set(key, cached);
    return cached;
  }

  if (nameTextureCache.size >= MAX_NAME_TEXTURES) {
    const oldestKey = nameTextureCache.keys().next().value;
    if (oldestKey !== undefined) {
      nameTextureCache.get(oldestKey)?.dispose();
      nameTextureCache.delete(oldestKey);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle sleek bar with accent underline
  ctx.fillStyle = highlighted ? 'rgba(232, 184, 75, 0.92)' : 'rgba(7, 24, 15, 0.62)';
  ctx.beginPath();
  ctx.roundRect(14, 10, canvas.width - 28, canvas.height - 20, 8);
  ctx.fill();

  ctx.fillStyle = highlighted ? '#ffffff' : accent;
  ctx.fillRect(22, canvas.height - 13, canvas.width - 44, 3);

  ctx.font = 'italic 800 22px "Inter", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!highlighted) {
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.lineWidth = 4;
    ctx.strokeText(label.slice(0, 16), canvas.width / 2, canvas.height / 2 - 1);
  }
  ctx.fillStyle = highlighted ? '#07180f' : '#f4f0e2';
  ctx.fillText(label.slice(0, 16), canvas.width / 2, canvas.height / 2 - 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  nameTextureCache.set(key, tex);
  return tex;
}

const NameTagSprite: React.FC<{
  name: string;
  number?: number;
  accent: string;
  highlighted: boolean;
}> = ({ name, number, accent, highlighted }) => {
  const label = number !== undefined ? `${number} ${name}` : name;
  const texture = useMemo(
    () => getNameTexture(label, accent, highlighted),
    [label, accent, highlighted]
  );

  return (
    <sprite position={[0, 2.38, 0]} scale={[1.65, 0.29, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
};

const GLTFCharacter: React.FC<{
  url: string;
  kit: KitColors;
  pattern: 'solid' | 'stripes' | 'hoops' | 'sash';
  scale: number;
  isMoving: boolean;
  speedRatio: number;
  animStateRef?: React.MutableRefObject<PlayerAnimState>;
}> = ({ url, kit, pattern, scale, isMoving, speedRatio, animStateRef }) => {
  const gltf = useGLTF(url);
  const jerseyUrl =
    pattern === 'stripes' || pattern === 'sash'
      ? UNIFORM_PATHS['sports-jersey']
      : UNIFORM_PATHS['t-shirt'];
  const jerseyGltf = useGLTF(jerseyUrl);
  const shortsGltf = useGLTF(UNIFORM_PATHS['athletic-shorts']);
  const cleatGltf = useGLTF(UNIFORM_PATHS['football-cleat']);
  const headUrl = PERSON_HEAD_PATHS[(kit.number ?? 1) % PERSON_HEAD_PATHS.length];
  const personGltf = useGLTF(headUrl);

  const headAsset = useMemo(
    () => extractHeadAndSkinFromPersonGLB(personGltf.scene, headUrl),
    [personGltf.scene, headUrl]
  );

  const animGroupRef = useRef<THREE.Group>(null);
  const currentActionRef = useRef<string>('');
  const stopHoldRef = useRef<number>(0);

  const { clonedScene, disposeUniform } = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);
    const dispose = attachUniformGLBToMannequin(
      clone,
      jerseyGltf.scene,
      shortsGltf.scene,
      cleatGltf.scene,
      kit,
      headAsset
    );
    return { clonedScene: clone, disposeUniform: dispose };
  }, [
    gltf.scene,
    jerseyGltf.scene,
    shortsGltf.scene,
    cleatGltf.scene,
    headAsset,
    kit.shirt,
    kit.shirtSecondary,
    kit.shorts,
    kit.socks,
    kit.number,
    kit.isGK,
    kit.hairColor,
    pattern,
  ]);

  useEffect(() => {
    return () => {
      disposeUniform();
    };
  }, [disposeUniform]);

  const allClips = useMemo(
    () => [...gltf.animations, ...createSoccerAnimationClips(clonedScene)],
    [gltf.animations, clonedScene]
  );

  const { actions, names } = useAnimations(allClips, animGroupRef);
  const oneShotRef = useRef<string | null>(null);
  const oneShotTimeRef = useRef<number>(0);
  const prevTriggersRef = useRef({
    kick: false,
    head: false,
    dribble: false,
    fall: false,
    gkDive: false,
    gkGetUp: false,
    gkDist: null as string | null,
  });

  const { runName, walkName, idleName } = useMemo(
    () => ({
      runName:
        names.find((n) => n.toLowerCase() === 'run') ??
        names.find((n) => n.toLowerCase().includes('run')),
      walkName: names.find((n) => n.toLowerCase().includes('walk')),
      idleName: names.find((n) => n.toLowerCase().includes('idle')) ?? names[0],
    }),
    [names]
  );

  const { armBones, rightLegBone, leftLegBone, spineBone, headBone } = useMemo(() => {
    const arms: { bone: THREE.Object3D; side: 'left' | 'right' }[] = [];
    let rightLeg: THREE.Object3D | null = null;
    let leftLeg: THREE.Object3D | null = null;
    let spine: THREE.Object3D | null = null;
    let head: THREE.Object3D | null = null;
    clonedScene.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const n = obj.name.toLowerCase();
        if (!head && n.includes('head')) head = obj;
        if (!spine && (n.includes('spine') || n.includes('chest'))) spine = obj;
        if (
          (n.includes('upperarm') || (n.includes('arm') && !n.includes('fore') && !n.includes('hand'))) &&
          (n.includes('left') || n.includes('_l') || n.includes('.l'))
        ) {
          arms.push({ bone: obj, side: 'left' });
        } else if (
          (n.includes('upperarm') || (n.includes('arm') && !n.includes('fore') && !n.includes('hand'))) &&
          (n.includes('right') || n.includes('_r') || n.includes('.r'))
        ) {
          arms.push({ bone: obj, side: 'right' });
        } else if (n.includes('rightupleg') || n.includes('upleg_r') || n.includes('upleg.r')) {
          rightLeg = obj;
        } else if (n.includes('leftupleg') || n.includes('upleg_l') || n.includes('upleg.l')) {
          leftLeg = obj;
        }
      }
    });
    const rightLegBone = rightLeg as THREE.Object3D | null;
    const leftLegBone = leftLeg as THREE.Object3D | null;
    const spineBone = spine as THREE.Object3D | null;
    const headBone = head as THREE.Object3D | null;
    return {
      armBones: arms,
      rightLegBone,
      leftLegBone,
      spineBone,
      headBone,
    };
  }, [clonedScene]);

  useEffect(() => {
    if (idleName && actions[idleName]) {
      actions[idleName]!.reset().fadeIn(0.15).play();
      currentActionRef.current = idleName;
    }
    return () => {
      Object.values(actions).forEach((a) => a?.stop());
    };
  }, [actions, idleName]);

  useFrame((_, delta) => {
    const rawMoving = animStateRef ? animStateRef.current.isMoving : isMoving;
    const spd = animStateRef ? animStateRef.current.speedRatio : speedRatio;
    const isKicking = animStateRef ? animStateRef.current.isKicking : false;
    const isHeading = animStateRef ? Boolean(animStateRef.current.isHeading) : false;
    const isDribbling = animStateRef ? Boolean(animStateRef.current.isDribbling) : false;
    const isFalling = animStateRef ? Boolean(animStateRef.current.isFalling) : false;
    const gkIsDiving = animStateRef ? Boolean(animStateRef.current.gkIsDiving) : false;
    const gkIsGettingUp = animStateRef ? Boolean(animStateRef.current.gkIsGettingUp) : false;
    const gkDistStyle = animStateRef ? animStateRef.current.gkDistributeStyle ?? null : null;
    const isThrowIn = animStateRef ? Boolean(animStateRef.current.isThrowIn) : false;

    const prevTr = prevTriggersRef.current;
    let triggerOneShot: string | null = null;
    if (gkIsDiving && !prevTr.gkDive) {
      const sideLabel = animStateRef?.current.gkDiveSide === 'left' ? 'Left' : 'Right';
      const heightLabel = animStateRef?.current.gkDiveHeight === 'low' ? 'Low' : 'High';
      triggerOneShot = `GoalkeeperDive_${sideLabel}_${heightLabel}`;
    } else if (gkIsGettingUp && !prevTr.gkGetUp) {
      const sideLabel = animStateRef?.current.gkDiveSide === 'left' ? 'Left' : 'Right';
      triggerOneShot = `GetUpFromDive_${sideLabel}`;
    } else if (gkDistStyle && gkDistStyle !== prevTr.gkDist) {
      triggerOneShot =
        gkDistStyle === 'punt'
          ? 'GoalkeeperPunt_Right'
          : gkDistStyle === 'underarm'
            ? 'GoalkeeperThrow_Underarm_Right'
            : 'GoalkeeperThrow_Overarm_Right';
    } else if (isFalling && !prevTr.fall) triggerOneShot = 'FallDown';
    else if (isHeading && !prevTr.head) triggerOneShot = 'HeaderJump';
    else if (isKicking && !prevTr.kick) {
      const aType = animStateRef?.current.aerialType;
      const isPassAnim = Boolean(animStateRef?.current.isShortPass);
      triggerOneShot =
        aType === 'bicycle'
          ? 'BicycleKick'
          : aType === 'volley'
            ? 'VolleyKick'
            : isPassAnim
              ? animStateRef?.current.kickFoot === 'left'
                ? 'QuickPass_Left'
                : 'QuickPass_Right'
              : animStateRef?.current.kickFoot === 'left'
                ? 'KickShot_Left'
                : 'KickShot_Right';
    } else if (isDribbling && !prevTr.dribble) triggerOneShot = 'DribbleFeint';

    prevTr.kick = isKicking;
    prevTr.head = isHeading;
    prevTr.dribble = isDribbling;
    prevTr.fall = isFalling;
    prevTr.gkDive = gkIsDiving;
    prevTr.gkGetUp = gkIsGettingUp;
    prevTr.gkDist = gkDistStyle;

    if (triggerOneShot && actions[triggerOneShot]) {
      const prevAct = actions[oneShotRef.current || currentActionRef.current];
      const nextAct = actions[triggerOneShot]!;
      if (prevAct && prevAct !== nextAct) prevAct.fadeOut(0.1);
      nextAct.reset();
      nextAct.setLoop(THREE.LoopOnce, 1);
      nextAct.clampWhenFinished =
        triggerOneShot === 'FallDown' || triggerOneShot.startsWith('GoalkeeperDive_');
      nextAct.enabled = true;
      const kp = animStateRef?.current.kickPower ?? 0.6;
      nextAct.timeScale =
        triggerOneShot.startsWith('KickShot_')
          ? kp < 0.4
            ? 0.92
            : kp >= 0.7
              ? 1.18
              : 1.04
          : 1;
      nextAct.setEffectiveWeight(1);
      nextAct.fadeIn(0.05).play();
      oneShotRef.current = triggerOneShot;
      oneShotTimeRef.current = 0;
    }

    if (oneShotRef.current) {
      oneShotTimeRef.current += delta;
      const activeOneShot = actions[oneShotRef.current];
      const isDive = oneShotRef.current.startsWith('GoalkeeperDive_');
      const isKickOrPass =
        oneShotRef.current.startsWith('KickShot_') ||
        oneShotRef.current.startsWith('QuickPass_') ||
        oneShotRef.current === 'VolleyKick' ||
        oneShotRef.current === 'BicycleKick';
      const finishedFall = oneShotRef.current === 'FallDown' && !isFalling;
      const finishedDive = isDive && !gkIsDiving;
      const finishedKickTimeout = isKickOrPass && oneShotTimeRef.current >= 0.55;
      const finishedOther =
        oneShotRef.current !== 'FallDown' &&
        !isDive &&
        (!activeOneShot || !activeOneShot.isRunning() || finishedKickTimeout);
      if (finishedFall && actions['GetUpFromDive_Right']) {
        const getUp = actions['GetUpFromDive_Right']!;
        activeOneShot?.fadeOut(0.1);
        getUp.reset();
        getUp.setLoop(THREE.LoopOnce, 1);
        getUp.clampWhenFinished = false;
        getUp.enabled = true;
        getUp.setEffectiveWeight(1);
        getUp.fadeIn(0.12).play();
        oneShotRef.current = 'GetUpFromDive_Right';
        oneShotTimeRef.current = 0;
      } else if (finishedFall || finishedDive || finishedOther) {
        activeOneShot?.fadeOut(0.12);
        oneShotRef.current = null;
        oneShotTimeRef.current = 0;
        currentActionRef.current = '';
      }
    }

    if (rawMoving) {
      stopHoldRef.current = 0.16;
    } else {
      stopHoldRef.current = Math.max(0, stopHoldRef.current - delta);
    }
    const moving = rawMoving || stopHoldRef.current > 0;

    let movementAction = currentActionRef.current === walkName ? walkName ?? runName : runName ?? walkName;
    if (currentActionRef.current === walkName) {
      if (spd >= 0.52 && runName) movementAction = runName;
    } else if (currentActionRef.current === runName) {
      if (spd < 0.36 && walkName) movementAction = walkName;
    } else {
      movementAction = spd < 0.45 ? walkName ?? runName : runName ?? walkName;
    }

    const target = moving && movementAction ? movementAction : idleName;
    if (!oneShotRef.current && target && target !== currentActionRef.current && actions[target]) {
      const prev = actions[currentActionRef.current];
      const next = actions[target]!;
      if (prev && prev !== next) {
        prev.fadeOut(0.16);
      }
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.fadeIn(0.16).play();
      currentActionRef.current = target;
    }

    if (!oneShotRef.current && target && actions[target] && moving) {
      actions[target]!.timeScale =
        target === walkName
          ? THREE.MathUtils.clamp(spd * 1.8, 0.75, 1.35)
          : THREE.MathUtils.clamp(spd * 1.15, 0.75, 1.55);
    }

    const slideProgress = Math.max(0, Math.min(1, animStateRef?.current.slideProgress ?? 0));
    const slidePose = getSlideBlend(slideProgress);
    if (rightLegBone && slidePose > 0) rightLegBone.rotation.x -= slidePose * 0.8;
    if (leftLegBone && slidePose > 0) leftLegBone.rotation.x += slidePose * 0.5;
    if (spineBone && slidePose > 0) spineBone.rotation.x -= slidePose * 0.45;

    if (isThrowIn && armBones.length > 0) {
      for (let i = 0; i < armBones.length; i++) {
        const { bone, side } = armBones[i];
        bone.rotation.x = -2.35;
        bone.rotation.z = side === 'left' ? -0.22 : 0.22;
      }
    } else if (animStateRef?.current.celebrateMode === 'jump' && armBones.length > 0) {
      const t = performance.now() * 0.008;
      for (let i = 0; i < armBones.length; i++) {
        const { bone, side } = armBones[i];
        bone.rotation.x = -2.1 + Math.sin(t) * 0.35;
        bone.rotation.z = side === 'left' ? -0.35 : 0.35;
      }
    } else if (animStateRef?.current.celebrateMode === 'dance' && armBones.length > 0) {
      const t = performance.now() * 0.01;
      for (let i = 0; i < armBones.length; i++) {
        const { bone, side } = armBones[i];
        bone.rotation.x = -1.1 + (side === 'left' ? Math.sin(t) : -Math.sin(t)) * 0.65;
        bone.rotation.z = (side === 'left' ? -0.45 : 0.45) + Math.cos(t) * 0.25;
      }
      if (spineBone) {
        spineBone.rotation.z = Math.sin(t) * 0.16;
      }
    } else if (slidePose > 0) {
      for (let i = 0; i < armBones.length; i++) {
        const { bone, side } = armBones[i];
        bone.rotation.x -= slidePose * 0.18;
        bone.rotation.z += (side === 'left' ? -0.24 : 0.24) * slidePose;
      }
    } else if (!moving && !oneShotRef.current) {
      const t = performance.now() * 0.001;
      if (spineBone) {
        spineBone.scale.y = 1 + Math.sin(t * 2.5) * 0.012;
      }
      if (headBone) {
        headBone.rotation.y = Math.sin(t * 1.1) * 0.14;
      }
    }
  });

  return (
    <group ref={animGroupRef} scale={scale}>
      <primitive object={clonedScene} />
    </group>
  );
};

const ProceduralMannequin: React.FC<PlayerModelProps> = ({
  kit,
  pattern = 'solid',
  isMoving = false,
  speedRatio = 1,
  isKicking = false,
  animStateRef,
  scale = 1,
}) => {
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const phaseRef = useRef(0);

  const skin = kit.skinTone ?? '#d99b72';
  const hair = kit.hairColor ?? '#1c1917';

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const moving = animStateRef ? animStateRef.current.isMoving : isMoving;
    const spd = animStateRef ? animStateRef.current.speedRatio : speedRatio;
    const kicking = animStateRef ? animStateRef.current.isKicking : isKicking;
    const throwing = animStateRef ? Boolean(animStateRef.current.isThrowIn) : false;
    const kickProgress = Math.max(0, Math.min(1, animStateRef?.current.kickProgress ?? 0.5));
    const kickPower = animStateRef?.current.kickPower ?? 0.6;
    const powerScale = 0.72 + kickPower * 0.48;
    // 4-phase biomechanical kick curve: WIND_UP (0..0.3), STRIKE (0.3..0.5), FOLLOW_THROUGH (0.5..0.8), RECOVERY (0.8..1.0)
    let kickLegAngle = 0;
    let kickTorsoPitch = 0;
    let kickArmSwing = 0;
    let kickSupportLift = 0;
    if (kicking) {
      if (kickProgress < 0.3) {
        const u = kickProgress / 0.3;
        const ease = u * u * (3 - 2 * u);
        kickLegAngle = 0.62 * powerScale * ease;
        kickTorsoPitch = -0.14 * ease;
        kickArmSwing = 0.38 * ease;
      } else if (kickProgress < 0.5) {
        const u = (kickProgress - 0.3) / 0.2;
        const easeIn = u * u;
        kickLegAngle = THREE.MathUtils.lerp(0.62 * powerScale, -0.78 * powerScale, easeIn);
        kickTorsoPitch = THREE.MathUtils.lerp(-0.14, 0.18 * powerScale, easeIn);
        kickArmSwing = THREE.MathUtils.lerp(0.38, -0.35, easeIn);
      } else if (kickProgress < 0.8) {
        const u = (kickProgress - 0.5) / 0.3;
        const easeOut = 1 - (1 - u) * (1 - u);
        kickLegAngle = THREE.MathUtils.lerp(-0.78 * powerScale, -0.98 * powerScale, easeOut);
        kickTorsoPitch = 0.18 * powerScale;
        kickArmSwing = -0.35;
        if (kickPower >= 0.7) kickSupportLift = Math.sin(u * Math.PI) * 0.05;
      } else {
        const u = (kickProgress - 0.8) / 0.2;
        const ease = u * u * (3 - 2 * u);
        kickLegAngle = THREE.MathUtils.lerp(-0.98 * powerScale, 0, ease);
        kickTorsoPitch = THREE.MathUtils.lerp(0.18 * powerScale, 0, ease);
        kickArmSwing = THREE.MathUtils.lerp(-0.35, 0, ease);
      }
    }
    const headProgress = Math.max(0, Math.min(1, animStateRef?.current.headProgress ?? 0));
    const headPose = animStateRef?.current.isHeading ? Math.sin(headProgress * Math.PI) : 0;
    const slideProgress = Math.max(0, Math.min(1, animStateRef?.current.slideProgress ?? 0));
    const slidePose = getSlideBlend(slideProgress);

    if (moving) {
      phaseRef.current += dt * (8 + spd * 7);
    } else {
      phaseRef.current += dt * 2;
    }

    const swing = moving ? Math.sin(phaseRef.current) * (0.45 + spd * 0.35) : 0;
    const idleBob = moving ? Math.abs(Math.cos(phaseRef.current)) * 0.04 : Math.sin(phaseRef.current) * 0.012;

    if (torsoRef.current) {
      torsoRef.current.position.y = 1.02 + idleBob + kickSupportLift;
      torsoRef.current.rotation.x = throwing
        ? -0.15
        : headPose > 0
          ? -0.22 * headPose
          : 0.55 * slidePose + (moving ? 0.12 : 0) + kickTorsoPitch;
    }
    if (leftArmRef.current) leftArmRef.current.rotation.x = throwing ? -2.75 : -swing * 0.85 - slidePose * 0.35 - kickArmSwing;
    if (rightArmRef.current) rightArmRef.current.rotation.x = throwing ? -2.75 : swing * 0.85 - slidePose * 0.35 + kickArmSwing;
    if (leftLegRef.current) leftLegRef.current.rotation.x = swing + slidePose * 0.55 + (kicking ? -0.22 : 0);
    if (rightLegRef.current) rightLegRef.current.rotation.x = kickLegAngle - slidePose * 1.0 - swing;
  });

  return (
    <group scale={scale}>
      <group ref={torsoRef} position={[0, 1.02, 0]}>
        <mesh castShadow receiveShadow position={[0, 0.16, 0]}>
          <boxGeometry args={[0.42, 0.52, 0.24]} />
          <meshStandardMaterial color={kit.shirt} roughness={0.55} />
        </mesh>

        {pattern === 'stripes' && (
          <>
            <mesh position={[-0.1, 0.16, 0]} castShadow>
              <boxGeometry args={[0.07, 0.525, 0.246]} />
              <meshStandardMaterial color={kit.shirtSecondary} roughness={0.55} />
            </mesh>
            <mesh position={[0.1, 0.16, 0]} castShadow>
              <boxGeometry args={[0.07, 0.525, 0.246]} />
              <meshStandardMaterial color={kit.shirtSecondary} roughness={0.55} />
            </mesh>
          </>
        )}
        {pattern === 'hoops' && (
          <mesh position={[0, 0.18, 0]} castShadow>
            <boxGeometry args={[0.426, 0.14, 0.246]} />
            <meshStandardMaterial color={kit.shirtSecondary} roughness={0.55} />
          </mesh>
        )}
        {pattern === 'sash' && (
          <mesh position={[0, 0.16, 0]} rotation={[0, 0, -0.55]} castShadow>
            <boxGeometry args={[0.1, 0.56, 0.248]} />
            <meshStandardMaterial color={kit.shirtSecondary} roughness={0.55} />
          </mesh>
        )}

        <mesh position={[0, 0.45, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.07, 0.08, 10]} />
          <meshStandardMaterial color={skin} roughness={0.6} />
        </mesh>

        <group position={[0, 0.62, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.15, 16, 16]} />
            <meshStandardMaterial color={skin} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.05, -0.02]} castShadow>
            <sphereGeometry args={[0.154, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color={hair} roughness={0.8} />
          </mesh>
        </group>

        <group ref={leftArmRef} position={[-0.27, 0.36, 0]}>
          <mesh position={[0, -0.07, 0]} castShadow>
            <boxGeometry args={[0.12, 0.18, 0.13]} />
            <meshStandardMaterial color={kit.shirt} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.27, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.04, 0.26, 10]} />
            <meshStandardMaterial color={skin} roughness={0.6} />
          </mesh>
        </group>

        <group ref={rightArmRef} position={[0.27, 0.36, 0]}>
          <mesh position={[0, -0.07, 0]} castShadow>
            <boxGeometry args={[0.12, 0.18, 0.13]} />
            <meshStandardMaterial color={kit.shirt} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.27, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.04, 0.26, 10]} />
            <meshStandardMaterial color={skin} roughness={0.6} />
          </mesh>
        </group>
      </group>

      <mesh position={[0, 0.82, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.22, 0.23]} />
        <meshStandardMaterial color={kit.shorts} roughness={0.6} />
      </mesh>

      <group ref={leftLegRef} position={[-0.11, 0.74, 0]}>
        <mesh position={[0, -0.1, 0]} castShadow>
          <cylinderGeometry args={[0.08, 0.075, 0.22, 10]} />
          <meshStandardMaterial color={kit.shorts} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.27, 0]} castShadow>
          <cylinderGeometry args={[0.065, 0.058, 0.16, 10]} />
          <meshStandardMaterial color={skin} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.49, 0]} castShadow>
          <cylinderGeometry args={[0.056, 0.048, 0.3, 10]} />
          <meshStandardMaterial color={kit.socks} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.68, 0.04]} castShadow>
          <boxGeometry args={[0.1, 0.08, 0.2]} />
          <meshStandardMaterial color="#10291b" roughness={0.4} />
        </mesh>
      </group>

      <group ref={rightLegRef} position={[0.11, 0.74, 0]}>
        <mesh position={[0, -0.1, 0]} castShadow>
          <cylinderGeometry args={[0.08, 0.075, 0.22, 10]} />
          <meshStandardMaterial color={kit.shorts} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.27, 0]} castShadow>
          <cylinderGeometry args={[0.065, 0.058, 0.16, 10]} />
          <meshStandardMaterial color={skin} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.49, 0]} castShadow>
          <cylinderGeometry args={[0.056, 0.048, 0.3, 10]} />
          <meshStandardMaterial color={kit.socks} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.68, 0.04]} castShadow>
          <boxGeometry args={[0.1, 0.08, 0.2]} />
          <meshStandardMaterial color="#10291b" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
};

function createSoftPlayerShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(2, 20, 12, 0.55)');
  grad.addColorStop(1, 'rgba(2, 20, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const contactShadowGeo = new THREE.PlaneGeometry(1.12, 1.12);
const contactShadowMat = new THREE.MeshBasicMaterial({
  map: createSoftPlayerShadowTexture(),
  transparent: true,
  depthWrite: false,
});

export const PlayerModel: React.FC<PlayerModelProps> = (props) => {
  const {
    role = 'player',
    kit,
    pattern = 'solid',
    isMoving = false,
    speedRatio = 1,
    animStateRef,
    isControlled = false,
    hasBall = false,
    playerName,
    playerNumber,
    ringColor = '#e8b84b',
    scale = 1.14,
  } = props;

  const hasGLTF = useModelAvailability(role);
  const url = MODEL_PATHS[role];

  return (
    <group>
      <mesh
        position={[0, 0.03, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={contactShadowGeo}
        material={contactShadowMat}
      />
      {hasGLTF ? (
        <Suspense fallback={<ProceduralMannequin {...props} />}>
          <GLTFCharacter
            key={`${url}-${kit.shirt}-${kit.shirtSecondary}-${kit.shorts}-${kit.socks}-${kit.number ?? 0}-${pattern}`}
            url={url}
            kit={kit}
            pattern={pattern}
            scale={scale}
            isMoving={isMoving}
            speedRatio={speedRatio}
            animStateRef={animStateRef}
          />
        </Suspense>
      ) : (
        <ProceduralMannequin {...props} />
      )}

      {playerName && (
        <NameTagSprite
          name={playerName}
          number={playerNumber}
          accent={kit.shirt}
          highlighted={isControlled || hasBall}
        />
      )}

      {(isControlled || hasBall) && (
        <group position={[0, 0.03, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.52, 0.68, 28]} />
            <meshBasicMaterial
              color={isControlled ? ringColor : '#258a55'}
              transparent
              opacity={0.92}
              side={THREE.DoubleSide}
            />
          </mesh>
          {isControlled && (
            <mesh position={[0, 3.05, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.14, 0.26, 4]} />
              <meshBasicMaterial color={ringColor} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
};
