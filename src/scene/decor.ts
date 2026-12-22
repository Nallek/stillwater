import * as THREE from 'three';
import { DecorItemId, PlaceableItemId, PlantItemId } from '../game/catalog';
import { PlacedItemRecord } from '../game/ecosystem';
import { AquascapeRig } from './aquascape';
import { isColony, isFormation, colonyIds } from '../game/reef';
import { reefModels } from './reefModels';
import { gardenModels } from './gardenModels';
import { isGardenPlant, isGardenStone, gardenPlants } from '../game/garden';
import { activeHabitat } from '../game/habitats';
import { CURRENT_TANK_TIER, INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt } from './constants';
import { disposeSubtreeGeometries, mergeGroupByMaterial } from './mergeUtils';
import { createAnubiasTexture, mineralVeins, createDriftwoodTexture, createMossTexture, createStoneTexture } from './textures';
import { WaterRig, enhanceUnderwaterMaterial, waterWaveOffset } from './water';

export interface DecorRig {
  group: THREE.Group;
  placeItemAt: (
    id: PlaceableItemId,
    x: number,
    z: number,
    rotY: number,
    animatePopIn?: boolean,
    placedIndex?: number
  ) => THREE.Vector3 | null;
  clearAndRebuild: (records: PlacedItemRecord[]) => void;
  createGhostPreview: (id: PlaceableItemId) => THREE.Group;
  createPlaceableModel: (id: PlaceableItemId, seed?: number) => THREE.Group;
  update: (time: number, plantHealth?: number) => void;
}

interface DynamicSway {
  obj: THREE.Object3D;
  baseX: number;
  baseZ: number;
  amp: number;
  speed: number;
  phase: number;
}

interface DynamicFloat {
  angle: number;
  obj: THREE.Object3D;
  bx: number;
  bz: number;
  outerR: number;
  phase: number;
}

interface PopInAnim {
  obj: THREE.Object3D;
  targetScale: number;
  progress: number;
}

// =============================================================================
// Procedural Canvas Texture Helpers (Museum-Diorama Miniature Detail)
// =============================================================================

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Wheel-thrown warm terracotta clay with fine lathe throwing rings, kiln patina,
 * subtle mineral staining, and warm iron-speckle mineral flecks.
 */
function createTerracottaClayTexture(seed: number, weathered = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 1024);
  ctx.scale(4,4);
  const rand = seededRand(seed);

  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  if (weathered) {
    baseGrad.addColorStop(0, '#c87750');
    baseGrad.addColorStop(0.55, '#b6613d');
    baseGrad.addColorStop(1, '#944a2c');
  } else {
    baseGrad.addColorStop(0, '#d38057');
    baseGrad.addColorStop(0.5, '#c46c45');
    baseGrad.addColorStop(1, '#a95533');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle kiln-fired mottling & warm terracotta patina blotches
  for (let i = 0; i < 65; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 14 + rand() * 44;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const pick = rand();
    if (pick < 0.38) {
      g.addColorStop(0, 'rgba(232, 162, 118, 0.22)');
    } else if (pick < 0.72) {
      g.addColorStop(0, 'rgba(122, 54, 29, 0.22)');
    } else if (pick < 0.9) {
      // Subtle hard-water mineral / calcium bloom
      g.addColorStop(0, 'rgba(228, 212, 190, 0.16)');
    } else {
      // Faint underwater algae patina on weathered clay
      g.addColorStop(0, weathered ? 'rgba(92, 122, 62, 0.22)' : 'rgba(116, 134, 78, 0.11)');
    }
    g.addColorStop(1, 'rgba(196, 108, 69, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine wheel-thrown horizontal pottery rings
  for (let i = 0; i < 110; i++) {
    const y = (i / 110) * 256 + (rand() - 0.5) * 1.4;
    const dark = rand() > 0.45;
    ctx.strokeStyle = dark
      ? `rgba(104, 44, 24, ${0.07 + rand() * 0.12})`
      : `rgba(240, 178, 134, ${0.06 + rand() * 0.1})`;
    ctx.lineWidth = 0.7 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + (rand() - 0.5) * 2.0, 170, y + (rand() - 0.5) * 2.0, 256, y);
    ctx.stroke();
  }

  // Tiny kiln grog & mineral iron speckles
  for (let i = 0; i < 650; i++) {
    const pick = rand();
    ctx.fillStyle =
      pick < 0.55
        ? 'rgba(84, 36, 19, 0.26)'
        : pick < 0.85
          ? 'rgba(244, 210, 178, 0.22)'
          : 'rgba(182, 196, 146, 0.16)';
    const sz = 0.8 + rand() * 1.4;
    ctx.fillRect(rand() * 256, rand() * 256, sz, sz);
  }

  // The outer wall of the lathed jar occupies only part of the UV height.
  // Hand-painted slip, with the same leaf motif on the tunnel's two rims.
  const band = (y:number, h:number, count:number) => {
    const pitch=256/count;
    ctx.fillStyle=weathered?'#393330ed':'#713226d4';
    ctx.fillRect(0,y,256,h);
    for(const edge of [y-2,y+h+1,y+1,y+h-2]) {
      ctx.fillStyle='#efbd7c';
      ctx.fillRect(0,edge,256,.94);
    }
    for(let k=0;k<count;k++) {
      const x=k*pitch;
      ctx.strokeStyle='#e5ad68';
      ctx.lineWidth=.94;
      ctx.beginPath();
      ctx.moveTo(x,y+h*.5);
      ctx.bezierCurveTo(x+pitch*.26,y+h*.19,x+pitch*.74,y+h*.81,x+pitch,y+h*.5);
      ctx.stroke();
      for(let l=0;l<3;l++) {
        const s=l%2?1:-1;
        const at=x+pitch*(.21+l*.29);
        for(const dir of [-1,1]) {
          ctx.beginPath();
          ctx.ellipse(at, y+h*(.5+.19*dir)+s*.7, pitch*.071,h*.146,dir*.49,0,Math.PI*2);
          ctx.fill();
        }
      }
      ctx.beginPath();
      ctx.arc(x,y+h*.5,1.08,0,Math.PI*2);
      ctx.fill();
    }
  };
  if(weathered) {
    band(147,39,11);
    band(86,11,12);
  } else {
    band(26,27,14);
    band(205,27,14);
  }
  for(let i=0;i<4600;i++){
    ctx.fillStyle=rand()>.5?'#81391e66':'#fec48e59';
    ctx.fillRect(rand()*256,rand()*256,rand()*.89,rand()*.77);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Vesicular porous volcanic basalt texture with dark gas pockets, warm iron-rust
 * mineral staining, and charcoal-ash variation.
 */
function createLavaRockTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(713);

  ctx.fillStyle = '#4a403e';
  ctx.fillRect(0, 0, 256, 256);

  // Broad charcoal, volcanic ash, and warm iron-rust mineral variation
  for (let i = 0; i < 75; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 12 + rand() * 38;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const pick = rand();
    if (pick < 0.36) g.addColorStop(0, 'rgba(42, 35, 34, 0.42)');
    else if (pick < 0.68) g.addColorStop(0, 'rgba(128, 72, 52, 0.32)'); // warm iron-rust
    else if (pick < 0.88) g.addColorStop(0, 'rgba(108, 98, 92, 0.26)'); // pale basalt ash
    else g.addColorStop(0, 'rgba(86, 114, 62, 0.20)'); // crevice moss stain
    g.addColorStop(1, 'rgba(74, 64, 62, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vesicular volcanic gas pockets (dark pits with subtle mineral rim catchlight)
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rx = 1.2 + rand() * 3.6;
    const ry = rx * (0.6 + rand() * 0.55);
    const ang = rand() * Math.PI;

    // Subtle upper rim highlight
    ctx.fillStyle = `rgba(146, 128, 118, ${0.18 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(x + 0.7, y + 0.8, rx * 1.12, ry * 1.12, ang, 0, Math.PI * 2);
    ctx.fill();

    // Dark recessed lava vesicle
    ctx.fillStyle = `rgba(24, 19, 18, ${0.55 + rand() * 0.32})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine basalt mineral grit
  // Rust rims around the deepest basalt pits.
  for (let i = 0; i < 54; i++) {
    const x = rand()*256, y = rand()*256, r = 2 + 5*rand();
    ctx.fillStyle = '#1b1a22b5';
    ctx.beginPath();
    ctx.ellipse(x, y, r, 0.74*r, 0.2, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = '#cc82607a';
    ctx.beginPath();
    ctx.arc(x, y, r, 0.5, 2.8);
    ctx.stroke();
  }
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(26, 22, 22, 0.35)' : 'rgba(164, 136, 116, 0.22)';
    ctx.fillRect(rand() * 256, rand() * 256, 1.2, 1.2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 1.6);
  return tex;
}

/**
 * Dried Indian Almond (Catappa) leaf texture with rich sienna-amber mottling,
 * crisp central midrib, branching lateral veins, fine reticulate veinlets, and weathered spots.
 */
function createAlmondLeafTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  const rand = seededRand(827);

  // Rich autumn sienna-amber base gradient (deeper near base & edges, warm golden-chestnut mid)
  const bg = ctx.createLinearGradient(0, 512, 0, 0);
  bg.addColorStop(0, '#7d4420');
  bg.addColorStop(0.28, '#9f5b2b');
  bg.addColorStop(0.65, '#b67139');
  bg.addColorStop(1, '#8c4b23');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  // Organic sienna, golden-ochre, and aged chestnut botanical mottling
  for (let i = 0; i < 95; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const r = 16 + rand() * 58;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const pick = rand();
    if (pick < 0.35) g.addColorStop(0, 'rgba(218, 152, 82, 0.28)');
    else if (pick < 0.72) g.addColorStop(0, 'rgba(110, 52, 22, 0.28)');
    else g.addColorStop(0, 'rgba(168, 92, 42, 0.24)');
    g.addColorStop(1, 'rgba(159, 91, 43, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Margin darkening so curled dried edges look naturally weathered
  const edgeL = ctx.createLinearGradient(0, 0, 56, 0);
  edgeL.addColorStop(0, 'rgba(72, 34, 15, 0.45)');
  edgeL.addColorStop(1, 'rgba(72, 34, 15, 0)');
  ctx.fillStyle = edgeL;
  ctx.fillRect(0, 0, 56, 512);

  const edgeR = ctx.createLinearGradient(256, 0, 200, 0);
  edgeR.addColorStop(0, 'rgba(72, 34, 15, 0.45)');
  edgeR.addColorStop(1, 'rgba(72, 34, 15, 0)');
  ctx.fillStyle = edgeR;
  ctx.fillRect(200, 0, 56, 512);

  // Subtle fine reticulate veinlets
  ctx.strokeStyle = 'rgba(84, 42, 18, 0.16)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 65; i++) {
    const sx = 24 + rand() * 208;
    const sy = 36 + rand() * 440;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rand() - 0.5) * 34, sy + (rand() - 0.5) * 28);
    ctx.stroke();
  }

  // Branching pinnate lateral veins (8 pairs arcing toward the leaf tip)
  const pairs = 8;
  for (let p = 0; p < pairs; p++) {
    const t = 0.12 + (p / (pairs - 1)) * 0.76;
    const baseY = 512 * (1 - t);
    const tipY = Math.max(18, baseY - (68 + (1 - t) * 42));
    const ctrlY = baseY - (28 + (1 - t) * 22);

    for (const side of [-1, 1]) {
      const endX = 128 + side * 124;
      const ctrlX = 128 + side * 72;

      // Vein shadow edge
      ctx.strokeStyle = 'rgba(74, 34, 14, 0.44)';
      ctx.lineWidth = 3.2 - t * 1.4;
      ctx.beginPath();
      ctx.moveTo(128, baseY + 1.5);
      ctx.quadraticCurveTo(ctrlX, ctrlY + 1.5, endX, tipY + 1.5);
      ctx.stroke();

      // Warm highlighted lateral vein ridge
      ctx.strokeStyle = 'rgba(226, 166, 98, 0.48)';
      ctx.lineWidth = 1.9 - t * 0.8;
      ctx.beginPath();
      ctx.moveTo(128, baseY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, tipY);
      ctx.stroke();
      for(let i=1;i<13;i++) {
        const f=i/14;
        const x=(1-f)**2*128+2*f*(1-f)*ctrlX+f*f*endX;
        const y=(1-f)**2*baseY+2*f*(1-f)*ctrlY+f*f*tipY;
        ctx.strokeStyle='#ffd79185';
        ctx.lineWidth=.67;
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.quadraticCurveTo(x+side*7,y-11,x+side*(3+rand()*11),y-22-rand()*18);
        ctx.stroke();
      }
    }
  }

  // Prominent central midrib tapering from petiole base (y = 512) to apex (y = 0)
  for (let s = 0; s < 48; s++) {
    const t0 = s / 48;
    const t1 = (s + 1) / 48;
    const y0 = 512 * (1 - t0);
    const y1 = 512 * (1 - t1);
    const w = 7.5 * (1 - t0 * 0.78);

    ctx.strokeStyle = 'rgba(76, 35, 14, 0.56)';
    ctx.lineWidth = w + 2.4;
    ctx.beginPath();
    ctx.moveTo(128, y0);
    ctx.lineTo(128, y1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(232, 174, 108, 0.62)';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(128, y0);
    ctx.lineTo(128, y1);
    ctx.stroke();
  }

  // Subtle weathered tannin spots
  for (let i = 0; i < 38; i++) {
    const sx = 28 + rand() * 200;
    const sy = 40 + rand() * 432;
    const sr = 2 + rand() * 6.5;
    const g = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, sr);
    g.addColorStop(0, 'rgba(62, 28, 12, 0.48)');
    g.addColorStop(0.65, 'rgba(92, 46, 20, 0.24)');
    g.addColorStop(1, 'rgba(92, 46, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Water-worn milky quartz & warm river stone texture with subtle crystalline mineral banding.
 */
function createQuartzPebbleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(941);

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#eee6d8');
  grad.addColorStop(0.5, '#e2d7c4');
  grad.addColorStop(1, '#d5c7b2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft cloudy milky-quartz internal patches
  for (let i = 0; i < 42; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 18 + rand() * 52;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const pick = rand();
    if (pick < 0.45) g.addColorStop(0, 'rgba(255, 252, 244, 0.34)');
    else if (pick < 0.78) g.addColorStop(0, 'rgba(196, 174, 144, 0.24)');
    else g.addColorStop(0, 'rgba(166, 154, 140, 0.22)');
    g.addColorStop(1, 'rgba(226, 215, 196, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sweeping crystalline mineral banding & translucent quartz veins
  for (let b = 0; b < 14; b++) {
    const y = rand() * 256;
    const wave = (rand() - 0.5) * 44;
    const bright = rand() > 0.42;
    ctx.strokeStyle = bright
      ? `rgba(255, 253, 246, ${0.24 + rand() * 0.26})`
      : `rgba(176, 152, 124, ${0.14 + rand() * 0.18})`;
    ctx.lineWidth = 1.5 + rand() * 5.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + wave, 170, y - wave * 0.7, 256, y + (rand() - 0.5) * 20);
    ctx.stroke();
  }

  // Delicate crystalline mica sparkle grains
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = rand() > 0.35 ? 'rgba(255, 252, 245, 0.36)' : 'rgba(142, 128, 112, 0.2)';
    const s = 0.8 + rand() * 1.4;
    ctx.fillRect(rand() * 256, rand() * 256, s, s);
  }

  mineralVeins(ctx, 0.28);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Parallel-veined translucent Vallisneria ribbon leaf texture with cross-septa markings.
 */
function createVallisneriaTexture(young = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 512);
  const rand = seededRand(young ? 1109 : 1043);

  const grad = ctx.createLinearGradient(0, 512, 0, 0);
  if (young) {
    grad.addColorStop(0, '#5a9442');
    grad.addColorStop(0.5, '#7ec252');
    grad.addColorStop(1, '#a9db64');
  } else {
    grad.addColorStop(0, '#41763a');
    grad.addColorStop(0.45, '#62a44c');
    grad.addColorStop(1, '#8cc85a');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 512);

  // Translucent lighter margins
  const mL = ctx.createLinearGradient(0, 0, 26, 0);
  mL.addColorStop(0, 'rgba(186, 232, 118, 0.25)');
  mL.addColorStop(1, 'rgba(186, 232, 118, 0)');
  ctx.fillStyle = mL;
  ctx.fillRect(0, 0, 26, 512);

  const mR = ctx.createLinearGradient(128, 0, 102, 0);
  mR.addColorStop(0, 'rgba(186, 232, 118, 0.25)');
  mR.addColorStop(1, 'rgba(186, 232, 118, 0)');
  ctx.fillStyle = mR;
  ctx.fillRect(102, 0, 26, 512);

  // Longitudinal monocot parallel veins
  const veinXs = [14, 28, 44, 64, 84, 100, 114];
  for (const vx of veinXs) {
    const isCenter = vx === 64;
    ctx.strokeStyle = isCenter ? 'rgba(34, 72, 30, 0.42)' : 'rgba(42, 82, 36, 0.26)';
    ctx.lineWidth = isCenter ? 3.4 : 1.6;
    ctx.beginPath();
    ctx.moveTo(vx, 0);
    ctx.lineTo(vx, 512);
    ctx.stroke();

    ctx.strokeStyle = isCenter ? 'rgba(196, 236, 130, 0.36)' : 'rgba(180, 224, 122, 0.2)';
    ctx.lineWidth = isCenter ? 1.5 : 0.9;
    ctx.beginPath();
    ctx.moveTo(vx + 1.2, 0);
    ctx.lineTo(vx + 1.2, 512);
    ctx.stroke();
  }

  // Signature subtle Vallisneria translucent cross-septa bars
  for (let y = 12; y < 504; y += 16) {
    ctx.strokeStyle = `rgba(48, 86, 38, ${0.09 + rand() * 0.08})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(8, y + (rand() - 0.5) * 3);
    ctx.lineTo(120, y + (rand() - 0.5) * 3);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Leathery veined Java Fern frond texture with bright central midrib and reticulate veins.
 */
function createJavaFernTexture(young = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 512);
  const rand = seededRand(young ? 1237 : 1201);

  const grad = ctx.createLinearGradient(0, 512, 0, 0);
  if (young) {
    grad.addColorStop(0, '#4a853c');
    grad.addColorStop(0.6, '#70b34c');
    grad.addColorStop(1, '#98cf60');
  } else {
    grad.addColorStop(0, '#366936');
    grad.addColorStop(0.55, '#4b8c44');
    grad.addColorStop(1, '#68ab50');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 192, 512);

  // Organic leathery mottling
  for (let i = 0; i < 45; i++) {
    const x = rand() * 192;
    const y = rand() * 512;
    const r = 14 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(138, 194, 88, 0.16)' : 'rgba(32, 64, 30, 0.18)');
    g.addColorStop(1, 'rgba(75, 140, 68, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Translucent pinnae and fine crenellations at the fern's margin.
  for (let p = 0; p < 35; p++) {
    const by = p*15;
    for (const side of [-1,1]) {
      ctx.beginPath();
      ctx.moveTo(96,by);
      ctx.quadraticCurveTo(96+side*45,by-4,96+side*96,by-46);
      ctx.strokeStyle = p%3 === 0 ? '#d2fb724c' : '#17381d4d';
      ctx.lineWidth = p%3 === 0 ? 2.6 : 1.25;
      ctx.stroke();
    }
  }
  // Pinnate lateral veins arcing upward
  for (let p = 0; p < 11; p++) {
    const t = 0.08 + (p / 10) * 0.82;
    const by = 512 * (1 - t);
    for (const side of [-1, 1]) {
      ctx.strokeStyle = 'rgba(28, 58, 28, 0.34)';
      ctx.lineWidth = 2.0 - t * 0.7;
      ctx.beginPath();
      ctx.moveTo(96, by);
      ctx.quadraticCurveTo(96 + side * 46, by - 24, 96 + side * 90, by - 56);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(168, 218, 114, 0.24)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(96, by - 1);
      ctx.quadraticCurveTo(96 + side * 46, by - 25, 96 + side * 90, by - 57);
      ctx.stroke();
    }
  }

  // Crisp bright-chartreuse central midrib
  ctx.strokeStyle = 'rgba(24, 52, 24, 0.48)';
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(96, 512);
  ctx.lineTo(96, 10);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(176, 224, 118, 0.58)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(96, 512);
  ctx.lineTo(96, 14);
  ctx.stroke();

  // Tiny subtle dark Java-fern sori flecks on mature fronds
  if (!young) {
    for (let i = 0; i < 22; i++) {
      const fx = 28 + rand() * 136;
      const fy = 60 + rand() * 340;
      if (Math.abs(fx - 96) < 12) continue;
      ctx.fillStyle = 'rgba(64, 46, 26, 0.34)';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.5 + rand() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Glossy veined ovate Ludwigia leaf texture transitioning naturally across tiers:
 * 'lower' (olive-bronze), 'mid' (russet-copper), and 'crown' (glowing sunlit rosy-crimson).
 */
function createLudwigiaLeafTexture(stage: 'lower' | 'mid' | 'crown'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 256);
  const rand = seededRand(stage === 'lower' ? 1409 : stage === 'mid' ? 1453 : 1499);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  if (stage === 'lower') {
    grad.addColorStop(0, '#5a6e34');
    grad.addColorStop(0.55, '#78723a');
    grad.addColorStop(1, '#985e3c');
  } else if (stage === 'mid') {
    grad.addColorStop(0, '#7c6537');
    grad.addColorStop(0.45, '#b25842');
    grad.addColorStop(1, '#cb5e4b');
  } else {
    grad.addColorStop(0, '#a84245');
    grad.addColorStop(0.45, '#d7554e');
    grad.addColorStop(1, '#ea735e');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 192, 256);

  // Subtle sunlit blush near leaf center/apex
  const blush = ctx.createRadialGradient(96, 108, 6, 96, 108, 86);
  blush.addColorStop(
    0,
    stage === 'crown'
      ? 'rgba(255, 168, 134, 0.34)'
      : stage === 'mid'
        ? 'rgba(236, 142, 98, 0.24)'
        : 'rgba(176, 194, 96, 0.22)'
  );
  blush.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, 192, 256);

  // Pinnate curving veins
  const veinStroke =
    stage === 'crown'
      ? 'rgba(255, 192, 170, 0.52)'
      : stage === 'mid'
        ? 'rgba(244, 178, 134, 0.44)'
        : 'rgba(186, 208, 114, 0.44)';
  const veinShadow =
    stage === 'crown' ? 'rgba(116, 28, 34, 0.32)' : 'rgba(64, 38, 22, 0.30)';

  for (let p = 0; p < 5; p++) {
    const t = 0.16 + (p / 4) * 0.66;
    const by = 256 * (1 - t);
    for (const side of [-1, 1]) {
      ctx.strokeStyle = veinShadow;
      ctx.lineWidth = 2.4 - t * 0.8;
      ctx.beginPath();
      ctx.moveTo(96, by + 1);
      ctx.quadraticCurveTo(96 + side * 44, by - 16, 96 + side * 84, by - 46);
      ctx.stroke();

      ctx.strokeStyle = veinStroke;
      ctx.lineWidth = 1.4 - t * 0.4;
      ctx.beginPath();
      ctx.moveTo(96, by);
      ctx.quadraticCurveTo(96 + side * 44, by - 17, 96 + side * 84, by - 47);
      ctx.stroke();
    }
  }

  // Central midrib
  ctx.strokeStyle = veinShadow;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(96, 256);
  ctx.lineTo(96, 12);
  ctx.stroke();

  ctx.strokeStyle = veinStroke;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(96, 256);
  ctx.lineTo(96, 14);
  ctx.stroke();

  // Gentle glossy organic micro-variation
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 220, 190, 0.08)' : 'rgba(60, 22, 18, 0.08)';
    ctx.beginPath();
    ctx.arc(rand() * 192, rand() * 256, 6 + rand() * 16, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Floating Frogbit lily-pad texture with sunlit chartreuse center, deep emerald outer rim,
 * and delicate radiating veins from the central petiole dimple.
 */
function createFrogbitPadTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(1619);

  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  grad.addColorStop(0, '#a8d964');
  grad.addColorStop(0.35, '#78b84e');
  grad.addColorStop(0.82, '#549642');
  grad.addColorStop(1, '#3f7934');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle organic pad mottling
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 16 + rand() * 98;
    const x = 128 + Math.cos(a) * dist;
    const y = 128 + Math.sin(a) * dist;
    const r = 8 + rand() * 22;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(182, 228, 110, 0.18)' : 'rgba(42, 86, 34, 0.16)');
    g.addColorStop(1, 'rgba(84, 150, 66, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Radiating botanical veins from the pad center
  const veinCount = 13;
  for (let i = 0; i < veinCount; i++) {
    const ang = (i / veinCount) * Math.PI * 2 + 0.18;
    const mx = 128 + Math.cos(ang + 0.08) * 66;
    const my = 128 + Math.sin(ang + 0.08) * 66;
    const ex = 128 + Math.cos(ang) * 124;
    const ey = 128 + Math.sin(ang) * 124;

    ctx.strokeStyle = 'rgba(42, 82, 34, 0.30)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(206, 240, 140, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }

  for (let ray = 0; ray < 24; ray++) {
    const a = ray*Math.PI/12;
    ctx.strokeStyle = ray%2 ? '#d8f675a0' : '#48712992';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(128,128);
    ctx.quadraticCurveTo(128 + 52*Math.cos(a-0.1),128 + 52*Math.sin(a-0.1),
      128 + 113*Math.cos(a),128 + 113*Math.sin(a));
    ctx.stroke();
  }
  // Pale golden-green central petiole dimple
  const center = ctx.createRadialGradient(128, 128, 1, 128, 128, 14);
  center.addColorStop(0, 'rgba(226, 242, 160, 0.72)');
  center.addColorStop(1, 'rgba(168, 217, 100, 0)');
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(128, 128, 14, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =============================================================================
// Sculpted 3D Geometry Builders (Zero Degenerate Triangles / Clean Normals)
// =============================================================================

/**
 * Vallisneria ribbon blade with subtle V-channel cross-section, gentle helical twist,
 * and guaranteed non-degenerate leaf tip (tip width >= 0.006).
 */
function createVallisneriaBladeGeo(
  height: number,
  width: number,
  curve: number,
  twistAmt: number
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 4, 28);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position;
  const minWFac = Math.max(0.11, 0.0065 / Math.max(width, 0.01));

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / height, 0, 1);
    const uNorm = width > 0 ? x / (width * 0.5) : 0; // -1..1

    const baseExpand = 0.68 + THREE.MathUtils.smoothstep(t, 0, 0.14) * 0.34;
    const tipTaper = Math.pow(1 - t**12, 0.16);
    const wFac = Math.max(minWFac, baseExpand * tipTaper * 1.06);

    const localX = x * wFac;
    // Gentle botanical V-channel groove along the blade center
    const channelZ = (1 - Math.abs(uNorm)) * -0.0055 * (1 - t * 0.5);
    // Helical ribbon twist
    const phase = twistAmt * 5.0;
    const twistAngle = Math.sin(t * Math.PI * 1.65 + phase) * t * 0.79 + t * phase*.72;
    const cosA = Math.cos(twistAngle);
    const sinA = Math.sin(twistAngle);

    const rx = localX * cosA - channelZ * sinA
      + curve * 0.34 * Math.sin(t*7.4 + phase) * t + .58*curve*t**3;
    const rz = localX * sinA + channelZ * cosA + Math.pow(t, 1.34) * curve
      + curve * 0.23 * Math.sin(t * 7.2 + phase) * Math.sin(t * Math.PI);
    pos.setXYZ(i, rx, y - height*0.072*Math.pow(t, 7), rz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted undulating lanceolate Java Fern frond blade with ruffled margins,
 * central midrib V-fold, and non-degenerate apex (tip width >= 0.006).
 */
function createJavaFernBladeGeo(
  height: number,
  width: number,
  curve: number,
  ruffleSeed: number
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 6, 24);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / height, 0, 1);
    const uNorm = width > 0 ? x / (width * 0.5) : 0; // -1..1

    // Lanceolate fern silhouette: slender petiole base -> broad mid-upper blade -> tapered apex
    const profile =
      t < 0.14
        ? THREE.MathUtils.lerp(0.096, 0.32, t / 0.14)
        : Math.sin(Math.pow((t - 0.08) / 0.92, 0.84) * Math.PI);
    const lobes = 1.0 + 0.065*Math.sin(t*37 + Math.sign(uNorm)*0.8 + ruffleSeed);
    const wFac = Math.max(0.035, Math.pow(Math.max(0, profile), 0.77) * lobes);

    const nx = x * wFac + width * 0.14 * Math.sin(6*t + ruffleSeed) * t;
    const midribCup = (Math.abs(uNorm) * 0.011 - 0.004) * wFac;
    const ruffle =
      Math.sin(t * Math.PI * 6.5 + ruffleSeed + Math.sign(uNorm) * 0.7) *
      Math.pow(Math.abs(uNorm), 1.6) *
      width * 0.114 *
      wFac;
    const archZ = Math.pow(t, 1.65) * curve + midribCup + ruffle
      + nx * 0.44 * Math.sin(t * 4.2 + ruffleSeed) * t;

    pos.setXYZ(i, nx, y, archZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Glossy sculpted ovate Ludwigia leaf with cupped spoon-curve, subtle arched tip,
 * and guaranteed non-degenerate base/apex (width >= 0.006).
 */
function createOvateLeafGeo(
  length: number,
  width: number,
  arch: number,
  cupDepth = 0.008
): THREE.BufferGeometry {
  const broad = width > 0.09;
  const geo = new THREE.PlaneGeometry(width, length, broad ? 10 : 4, broad ? 14 : 8);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / length, 0, 1);
    const uNorm = width > 0 ? x / (width * 0.5) : 0;

    // Classic ovate Ludwigia leaf profile: pinched base -> plump rounded mid -> soft point
    const ovate = Math.sin(Math.pow(t, 0.78) * Math.PI);
    const wFac = Math.max(0.034, Math.pow(Math.max(0, ovate), broad ? 0.56 : 0.84) * 1.05);

    const nx = x * wFac;
    // Spoon-like glossy midrib cup + gentle natural arch
    const cupZ = (uNorm * uNorm - 0.45) * cupDepth * wFac;
    const vein = broad ? Math.sin(t*31 - Math.abs(uNorm)*3.2)*0.0018*wFac : 0;
    const archZ = Math.pow(t, 1.8) * arch + cupZ + vein + 0.004 * Math.abs(uNorm)*wFac;

    pos.setXYZ(i, nx, y, archZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted cupped Frogbit pad with rounded heart-shaped petiole notch,
 * hydrophobic upturned rim, central dimple, and clean polar UV mapping.
 */
function createFrogbitPadGeo(radius: number): THREE.BufferGeometry {
  const angSegs = 32;
  const radSegs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let rIdx = 0; rIdx <= radSegs; rIdx++) {
    const rt = rIdx / radSegs;
    // Start inner ring at non-zero radius so center has zero degenerate triangles
    const rNorm = THREE.MathUtils.lerp(0.06, 1.0, rt);

    for (let aIdx = 0; aIdx <= angSegs; aIdx++) {
      const at = aIdx / angSegs;
      const theta = at * Math.PI * 2;
      // Slight organic heart-lobe undulation around the rim
      const lobe = 1.0 + Math.sin(theta * 2) * 0.06 + Math.cos(theta * 3) * 0.042;
      const notch = 0.36 * Math.exp(-Math.pow((Math.min(at, 1 - at) * 18), 1.45));
      const r = radius * rNorm * lobe * (1 - notch);
      const px = Math.cos(theta) * r * .97;
      const pz = Math.sin(theta) * r;

      // Sunken center dimple + softly cupped hydrophobic outer rim
      const cupY = -0.002 * (1 - rt) + Math.pow(rt, 2.4) * 0.0065
        + Math.sin(theta * 4) * 0.0014 * rt * rt;
      positions.push(px, cupY, pz);
      uvs.push(0.5 + (px / (radius * 2.1)), 0.5 + (pz / (radius * 2.1)));
    }
  }

  const stride = angSegs + 1;
  for (let rIdx = 0; rIdx < radSegs; rIdx++) {
    for (let aIdx = 0; aIdx < angSegs; aIdx++) {
      const a = rIdx * stride + aIdx;
      const b = (rIdx + 1) * stride + aIdx;
      const c = (rIdx + 1) * stride + (aIdx + 1);
      const d = rIdx * stride + (aIdx + 1);
      // Winding facing +Y (upward)
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Clean small center cap covering the 0.06 inner ring (using vertex 0 of inner ring + non-zero ring)
  const centerIdx = positions.length / 3;
  positions.push(0, -0.002, 0);
  uvs.push(0.5, 0.5);
  for (let aIdx = 0; aIdx < angSegs; aIdx++) {
    indices.push(centerIdx, aIdx + 1, aIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * True thick-walled hollow curved terracotta tunnel with beveled front & back rim collars,
 * subtle wheel-thrown barrel ribs, and smooth vertex-color dark interior shadow AO!
 */
function createThickTerracottaTunnelGeo(
  outerR: number,
  wallThick: number,
  length: number
): THREE.BufferGeometry {
  const innerR = outerR - wallThick;
  const halfL = length * 0.5;
  const arcSegs = 28;
  const thetaStart = -0.08;
  const thetaEnd = Math.PI + 0.08;

  // Closed (x, r, v, shade) cross-section profile around the clay wall thickness.
  // Ordered: outer barrel (-halfL -> +halfL) -> front beveled lip -> inner tunnel (+halfL -> -halfL) -> back beveled lip
  interface ProfilePt {
    x: number;
    r: number;
    v: number;
    shade: [number, number, number];
  }

  const profile: ProfilePt[] = [];

  // 1. Back outer bevel transition into outer barrel
  profile.push({ x: -halfL - 0.005, r: outerR + 0.004, v: 0.04, shade: [0.96, 0.92, 0.88] });
  profile.push({ x: -halfL + 0.008, r: outerR + 0.008, v: 0.08, shade: [1.0, 0.97, 0.94] });

  // 2. Outer barrel with subtle wheel-thrown clay ribbing
  const barrelSteps = 10;
  for (let k = 1; k < barrelSteps; k++) {
    const t = k / barrelSteps;
    const x = THREE.MathUtils.lerp(-halfL + 0.012, halfL - 0.012, t);
    const rib = Math.sin(t * Math.PI * 10) * 0.0022;
    const taper = (t - 0.5) * 0.006; // slight organic handmade flare toward front
    profile.push({
      x,
      r: outerR + rib + taper,
      v: 0.1 + t * 0.8,
      shade: [1.0, 0.98, 0.95],
    });
  }

  // 3. Flared collared beveled front rim lip
  profile.push({ x: halfL - 0.008, r: outerR + 0.011, v: 0.92, shade: [1.0, 0.98, 0.95] });
  profile.push({ x: halfL + 0.006, r: outerR + 0.007, v: 0.96, shade: [1.0, 0.96, 0.92] });
  profile.push({ x: halfL + 0.012, r: outerR - wallThick * 0.28, v: 1.0, shade: [0.92, 0.84, 0.78] });
  profile.push({ x: halfL + 0.010, r: innerR + wallThick * 0.22, v: 1.04, shade: [0.74, 0.61, 0.54] });
  profile.push({ x: halfL - 0.004, r: innerR, v: 1.08, shade: [0.52, 0.39, 0.33] });

  // 4. Inner hollow tunnel wall returning from front to back with cozy deep recessed shadow AO
  const innerSteps = 6;
  for (let k = 1; k < innerSteps; k++) {
    const t = k / innerSteps;
    const x = THREE.MathUtils.lerp(halfL - 0.012, -halfL + 0.012, t);
    // Deepest cozy shadow near the center of the tunnel
    const depth = Math.sin(t * Math.PI);
    const sr = THREE.MathUtils.lerp(0.46, 0.22, depth);
    const sg = THREE.MathUtils.lerp(0.34, 0.14, depth);
    const sb = THREE.MathUtils.lerp(0.28, 0.11, depth);
    profile.push({ x, r: innerR, v: 1.1 + t * 0.78, shade: [sr, sg, sb] });
  }

  // 5. Back beveled rim lip returning smoothly to back outer bevel
  profile.push({ x: -halfL + 0.004, r: innerR, v: 1.90, shade: [0.50, 0.37, 0.31] });
  profile.push({ x: -halfL - 0.008, r: innerR + wallThick * 0.25, v: 1.94, shade: [0.72, 0.58, 0.51] });
  profile.push({ x: -halfL - 0.010, r: outerR - wallThick * 0.25, v: 1.98, shade: [0.88, 0.78, 0.72] });
  // Close seamlessly to first point
  profile.push({ ...profile[0], v: 2.0 });

  const pCount = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= arcSegs; i++) {
    const u = i / arcSegs;
    const theta = THREE.MathUtils.lerp(thetaStart, thetaEnd, u);
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    // Slight warm sand-contact darkening right near the buried lower edges
    const edgeAO = 0.84 + 0.16 * Math.sin(THREE.MathUtils.clamp(u, 0, 1) * Math.PI);

    for (let j = 0; j < pCount; j++) {
      const pt = profile[j];
      positions.push(pt.x, pt.r * sinT, pt.r * cosT);
      uvs.push(u, pt.v);
      colors.push(pt.shade[0] * edgeAO, pt.shade[1] * edgeAO, pt.shade[2] * edgeAO);
    }
  }

  for (let i = 0; i < arcSegs; i++) {
    for (let j = 0; j < pCount - 1; j++) {
      const a = i * pCount + j;
      const b = i * pCount + (j + 1);
      const c = (i + 1) * pCount + (j + 1);
      const d = (i + 1) * pCount + j;
      // Verified outward-pointing winding on outer shell, beveled lips, and inner cavity!
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-faceted craggy volcanic basalt rock geometry with terraced strata and grounded base.
 */
function createLavaRockGeo(
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  detail = 3
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, rx>.1 ? detail+5 : detail);
  const rand=seededRand(1308+seed);
  const pores=Array.from({length:31},()=>{
    const a=rand()*Math.PI*2, h=rand()*2-1;
    const w=Math.sqrt(1-h*h);
    return {x:w*Math.cos(a),y:h,z:w*Math.sin(a),r:.012+rand()*.052};
  });
  const tint:number[]=[];
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Craggy multi-octave volcanic ridge displacement + basalt ledges
    const ridge1 = Math.abs(Math.sin(x * 3.4 + seed) * Math.cos(z * 3.1 - seed * 0.7)) * 0.22;
    const ridge2 = Math.sin(y * 5.2 + x * 2.8 + seed * 1.4) * 0.11;
    const strata = Math.sin(y * 9.5 + seed) * 0.045;
    let hollow=0;
    for(const p of pores) {
      const d=((x-p.x)**2+(y-p.y)**2+(z-p.z)**2)/p.r;
      if(d<1) hollow=Math.max(hollow,(1-d)**2);
    }
    const tone=.9+ridge2-.7*hollow+.08*y;
    tint.push(tone*(1+ridge1*.8),tone,tone*.96);
    const crag = 0.88 + ridge1 + ridge2 + strata - .13*hollow;

    // Taper slightly toward volcanic summit for spire drama
    const summitTaper = y > 0 ? 1.0 - y * 0.22 : 1.05;

    x *= rx * crag * summitTaper;
    y *= ry * (0.94 + ridge1 * 0.75 + ridge2 * 0.4 - .13*hollow);
    z *= rz * crag * summitTaper;

    // Grounded base so rock beds naturally into the sand
    if (y < -ry * 0.42) {
      y = -ry * 0.42 + (y + ry * 0.42) * 0.28;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Realistically contoured curled Indian Almond (Catappa) leaf with obovate silhouette,
 * sculpted central midrib ridge, subtle lateral vein corrugation, and curled dried margins.
 */
function createCatappaLeafGeo(seed: number): THREE.BufferGeometry {
  const width = 0.33;
  const length = 0.44;
  const geo = new THREE.PlaneGeometry(width, length, 28, 44);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    // t = 0 at petiole base (+length/2 -> -length/2); PlaneGeometry UV v=0 is at +Z after -PI/2 rotateX!
    // Wait: before rotateX(-PI/2), y=+length/2 has uv.y=1 (apex) and y=-length/2 has uv.y=0 (base).
    // After rotateX(-PI/2): (x, y, 0) -> (x, 0, -y), so uv.y=0 (base) is at z=+length/2 and uv.y=1 (apex) is at z=-length/2!
    const t = THREE.MathUtils.clamp((length * 0.5 - lz) / length, 0, 1); // 0 = base (uv.y=0), 1 = apex (uv.y=1)
    const uNorm = lx / (width * 0.5); // -1..1

    // Authentic obovate Terminalia catappa shape: narrow petiole base -> wide upper belly -> pointed drip-tip
    const obovate = Math.sin(Math.pow(t, 1.24) * Math.PI) * (0.82 + 0.26 * Math.sin(t * Math.PI * 0.9));
    const edge = Math.abs(uNorm)**4;
    const bites = uNorm>0 ? .15*Math.exp(-((t-.56)**2)/.00046) : .19*Math.exp(-((t-.34)**2)/.00059);
    const wFac = Math.max(.012,obovate)**.73;
    const nx = lx*wFac*(.86+edge*(.023*Math.sin(t*54+uNorm*7)-bites))
      + .014*Math.sin(t*5.8)*wFac;

    // Prominent sculpted central midrib ridge + subtle pinnate vein corrugation
    const midribRidge = Math.exp(-Math.abs(uNorm) * 11.5) * 0.012 * (1 - t * 0.55);
    const lateralRibs = Math.sin(t * Math.PI * 13 - Math.abs(uNorm) * 3.8) * 0.0028 * wFac;

    // Organic curled margins + gentle dried-leaf lengthwise twist & upturned tip
    const marginCurl = Math.abs(uNorm)**2.36 * wFac * (.036 + .025*Math.sin(t*8.3+uNorm*1.83));
    const lengthwiseArch =
      Math.sin(t * Math.PI * 1.45 + seed * 0.4) * 0.016 + Math.pow(t, 2.8) * 0.024;
    const edgeRipple = Math.sin(t * Math.PI * 4.2 + seed + uNorm * 1.6) * 0.0075 * Math.abs(uNorm)*wFac;

    const ny = Math.max(0.0, marginCurl + lengthwiseArch + midribRidge + lateralRibs + edgeRipple);
    pos.setXYZ(i, nx, ny, lz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * True thick-walled earthenware amphora LatheGeometry with foot ring, gracefully ribbed belly,
 * collared rim lip, and deep recessed hollow interior with smooth vertex-color shadow AO.
 */
function createThickAmphoraGeo(): THREE.BufferGeometry {
  interface AmphoraPt {
    r: number;
    y: number;
    shade: [number, number, number];
  }

  const profile: AmphoraPt[] = [
    // Foot base & pedestal ring (non-zero center radius >= 0.006 for zero degenerate poles)
    { r: 0.006, y: -0.152, shade: [0.80, 0.72, 0.68] },
    { r: 0.044, y: -0.150, shade: [0.84, 0.76, 0.72] },
    { r: 0.048, y: -0.141, shade: [0.90, 0.84, 0.80] },
    { r: 0.040, y: -0.132, shade: [0.86, 0.80, 0.76] },
    // Gracefully ribbed wheel-thrown amphora belly
    { r: 0.072, y: -0.112, shade: [0.95, 0.91, 0.88] },
    { r: 0.098, y: -0.088, shade: [0.98, 0.95, 0.92] },
    { r: 0.116, y: -0.060, shade: [1.0, 0.98, 0.95] },
    { r: 0.114, y: -0.046, shade: [0.96, 0.93, 0.90] }, // subtle rib groove
    { r: 0.127, y: -0.022, shade: [1.0, 0.99, 0.96] },
    { r: 0.125, y: -0.006, shade: [0.96, 0.93, 0.90] }, // subtle rib groove
    { r: 0.128, y: 0.016, shade: [1.0, 0.99, 0.96] },
    { r: 0.119, y: 0.046, shade: [1.0, 0.98, 0.95] },
    { r: 0.101, y: 0.074, shade: [0.98, 0.95, 0.92] },
    // Subtle decorative shoulder ridge
    { r: 0.086, y: 0.092, shade: [0.94, 0.89, 0.85] },
    { r: 0.064, y: 0.114, shade: [0.98, 0.95, 0.92] },
    { r: 0.054, y: 0.138, shade: [0.96, 0.92, 0.89] },
    // Flared collared rim lip
    { r: 0.066, y: 0.156, shade: [1.0, 0.98, 0.95] },
    { r: 0.077, y: 0.168, shade: [1.0, 0.99, 0.96] },
    { r: 0.075, y: 0.178, shade: [1.0, 0.98, 0.95] },
    { r: 0.062, y: 0.181, shade: [0.94, 0.88, 0.84] },
    // Rounded inner throat edge descending into deep hollow interior
    { r: 0.050, y: 0.174, shade: [0.74, 0.62, 0.56] },
    { r: 0.044, y: 0.150, shade: [0.48, 0.36, 0.31] },
    { r: 0.046, y: 0.120, shade: [0.30, 0.21, 0.17] },
    { r: 0.068, y: 0.072, shade: [0.18, 0.12, 0.10] },
    { r: 0.088, y: 0.010, shade: [0.13, 0.08, 0.07] },
    { r: 0.068, y: -0.055, shade: [0.11, 0.07, 0.06] },
    { r: 0.008, y: -0.085, shade: [0.10, 0.06, 0.05] },
  ];

  const lathePts = profile.map((p) => new THREE.Vector2(p.r, p.y));
  const segs = 28;
  const geo = new THREE.LatheGeometry(lathePts, segs);

  // Assign matching vertex colors per profile ring for natural hollow interior shadow AO
  const pos = geo.attributes.position;
  const pLen = profile.length;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const pIdx = i % pLen;
    const sh = profile[pIdx].shade;
    colors[i * 3] = sh[0];
    colors[i * 3 + 1] = sh[1];
    colors[i * 3 + 2] = sh[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Water-worn smooth river quartz pebble with flattened sand-resting belly.
 */
function createQuartzPebbleGeo(
  rx: number,
  ry: number,
  rz: number,
  seed: number
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1,rx>.1?32:18,rx>.1?22:12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const n =
      Math.sin(x * 2.2 + seed) * 0.075 +
      Math.cos(y * 2.5 - seed * 1.2) * 0.055 +
      Math.sin(z * 2.1 + seed * 1.8) * 0.065;
    const sc = 1.0 + n;

    x *= rx * sc;
    y *= ry * sc;
    z *= rz * sc;

    if (y < -ry * 0.34) {
      y = -ry * 0.34 + (y + ry * 0.34) * 0.32;
    }

    pos.setXYZ(i, x, y, z);
  }
  // Continuous water-worn highlights, including across the UV seam.
  for(let i=0;i<pos.count;i++){
    const n=new THREE.Vector3(pos.getX(i)/(rx*rx),pos.getY(i)/(ry*ry),pos.getZ(i)/(rz*rz)).normalize();
    geo.attributes.normal.setXYZ(i,n.x,n.y,n.z);
  }
  return geo;
}

/**
 * Organic pillowy velvet moss cushion puff with soft lobing and flattened base.
 */
function createMossPuffGeo(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const lobe =
      1.0 +
      Math.sin(vx * 26 + seed) * 0.09 +
      Math.cos(vz * 24 - seed * 1.3) * 0.09 +
      Math.sin((vx + vz) * 18 + seed * 0.7) * 0.05;
    const ny = vy < 0 ? vy * 0.38 : vy * 0.56;
    pos.setXYZ(i, vx * lobe * 1.22, ny * lobe, vz * lobe * 1.12);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Manages dynamically placed plants & charming decorations inside the 3D tank!
 * Every placed decoration registers its solid collider into aquascape.colliders
 * and pops in with a cozy spring scale animation.
 */
interface MossPatch {
  centre: THREE.Vector3;
  radius: number;
  up: THREE.Vector3;
  surface: THREE.Object3D[];
}

function mossFronds(cushion: THREE.Group, index: number, patch?: MossPatch) {
  // Root each spray on the sculpted cushion. All stems and opposite leaflets
  // share a single vertex-colored mesh, including across settled patches.
  const positions: number[] = [], colors: number[] = [];
  const rand = seededRand(index * 461 + 733);
  const ray = new THREE.Raycaster();
  const base = new THREE.Color('#2a6129');
  const light = new THREE.Color();
  const tint = new THREE.Color();
  const blade = (root: THREE.Vector3, end: THREE.Vector3, span: THREE.Vector3, tone: number) => {
    const mid = root.clone().lerp(end, 0.44);
    const left = mid.clone().sub(span), right = mid.clone().add(span);
    mid.y += 0.0015;
    for (const p of [root, left, right, right, left, end]) {
      positions.push(p.x, p.y, p.z);
      tint.copy(base).lerp(light, p === end ? 1 : p === root ? tone*0.55 : tone);
      colors.push(tint.r, tint.g, tint.b);
    }
  };
  cushion.updateMatrixWorld(true);
  const orientation = cushion.getWorldQuaternion(new THREE.Quaternion());
  const count=patch ? Math.round(1150*patch.radius) : 520;
  const around = new THREE.Vector3();
  for (let i=0;i<count;i++) {
    const a = i*2.39996, elevation = 1.52*(i+.5)/count;
    const out = new THREE.Vector3(Math.cos(a)*Math.sin(elevation), Math.cos(elevation), Math.sin(a)*Math.sin(elevation));
    if(patch) {
      // Cast against the finished hard surface, in the prop's own frame.
      // The shoots stay attached through rotation and subsequent batching.
      const radius=patch.radius*Math.sqrt((i+.25)/count)*(.77+.33*rand());
      out.copy(patch.up);
      around.set(out.y*Math.cos(a),out.x*Math.cos(a),Math.sin(a));
      ray.ray.origin.copy(patch.centre).addScaledVector(around,radius).addScaledVector(out,.13);
      ray.far=.255;
    } else {
      ray.ray.origin.copy(out).multiplyScalar(.22);
    }
    ray.ray.origin.applyMatrix4(cushion.matrixWorld);
    ray.ray.direction.copy(out).negate().applyQuaternion(orientation);
    const hit = ray.intersectObjects(patch?.surface ?? cushion.children,false)[0];
    if (!hit) continue;
    const start = cushion.worldToLocal(hit.point).addScaledVector(out,patch?-.002:-.006);
    const h = patch ? (.014+rand()*.022)*(1-.45*i/count) : .034 + rand()*.046;
    const az = a + rand()*2.1-1;
    const stem = out.clone().multiplyScalar(.62*h);
    stem.x+=Math.cos(az)*h*.33;
    stem.y+=h*(.18+rand()*.45);
    stem.z+=Math.sin(az)*h*.33;
    const across = new THREE.Vector3(-Math.sin(az),0,Math.cos(az));
    const width = new THREE.Vector3().crossVectors(stem,across).normalize().multiplyScalar(.0037);
    light.setHSL(.202+rand()*.09,.62+rand()*.24,.38+rand()*.21,THREE.SRGBColorSpace);
    blade(start,start.clone().add(stem),across.clone().multiplyScalar(.0018),.68);
    const pairs=patch ? 5 : 10;
    for(let j=0;j<pairs;j++){
      const root=start.clone().addScaledVector(stem,.06+j*.85/pairs);
      const tip=root.clone().addScaledVector(stem,.22+rand()*.14)
        .addScaledVector(across, (j%2 ? -1 : 1)*(.009+.011*rand())*(1-j*.058)*(patch?.52:1));
      tip.y+=.004;
      blade(root,tip,width,.38+j*.064);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

export function createDecorSystem(aquascape: AquascapeRig, waterRig: WaterRig): DecorRig {
  const group = new THREE.Group();
  // Cross-tank static & GPU-swaying aquascape batch container (collapses 50+ placed items into ~16 draw calls!)
  const settledGroup = new THREE.Group();
  group.add(settledGroup);
  let batchDirty = false;
  const garden = gardenModels(waterRig);
  const reef = reefModels(waterRig);
  const sways: DynamicSway[] = [];
  const floats: DynamicFloat[] = [];
  const popIns: PopInAnim[] = [];
  const livingPlants: THREE.Object3D[] = [];

  // Procedural botanical & mineral textures
  const mossTex = createMossTexture();
  const terracottaTex = createTerracottaClayTexture(317, false);
  const amphoraTex = createTerracottaClayTexture(461, true);
  const lavaTex = createLavaRockTexture();
  const almondLeafTex = createAlmondLeafTexture();
  const quartzTex = createQuartzPebbleTexture();
  const vallisTex = createVallisneriaTexture(false);
  const vallisYoungTex = createVallisneriaTexture(true);
  const fernTex = createJavaFernTexture(false);
  const fernYoungTex = createJavaFernTexture(true);
  const ludwigiaLowerTex = createLudwigiaLeafTexture('lower');
  const ludwigiaMidTex = createLudwigiaLeafTexture('mid');
  const ludwigiaCrownTex = createLudwigiaLeafTexture('crown');
  const frogbitPadTex = createFrogbitPadTexture();

  // Layered multi-tone moss materials
  const frondMat = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, emissive: 0x183303, emissiveIntensity: .45,
  });
  enhanceUnderwaterMaterial(frondMat, waterRig.causticUniforms, 0.4);
  const mossDarkMat = new THREE.MeshStandardMaterial({
    map: mossTex,
    color: '#64a34f',
    roughness: 0.94,
  });
  enhanceUnderwaterMaterial(mossDarkMat, waterRig.causticUniforms, 0.72);

  const mossMat = new THREE.MeshStandardMaterial({
    map: mossTex,
    color: '#9edd66',
    roughness: 0.89,
  });
  enhanceUnderwaterMaterial(mossMat, waterRig.causticUniforms, 0.88);

  const mossBrightMat = new THREE.MeshStandardMaterial({
    map: mossTex,
    side: THREE.DoubleSide,
    color: '#d1fe70',
    roughness: 0.84,
  });
  enhanceUnderwaterMaterial(mossBrightMat, waterRig.causticUniforms, 0.98);

  // Veined aquatic plant materials (with lightweight GPU vertex-shader current sway!)
  const vallisMat = new THREE.MeshStandardMaterial({
    map: vallisTex,
    color: '#ffffff',
    roughness: 0.52,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(vallisMat, waterRig.causticUniforms, 0.58, 0.036);

  const vallisYoungMat = new THREE.MeshStandardMaterial({
    map: vallisYoungTex,
    color: '#ffffff',
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(vallisYoungMat, waterRig.causticUniforms, 0.65, 0.032);

  const crownMat = new THREE.MeshStandardMaterial({
    color: '#889a5c',
    roughness: 0.84,
  });
  enhanceUnderwaterMaterial(crownMat, waterRig.causticUniforms, 0.4);

  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    emissiveMap: fernTex, emissive: '#adfd73', emissiveIntensity: 0.19,
    color: '#ffffff',
    roughness: 0.56,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(fernMat, waterRig.causticUniforms, 0.52, 0.026);

  const fernYoungMat = new THREE.MeshStandardMaterial({
    map: fernYoungTex,
    color: '#ffffff',
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(fernYoungMat, waterRig.causticUniforms, 0.6, 0.024);

  const rhizomeMat = new THREE.MeshStandardMaterial({
    color: '#4f412b',
    roughness: 0.9,
  });
  enhanceUnderwaterMaterial(rhizomeMat, waterRig.causticUniforms, 0.35);

  const ludwigiaStemMat = new THREE.MeshStandardMaterial({
    color: '#955644',
    roughness: 0.56,
  });
  enhanceUnderwaterMaterial(ludwigiaStemMat, waterRig.causticUniforms, 0.52, 0.028);
  const ludwigiaNodeMat = ludwigiaStemMat;

  const ludwigiaLowerMat = new THREE.MeshStandardMaterial({
    map: ludwigiaLowerTex,
    color: '#ffffff',
    roughness: 0.46,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(ludwigiaLowerMat, waterRig.causticUniforms, 0.55, 0.028);

  const ludwigiaMidMat = new THREE.MeshStandardMaterial({
    map: ludwigiaMidTex,
    emissiveMap: ludwigiaMidTex, emissive: '#ff845a', emissiveIntensity: 0.18,
    color: '#ffffff',
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(ludwigiaMidMat, waterRig.causticUniforms, 0.65, 0.028);

  const ludwigiaCrownMat = new THREE.MeshStandardMaterial({
    map: ludwigiaCrownTex,
    emissiveMap: ludwigiaCrownTex, emissive: '#ff754a', emissiveIntensity: 0.22,
    color: '#ffffff',
    roughness: 0.36,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(ludwigiaCrownMat, waterRig.causticUniforms, 0.78, 0.028);

  const frogbitPadMat = new THREE.MeshStandardMaterial({
    map: frogbitPadTex,
    bumpMap: frogbitPadTex,
    bumpScale: 0.004,
    color: '#ffffff',
    roughness: 0.44,
    side: THREE.DoubleSide,
  });

  const frogbitBabyMat = new THREE.MeshStandardMaterial({
    map: frogbitPadTex,
    color: '#d4f29e',
    roughness: 0.4,
    side: THREE.DoubleSide,
  });

  const pearlMat = new THREE.MeshStandardMaterial({
    color: '#c4f8df', roughness: 0.12, transparent: true, opacity: 0.7, depthWrite: false,
  });
  const frogbitRootMat = new THREE.MeshStandardMaterial({
    color: '#a9a468',
    roughness: 0.85,
    transparent: true,
    opacity: 0.72,
  });

  // Upgraded decoration materials
  const terracottaHideMat = new THREE.MeshStandardMaterial({
    map: terracottaTex,
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.8,
  });
  enhanceUnderwaterMaterial(terracottaHideMat, waterRig.causticUniforms, 0.78);

  const amphoraMat = new THREE.MeshStandardMaterial({
    map: amphoraTex,
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.82,
  });
  enhanceUnderwaterMaterial(amphoraMat, waterRig.causticUniforms, 0.76);

  const amphoraHandleMat = new THREE.MeshStandardMaterial({
    color: '#ad5739',
    roughness: 0.82,
  });
  enhanceUnderwaterMaterial(amphoraHandleMat, waterRig.causticUniforms, 0.76);

  const caveShadowMat = new THREE.MeshStandardMaterial({
    color: '#2e1b13',
    roughness: 0.98,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  const lavaMat = new THREE.MeshStandardMaterial({
    map: lavaTex,
    vertexColors:true,
    bumpMap: lavaTex,
    bumpScale: 0.014,
    color: '#ffffff',
    roughness: 0.93,
  });
  enhanceUnderwaterMaterial(lavaMat, waterRig.causticUniforms, 0.68);

  const leafBotanicalMat = new THREE.MeshStandardMaterial({
    map: almondLeafTex,
    bumpMap: almondLeafTex,
    bumpScale: 0.007,
    color: '#ffffff',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(leafBotanicalMat, waterRig.causticUniforms, 0.82);

  const petioleMat = new THREE.MeshStandardMaterial({
    color: '#5f371b',
    roughness: 0.88,
  });
  enhanceUnderwaterMaterial(petioleMat, waterRig.causticUniforms, 0.5);

  const quartzMilkyMat = new THREE.MeshStandardMaterial({
    map: quartzTex,
    color: '#f5eee0',
    roughness: 0.46,
  });
  enhanceUnderwaterMaterial(quartzMilkyMat, waterRig.causticUniforms, 1.05);

  const quartzWarmMat = new THREE.MeshStandardMaterial({
    map: quartzTex,
    color: '#e5cfb4',
    roughness: 0.54,
  });
  enhanceUnderwaterMaterial(quartzWarmMat, waterRig.causticUniforms, 0.95);

  const quartzRiverMat = new THREE.MeshStandardMaterial({
    map: quartzTex,
    color: '#c4b8a6',
    roughness: 0.64,
  });
  enhanceUnderwaterMaterial(quartzRiverMat, waterRig.causticUniforms, 0.86);

  const woodTex = createDriftwoodTexture();
  const stoneTex = createStoneTexture();

  // Sculpted organic tapered wood branch geometry with fluted bark furrows, flared roots,
  // and rounded watertight weathered tips (zero flat open pipe cuts!)
  function createTaperedWoodGeo(
    curve: THREE.CatmullRomCurve3,
    segs: number,
    radSegs: number,
    rStart: number,
    rEnd: number,
    ridgeAmp = 0.095,
    twist = 4.2,
    flareStart = 0.28,
    flareEnd = 0.0
  ): THREE.BufferGeometry {
    const frames = curve.computeFrenetFrames(segs, false);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPointAt(t);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      let baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.82));
      if (flareStart > 0 && t < 0.22) {
        baseR *= 1 + Math.pow(1 - t / 0.22, 2) * flareStart;
      }
      if (flareEnd > 0 && t > 0.78) {
        baseR *= 1 + Math.pow((t - 0.78) / 0.22, 2) * flareEnd;
      }

      for (let j = 0; j <= radSegs; j++) {
        const u = j / radSegs;
        const theta = u * Math.PI * 2;
        const furrow =
          1.0 +
          Math.sin(theta * 3.0 + t * twist) * ridgeAmp +
          Math.cos(theta * 5.0 - t * twist * 1.4) * (ridgeAmp * 0.45);
        const r = Math.max(.0015,baseR * furrow * (1+.072*Math.sin(9*theta+t*4)));
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        positions.push(
          p.x + r * (c * N.x + s * B.x),
          p.y + r * (c * N.y + s * B.y),
          p.z + r * (c * N.z + s * B.z)
        );
        uvs.push(u,t);
      }
    }

    const stride = radSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        // Outward-facing winding so sunlit top faces & caustics illuminate cleanly!
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    // Rounded watertight weathered tip caps at start & end
    const p0 = curve.getPointAt(0);
    const t0 = curve.getTangentAt(0).normalize();
    const startCap = positions.length / 3;
    positions.push(p0.x - t0.x * rStart * 0.35, p0.y - t0.y * rStart * 0.35, p0.z - t0.z * rStart * 0.35);
    uvs.push(0.5, 0);
    for (let j = 0; j < radSegs; j++) {
      indices.push(startCap, j + 1, j);
    }

    const p1 = curve.getPointAt(1);
    const t1 = curve.getTangentAt(1).normalize();
    const endCap = positions.length / 3;
    const lastRow = segs * stride;
    positions.push(p1.x + t1.x * rEnd * 0.55, p1.y + t1.y * rEnd * 0.55, p1.z + t1.z * rEnd * 0.55);
    uvs.push(0.5, 1);
    for (let j = 0; j < radSegs; j++) {
      indices.push(endCap, lastRow + j, lastRow + j + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  const driftwoodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    bumpMap: woodTex,
    bumpScale: 0.007,
    color: '#ffe2b2', // Warm sunlit chestnut bark!
    roughness: 0.78,
    metalness: 0.02,
  });
  enhanceUnderwaterMaterial(driftwoodMat, waterRig.causticUniforms, 0.85);

  const riverStoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: '#b1cbd5',
    roughness: 0.74,
    metalness: 0.02,
  });
  enhanceUnderwaterMaterial(riverStoneMat, waterRig.causticUniforms, 0.9);

  const anubiasStalk = new THREE.MeshStandardMaterial({ color: '#698734', roughness: 0.66 });
  enhanceUnderwaterMaterial(anubiasStalk, waterRig.causticUniforms, 0.46, 0.018);

  const anubiasMat = new THREE.MeshStandardMaterial({
    map: createAnubiasTexture(),
    color: '#ffffff',
    roughness: 0.36,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(anubiasMat, waterRig.causticUniforms, 0.58, 0.018);

  function addSettledPiece(obj: THREE.Object3D, animate: boolean) {
    settledGroup.add(obj);
    batchDirty = true;
    registerPopIn(obj, 1, animate, false);
  }

  function flushStaticBatch() {
    if (!batchDirty || popIns.length > 0) return;
    batchDirty = false;
    mergeGroupByMaterial(settledGroup, { disposeSources: true });
  }

  // Shared reusable thick terracotta & amphora geometries
  const thickTerracottaGeo = createThickTerracottaTunnelGeo(0.172, 0.032, 0.34);
  thickTerracottaGeo.userData.shared = true;
  const thickAmphoraGeo = createThickAmphoraGeo();
  thickAmphoraGeo.userData.shared = true;
  function mossOn(surfaceGroup: THREE.Group, seed: number, patches: number[][], sideways=false) {
    const surface = surfaceGroup.children.slice();
    const up = sideways ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0);
    for(const [i,[x,y,z,radius]] of patches.entries()) {
      const geo = mossFronds(surfaceGroup, seed+i, {centre:new THREE.Vector3(x,y,z),radius,up,surface});
      if(!geo.attributes.position.count) {geo.dispose(); continue;}
      const shoots = new THREE.Mesh(geo,frondMat);
      shoots.userData.skipOutline=true;
      shoots.receiveShadow=true;
      surfaceGroup.add(shoots);
    }
  }

  let placementSerial = 0;
  let currentPlacedIndex = 0;

  const plantHitMat = new THREE.MeshBasicMaterial({ visible: false });
  function addAddedPlantHit(plantSpeciesId: string, x: number, y: number, z: number, radius: number) {
    const hit = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), plantHitMat);
    hit.position.set(x, y, z);
    hit.userData.plantId = plantSpeciesId;
    hit.userData.placedItemId = plantSpeciesId;
    hit.userData.placedIndex = currentPlacedIndex;
    hit.userData.skipOutline = true;
    group.add(hit);
    aquascape.plantPickables.push(hit);
  }

  const _tmpBox = new THREE.Box3();
  const _tmpCenter = new THREE.Vector3();
  const _tmpSize = new THREE.Vector3();
  function recordPlacedBox(id: string, obj: THREE.Object3D, surfaceOnly = false, padXZ = 0.02) {
    obj.scale.setScalar(1);
    obj.updateMatrixWorld(true);
    _tmpBox.setFromObject(obj);
    const box = _tmpBox.clone();
    box.min.x -= padXZ;
    box.max.x += padXZ;
    box.min.z -= padXZ;
    box.max.z += padXZ;
    aquascape.placedBoxes.push({ id, bounds: _tmpBox.clone(), box, surfaceOnly });

    // Invisible click hitbox matching this placed plant or ornament for Move / Remove / Inspect!
    _tmpBox.getCenter(_tmpCenter);
    _tmpBox.getSize(_tmpSize);
    const hitGeo = new THREE.BoxGeometry(
      Math.max(0.16, _tmpSize.x),
      Math.max(0.14, _tmpSize.y),
      Math.max(0.16, _tmpSize.z)
    );
    const hitMesh = new THREE.Mesh(hitGeo, plantHitMat);
    hitMesh.position.copy(_tmpCenter);
    hitMesh.userData.placedIndex = currentPlacedIndex;
    hitMesh.userData.placedItemId = id;
    if (PLANT_IDS.has(id)) {
      hitMesh.userData.plantId = id === 'mossCushion' ? 'moss' : id;
    }
    hitMesh.userData.skipOutline = true;
    group.add(hitMesh);
    aquascape.placedPickables.push(hitMesh);
  }

  function registerPopIn(obj: THREE.Object3D, targetScale = 1.0, animate = true, isLivingPlant = false) {
    if (isLivingPlant) livingPlants.push(obj);
    if (!animate) {
      obj.scale.setScalar(targetScale);
      return;
    }
    obj.scale.setScalar(0.01);
    popIns.push({ obj, targetScale, progress: 0 });
  }

  function addRhizome(parent:THREE.Group, spine:THREE.CatmullRomCurve3, radius:number, seed:number) {
    const rand=seededRand(seed*26+9901);
    const rhizome = new THREE.Mesh(new THREE.TubeGeometry(spine,20,radius,8,false),rhizomeMat);
    rhizome.castShadow=true;
    parent.add(rhizome);
    for(let i=0;i<11;i++){
      const p=spine.getPointAt(i/10);
      const joint=new THREE.Mesh(new THREE.SphereGeometry(radius*(1.05+rand()*.17),8,6),rhizomeMat);
      joint.position.copy(p);
      joint.scale.set(1,.84,1);
      parent.add(joint);
      for(const side of [-1,1]){
        const reach=(.024+rand()*.048)*side;
        const end=p.clone().add(new THREE.Vector3(rand()*.062-.031,-.041-rand()*.05,reach));
        const curve=new THREE.CatmullRomCurve3([
          p, new THREE.Vector3(p.x+.013*Math.sin(i),p.y-.02,p.z+reach*.35),
          new THREE.Vector3(end.x+.007*Math.cos(i),-.012,end.z*.75),end
        ]);
        const tube=new THREE.TubeGeometry(curve,8,.0026,4,false);
        const pos=tube.attributes.position;
        for(let k=0;k<pos.count;k++) {
          const t=Math.floor(k/5)/8;
          const point=new THREE.Vector3().fromBufferAttribute(pos,k).lerp(curve.getPointAt(t),.79*t);
          pos.setXYZ(k,point.x,point.y,point.z);
        }
        const root=new THREE.Mesh(tube,rhizomeMat);
        root.userData.skipOutline=true;
        parent.add(root);
      }
    }
  }

  function placePlant(
    id: PlantItemId,
    x: number,
    z: number,
    rotY: number,
    index: number,
    animatePopIn = true,
    preview?: THREE.Group
  ): THREE.Vector3 | null {
    const sy = sandHeightAt(x, z);

    if(isColony(id)){
      const {model,walls}=reef(id);
      if(preview){preview.add(model);return null;}
      model.position.set(x,sy,z);
      model.rotation.y=rotY;
      addSettledPiece(model,animatePopIn);
      recordPlacedBox(id,model,false,.032);
      const height=_tmpBox.max.y-sy;
      for(const {a,b,radius} of walls)aquascape.colliders.capsules.push({
        a:a.applyMatrix4(model.matrixWorld),b:b.applyMatrix4(model.matrixWorld),radius,
      });
      aquascape.habitat.plantClusterCount++;
      addAddedPlantHit(id,x,sy+height*.6,z,Math.min(height*.38,.24));
      return model.position.clone();
    }
    if (isGardenPlant(id)) {
      const plant = garden.herb(id);
      if (preview) {
        preview.add(plant);
        return null;
      }
      plant.position.set(x,sy,z);
      plant.rotation.y = rotY;
      addSettledPiece(plant,animatePopIn);
      recordPlacedBox(id,plant,false,.026);
      const height = _tmpBox.max.y - sy;
      const r = id === 'hairgrass' ? .095 : id === 'tigerLotus' ? .186 : .142;
      aquascape.colliders.plantCapsules.push({
        a: new THREE.Vector3(x,sy+.02,z),
        b: new THREE.Vector3(x,sy+Math.max(.025,height-r),z), radius:r,
      });
      aquascape.plantPearlPoints.push(new THREE.Vector3(x,sy+height*.84,z));
      aquascape.habitat.plantClusterCount++;
      addAddedPlantHit(id,x,sy+height*.53,z,Math.min(height*.47,.186));
      return plant.position.clone();
    }

    if (id === 'mossCushion') {
      const container = new THREE.Group();
      const py = sy + 0.035;
      container.position.set(x, py, z);
      container.rotation.y = rotY;

      // Deep shaded anchor cushions
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + index * 0.9;
        const basePuff = new THREE.Mesh(createMossPuffGeo(0.088, index * 11 + k), mossDarkMat);
        basePuff.position.set(Math.cos(ang) * 0.062, -0.014, Math.sin(ang) * 0.058);
        basePuff.rotation.y = ang;
        basePuff.castShadow = true;
        basePuff.receiveShadow = true;
        container.add(basePuff);
      }

      // Plush mid-emerald velvet cushions
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + index * 1.3 + 0.5;
        const midPuff = new THREE.Mesh(
          createMossPuffGeo(0.072 + (k % 2) * 0.012, index * 19 + k + 7),
          mossMat
        );
        midPuff.position.set(
          Math.cos(ang) * 0.044,
          k === 0 ? 0.022 : 0.008,
          Math.sin(ang) * 0.042
        );
        midPuff.rotation.y = ang * 1.4;
        midPuff.castShadow = true;
        midPuff.receiveShadow = true;
        container.add(midPuff);
      }

      // Sunlit chartreuse crown puffs catching water caustics
      for (let k = 0; k < 2; k++) {
        const ang = k * Math.PI + index * 0.7;
        const crownPuff = new THREE.Mesh(
          createMossPuffGeo(0.048 - k * 0.008, index * 29 + k + 23),
          mossBrightMat
        );
        crownPuff.position.set(Math.cos(ang) * 0.022, 0.032 - k * 0.006, Math.sin(ang) * 0.02);
        crownPuff.castShadow = true;
        crownPuff.receiveShadow = true;
        container.add(crownPuff);
      }

      const fronds = new THREE.Mesh(mossFronds(container, index), frondMat);
      fronds.userData.skipOutline = true;
      container.add(fronds);
      mergeGroupByMaterial(container, { disposeSources: true });
      if (preview) {
        container.position.y -= sy;
        preview.add(container);
        return null;
      }
      addSettledPiece(container, animatePopIn);
      recordPlacedBox('mossCushion', container, false, 0.015);
      aquascape.colliders.spheres.push({
        center: new THREE.Vector3(x, sy + 0.015, z),
        radius: 0.125,
      });
      aquascape.shrimpPerches.push(new THREE.Vector3(x, py + 0.068, z));
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, py + 0.095, z));
      aquascape.habitat.mossPatchCount += 1;
      addAddedPlantHit('moss', x, py + 0.03, z, 0.16);
      return container.position.clone();
    }

    if (id === 'vallisneria') {
      // Veined Vallisneria ribbon cluster with non-intersecting radially fanned blades & creeping stolon
      const cluster = new THREE.Group();
      cluster.position.set(x, sy - 0.02, z);
      cluster.rotation.y = rotY;
      const maxH = Math.max(0.62, WATER_Y - sy - 0.12);

      // Compact basal crown sheath nestled in sand
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), crownMat);
      crown.scale.set(1.25, 0.58, 1.15);
      crown.position.set(0, 0.022, 0);
      crown.receiveShadow = true;
      cluster.add(crown);

      // Creeping stolon runner & emerging baby daughter shoot cleanly outside the parent ring
      const stolonAng = index * 1.4 + 0.6;
      const sx = Math.cos(stolonAng) * 0.145;
      const sz = Math.sin(stolonAng) * 0.145;
      const stolonCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.018, 0),
        new THREE.Vector3(sx * 0.5, 0.026, sz * 0.5),
        new THREE.Vector3(sx, 0.014, sz),
      ]);
      const stolon = new THREE.Mesh(new THREE.TubeGeometry(stolonCurve, 8, 0.0075, 6, false), crownMat);
      stolon.userData.skipOutline = true;
      cluster.add(stolon);

      const babyCrown = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), crownMat);
      babyCrown.scale.set(1.1, 0.65, 1.1);
      babyCrown.position.set(sx, 0.016, sz);
      babyCrown.userData.skipOutline = true;
      cluster.add(babyCrown);

      // 8 outer mature + 2 inner young blades oriented strictly RADIALLY OUTWARD so zero blades ever cross!
      const tallMult = activeHabitat?.id === 'lantern' ? 1.5 : activeHabitat?.id === 'lotus' ? 1.8 :
        activeHabitat?.id === 'moon' ? 2.25 : CURRENT_TANK_TIER === 3 ? 1.85 : CURRENT_TANK_TIER === 2 ? 1.25 : 1.0;
      const bladesGroup = new THREE.Group();
      const outerCount = 14;
      for (let i = 0; i < outerCount; i++) {
        const a = (i / outerCount) * Math.PI * 2 + index * 0.55;
        const rad = 0.058;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const h = Math.min(maxH, (0.67 + 0.72 * (i * 0.61803 % 1)) * tallMult);
        const w = (0.049 + (i % 2) * 0.008) * (CURRENT_TANK_TIER === 3 ? 1.2 : 1.0);
        const curve = (0.114 + (i % 3) * 0.022) * (CURRENT_TANK_TIER === 3 ? 1.35 : 1.0);
        const twist = (i % 2 === 0 ? 1 : -1) * (0.16 + 0.027*i);

        const blade = new THREE.Mesh(createVallisneriaBladeGeo(h, w, curve, twist), vallisMat);
        blade.position.set(dx * rad, 0.012, dz * rad);
        blade.rotation.y = Math.atan2(dx, dz);
        blade.castShadow = true;
        bladesGroup.add(blade);
      }

      for (let i = 0; i < 2; i++) {
        const a = (i * Math.PI) + (Math.PI / outerCount) + index * 0.55;
        const rad = 0.024;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const h = Math.min(maxH * 0.72, (0.54 + i * 0.14) * tallMult);
        const blade = new THREE.Mesh(createVallisneriaBladeGeo(h, 0.052, 0.055, i === 0 ? 0.18 : -0.18), vallisYoungMat);
        blade.position.set(dx * rad, 0.018, dz * rad);
        blade.rotation.y = Math.atan2(dx, dz);
        bladesGroup.add(blade);
      }

      // 2 delicate daughter-shoot blades fanning outward AWAY from parent crown
      for (let b = 0; b < 2; b++) {
        const outAng = stolonAng + (b === 0 ? -0.45 : 0.45);
        const odx = Math.cos(outAng);
        const odz = Math.sin(outAng);
        const subBlade = new THREE.Mesh(
          createVallisneriaBladeGeo(Math.min(maxH * 0.5, 0.34 + b * 0.1), 0.042, 0.068, b === 0 ? 0.2 : -0.2),
          vallisYoungMat
        );
        subBlade.position.set(sx + odx * 0.014, 0.012, sz + odz * 0.014);
        subBlade.rotation.y = Math.atan2(odx, odz);
        bladesGroup.add(subBlade);
      }

      cluster.add(bladesGroup);
      mergeGroupByMaterial(cluster, { disposeSources: true });
      if (preview) {
        cluster.position.y -= sy;
        preview.add(cluster);
        return null;
      }
      addSettledPiece(cluster, animatePopIn);
      recordPlacedBox('vallisneria', cluster, false, 0.025);
      aquascape.colliders.plantCapsules.push({
        a: new THREE.Vector3(x, sy + 0.05, z),
        b: new THREE.Vector3(x, Math.min(WATER_Y - 0.14, sy + maxH * 0.85), z),
        radius: 0.135,
      });
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, Math.min(WATER_Y - 0.2, sy + maxH * 0.88), z));
      aquascape.habitat.plantClusterCount += 1;
      addAddedPlantHit('vallisneria', x, sy + 0.56, z, 0.24);
      return cluster.position.clone();
    }

    if (id === 'javaFern') {
      // Sculpted Java Fern with creeping knotty basal rhizome & cleanly fanned non-intersecting fronds
      const fern = new THREE.Group();
      fern.position.set(x, sy - 0.01, z);
      fern.rotation.y = rotY;
      const maxH = Math.max(0.5, WATER_Y - sy - 0.14);

      const rhizomeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.13, 0.022, 0.015),
        new THREE.Vector3(-0.04, 0.03, -0.01),
        new THREE.Vector3(0.05, 0.028, 0.012),
        new THREE.Vector3(0.14, 0.022, -0.008),
      ]);
      addRhizome(fern,rhizomeCurve,.013,index);

      // Mature fronds rise above a lower ring of young leaves.
      const frondSpecs = [
        { t: 0.06, ang: 2.3, pitch: .44, h: .38, w: .096, curve: .077, young: true },
        { t: 0.34, ang: 1.5, pitch: .5, h: .34, w: .09, curve: .085, young: true },
        { t: 0.59, ang: -1.6, pitch: .42, h: .44, w: .11, curve: .108, young: false },
        { t: 0.95, ang: -.4, pitch: .58, h: .33, w: .103, curve: .079, young: true },
        { t: 0.72, ang: .86, pitch: .45, h: .46, w: .10, curve: .091, young: false },
        { t: 0.12, ang: Math.PI * 0.84, pitch: 0.28, h: 0.62, w: 0.118, curve: 0.14, young: false },
        { t: 0.28, ang: -Math.PI * 0.78, pitch: 0.25, h: 0.72, w: 0.124, curve: 0.15, young: false },
        { t: 0.45, ang: Math.PI * 0.42, pitch: 0.18, h: 0.78, w: 0.128, curve: 0.13, young: false },
        { t: 0.62, ang: -Math.PI * 0.36, pitch: 0.22, h: 0.70, w: 0.122, curve: 0.15, young: false },
        { t: 0.80, ang: Math.PI * 0.12, pitch: 0.28, h: 0.60, w: 0.114, curve: 0.14, young: false },
        { t: 0.52, ang: -Math.PI * 0.06, pitch: 0.12, h: 0.42, w: 0.088, curve: 0.08, young: true },
      ];

      const frondsGroup = new THREE.Group();
      frondSpecs.forEach((fs, f) => {
        const anchor = rhizomeCurve.getPointAt(fs.t);
        const dx = Math.cos(fs.ang);
        const dz = Math.sin(fs.ang);
        const pivot = new THREE.Group();
        pivot.position.set(anchor.x + dx * 0.008, anchor.y, anchor.z + dz * 0.008);
        pivot.rotation.y = Math.atan2(dx, dz);
        pivot.rotateX(fs.pitch * 0.54);
        pivot.rotateY(.61*Math.sin(f*2.14+.65));

        const fh = Math.min(maxH, fs.h);
        const mainBlade = new THREE.Mesh(
          createJavaFernBladeGeo(fh, fs.w * .91, fs.curve * 0.78, index * 7 + f * 2.1),
          fs.young ? fernYoungMat : fernMat
        );
        mainBlade.castShadow = true;
        pivot.add(mainBlade);

        // Compact in-plane trident side lobes emerging cleanly from blade margins (zero crossing!)
        if (!fs.young && f === 2) {
          for (const side of [-1, 1]) {
            const lobeLen = fh * 0.17;
            const lobe = new THREE.Mesh(
              createJavaFernBladeGeo(lobeLen, fs.w * 0.34, 0.028, f * 3.1 + side),
              fernMat
            );
            // Start the fork directly on a vertex of the ruffled parent blade.
            const ring = side === 1 ? 9 : 11;
            const attr = mainBlade.geometry.attributes.position;
            lobe.position.fromBufferAttribute(attr, ring * 7 + 3 + side*2);
            lobe.rotation.set(0.17, side*0.18, -side*0.43);
            pivot.add(lobe);
          }
        }

        frondsGroup.add(pivot);
      });

      fern.add(frondsGroup);
      mergeGroupByMaterial(fern, { disposeSources: true });
      if (preview) {
        fern.position.y -= sy;
        preview.add(fern);
        return null;
      }
      addSettledPiece(fern, animatePopIn);
      recordPlacedBox('javaFern', fern, false, 0.025);
      aquascape.colliders.plantCapsules.push({
        a: new THREE.Vector3(x, sy + 0.04, z),
        b: new THREE.Vector3(x, Math.min(WATER_Y - 0.16, sy + 0.62), z),
        radius: 0.155,
      });
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, sy + 0.62, z));
      aquascape.habitat.plantClusterCount += 1;
      addAddedPlantHit('javaFern', x, sy + 0.36, z, 0.24);
      return fern.position.clone();
    }

    if (id === 'anubias') {
      // Sculpted Anubias barteri var. nana: dark creeping rhizome + tiered radial non-overlapping heart leaves!
      const tuft = new THREE.Group();
      tuft.position.set(x, sy, z);
      tuft.rotation.y = rotY;

      const rzCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.075, 0.022, 0.012),
        new THREE.Vector3(0.0, 0.028, -0.006),
        new THREE.Vector3(0.075, 0.022, 0.01),
      ]);
      addRhizome(tuft,rzCurve,.013,index);

      const leafGeo = createOvateLeafGeo(0.143, 0.11, 0.024, -0.013);
      // Short petioles along the rhizome surround the upright new growth.
      const leafSpecs = [
        { ang: .92, tier: 0, sh: .052, so: .07, sc: .91 },
        { ang: 2.56, tier: 0, sh: .061, so: .066, sc: .81 },
        { ang: 4.04, tier: 0, sh: .057, so: .07, sc: .94 },
        { ang: 5.66, tier: 0, sh: .053, so: .072, sc: .85 },
        { ang: 0.25, tier: 0, sh: 0.105, so: 0.088, sc: 1.0 },
        { ang: 1.82, tier: 0, sh: 0.112, so: 0.086, sc: 0.98 },
        { ang: 3.39, tier: 0, sh: 0.106, so: 0.088, sc: 1.0 },
        { ang: 4.96, tier: 0, sh: 0.114, so: 0.085, sc: 0.96 },
        { ang: 1.04, tier: 1, sh: 0.175, so: 0.055, sc: 0.82 },
        { ang: 3.14, tier: 1, sh: 0.182, so: 0.052, sc: 0.80 },
        { ang: 5.24, tier: 1, sh: 0.178, so: 0.055, sc: 0.78 },
      ];

      const leavesGroup = new THREE.Group();
      leafSpecs.forEach((ls, i) => {
        const dx = Math.cos(ls.ang);
        const dz = Math.sin(ls.ang);
        const pivot = new THREE.Group();
        pivot.position.copy(rzCurve.getPointAt(.5+.37*dx));
        pivot.rotation.y = Math.atan2(dx, dz);

        const pCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, ls.sh * 0.5, ls.so * 0.39),
          new THREE.Vector3(0, ls.sh*.79, ls.so),
        ]);
        pivot.add(new THREE.Mesh(new THREE.TubeGeometry(pCurve, 10, .0035, 7, false), anubiasStalk));
        const joint = new THREE.Mesh(new THREE.SphereGeometry(.004, 7, 5), anubiasStalk);
        joint.position.copy(pCurve.getPoint(1));
        pivot.add(joint);

        const lf = new THREE.Mesh(leafGeo, anubiasMat);
        lf.scale.setScalar(ls.sc);
        lf.position.set(0, ls.sh*.79 - 0.0025, ls.so - 0.0025);
        lf.rotation.x = (ls.tier === 0 ? 1.05 : 0.61) + 0.13*Math.sin(i*1.8);
        lf.rotateY(0.53*Math.sin(i*2.38));
        lf.castShadow = true;
        pivot.add(lf);

        leavesGroup.add(pivot);
      });
      tuft.add(leavesGroup);
      mergeGroupByMaterial(tuft, { disposeSources: true });
      leafGeo.dispose();
      if (preview) {
        tuft.position.y -= sy;
        preview.add(tuft);
        return null;
      }
      addSettledPiece(tuft, animatePopIn);
      recordPlacedBox('anubias', tuft, false, 0.02);
      aquascape.colliders.plantCapsules.push({
        a: new THREE.Vector3(x, sy + 0.04, z),
        b: new THREE.Vector3(x, sy + 0.24, z),
        radius: 0.165,
      });
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, sy + 0.24, z));
      aquascape.habitat.plantClusterCount += 1;
      addAddedPlantHit('anubias', x, sy + 0.16, z, 0.2);
      return tuft.position.clone();
    }

    if (id === 'ludwigia') {
      // Lush multi-stem Red Ludwigia with cleanly separated outward-leaning stems so leaves never clip!
      const stemGroup = new THREE.Group();
      stemGroup.position.set(x, sy - 0.02, z);
      stemGroup.rotation.y = rotY;
      const maxH = Math.max(0.64, WATER_Y - sy - 0.14);
      const ludMult = activeHabitat?.id === 'lotus' ? 1.6 : activeHabitat?.id === 'moon' ? 2.16 : CURRENT_TANK_TIER === 3 ? 1.82 : CURRENT_TANK_TIER === 2 ? 1.24 : 1.0;
      const extraTiers = CURRENT_TANK_TIER === 3 ? 6 : CURRENT_TANK_TIER === 2 ? 4 : 2;

      const stemSpecs = [
        { ox: 0.0, oz: 0.0, h: Math.min(maxH, 1.08 * ludMult), leanX: 0.01, leanZ: -0.015, tiers: 7 + extraTiers },
        { ox: -0.105, oz: 0.032, h: Math.min(maxH * 0.86, 0.90 * ludMult), leanX: -0.085, leanZ: 0.045, tiers: 6 + extraTiers },
        { ox: 0.108, oz: 0.028, h: Math.min(maxH * 0.80, 0.82 * ludMult), leanX: 0.085, leanZ: 0.04, tiers: 6 + extraTiers },
        { ox: -0.052, oz: -0.098, h: Math.min(maxH * 0.72, 0.72 * ludMult), leanX: -0.055, leanZ: -0.075, tiers: 5 + extraTiers },
        { ox: 0.055, oz: 0.096, h: Math.min(maxH * 0.62, 0.62 * ludMult), leanX: 0.055, leanZ: 0.075, tiers: 5 + extraTiers },
      ];

      stemSpecs.forEach((sp, s) => {
        const stem = new THREE.Group();
        stem.position.set(sp.ox, 0, sp.oz);

        const stemCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(sp.leanX*0.35 + 0.019*Math.sin(s+1), sp.h*0.34, sp.leanZ*0.25),
          new THREE.Vector3(sp.leanX * 0.78, sp.h * 0.68, sp.leanZ * 0.72),
          new THREE.Vector3(sp.leanX, sp.h, sp.leanZ),
        ]);

        const stalk = new THREE.Mesh(
          new THREE.TubeGeometry(stemCurve, 18, 0.006, 7, false),
          ludwigiaStemMat
        );
        stalk.castShadow = true;
        stem.add(stalk);

        const upVec = new THREE.Vector3(0, 1, 0);
        const nodeGeo = new THREE.TorusGeometry(0.007, 0.0024, 5, 10);
        nodeGeo.rotateX(Math.PI * 0.5);

        for (let tier = 1; tier <= sp.tiers+3; tier++) {
          const nt = 0.066 + (tier / (sp.tiers + 1.92)) * (1.04 - .235*tier/(sp.tiers+3)) + .014*Math.sin(tier*3.75+s);
          const pt = stemCurve.getPointAt(nt);
          const tan = stemCurve.getTangentAt(nt).normalize();

          const nodeRing = new THREE.Mesh(nodeGeo, ludwigiaNodeMat);
          nodeRing.position.copy(pt);
          nodeRing.quaternion.setFromUnitVectors(upVec, tan);
          nodeRing.userData.skipOutline = true;
          stem.add(nodeRing);

          const leafMat =
            nt < 0.40 ? ludwigiaLowerMat : nt < 0.70 ? ludwigiaMidMat : ludwigiaCrownMat;

          const sizeFactor = nt > 0.85 ? 0.84 : 0.98 + Math.sin(nt * Math.PI) * 0.18;
          const leafLen = 0.112 * sizeFactor;
          const leafWid = 0.070 * sizeFactor;
          const leafGeo = createOvateLeafGeo(leafLen, leafWid, 0.018 * sizeFactor, -0.009);

          const pairYaw = tier * (Math.PI * 0.54) + s * 0.78 + 0.12*Math.sin(tier*1.8);
          const spreadPitch = THREE.MathUtils.lerp(1.1, 0.56, Math.pow(nt, 1.4));

          for (const side of [-1, 1]) {
            const leafPivot = new THREE.Group();
            leafPivot.position.copy(pt);
            leafPivot.quaternion.setFromUnitVectors(upVec, tan);
            leafPivot.rotateY(pairYaw + (side > 0 ? 0 : Math.PI));

            const leaf = new THREE.Mesh(leafGeo, leafMat);
            leaf.rotation.x = spreadPitch + 0.20*Math.cos(tier*2 + side*1.2 + s);
            leaf.rotateY(side*.38*Math.cos(tier*2.2+s));
            leaf.position.z = 0.006;
            leaf.castShadow = true;
            leafPivot.add(leaf);
            stem.add(leafPivot);
          }
        }

        // Cleanly offset glowing crimson apical bud pair crowning the stem apex (zero overlap!)
        const apexPt = stemCurve.getPointAt(0.99);
        const budGeo = createOvateLeafGeo(0.044, 0.028, 0.007, 0.005);
        for (const side of [-1, 1]) {
          const budPivot = new THREE.Group();
          budPivot.position.copy(apexPt);
          budPivot.rotation.y = s * 0.9 + (side > 0 ? 0 : Math.PI);
          const bud = new THREE.Mesh(budGeo, ludwigiaCrownMat);
          bud.position.z = 0.004;
          bud.rotation.x = 0.34;
          bud.castShadow = true;
          budPivot.add(bud);
          stem.add(budPivot);
        }

        stemGroup.add(stem);
      });

      // Collapse all ~102 Ludwigia leaves, buds, nodes & stalks into 4 GPU-swaying meshes & fold into tank batch!
      mergeGroupByMaterial(stemGroup, { disposeSources: true });
      if (preview) {
        stemGroup.position.y -= sy;
        preview.add(stemGroup);
        return null;
      }
      addSettledPiece(stemGroup, animatePopIn);
      recordPlacedBox('ludwigia', stemGroup, false, 0.025);
      aquascape.colliders.plantCapsules.push({
        a: new THREE.Vector3(x, sy + 0.05, z),
        b: new THREE.Vector3(x, Math.min(WATER_Y - 0.16, sy + maxH * 0.85), z),
        radius: 0.165,
      });
      aquascape.plantPearlPoints.push(new THREE.Vector3(x, Math.min(WATER_Y - 0.18, sy + maxH * 0.88), z));
      aquascape.habitat.plantClusterCount += 1;
      addAddedPlantHit('ludwigia', x, sy + 0.52, z, 0.25);
      return stemGroup.position.clone();
    }

    if (id === 'frogbit') {
      // Botanical Limnobium laevigatum: 3 non-overlapping clover rosettes (zero pad-to-pad slicing!)
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const clusterSpecs = [
        { lx: 0.0, lz: -0.155, padScale: 0.86 },
        { lx: -0.145, lz: 0.115, padScale: 0.78 },
        { lx: 0.145, lz: 0.105, padScale: 0.72 },
      ];
      const clusterGroup = new THREE.Group();
      clusterGroup.position.set(x, WATER_Y + 0.007, z);

      clusterSpecs.forEach((cs, k) => {
        const ox = cs.lx * cosR + cs.lz * sinR;
        const oz = cs.lz * cosR - cs.lx * sinR;
        const pg = new THREE.Group();
        const padScale = cs.padScale;
        const baseAng = index * 1.7 + k * 2.1;

        // 3 distinct heart-shaped pads radiating cleanly outward at ~120 deg intervals (mathematically zero overlap!)
        const padRadii = [0.065 * padScale, 0.055 * padScale, 0.046 * padScale];
        let maxOuterR = 0.08;
        for (let p = 0; p < 3; p++) {
          const r = padRadii[p];
          const pAng = baseAng + p * 2.094 + (p === 1 ? 0.06 : p === 2 ? -0.05 : 0);
          const dist = r * 1.18 + 0.004; // Guaranteed clear gap between every pair of pads!
          maxOuterR = Math.max(maxOuterR, dist + r * 1.06);
          const px = Math.cos(pAng) * dist;
          const pz = Math.sin(pAng) * dist;

          const pad = new THREE.Mesh(createFrogbitPadGeo(r), frogbitPadMat);
          pad.position.set(px, 0, pz);
          // Aim the V-notch inward toward the central rosette crown
          pad.rotation.y = Math.PI - pAng;
          pad.castShadow = true;
          pg.add(pad);

          // Tiny water beads perched on the shallow cup of the largest pad.
          if (p === 0) {
            for (const [u, v, size] of [[-0.4, 0.24, 0.094], [-0.2, 0.45, 0.049], [0.28, -0.5, 0.058]]) {
              const bead = new THREE.Mesh(new THREE.SphereGeometry(size*r, 8, 6), pearlMat);
              bead.position.set(r*u, 0.002, r*v);
              bead.scale.y = 0.72;
              bead.userData.skipOutline = true;
              pad.add(bead);
            }
          }

          // Slender green petiole bridging crown bulb cleanly to each pad's inner notch
          const stemCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, -0.008, 0),
            new THREE.Vector3(px * 0.45, -0.006, pz * 0.45),
            new THREE.Vector3(px, -0.002, pz),
          ]);
          const petiole = new THREE.Mesh(
            new THREE.TubeGeometry(stemCurve, 5, 0.0028 * padScale, 4, false),
            crownMat
          );
          petiole.userData.skipOutline = true;
          pg.add(petiole);
        }

        // Tiny flat bright-lime central baby sprout sitting cleanly above the open center gap (zero clipping!)
        const babyPad = new THREE.Mesh(createFrogbitPadGeo(0.017 * padScale), frogbitBabyMat);
        babyPad.position.set(0, 0.008, 0);
        babyPad.rotation.y = baseAng + 0.9;
        babyPad.userData.skipOutline = true;
        pg.add(babyPad);

        // Submerged rosette crown bulb
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.013 * padScale, 6, 5), crownMat);
        bulb.position.set(0, -0.01, 0);
        bulb.userData.skipOutline = true;
        pg.add(bulb);

        // Feathery trailing Frogbit roots
        const rootCount = 6;
        for (let r = 0; r < rootCount; r++) {
          const rAng = (r / rootCount) * Math.PI * 2 + k * 0.9;
          const rLen = (0.225 + (r % 4) * 0.080) * padScale;
          const swayX = Math.cos(rAng) * 0.02;
          const swayZ = Math.sin(rAng) * 0.02;

          const rootCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(Math.cos(rAng) * 0.008, -0.008, Math.sin(rAng) * 0.008),
            new THREE.Vector3(swayX, -rLen * 0.38, swayZ),
            new THREE.Vector3(-swayX * 0.65, -rLen * 0.74, swayZ * 1.1),
            new THREE.Vector3(swayX * 0.4, -rLen, -swayZ * 0.38),
          ]);
          const primaryRoot = new THREE.Mesh(
            new THREE.TubeGeometry(rootCurve, 8, 0.0025, 4, false),
            frogbitRootMat
          );
          primaryRoot.userData.skipOutline = true;
          pg.add(primaryRoot);

          const hairCount = 13;
          for (let h = 0; h < hairCount; h++) {
            const ht = 0.28 + (h / (hairCount - 1)) * 0.62;
            const hp = rootCurve.getPointAt(ht);
            const hLen = (0.024 + (1 - ht) * 0.018) * padScale;
            const hairGeo = new THREE.CylinderGeometry(0.00078, 0.00018, hLen, 3, 1, true);
            hairGeo.translate(0, -hLen * 0.5, 0);

            for (const side of [-1, 1]) {
              const hair = new THREE.Mesh(hairGeo, frogbitRootMat);
              hair.position.copy(hp);
              hair.rotation.set(
                (h % 2 === 0 ? 1 : -1) * 0.22,
                rAng + h * 0.6,
                side * (0.64 + (h % 2) * 0.14)
              );
              hair.userData.skipOutline = true;
              pg.add(hair);
            }
          }
        }

        // Collapse 44 rosette meshes (pads + petioles + roots + 32 root hairs) into 4 merged meshes!
        mergeGroupByMaterial(pg, { disposeSources: true });
        if (preview) {
          pg.position.set(ox, -0.001, oz);
          preview.add(pg);
          return;
        }
        pg.rotation.y = rotY;
        pg.position.set(x + ox, WATER_Y + 0.007, z + oz);
        group.add(pg);
        // Reuse the real pad and root geometry for the rotated placement box.
        const marker = pg.clone();
        marker.position.set(ox, 0, oz);
        clusterGroup.add(marker);

        registerPopIn(pg, 1, animatePopIn);
        floats.push({ angle: rotY, obj: pg, bx: x + ox, bz: z + oz, outerR: maxOuterR + 0.008, phase: index * 2.1 + k * 1.3 });
        // Register root-curtain collider so upper-water Danios glide cleanly around/under Frogbit!
        aquascape.colliders.plantCapsules.push({
          a: new THREE.Vector3(x + ox, WATER_Y - 0.40 * padScale, z + oz),
          b: new THREE.Vector3(x + ox, WATER_Y + 0.02, z + oz),
          radius: maxOuterR * 0.82,
        });
      });

      if (preview) return null;
      recordPlacedBox('frogbit', clusterGroup, true, 0.04);
      clusterGroup.clear();
      aquascape.habitat.plantClusterCount += 1;
      addAddedPlantHit('frogbit', x, WATER_Y, z, 0.24);
      return new THREE.Vector3(x, WATER_Y, z);
    }

    return null;
  }

  function placeDecor(
    id: DecorItemId,
    x: number,
    z: number,
    rotY: number,
    index: number,
    animatePopIn = true,
    preview?: THREE.Group
  ): THREE.Vector3 | null {
    const sy = sandHeightAt(x, z);
    if (isGardenStone(id) || isFormation(id)) {
      const {model,walls,perches} = isFormation(id) ? reef(id) : garden.carve(id);
      if (preview) {
        preview.add(model);
        return null;
      }
      model.position.set(x,sy,z);
      model.rotation.y=rotY;
      addSettledPiece(model,animatePopIn);
      recordPlacedBox(id,model,false,.018);
      const world=(p:THREE.Vector3)=>p.clone().applyMatrix4(model.matrixWorld);
      for(const wall of walls) aquascape.colliders.capsules.push({
        a:world(wall.a),b:world(wall.b),radius:wall.radius,
      });
      for(const p of perches){
        aquascape.stonePerches.push(world(p));
        aquascape.shrimpPerches.push(world(p));
      }
      aquascape.habitat.stoneCount++;
      return model.position.clone();
    }
    // A model on the review page or under the pointer has no simulation state.
    function finishModel(model: THREE.Group) {
      mergeGroupByMaterial(model, { disposeSources: true });
      if (!preview) return false;
      model.position.y -= sy;
      preview.add(model);
      return true;
    }

    if (id === 'driftwood') {
      // Sculptural gnarled chestnut spiderwood arch with fluted bark, tapered weathered tips,
      // flared root bases, nestled 3-tone Java Moss cushions, rotated capsule colliders & shrimp perches!
      const woodGroup = new THREE.Group();
      woodGroup.position.set(x, sy - 0.02, z);
      woodGroup.rotation.y = rotY;

      const archCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.44, -0.02, 0.08),
        new THREE.Vector3(-0.36, 0.198, 0.019),
        new THREE.Vector3(-0.22, 0.34, 0.02),
        new THREE.Vector3(-0.075, 0.448, -0.073),
        new THREE.Vector3(0.086, 0.42, -0.027),
        new THREE.Vector3(0.26, 0.32, 0.04),
        new THREE.Vector3(0.331, 0.171, 0.118),
        new THREE.Vector3(0.45, -0.01, 0.14),
      ]);
      const spireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.2, 0.33, 0.01),
        new THREE.Vector3(-0.327,0.507,-0.04),
        new THREE.Vector3(-0.31, 0.64, -0.09),
        new THREE.Vector3(-0.365, 0.79, -0.115),
        new THREE.Vector3(-0.321, 0.894, -0.15),
        new THREE.Vector3(-0.198,1.042,-0.102),
      ]);
      const spireForkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.31, 0.68, -0.1),
        new THREE.Vector3(-0.18, 0.84, -0.18),
        new THREE.Vector3(-0.08, 0.94, -0.22),
      ]);
      const twigCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.14, 0.4, -0.02),
        new THREE.Vector3(0.3, 0.56, -0.11),
        new THREE.Vector3(0.42, 0.66, -0.15),
      ]);
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.12, 0.38, 0.0),
        new THREE.Vector3(-0.22, 0.2, 0.18),
        new THREE.Vector3(-0.28, -0.02, 0.3),
      ]);
      const backRootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.05, 0.42, -0.04),
        new THREE.Vector3(0.08, 0.24, -0.22),
        new THREE.Vector3(0.04, -0.02, -0.34),
      ]);

      const branches = [
        { curve: archCurve, r0: 0.115, r1: 0.041, segs: 42, steps: 8, flare0: 0.35, flare1: 0.28 },
        { curve: spireCurve, r0: 0.088, r1: 0.004, segs: 27, steps: 6, flare0: 0.15, flare1: 0 },
        { curve: spireForkCurve, r0: 0.036, r1: 0.008, segs: 12, steps: 2, flare0: 0.12, flare1: 0 },
        { curve: twigCurve, r0: 0.052, r1: 0.011, segs: 14, steps: 3, flare0: 0.14, flare1: 0 },
        { curve: rootCurve, r0: 0.054, r1: 0.022, segs: 14, steps: 3, flare0: 0.12, flare1: 0.3 },
        { curve: backRootCurve, r0: 0.052, r1: 0.022, segs: 14, steps: 3, flare0: 0.12, flare1: 0.25 },
      ];

      // Broken spurs and fine, sweeping roots share the primary wood's
      // geometry and collision path. Each fork starts inside its parent.
      const spur=(parent: THREE.CatmullRomCurve3,t:number,r0:number,points:number[][])=>{
        const path=[parent.getPointAt(t),...points.map(([x,y,z])=>new THREE.Vector3(x,y,z))];
        const curve=new THREE.CatmullRomCurve3(path);
        branches.push({curve,r0,r1:.002,segs:points.length*4,steps:points.length,flare0:.37,flare1:0});
        return curve;
      };
      const lateral=spur(spireCurve,.27,.044,[[-.423,.58,.04],[-.457,.734,.102],[-.535,.797,.15]]);
      spur(lateral,.55,.016,[[-.444,.746,.158],[-.387,.821,.196]]);
      spur(spireCurve,.69,.018,[[-.423,.847,-.124],[-.44,.925,-.142]]);
      spur(spireForkCurve,.51,.019,[[-.184,.922,-.233],[-.119,.986,-.271]]);
      const leader=spur(twigCurve,.45,.032,[[.269,.623,-.058],[.21,.745,.019],[.258,.851,.069]]);
      spur(leader,.58,.021,[[.277,.775,.007],[.356,.803,.011]]);
      spur(twigCurve,.78,.016,[[.414,.572,-.201],[.49,.60,-.226]]);
      spur(archCurve,.71,.035,[[.384,.343,.064],[.447,.415,.103],[.485,.568,.066]]);
      spur(archCurve,.12,.051,[[-.471,.135,.146],[-.52,.064,.164],[-.506,.002,.255]]);
      spur(rootCurve,.58,.028,[[-.123,.128,.206],[-.062,.048,.183],[.016,.002,.218]]);
      spur(archCurve,.8,.028,[[.32,.135,.235],[.363,.06,.268],[.464,.004,.282]]);
      spur(backRootCurve,.34,.027,[[.226,.246,-.221],[.302,.115,-.195],[.366,.009,-.209]]);
      for (const b of branches) {
        const mesh = new THREE.Mesh(
          createTaperedWoodGeo(b.curve, b.segs, b.r0>.051?24:9, b.r0, b.r1, .155, 4.6, b.flare0, b.flare1),
          driftwoodMat
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        woodGroup.add(mesh);
      }

      // Lush 3-tone Java Moss cushions nestled strictly along OPEN sunlit ridges
      // well clear (>= 0.28 units) of the vertical spire so shrimp tails NEVER clip wood!
      const localMossSpots = [
        { pt: archCurve.getPointAt(0.50), r: 0.084, branchR: 0.086, perch: true },
        { pt: archCurve.getPointAt(0.66), r: 0.072, branchR: 0.076, perch: true },
        { pt: archCurve.getPointAt(0.78), r: 0.060, branchR: 0.066, perch: true },
        { pt: twigCurve.getPointAt(0.84), r: 0.044, branchR: 0.022, perch: true },
        { pt: archCurve.getPointAt(0.35), r: 0.064, branchR: 0.092, perch: false },
      ];

      const rotMat = new THREE.Matrix4().makeRotationY(rotY);
      const offsetVec = new THREE.Vector3(x, sy - 0.02, z);
      const toWorld = (localPt: THREE.Vector3) => localPt.clone().applyMatrix4(rotMat).add(offsetVec);

      mossOn(woodGroup,29*index,localMossSpots.map(({pt,r,branchR})=>[pt.x,pt.y+branchR,pt.z,r]));
      localMossSpots.forEach((ms, mi) => {
        const yBase = ms.pt.y + ms.branchR * 0.85;
        if (preview) return;
        const wp = toWorld(new THREE.Vector3(ms.pt.x, yBase + ms.r * 0.78 + 0.02, ms.pt.z));
        if (ms.perch) {
          aquascape.shrimpPerches.push(wp);
        }
        if (mi % 2 === 0) aquascape.plantPearlPoints.push(wp.clone().add(new THREE.Vector3(0, 0.02, 0)));
        addAddedPlantHit('moss', wp.x, wp.y - 0.03, wp.z, 0.13);
      });

      if (finishModel(woodGroup)) return null;

      // Register world-space capsule colliders along all of the limbs.
      for (const b of branches) {
        let prev = toWorld(b.curve.getPointAt(0));
        for (let step = 1; step <= b.steps; step++) {
          const t = step / b.steps;
          const next = toWorld(b.curve.getPointAt(t));
          const rad = THREE.MathUtils.lerp(b.r0, b.r1, (step - 0.5) / b.steps) + 0.034;
          aquascape.colliders.capsules.push({ a: prev, b: next, radius: rad });
          prev = next;
        }
      }

      addSettledPiece(woodGroup, animatePopIn);
      recordPlacedBox('driftwood', woodGroup, false, 0.025);
      aquascape.habitat.driftwoodCount += 1;
      aquascape.habitat.mossPatchCount += 2;
      return woodGroup.position.clone();
    }

    if (id === 'riverStone') {
      const stoneGroup = new THREE.Group();
      stoneGroup.position.set(x, sy + 0.04, z);
      stoneGroup.rotation.y = rotY;

      const mainStone = new THREE.Mesh(createQuartzPebbleGeo(0.21, 0.145, 0.175, index * 23 + 4), riverStoneMat);
      mainStone.castShadow = true;
      mainStone.receiveShadow = true;
      stoneGroup.add(mainStone);

      // Pair of nestled companion river pebbles around its base
      const p1 = new THREE.Mesh(createQuartzPebbleGeo(0.085, 0.055, 0.072, index * 17 + 9), riverStoneMat);
      p1.position.set(0.17, -0.025, 0.09);
      p1.receiveShadow = true;
      stoneGroup.add(p1);

      const p2 = new THREE.Mesh(createQuartzPebbleGeo(0.062, 0.04, 0.055, index * 19 + 13), riverStoneMat);
      p2.position.set(-0.15, -0.03, -0.08);
      p2.receiveShadow = true;
      stoneGroup.add(p2);

      if (finishModel(stoneGroup)) return null;
      addSettledPiece(stoneGroup, animatePopIn);
      recordPlacedBox('riverStone', stoneGroup, false, 0.02);

      const cosS = Math.cos(rotY);
      const sinS = Math.sin(rotY);
      const toW = (lx: number, ly: number, lz: number) =>
        new THREE.Vector3(x + lx * cosS + lz * sinS, sy + 0.04 + ly, z - lx * sinS + lz * cosS);
      aquascape.colliders.spheres.push(
        { center: new THREE.Vector3(x, sy + 0.05, z), radius: 0.22 },
        { center: toW(0.17, -0.015, 0.09), radius: 0.095 },
        { center: toW(-0.15, -0.02, -0.08), radius: 0.075 }
      );
      aquascape.stonePerches.push(new THREE.Vector3(x, sy + 0.185, z));
      aquascape.shrimpPerches.push(new THREE.Vector3(x, sy + 0.205, z));
      aquascape.habitat.stoneCount += 1;
      return stoneGroup.position.clone();
    }

    if (id === 'terracottaHide') {
      // True thick-walled hollow curved clay tunnel with beveled rims, dark cozy interior shadow,
      // sand-nestled base pebbles, and layered velvety roof moss!
      const hide = new THREE.Group();
      hide.position.set(x, sy + 0.01, z);
      hide.rotation.y = rotY;

      const tunnel = new THREE.Mesh(thickTerracottaGeo, terracottaHideMat);
      tunnel.castShadow = true;
      tunnel.receiveShadow = true;
      hide.add(tunnel);

      // Cozy soft dark interior ground shadow inside the shelter floor
      const floorShadowGeo = new THREE.CircleGeometry(0.135, 16);
      floorShadowGeo.rotateX(-Math.PI * 0.5);
      const floorShadow = new THREE.Mesh(floorShadowGeo, caveShadowMat);
      floorShadow.scale.set(1.22, 1.0, 0.96);
      floorShadow.position.set(0, 0.005, 0);
      floorShadow.userData.skipOutline = true;
      hide.add(floorShadow);

      // Sand-nestled river pebbles anchoring both lower flanks of the clay tunnel
      const basePebbles = [
        { px: 0.11, pz: 0.185, rx: 0.036, ry: 0.022, rz: 0.03, mat: quartzRiverMat },
        { px: -0.05, pz: 0.195, rx: 0.028, ry: 0.018, rz: 0.024, mat: quartzWarmMat },
        { px: 0.15, pz: -0.175, rx: 0.032, ry: 0.02, rz: 0.028, mat: quartzMilkyMat },
        { px: -0.09, pz: -0.188, rx: 0.038, ry: 0.024, rz: 0.032, mat: quartzRiverMat },
        { px: -0.15, pz: 0.165, rx: 0.022, ry: 0.015, rz: 0.02, mat: quartzWarmMat },
      ];
      basePebbles.forEach((bp, pi) => {
        const peb = new THREE.Mesh(
          createQuartzPebbleGeo(bp.rx, bp.ry, bp.rz, index * 31 + pi * 7),
          bp.mat
        );
        peb.position.set(bp.px, bp.ry * 0.36, bp.pz);
        peb.rotation.y = pi * 1.2 + index;
        peb.castShadow = true;
        peb.receiveShadow = true;
        hide.add(peb);
      });

      // Layered velvety moss clinging organically to the sunlit curved clay roof
      mossOn(hide,17*index,[
        [-.067,.17,.018,.056],[.004,.17,-.021,.063],[.069,.16,-.042,.039],
        [-.103,.125,.088,.038],[.081,.144,.076,.046]
      ]);

      if (finishModel(hide)) return null;
      addSettledPiece(hide, animatePopIn);
      recordPlacedBox('terracottaHide', hide, false, 0.02);

      // Exact rotated capsule covering full clay tunnel length & rims + elevated mossy roof perch!
      const rotH = new THREE.Matrix4().makeRotationY(rotY);
      const offH = new THREE.Vector3(x, sy + 0.01, z);
      const hA = new THREE.Vector3(-0.15, 0.095, 0).applyMatrix4(rotH).add(offH);
      const hB = new THREE.Vector3(0.15, 0.095, 0).applyMatrix4(rotH).add(offH);
      aquascape.colliders.capsules.push({ a: hA, b: hB, radius: 0.195 });
      aquascape.shrimpPerches.push(new THREE.Vector3(x, sy + 0.245, z));
      return hide.position.clone();
    }

    if (id === 'lavaRock') {
      // Multi-tiered craggy volcanic basalt formation: primary spire + secondary outcrop +
      // shoulder shelf + volcanic chips + lush crevice moss!
      const rockGroup = new THREE.Group();
      rockGroup.position.set(x, sy + 0.12, z);
      rockGroup.rotation.y = rotY;

      // 1. Primary sculpted volcanic basalt spire (detail 2 = crisp craggy facets at 4x fewer triangles!)
      const primary = new THREE.Mesh(
        createLavaRockGeo(0.20, 0.265, 0.18, index * 13 + 3, 2),
        lavaMat
      );
      primary.position.set(0.01, 0.015, 0);
      primary.rotation.set(0.06, 0.3, -0.08);
      primary.castShadow = true;
      primary.receiveShadow = true;
      rockGroup.add(primary);

      // 2. Secondary angular side outcrop buttress
      const secondary = new THREE.Mesh(
        createLavaRockGeo(0.145, 0.155, 0.135, index * 17 + 11, 2),
        lavaMat
      );
      secondary.position.set(-0.145, -0.045, 0.075);
      secondary.rotation.set(-0.12, 1.2, 0.18);
      secondary.castShadow = true;
      secondary.receiveShadow = true;
      rockGroup.add(secondary);

      // 3. Lower rear-flank basalt shelf
      const shoulder = new THREE.Mesh(
        createLavaRockGeo(0.115, 0.095, 0.11, index * 23 + 19, 2),
        lavaMat
      );
      shoulder.position.set(0.135, -0.075, -0.06);
      shoulder.rotation.set(0.14, -0.7, -0.15);
      shoulder.castShadow = true;
      shoulder.receiveShadow = true;
      rockGroup.add(shoulder);

      // 4. Small volcanic rubble chips nestled into the sand around the base
      const chipSpecs = [
        { cx: 0.12, cy: -0.105, cz: 0.13, rx: 0.044, ry: 0.028, rz: 0.036 },
        { cx: -0.19, cy: -0.108, cz: -0.05, rx: 0.038, ry: 0.025, rz: 0.034 },
        { cx: 0.01, cy: -0.11, cz: 0.18, rx: 0.03, ry: 0.02, rz: 0.026 },
      ];
      chipSpecs.forEach((ch, ci) => {
        const chip = new THREE.Mesh(
          createLavaRockGeo(ch.rx, ch.ry, ch.rz, index * 29 + ci * 9, 2),
          lavaMat
        );
        chip.position.set(ch.cx, ch.cy, ch.cz);
        chip.rotation.y = ci * 1.7 + index;
        chip.castShadow = true;
        chip.receiveShadow = true;
        rockGroup.add(chip);
      });

      // 5. Lush layered moss nestled in the volcanic crevices & sunlit ledge
      mossOn(rockGroup,37*index,[
        [-.098,.117,.118,.061],[.047,.24,.026,.085],[.146,.15,-.085,.055],
        [-.013,.21,-.057,.047],[-.145,.08,-.08,.059]
      ]);

      if (finishModel(rockGroup)) return null;
      addSettledPiece(rockGroup, animatePopIn);
      recordPlacedBox('lavaRock', rockGroup, false, 0.02);

      // Exact rotated multi-sphere colliders covering primary spire, buttress, and shoulder!
      const rotL = new THREE.Matrix4().makeRotationY(rotY);
      const offL = new THREE.Vector3(x, sy + 0.12, z);
      const toWL = (lx: number, ly: number, lz: number) =>
        new THREE.Vector3(lx, ly, lz).applyMatrix4(rotL).add(offL);
      aquascape.colliders.spheres.push(
        { center: toWL(0.01, 0.02, 0), radius: 0.245 },
        { center: toWL(0.02, 0.16, 0), radius: 0.17 },
        { center: toWL(-0.145, -0.04, 0.075), radius: 0.165 },
        { center: toWL(0.135, -0.065, -0.06), radius: 0.13 }
      );
      aquascape.shrimpPerches.push(toWL(0.036, 0.305, 0.028));
      return rockGroup.position.clone();
    }

    if (id === 'almondLeaf') {
      // Realistically contoured curled dried Catappa leaf with veined botanical texture,
      // sculpted midrib ridge, curled margins, and woody petiole stem!
      const leafGroup = new THREE.Group();
      leafGroup.position.set(x, sy + 0.018, z);
      leafGroup.rotation.y = rotY;

      const seed = index * 1.9 + 0.7;
      const leafGeo = createCatappaLeafGeo(seed);
      const leafMesh = new THREE.Mesh(leafGeo, leafBotanicalMat);
      leafMesh.receiveShadow = true;
      leafMesh.castShadow = true;
      leafGroup.add(leafMesh);

      // Sculpted woody petiole stem extending smoothly along the leaf's dorsal midrib spine
      const midrib=[new THREE.Vector3(0,.024,.275)];
      // Sample the actual centre of the blade so the stem meets the rib on every leaf.
      for(let row=44;row>=33;row--) midrib.push(
        new THREE.Vector3().fromBufferAttribute(leafGeo.attributes.position,row*29+14)
      );
      const petioleCurve=new THREE.CatmullRomCurve3(midrib);
      const petioleTube = new THREE.Mesh(
        new THREE.TubeGeometry(petioleCurve, 16, 0.0035, 6, false),
        petioleMat
      );
      petioleTube.userData.skipOutline = true;
      leafGroup.add(petioleTube);

      // Tiny woody petiole base knob
      const stemCap = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 6, 5), petioleMat);
      stemCap.position.set(0, 0.024, 0.276);
      stemCap.userData.skipOutline = true;
      leafGroup.add(stemCap);

      if (finishModel(leafGroup)) return null;
      addSettledPiece(leafGroup, animatePopIn);
      recordPlacedBox('almondLeaf', leafGroup, false, 0.015);

      aquascape.shrimpPerches.push(new THREE.Vector3(x, sy + 0.068, z));
      return leafGroup.position.clone();
    }

    if (id === 'amphora') {
      // True thick-walled miniature earthenware amphora with hollow recessed dark interior,
      // collared rim lip, gracefully ribbed belly, sculpted twin handles with attachment tabs,
      // weathered clay patina texture, and creeping sunlit moss!
      const jar = new THREE.Group();
      jar.position.set(x, sy + 0.095, z);
      jar.rotation.set(0.18, rotY, Math.PI * 0.44, 'YXZ');

      const body = new THREE.Mesh(thickAmphoraGeo, amphoraMat);
      body.castShadow = true;
      body.receiveShadow = true;
      jar.add(body);

      // Sculpted twin curved strap handles with clay attachment tabs
      for (const side of [-1, 1]) {
        const handleCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.054, 0.146, 0),
          new THREE.Vector3(side * 0.104, 0.148, 0),
          new THREE.Vector3(side * 0.125, 0.104, 0),
          new THREE.Vector3(side * 0.102, 0.054, 0),
        ]);
        const handleGeo = new THREE.TubeGeometry(handleCurve, 16, 0.0105, 8, false);
        handleGeo.scale(1.0, 1.0, 1.32); // subtle flattened pottery strap handle
        const handle = new THREE.Mesh(handleGeo, amphoraHandleMat);
        handle.castShadow = true;
        handle.receiveShadow = true;
        jar.add(handle);

        // Thumb-pressed clay attachment tabs at neck and shoulder joins
        const upperTab = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), amphoraHandleMat);
        upperTab.scale.set(0.75, 1.05, 1.25);
        upperTab.position.set(side * 0.058, 0.146, 0);
        jar.add(upperTab);

        const lowerTab = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), amphoraHandleMat);
        lowerTab.scale.set(0.78, 1.18, 1.32);
        lowerTab.position.set(side * 0.101, 0.056, 0);
        jar.add(lowerTab);
      }

      for(const [y,r] of [[-.09,.098],[.093,.086],[.135,.055],[.168,.077]]) {
        const lip=new THREE.Mesh(new THREE.TorusGeometry(r,.0027,6,40),amphoraHandleMat);
        lip.rotation.x=Math.PI/2;
        lip.position.y=y;
        jar.add(lip);
      }
      // The local +X flank faces the surface after the jar tips onto its side.
      mossOn(jar,43*index,[
        [.124,.004,.042,.045],[.114,-.051,.021,.039],[.101,.071,-.035,.031]
      ],true);

      if (finishModel(jar)) return null;
      addSettledPiece(jar, animatePopIn);
      recordPlacedBox('amphora', jar, false, 0.02);

      // Exact rotated capsule covering full tipped amphora from foot to collared rim!
      jar.updateMatrixWorld(true);
      const ampA = new THREE.Vector3(0, -0.14, 0).applyMatrix4(jar.matrixWorld);
      const ampB = new THREE.Vector3(0, 0.16, 0).applyMatrix4(jar.matrixWorld);
      aquascape.colliders.capsules.push({ a: ampA, b: ampB, radius: 0.155 });
      aquascape.shrimpPerches.push(new THREE.Vector3(x, sy + 0.25, z));
      return jar.position.clone();
    }

    if (id === 'quartzPebbles') {
      // Sculpted cluster of 6 varied water-worn milky quartz & warm river stones
      // with subtle crystalline mineral banding nestled naturally into the sand!
      const cluster = new THREE.Group();
      cluster.position.set(x, sy, z);
      cluster.rotation.y = rotY;

      const specs = [
        { ox: 0.0, oz: 0.0, rx: 0.105, ry: 0.062, rz: 0.088, yaw: 0.2, tilt: 0.05, mat: quartzMilkyMat },
        { ox: 0.115, oz: 0.042, rx: 0.078, ry: 0.048, rz: 0.066, yaw: 1.1, tilt: -0.08, mat: quartzWarmMat },
        { ox: -0.092, oz: 0.068, rx: 0.068, ry: 0.042, rz: 0.058, yaw: -0.7, tilt: 0.06, mat: quartzRiverMat },
        { ox: -0.055, oz: -0.085, rx: 0.058, ry: 0.036, rz: 0.052, yaw: 2.0, tilt: -0.05, mat: quartzMilkyMat },
        { ox: 0.062, oz: -0.072, rx: 0.042, ry: 0.028, rz: 0.038, yaw: 0.6, tilt: 0.09, mat: quartzRiverMat },
        { ox: 0.028, oz: 0.096, rx: 0.036, ry: 0.024, rz: 0.032, yaw: -1.4, tilt: -0.04, mat: quartzWarmMat },
      ];

      specs.forEach((sp, pi) => {
        const p = new THREE.Mesh(
          createQuartzPebbleGeo(sp.rx, sp.ry, sp.rz, index * 53 + pi * 11),
          sp.mat
        );
        p.position.set(sp.ox, sp.ry * 0.42, sp.oz);
        p.rotation.set(sp.tilt, sp.yaw, sp.tilt * 0.7);
        p.castShadow = true;
        p.receiveShadow = true;
        cluster.add(p);
      });

      // Tiny cozy velvet moss accent wedged between the two largest quartz stones
      mossOn(cluster,19*index,[[.061,.042,.023,.031],[-.03,.04,-.033,.022]]);

      if (finishModel(cluster)) return null;
      addSettledPiece(cluster, animatePopIn);
      recordPlacedBox('quartzPebbles', cluster, false, 0.015);
      aquascape.colliders.spheres.push({
        center: new THREE.Vector3(x, sy + 0.04, z),
        radius: 0.165,
      });
      aquascape.habitat.stoneCount += 3;
      return cluster.position.clone();
    }

    return null;
  }

  const PLANT_IDS = new Set<string>([
    ...gardenPlants, ...colonyIds,
    'mossCushion',
    'vallisneria',
    'javaFern',
    'anubias',
    'ludwigia',
    'frogbit',
  ]);

  function placeItemAt(
    id: PlaceableItemId,
    x: number,
    z: number,
    rotY: number,
    animatePopIn = true,
    placedIndex?: number
  ): THREE.Vector3 | null {
    const idx = placementSerial++;
    currentPlacedIndex = placedIndex ?? idx;
    if (PLANT_IDS.has(id)) {
      return placePlant(id as PlantItemId, x, z, rotY, idx, animatePopIn);
    }
    return placeDecor(id as DecorItemId, x, z, rotY, idx, animatePopIn);
  }

  function clearAndRebuild(records: PlacedItemRecord[]) {
    disposeSubtreeGeometries(group);
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    while (settledGroup.children.length > 0) {
      settledGroup.remove(settledGroup.children[0]);
    }
    group.add(settledGroup);
    batchDirty = false;
    sways.length = 0;
    floats.length = 0;
    popIns.length = 0;
    livingPlants.length = 0;
    placementSerial = 0;

    aquascape.placedBoxes.length = 0;
    aquascape.plantPickables.length = 0;
    aquascape.placedPickables.length = 0;
    aquascape.shrimpPerches.length = 0;
    aquascape.plantPearlPoints.length = 0;
    aquascape.stonePerches.length = 0;
    aquascape.colliders.capsules.length = 0;
    aquascape.colliders.spheres.length = 0;
    aquascape.colliders.plantCapsules.length = 0;
    aquascape.habitat.driftwoodCount = 0;
    aquascape.habitat.mossPatchCount = 0;
    aquascape.habitat.plantClusterCount = 0;
    aquascape.habitat.stoneCount = 0;

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      placeItemAt(rec.id, rec.x, rec.z, rec.rotY, false, i);
    }
    flushStaticBatch();
  }

  function createPlaceableModel(id: PlaceableItemId, seed = 0) {
    const model = new THREE.Group();
    if (PLANT_IDS.has(id)) placePlant(id as PlantItemId, 0, 0, 0, seed, false, model);
    else placeDecor(id as DecorItemId, 0, 0, 0, seed, false, model);
    return model;
  }

  function createGhostPreview(id: PlaceableItemId): THREE.Group {
    const ghost = new THREE.Group();

    const ghostMat = new THREE.MeshStandardMaterial({
      color: '#e8f5d8',
      emissive: new THREE.Color('#77b86a'),
      emissiveIntensity: 0.42,
      roughness: 0.4,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#fff4c4',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const body = createPlaceableModel(id, placementSerial);
    const size = new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.z) * 0.5;
    body.traverse(obj => {
      obj.userData.skipOutline = true;
      if (obj instanceof THREE.Mesh) {
        obj.material = ghostMat;
        obj.castShadow = false;
      }
    });
    ghost.userData.bodyObj = body;
    ghost.userData.ghostMat = ghostMat;
    ghost.userData.ringMat = ringMat;
    ghost.add(body);

    // Crisp glowing ground footprint ring + forward orientation arrow
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.018, radius, 32), ringMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.016;
    ring.userData.skipOutline = true;
    ghost.add(ring);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, radius + 0.09);
    arrowShape.lineTo(-0.042, radius + 0.015);
    arrowShape.lineTo(0.042, radius + 0.015);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI * 0.5);
    const arrow = new THREE.Mesh(arrowGeo, ringMat);
    arrow.position.y = 0.018;
    arrow.userData.skipOutline = true;
    ghost.add(arrow);

    return ghost;
  }

  return {
    group,
    placeItemAt,
    clearAndRebuild,
    createGhostPreview,
    createPlaceableModel,
    update(time: number, plantHealth = 90) {
      // Visual lushness feedback driven on GPU for batched plants + smooth pop-in batching
      const healthScale = THREE.MathUtils.lerp(0.76, 1.0, THREE.MathUtils.clamp((plantHealth - 15) / 85, 0, 1));
      const curLush = waterRig.causticUniforms.uPlantLush.value;
      waterRig.causticUniforms.uPlantLush.value = curLush + (healthScale - curLush) * 0.04;
      flushStaticBatch();

      const poppingSet = new Set(popIns.map((p) => p.obj));
      for (const lp of livingPlants) {
        if (poppingSet.has(lp)) continue;
        const cur = lp.scale.y;
        const next = cur + (healthScale - cur) * 0.04;
        const xz = 0.88 + ((next - 0.76) / 0.24) * 0.12;
        lp.scale.set(xz, next, xz);
      }

      for (const sw of sways) {
        sw.obj.rotation.x = sw.baseX + Math.sin(time * sw.speed + sw.phase) * sw.amp;
        sw.obj.rotation.z = sw.baseZ + Math.cos(time * sw.speed * 0.85 + sw.phase) * sw.amp;
      }

      // Floating Frogbit gentle bobbing + strict rosette-to-rosette & glass-wall separation (ZERO overlap!)
      for (const fl of floats) {
        const dx = fl.bx + Math.sin(time * 0.28 + fl.phase) * 0.016;
        const dz = fl.bz + Math.cos(time * 0.24 + fl.phase) * 0.016;
        fl.obj.position.set(dx, WATER_Y + waterWaveOffset(dx, dz, time) + 0.007, dz);
        fl.obj.rotation.y = fl.angle + Math.sin(time * 0.3 + fl.phase) * 0.09;
        fl.obj.rotation.z = Math.sin(time * 1.1 + fl.phase) * 0.025;
      }
      for (let i = 0; i < floats.length; i++) {
        for (let j = i + 1; j < floats.length; j++) {
          const a = floats[i];
          const b = floats[j];
          const ddx = b.obj.position.x - a.obj.position.x;
          const ddz = b.obj.position.z - a.obj.position.z;
          const minSep = a.outerR + b.outerR + 0.012;
          const distSq = ddx * ddx + ddz * ddz;
          if (distSq < minSep * minSep) {
            const dist = Math.sqrt(distSq);
            const nx = dist > 1e-4 ? ddx / dist : 1;
            const nz = dist > 1e-4 ? ddz / dist : 0;
            const push = (minSep - dist) * 0.5;
            a.obj.position.x -= nx * push;
            a.obj.position.z -= nz * push;
            b.obj.position.x += nx * push;
            b.obj.position.z += nz * push;
            // Gently relax base anchors so clusters settle cleanly apart
            a.bx -= nx * push * 0.08;
            a.bz -= nz * push * 0.08;
            b.bx += nx * push * 0.08;
            b.bz += nz * push * 0.08;
          }
        }
        const fl = floats[i];
        const maxX = INNER_HALF_W - fl.outerR - 0.04;
        const maxZ = INNER_HALF_D - fl.outerR - 0.04;
        fl.obj.position.x = THREE.MathUtils.clamp(fl.obj.position.x, -maxX, maxX);
        fl.obj.position.z = THREE.MathUtils.clamp(fl.obj.position.z, -maxZ, maxZ);
        fl.bx = THREE.MathUtils.clamp(fl.bx, -maxX, maxX);
        fl.bz = THREE.MathUtils.clamp(fl.bz, -maxZ, maxZ);
      }
      for (let i = popIns.length - 1; i >= 0; i--) {
        const p = popIns[i];
        p.progress = Math.min(1, p.progress + 0.055);
        // Elastic cozy overshoot pop-in!
        const t = p.progress;
        const ease = 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 1.4);
        p.obj.scale.setScalar(Math.max(0.01, ease * p.targetScale));
        if (p.progress >= 1) {
          p.obj.scale.setScalar(p.targetScale);
          popIns.splice(i, 1);
        }
      }
    },
  };
}
