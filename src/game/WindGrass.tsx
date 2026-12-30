import React, { Component, ReactNode, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GraphicsQuality, TurfType } from '../store/gameStore';

class GrassErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

const vertexShader = /* glsl */ `
uniform float time;
uniform float wind;
uniform float tall;
uniform float dry;
uniform vec3 root;
uniform vec3 tip;
uniform vec3 straw;
varying vec2 vUv;
varying vec3 vLocal, vWorld, vNormalW;

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

attribute vec4 blade;

void main() {
  float h = position.y;
  float s = sin(blade.z), c = cos(blade.z);
  vec3 root0 = (modelMatrix * vec4(blade.x, 0.0, blade.y, 1.0)).xyz;
  float patch1 = noise(vec3(root0.xz * 0.35, 3.0));
  float len = (0.42 + 0.34 * patch1) * blade.w * tall;
  float gust = noise(vec3(root0.x * 0.25 - time * 1.15, root0.z * 0.25 - time * 0.35, 1.0));
  float sway = (gust * 1.6 - 0.35 + 0.14 * sin(time * 5.2 + blade.z * 5.0)) * wind;
  vec2 lean = vec2(0.85, 0.3) * sway + vec2(s, c) * 0.25;
  float bend = h * h * len;
  vec3 w = root0 + vec3(c * position.x, 0.0, s * position.x) * 0.045 * (0.7 + blade.w * 0.4);
  w.xz += lean * bend;
  w.y += len * h - dot(lean, lean) * bend * 0.32;
  vUv = vec2(gust, h);
  vLocal = vec3(patch1, blade.w, blade.z);
  vWorld = w;
  vNormalW = normalize(vec3(-s * 0.7 + lean.x * h, 1.0, c * 0.7 + lean.y * h));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform float time;
uniform vec3 sun;
uniform float wind;
uniform float tall;
uniform float dry;
uniform vec3 root;
uniform vec3 tip;
uniform vec3 straw;
varying vec2 vUv;
varying vec3 vLocal, vWorld, vNormalW;

void main() {
  float h = vUv.y;
  float d = smoothstep(1.0 - dry, 1.25 - dry * 0.75, vLocal.x * 0.8 + fract(vLocal.z * 3.7) * 0.45);
  vec3 t = mix(tip, straw, d) * (0.82 + 0.25 * fract(vLocal.z * 7.1));
  vec3 c = mix(root * 0.7, t, pow(h, 0.85));
  c *= 0.65 + 0.45 * max(dot(normalize(vNormalW), sun), 0.0) + 0.22 * smoothstep(0.45, 0.85, vUv.x) * h;
  c += t * 0.25 * h * pow(max(dot(normalize(vWorld - cameraPosition), sun), 0.0), 3.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

interface WindGrassProps {
  width: number;
  length: number;
  turfType: TurfType;
  graphicsQuality: GraphicsQuality;
}

const WindGrassMesh: React.FC<WindGrassProps> = ({
  width,
  length,
  turfType,
  graphicsQuality,
}) => {
  const count = graphicsQuality === 'high' ? 24000 : graphicsQuality === 'medium' ? 12000 : 0;

  const geometry = useMemo(() => {
    if (count === 0) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [-0.5, 0, 0, 0.5, 0, 0, -0.4, 0.4, 0, 0.4, 0.4, 0, -0.24, 0.75, 0, 0.24, 0.75, 0, 0, 1, 0],
        3
      )
    );
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(new Array(7).fill([0, 0, 1]).flat(), 3)
    );
    g.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.4, 1, 0.4, 0, 0.75, 1, 0.75, 0.5, 1], 2)
    );
    g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);

    const a = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * width;
      const z = (Math.random() - 0.5) * length;
      a.set([x, z, Math.random() * 6.2832, 0.65 + Math.random() * 0.7], i * 4);
    }
    g.setAttribute('blade', new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = count;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.max(width, length));
    return g;
  }, [count, width, length]);

  const material = useMemo(() => {
    if (count === 0) return null;
    const isWorn = turfType === 'worn';
    const isStriped = turfType === 'striped';
    return new THREE.ShaderMaterial({
      name: 'WindGrass',
      uniforms: {
        time: { value: 0 },
        sun: { value: new THREE.Vector3(0.45, 0.7, 0.55).normalize() },
        wind: { value: 0.55 },
        tall: { value: isWorn ? 0.1 : 0.13 },
        dry: { value: isWorn ? 0.55 : 0.06 },
        root: { value: new THREE.Color(isWorn ? '#3f6212' : '#123a12') },
        tip: { value: new THREE.Color(isWorn ? '#84cc16' : isStriped ? '#4ade80' : '#58c942') },
        straw: { value: new THREE.Color('#ca9e3e') },
      },
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
    });
  }, [count, turfType]);

  useFrame((_, delta) => {
    if (material) {
      material.uniforms.time.value += Math.min(delta, 0.05);
    }
  });

  if (!geometry || !material) return null;

  return <mesh geometry={geometry} material={material} position={[0, 0.002, 0]} frustumCulled={false} />;
};

export const WindGrass: React.FC<WindGrassProps> = (props) => (
  <GrassErrorBoundary>
    <WindGrassMesh {...props} />
  </GrassErrorBoundary>
);
