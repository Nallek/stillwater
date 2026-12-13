import * as THREE from 'three';

export const TANK_W = 2.4;
export const TANK_H = 2.25;
export const TANK_D = 2.4;
export const GLASS_THICK = 0.046;
export const INNER_HALF_W = TANK_W * 0.5 - GLASS_THICK - 0.006;
export const INNER_HALF_D = TANK_D * 0.5 - GLASS_THICK - 0.006;
export const WATER_Y = 1.92;

export function sandHeightAt(x: number, z: number): number {
  const nx = x / INNER_HALF_W;
  const nz = z / INNER_HALF_D;

  const backSlope = (-nz * 0.5 + 0.5) * 0.16;
  const sideMound = (nx * nx) * 0.075;

  const ripples =
    Math.sin(x * 3.1 + z * 1.4) * 0.032 +
    Math.cos(x * 1.8 - z * 2.9) * 0.026 +
    Math.sin((x + z) * 4.7) * 0.012;

  return 0.21 + backSlope + sideMound + ripples;
}

export type MoodId = 'morning' | 'afternoon' | 'golden' | 'lamp';

export interface MoodConfig {
  id: MoodId;
  bgColor: string;
  fogColor: string;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fillColor: string;
  fillIntensity: number;
  waterTint: string;
  waterDeep: string;
  beamColor: string;
  causticColor: string;
  inkColor: string;
  lampOn: number;
  warmth: number;
}

export const MOODS: Record<MoodId, MoodConfig> = {
  morning: {
    id: 'morning',
    bgColor: '#efeae0',
    fogColor: '#ebe5d8',
    sunColor: '#fff8e8',
    sunIntensity: 2.35,
    sunPos: [-4.2, 6.8, 2.2],
    hemiSky: '#dfeff7',
    hemiGround: '#b59a7a',
    hemiIntensity: 1.05,
    fillColor: '#cfe6f5',
    fillIntensity: 0.72,
    waterTint: '#8cc7cc',
    waterDeep: '#4a8590',
    beamColor: '#fff9e6',
    causticColor: '#fffaf0',
    inkColor: '#2a2622',
    lampOn: 0.0,
    warmth: 0.08,
  },
  afternoon: {
    id: 'afternoon',
    bgColor: '#e9dcc6',
    fogColor: '#e5d6bd',
    sunColor: '#ffecd0',
    sunIntensity: 2.65,
    sunPos: [4.4, 6.2, 2.6],
    hemiSky: '#f7ead6',
    hemiGround: '#8d6847',
    hemiIntensity: 0.95,
    fillColor: '#c7dde6',
    fillIntensity: 0.65,
    waterTint: '#79bcc0',
    waterDeep: '#3d7982',
    beamColor: '#fff0c8',
    causticColor: '#fff5d8',
    inkColor: '#2c2118',
    lampOn: 0.0,
    warmth: 0.18,
  },
  golden: {
    id: 'golden',
    bgColor: '#dfc3a3',
    fogColor: '#d9b996',
    sunColor: '#ffbe7d',
    sunIntensity: 2.85,
    sunPos: [5.6, 3.6, 1.8],
    hemiSky: '#ffd9b0',
    hemiGround: '#6e4933',
    hemiIntensity: 0.85,
    fillColor: '#98b4c9',
    fillIntensity: 0.6,
    waterTint: '#6fa9ab',
    waterDeep: '#36616c',
    beamColor: '#ffd499',
    causticColor: '#ffe3b0',
    inkColor: '#2d1c14',
    lampOn: 0.25,
    warmth: 0.32,
  },
  lamp: {
    id: 'lamp',
    bgColor: '#26211e',
    fogColor: '#231e1b',
    sunColor: '#ffe3b3',
    sunIntensity: 2.1,
    sunPos: [1.8, 5.2, 1.2],
    hemiSky: '#58697c',
    hemiGround: '#3d2c20',
    hemiIntensity: 0.62,
    fillColor: '#50728f',
    fillIntensity: 0.45,
    waterTint: '#59a6ae',
    waterDeep: '#244d5c',
    beamColor: '#ffe0a3',
    causticColor: '#ffe8b8',
    inkColor: '#17120e',
    lampOn: 1.0,
    warmth: 0.22,
  },
};

export interface CameraPreset {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export const CAMERA_PRESETS: Record<string, CameraPreset> = {
  diorama: {
    position: new THREE.Vector3(3.45, 2.75, 3.85),
    target: new THREE.Vector3(0.0, 1.02, 0.0),
  },
  room: {
    position: new THREE.Vector3(1.15, 2.85, 5.45),
    target: new THREE.Vector3(0.15, 1.35, -0.45),
  },
  shrimp: {
    position: new THREE.Vector3(1.55, 1.48, 1.82),
    target: new THREE.Vector3(-0.18, 0.92, -0.05),
  },
  fish: {
    position: new THREE.Vector3(2.35, 1.46, 2.05),
    target: new THREE.Vector3(0.28, 1.28, 0.05),
  },
  top: {
    position: new THREE.Vector3(1.85, 3.85, 2.15),
    target: new THREE.Vector3(0.0, 1.2, 0.0),
  },
};
