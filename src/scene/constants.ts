import { activeHabitat } from '../game/habitats';
import * as THREE from 'three';

export type TankTier = 1 | 2 | 3;

export interface TankTierSpec {
  tier: TankTier;
  name: string;
  shortName: string;
  liters: number;
  width: number;
  height: number;
  depth: number;
  waterY: number;
  baseCap: number;
  maxCamDist: number;
  shadowHalfExtent: number;
}

export const TANK_TIERS: Record<TankTier, TankTierSpec> = {
  1: {
    tier: 1,
    name: '18L Nano Cube',
    shortName: '18L Cube',
    liters: 18,
    width: 2.4,
    height: 2.25,
    depth: 2.4,
    waterY: 1.92,
    baseCap: 10,
    maxCamDist: 8.8,
    shadowHalfExtent: 4.5,
  },
  2: {
    tier: 2,
    name: '90L Panoramic Studio',
    shortName: '90L Studio',
    liters: 90,
    width: 4.4,
    height: 2.65,
    depth: 2.5,
    waterY: 2.30,
    baseCap: 28,
    maxCamDist: 12.2,
    shadowHalfExtent: 6.2,
  },
  3: {
    tier: 3,
    name: '450L Living Wall Gallery',
    shortName: '450L Wall',
    liters: 450,
    width: 8.4,
    height: 4.05,
    depth: 2.55,
    waterY: 3.68,
    baseCap: 65,
    maxCamDist: 17.5,
    shadowHalfExtent: 8.6,
  },
};

export const GLASS_THICK = 0.046;
export let CURRENT_TANK_TIER: TankTier = 1;
export let TANK_W = TANK_TIERS[1].width;
export let TANK_H = TANK_TIERS[1].height;
export let TANK_D = TANK_TIERS[1].depth;
export let INNER_HALF_W = TANK_W * 0.5 - GLASS_THICK - 0.006;
export let INNER_HALF_D = TANK_D * 0.5 - GLASS_THICK - 0.006;
export let WATER_Y = TANK_TIERS[1].waterY;

export function tankSpec(tier: TankTier): TankTierSpec {
  const h = activeHabitat;
  const base = TANK_TIERS[tier];
  if (!h) return base;
  return { ...base, width:h.width, height:h.height, depth:h.depth, waterY:h.height-.285, liters:h.liters,
    name:h.name, shortName:h.liters.toLocaleString('en-US')+' L '+h.name, baseCap:h.baseCap,
    maxCamDist:h.ocean?h.width*2.37:base.maxCamDist,
    shadowHalfExtent:h.ocean?h.width*.74:base.shadowHalfExtent };
}

export function setTankDimensionsForTier(tier: TankTier): TankTierSpec {
  const spec = tankSpec(tier);
  CURRENT_TANK_TIER = tier;
  TANK_W = spec.width;
  TANK_H = spec.height;
  TANK_D = spec.depth;
  INNER_HALF_W = TANK_W * 0.5 - GLASS_THICK - 0.006;
  INNER_HALF_D = TANK_D * 0.5 - GLASS_THICK - 0.006;
  WATER_Y = spec.waterY;

  if (tier === 1) {
    CAMERA_PRESETS.diorama.position.set(-1.88, 2.72, 5.72);
    CAMERA_PRESETS.diorama.target.set(0.0, 1.03, 0.0);
    CAMERA_PRESETS.room.position.set(1.15, 2.85, 5.45);
    CAMERA_PRESETS.room.target.set(0.15, 1.35, -0.45);
    CAMERA_PRESETS.shrimp.position.set(1.55, 1.48, 1.82);
    CAMERA_PRESETS.shrimp.target.set(-0.18, 0.92, -0.05);
    CAMERA_PRESETS.fish.position.set(2.35, 1.46, 2.05);
    CAMERA_PRESETS.fish.target.set(0.28, 1.28, 0.05);
    CAMERA_PRESETS.top.position.set(1.85, 3.85, 2.15);
    CAMERA_PRESETS.top.target.set(0.0, 1.2, 0.0);
  } else if (tier === 2) {
    CAMERA_PRESETS.diorama.position.set(-2.50, 3.15, 6.8);
    CAMERA_PRESETS.diorama.target.set(0.0, 1.22, 0.0);
    CAMERA_PRESETS.room.position.set(1.25, 3.35, 7.65);
    CAMERA_PRESETS.room.target.set(0.1, 1.45, -0.35);
    CAMERA_PRESETS.shrimp.position.set(1.85, 1.65, 2.55);
    CAMERA_PRESETS.shrimp.target.set(-0.4, 0.95, 0.0);
    CAMERA_PRESETS.fish.position.set(2.85, 1.85, 2.85);
    CAMERA_PRESETS.fish.target.set(0.35, 1.45, 0.05);
    CAMERA_PRESETS.top.position.set(2.15, 5.15, 3.25);
    CAMERA_PRESETS.top.target.set(0.0, 1.35, 0.0);
  } else {
    // Epic Full-Wall Living Gallery framing!
    CAMERA_PRESETS.diorama.position.set(0.95, 2.95, 10.4);
    CAMERA_PRESETS.diorama.target.set(0.0, 2.02, 0.0);
    CAMERA_PRESETS.room.position.set(2.65, 2.85, 11.4);
    CAMERA_PRESETS.room.target.set(0.0, 2.0, -0.35);
    CAMERA_PRESETS.shrimp.position.set(-1.35, 1.55, 3.35);
    CAMERA_PRESETS.shrimp.target.set(-1.65, 0.92, 0.0);
    CAMERA_PRESETS.fish.position.set(2.35, 2.35, 3.85);
    CAMERA_PRESETS.fish.target.set(0.85, 2.05, 0.0);
    CAMERA_PRESETS.top.position.set(0.8, 6.85, 6.15);
    CAMERA_PRESETS.top.target.set(0.0, 2.0, 0.0);
  }
  if (activeHabitat) {
    if(activeHabitat.ocean){
      const w=spec.width,z=spec.depth*.5,y=spec.height*.5;
      const views=CAMERA_PRESETS;
      views.diorama.position.set(0,y*1.37,z+w*.96);
      views.diorama.target.set(0,y*.98,0);
      views.room.position.set(w*.42,y*1.88,z+w*1.04);
      views.room.target.set(0,y,0);
      views.shrimp.position.set(-w*.12,1.34,z+1.6);
      views.shrimp.target.set(-w*.14,.59,.14);
      views.fish.position.set(w*.17,y*1.17,z+1.74);
      views.fish.target.set(-w*.08,y*.96,.33);
      views.top.position.set(.2,w*1.13,w*.215);
      views.top.target.set(0,y*.48,0);
      return spec;
    }
    const view = CAMERA_PRESETS.diorama;
    const delta = (spec.height - TANK_TIERS[tier].height) * .5;
    const tall = activeHabitat.id === 'lantern' || activeHabitat.id === 'lotus';
    view.target.y += delta + (tall ? .13 : 0);
    view.position.y += delta;
    const clearance = {lantern:1.2, lotus:1.4, tea:.55, moon:.45, court:.85, orchard:.35, lagoon:1.08, atoll:1.25, shelf:1.3, dusk:1.24, silk:.86, ribbon:1.0, tide:1.34, prism:1.17}[activeHabitat.id] ?? 0;
    view.position.z += Math.max(0,delta*2.9) + clearance;
    CAMERA_PRESETS.top.position.y += Math.max(0,delta*2);
    CAMERA_PRESETS.room.position.z += Math.max(0,delta*2);
    CAMERA_PRESETS.fish.target.y += delta;
  }
  return spec;
}

// A meander in tank space shared by the relief and gravel deposits.
export function channelDistance(x: number, z: number): number {
  const flow = (z + INNER_HALF_D) / (2 * INNER_HALF_D);
  const width = .23 + .33 * flow;
  const centre = .17 * Math.sin(4.8 * flow + .35) - .16 * Math.cos(7.2 * flow);
  return Math.abs(x - centre * INNER_HALF_W) / (width * Math.sqrt(INNER_HALF_W));
}

export function sandHeightAt(x: number, z: number): number {
  const nx = x / Math.max(0.5, INNER_HALF_W);
  const nz = z / Math.max(0.5, INNER_HALF_D);

  const backSlope = (-nz * 0.5 + 0.5) * (CURRENT_TANK_TIER === 3 ? 0.28 : 0.16);
  const sideMound = (nx * nx) * (CURRENT_TANK_TIER === 3 ? 0.14 : 0.075);

  const ripples =
    Math.sin(x * 2.6 + z * 1.4) * 0.032 +
    Math.cos(x * 1.6 - z * 2.9) * 0.026 +
    Math.sin((x + z) * 4.2) * 0.012;

  const bank = THREE.MathUtils.smoothstep(channelDistance(x, z), .58, 1.76);
  const relief = bank * (.025 + .013 * Math.sin(x * 7.5 - z * 4.1))
    + .005 * Math.cos(z * 17.8 + Math.sin(x * 6.6) * 1.4 + x * 2.3);
  const h = activeHabitat;
  // Keep the front channel smooth enough for low clams and shells.
  // A scalloped bank behind it breaks the skyline of the reef.
  if (h?.sea) {
    const crest = THREE.MathUtils.smoothstep(-nz + .098 * Math.sin(2.6*x), .04, .84);
    const knoll = .5 + .5 * Math.cos(2.28*x + z + h.width);
    const lift = CURRENT_TANK_TIER === 3 ? .38 : .235;
    if(h.ocean)return .238+backSlope+sideMound+.16*ripples+.27*relief+crest*(.12+.36*knoll);
    return .202 + backSlope + sideMound + .58*ripples + relief + crest * (.057 + lift * knoll);
  }
  const bankLift = h?.id === 'rapids' ? .115 * Math.abs(nz) + .045 * Math.sin(3*x+z) :
    h?.id === 'moon' ? .24 * nx * nx : h?.id === 'tea' ? .09 * (1 - nx) : 0;
  return 0.202 + backSlope + sideMound + ripples + relief + bankLift;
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
    sunColor: '#fff9e8',
    sunIntensity: 2.52,
    sunPos: [-4.2, 6.8, 2.2],
    hemiSky: '#c6e6ff',
    hemiGround: '#91868a',
    hemiIntensity: 1.05,
    fillColor: '#afdcff',
    fillIntensity: 0.72,
    waterTint: '#8fd2ca',
    waterDeep: '#4a8590',
    beamColor: '#fff9e6',
    causticColor: '#fffaf0',
    inkColor: '#2a2622',
    lampOn: 0.0,
    warmth: 0.025,
  },
  afternoon: {
    id: 'afternoon',
    bgColor: '#e9dcc6',
    fogColor: '#e5d6bd',
    sunColor: '#ffecd0',
    sunIntensity: 2.49,
    sunPos: [4.4, 6.2, 2.6],
    hemiSky: '#dfeaf4',
    hemiGround: '#8d6847',
    hemiIntensity: 0.95,
    fillColor: '#bfdaec',
    fillIntensity: 0.65,
    waterTint: '#79bcc0',
    waterDeep: '#3d7982',
    beamColor: '#fff0c8',
    causticColor: '#fff5d8',
    inkColor: '#2c2118',
    lampOn: 0.0,
    warmth: 0.135,
  },
  golden: {
    id: 'golden',
    bgColor: '#dfc3a3',
    fogColor: '#d9b996',
    sunColor: '#ffbd75',
    sunIntensity: 3.0,
    sunPos: [6.4, 3.2, 1.65],
    hemiSky: '#e3d5e6',
    hemiGround: '#6e4933',
    hemiIntensity: 0.85,
    fillColor: '#8eabdb',
    fillIntensity: 0.6,
    waterTint: '#6fa9ab',
    waterDeep: '#36616c',
    beamColor: '#ffc17c',
    causticColor: '#ffe3b0',
    inkColor: '#2d1c14',
    lampOn: 0.25,
    warmth: 0.32,
  },
  lamp: {
    id: 'lamp',
    bgColor: '#26211e',
    fogColor: '#231e1b',
    sunColor: '#a1c6ff',
    sunIntensity: 0.91,
    sunPos: [1.4, 7.2, 0.84],
    hemiSky: '#7886ac',
    hemiGround: '#725044',
    hemiIntensity: 0.71,
    fillColor: '#7292c6',
    fillIntensity: 0.59,
    waterTint: '#559fae',
    waterDeep: '#244d5c',
    beamColor: '#afeaff',
    causticColor: '#ceffff',
    inkColor: '#17120e',
    lampOn: 1.0,
    warmth: 0.105,
  },
};

export interface CameraPreset {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export const CAMERA_PRESETS: Record<string, CameraPreset> = {
  diorama: {
    position: new THREE.Vector3(-1.88, 2.72, 5.72),
    target: new THREE.Vector3(0.0, 1.03, 0.0),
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
