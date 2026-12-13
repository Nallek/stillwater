import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt } from './constants';
import {
  createDriftwoodTexture,
  createMossTexture,
  createSandTexture,
  createStoneTexture,
} from './textures';
import { WaterRig, enhanceUnderwaterMaterial, waterWaveOffset } from './water';

export interface CapsuleCollider {
  a: THREE.Vector3;
  b: THREE.Vector3;
  radius: number;
}

export interface SphereCollider {
  center: THREE.Vector3;
  radius: number;
}

export interface TankColliders {
  capsules: CapsuleCollider[];
  spheres: SphereCollider[];
}

export interface TankHabitatSummary {
  driftwoodCount: number;
  mossPatchCount: number;
  plantClusterCount: number;
  stoneCount: number;
  openWaterLiters: number;
}

export interface AquascapeRig {
  group: THREE.Group;
  shrimpPerches: THREE.Vector3[];
  plantPearlPoints: THREE.Vector3[];
  stonePerches: THREE.Vector3[];
  plantPickables: THREE.Object3D[];
  colliders: TankColliders;
  habitat: TankHabitatSummary;
  update: (time: number) => void;
}

interface SwayItem {
  obj: THREE.Object3D;
  baseRotX: number;
  baseRotZ: number;
  ampX: number;
  ampZ: number;
  speed: number;
  phase: number;
}

interface BranchKnot {
  t: number;
  theta: number;
  amp: number;
  spread: number;
}

interface BranchOptions {
  ridgeAmp?: number;
  twist?: number;
  flareStart?: number;
  flareEnd?: number;
  buttressLobes?: number;
  knots?: BranchKnot[];
  seed?: number;
  capStart?: boolean;
  capEnd?: boolean;
  vertexShading?: boolean;
  uvRepeatY?: number;
}

// -----------------------------------------------------------------------------
// Deterministic PRNG & Procedural Botanical Canvas Textures
// -----------------------------------------------------------------------------

function seededRand(seed: number): () => number {
  let s = Math.floor(seed * 1000) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/**
 * Vallisneria ribbon blade texture:
 * Deep olive basal sheath -> translucent meadow-green mid-blade -> warm sunlit tip,
 * overlaid with delicate parallel longitudinal veins and subtle transverse cellular cross-bars.
 */
function createVallisneriaTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const rand = seededRand(701);

  // Canvas y=0 maps to UV v=1 (leaf tip), y=h maps to UV v=0 (leaf base)
  const baseGrad = ctx.createLinearGradient(0, h, 0, 0);
  baseGrad.addColorStop(0.0, '#2c5a2a');
  baseGrad.addColorStop(0.16, '#427c38');
  baseGrad.addColorStop(0.55, '#68ad4d');
  baseGrad.addColorStop(0.84, '#92c95d');
  baseGrad.addColorStop(1.0, '#b5dc74');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft darker leaf margins for botanical depth
  const marginGrad = ctx.createLinearGradient(0, 0, w, 0);
  marginGrad.addColorStop(0.0, 'rgba(34, 72, 30, 0.38)');
  marginGrad.addColorStop(0.16, 'rgba(34, 72, 30, 0.0)');
  marginGrad.addColorStop(0.5, 'rgba(195, 232, 128, 0.14)');
  marginGrad.addColorStop(0.84, 'rgba(34, 72, 30, 0.0)');
  marginGrad.addColorStop(1.0, 'rgba(34, 72, 30, 0.38)');
  ctx.fillStyle = marginGrad;
  ctx.fillRect(0, 0, w, h);

  // Painterly translucent mottling
  for (let i = 0; i < 42; i++) {
    const mx = rand() * w;
    const my = rand() * h;
    const rw = 10 + rand() * 24;
    const rh = 24 + rand() * 58;
    const g = ctx.createRadialGradient(mx, my, 1, mx, my, rh);
    const warm = rand() > 0.45;
    g.addColorStop(0, warm ? 'rgba(196, 234, 125, 0.14)' : 'rgba(38, 82, 34, 0.13)');
    g.addColorStop(1, 'rgba(104, 173, 77, 0)');
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(rw / rh, 1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rh, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle transverse cross-bars (classic Vallisneria lacunae ladder cells)
  for (let y = 14; y < h - 18; y += 7 + Math.floor(rand() * 5)) {
    const alpha = 0.09 + rand() * 0.11;
    ctx.strokeStyle = rand() > 0.4 ? `rgba(206, 238, 146, ${alpha})` : `rgba(42, 84, 34, ${alpha * 0.9})`;
    ctx.lineWidth = 0.9 + rand() * 0.6;
    ctx.beginPath();
    const xStart = 8 + rand() * 14;
    const xEnd = w - 8 - rand() * 14;
    ctx.moveTo(xStart, y);
    ctx.lineTo(xEnd, y + (rand() - 0.5) * 2.2);
    ctx.stroke();
  }

  // Parallel longitudinal veins (central mid-vein + flanking parallel vascular bundles)
  const veinXs = [0.1, 0.21, 0.33, 0.43, 0.5, 0.57, 0.67, 0.79, 0.9];
  veinXs.forEach((vxNorm, idx) => {
    const x = vxNorm * w;
    const isCenter = idx === 4;
    const isMajor = idx === 2 || idx === 4 || idx === 6;

    // Soft dark shadow alongside major veins
    ctx.strokeStyle = isCenter ? 'rgba(32, 68, 28, 0.28)' : 'rgba(36, 74, 30, 0.18)';
    ctx.lineWidth = isCenter ? 3.2 : isMajor ? 2.1 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x + 1.2, h);
    ctx.lineTo(x + 1.2, 0);
    ctx.stroke();

    // Bright translucent vascular highlight
    ctx.strokeStyle = isCenter
      ? 'rgba(205, 238, 142, 0.46)'
      : isMajor
        ? 'rgba(186, 224, 124, 0.34)'
        : 'rgba(168, 210, 110, 0.22)';
    ctx.lineWidth = isCenter ? 2.0 : isMajor ? 1.35 : 0.9;
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x, 0);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Java Fern (Microsorum pteropus) frond texture:
 * Rich leathery forest-to-meadow fern green with prominent tapering midrib (costa),
 * arching pinnate lateral veins, and delicate reticulate cross-veinlets.
 */
function createJavaFernTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const rand = seededRand(812);

  // y=h is basal stipe, y=0 is pointed apex
  const baseGrad = ctx.createLinearGradient(0, h, 0, 0);
  baseGrad.addColorStop(0.0, '#274c25');
  baseGrad.addColorStop(0.16, '#366831');
  baseGrad.addColorStop(0.48, '#4c8c3e');
  baseGrad.addColorStop(0.82, '#62a448');
  baseGrad.addColorStop(1.0, '#81bf59');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle leathery margin shading
  const edgeGrad = ctx.createLinearGradient(0, 0, w, 0);
  edgeGrad.addColorStop(0.0, 'rgba(26, 54, 24, 0.42)');
  edgeGrad.addColorStop(0.14, 'rgba(26, 54, 24, 0.0)');
  edgeGrad.addColorStop(0.5, 'rgba(130, 190, 92, 0.12)');
  edgeGrad.addColorStop(0.86, 'rgba(26, 54, 24, 0.0)');
  edgeGrad.addColorStop(1.0, 'rgba(26, 54, 24, 0.42)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  // Organic botanical blotching
  for (let i = 0; i < 65; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 14 + rand() * 36;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(146, 202, 92, 0.13)' : 'rgba(30, 62, 26, 0.14)');
    g.addColorStop(1, 'rgba(76, 140, 62, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Arching pinnate lateral veins branching gracefully off the central midrib
  const midX = w * 0.5;
  const pairCount = 15;
  for (let p = 0; p < pairCount; p++) {
    const t = 0.12 + (p / (pairCount - 1)) * 0.78; // 0 = base, 1 = tip
    const yStart = h * (1 - t);
    const reachY = 38 + (1 - Math.abs(t - 0.5)) * 28;
    const thickness = Math.max(0.85, 2.3 * (1 - t * 0.58));

    for (const side of [-1, 1]) {
      const jitter = (rand() - 0.5) * 10;
      const y0 = yStart + (side > 0 ? 4 : -4);
      const cp1x = midX + side * (w * 0.18);
      const cp1y = y0 - reachY * 0.34;
      const cp2x = midX + side * (w * 0.36);
      const cp2y = y0 - reachY * 0.72 + jitter * 0.4;
      const endX = midX + side * (w * 0.48);
      const endY = Math.max(8, y0 - reachY * 1.12 + jitter);

      // Subtle dark vein crease
      ctx.strokeStyle = 'rgba(26, 56, 24, 0.32)';
      ctx.lineWidth = thickness + 1.1;
      ctx.beginPath();
      ctx.moveTo(midX, y0 + 1.2);
      ctx.bezierCurveTo(cp1x, cp1y + 1.2, cp2x, cp2y + 1.2, endX, endY + 1.2);
      ctx.stroke();

      // Lighter vascular vein core
      ctx.strokeStyle = 'rgba(154, 210, 104, 0.42)';
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(midX, y0);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
      ctx.stroke();

      // Delicate reticulate secondary veinlets forking off each lateral vein
      for (let sub = 0; sub < 2; sub++) {
        const st = 0.38 + sub * 0.28;
        const sx = midX + side * (w * 0.44 * st);
        const sy = y0 - reachY * (st * 0.9);
        ctx.strokeStyle = 'rgba(142, 198, 96, 0.24)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(
          sx + side * 14,
          sy - 12,
          sx + side * 24,
          Math.max(6, sy - 24 - rand() * 8)
        );
        ctx.stroke();
      }
    }
  }

  // Prominent sculpted tapering central midrib (costa)
  for (let seg = 0; seg < 24; seg++) {
    const t0 = seg / 24;
    const t1 = (seg + 1) / 24;
    const y0 = h * (1 - t0);
    const y1 = h * (1 - t1);
    const ribW = THREE.MathUtils.lerp(7.2, 1.4, Math.pow(t0, 0.72));

    ctx.strokeStyle = 'rgba(24, 52, 22, 0.42)';
    ctx.lineWidth = ribW + 2.4;
    ctx.beginPath();
    ctx.moveTo(midX, y0);
    ctx.lineTo(midX, y1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(154, 206, 98, 0.68)';
    ctx.lineWidth = ribW;
    ctx.beginPath();
    ctx.moveTo(midX, y0);
    ctx.lineTo(midX, y1);
    ctx.stroke();
  }

  // Faint mature fern sporangia/speckle patina near mid-blade
  for (let i = 0; i < 24; i++) {
    const sx = w * (0.24 + rand() * 0.52);
    const sy = h * (0.18 + rand() * 0.52);
    if (Math.abs(sx - midX) < 10) continue;
    ctx.fillStyle = 'rgba(54, 68, 32, 0.22)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.4 + rand() * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Anubias barteri var. nana heart-ovate leaf texture:
 * Deep glossy emerald-jade lamina with crisp tapering central midrib,
 * gracefully arching camptodromous veins, and subtle waxy specular mottling.
 */
function createAnubiasTexture(): THREE.CanvasTexture {
  const s = 256;
  const [c, ctx] = makeCanvas(s, s);
  const rand = seededRand(923);

  // y=s is cordate heart base, y=0 is blunt ovate tip
  const grad = ctx.createRadialGradient(s * 0.5, s * 0.44, 14, s * 0.5, s * 0.52, s * 0.62);
  grad.addColorStop(0.0, '#4a944e');
  grad.addColorStop(0.45, '#34773e');
  grad.addColorStop(0.82, '#245930');
  grad.addColorStop(1.0, '#1c4627');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Subtle glossy jade sheen patches on the two upper lobes
  for (const side of [-1, 1]) {
    const sheen = ctx.createRadialGradient(
      s * (0.5 + side * 0.19),
      s * 0.46,
      4,
      s * (0.5 + side * 0.19),
      s * 0.46,
      s * 0.24
    );
    sheen.addColorStop(0, 'rgba(116, 188, 114, 0.26)');
    sheen.addColorStop(1, 'rgba(52, 119, 62, 0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(s * (0.5 + side * 0.19), s * 0.46, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine organic waxy speckle
  for (let i = 0; i < 48; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 6 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(96, 166, 94, 0.12)' : 'rgba(20, 52, 28, 0.14)');
    g.addColorStop(1, 'rgba(40, 96, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Curving camptodromous lateral veins sweeping smoothly toward the leaf apex
  const midX = s * 0.5;
  const veinStarts = [0.84, 0.72, 0.6, 0.48, 0.36, 0.24];
  veinStarts.forEach((vFrac, idx) => {
    const y0 = s * vFrac;
    const lw = Math.max(0.9, 2.2 - idx * 0.2);
    for (const side of [-1, 1]) {
      const span = s * (0.43 - idx * 0.03);
      const lift = s * (0.34 - idx * 0.025);
      const cp1x = midX + side * span * 0.58;
      const cp1y = y0 - lift * 0.16;
      const cp2x = midX + side * span * 0.96;
      const cp2y = y0 - lift * 0.62;
      const ex = midX + side * span * 0.52;
      const ey = Math.max(10, y0 - lift * 1.18);

      ctx.strokeStyle = 'rgba(18, 46, 24, 0.38)';
      ctx.lineWidth = lw + 1.1;
      ctx.beginPath();
      ctx.moveTo(midX, y0 + 1);
      ctx.bezierCurveTo(cp1x, cp1y + 1, cp2x, cp2y + 1, ex, ey + 1);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(128, 196, 112, 0.38)';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(midX, y0);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, ex, ey);
      ctx.stroke();
    }
  });

  // Central tapering midrib
  for (let seg = 0; seg < 16; seg++) {
    const t0 = seg / 16;
    const t1 = (seg + 1) / 16;
    const y0 = s * (0.94 - t0 * 0.88);
    const y1 = s * (0.94 - t1 * 0.88);
    const ribW = THREE.MathUtils.lerp(5.2, 1.1, Math.pow(t0, 0.75));

    ctx.strokeStyle = 'rgba(16, 42, 22, 0.45)';
    ctx.lineWidth = ribW + 2.0;
    ctx.beginPath();
    ctx.moveTo(midX, y0);
    ctx.lineTo(midX, y1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(138, 202, 118, 0.62)';
    ctx.lineWidth = ribW;
    ctx.beginPath();
    ctx.moveTo(midX, y0);
    ctx.lineTo(midX, y1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Floating Frogbit (Limnobium laevigatum) pad texture:
 * Radial sunlit floating leaf green with darker central sinus cup,
 * warm chartreuse-lime outer rim, and radiating palmate veins.
 */
function createFrogbitTexture(): THREE.CanvasTexture {
  const s = 256;
  const [c, ctx] = makeCanvas(s, s);
  const rand = seededRand(614);
  const cx = s * 0.5;
  const cy = s * 0.5;

  const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, s * 0.5);
  rad.addColorStop(0.0, '#4a7f34');
  rad.addColorStop(0.24, '#63a142');
  rad.addColorStop(0.72, '#81bc4f');
  rad.addColorStop(0.92, '#99cd5e');
  rad.addColorStop(1.0, '#729e40');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, s, s);

  // Subtle radial blotches
  for (let i = 0; i < 40; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 16 + rand() * (s * 0.36);
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist;
    const r = 10 + rand() * 20;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(182, 226, 108, 0.2)' : 'rgba(56, 102, 38, 0.16)');
    g.addColorStop(1, 'rgba(128, 188, 79, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Radiating palmate veins fanning outward from the central heart sinus
  const veinCount = 11;
  for (let i = 0; i < veinCount; i++) {
    // Skip right through the notch around angle 0 (+x)
    const ang = ((i + 0.5) / veinCount) * Math.PI * 1.72 + 0.44;
    const bend = (i % 2 === 0 ? 1 : -1) * 0.14;
    const len = s * 0.46;
    const cpX = cx + Math.cos(ang + bend) * len * 0.55;
    const cpY = cy + Math.sin(ang + bend) * len * 0.55;
    const ex = cx + Math.cos(ang) * len;
    const ey = cy + Math.sin(ang) * len;

    ctx.strokeStyle = 'rgba(46, 86, 30, 0.24)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cpX, cpY, ex, ey);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(196, 232, 128, 0.42)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cpX, cpY, ex, ey);
    ctx.stroke();
  }

  // Subtle concentric spongy-tissue vein rings
  for (let ring = 1; ring <= 3; ring++) {
    ctx.strokeStyle = 'rgba(176, 218, 110, 0.14)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(cx, cy, ring * s * 0.125, 0.35, Math.PI * 2 - 0.35);
    ctx.stroke();
  }

  // Central sinus dimple accent
  const centerGlow = ctx.createRadialGradient(cx + 4, cy, 1, cx + 4, cy, 18);
  centerGlow.addColorStop(0, 'rgba(72, 92, 38, 0.42)');
  centerGlow.addColorStop(1, 'rgba(72, 92, 38, 0)');
  ctx.fillStyle = centerGlow;
  ctx.beginPath();
  ctx.arc(cx + 4, cy, 18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// -----------------------------------------------------------------------------
// Collision & Sculptural Geometry Builders
// -----------------------------------------------------------------------------

/**
 * Samples a curved driftwood branch into accurate 3D capsule segments for solid collisions.
 */
function addCurveCapsules(
  target: CapsuleCollider[],
  curve: THREE.CatmullRomCurve3,
  steps: number,
  radiusStart: number,
  radiusEnd: number,
  extraPadding = 0.015
): void {
  let prev = curve.getPointAt(0);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const next = curve.getPointAt(t);
    const tMid = (i - 0.5) / steps;
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(tMid, 0.85)) + extraPadding;
    target.push({ a: prev.clone(), b: next.clone(), radius: r });
    prev = next;
  }
}

/**
 * Gnarled organic branch/root geometry along a 3D Catmull-Rom curve.
 * Features outward-facing winding, blended UV-seam normals, fluted bark furrows,
 * knot swells, flared root buttresses, subtle furrow/collar vertex shading, and rounded end caps.
 */
function createTaperedBranchGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  radialSegments: number,
  radiusStart: number,
  radiusEnd: number,
  opts: BranchOptions = {}
): THREE.BufferGeometry {
  const {
    ridgeAmp = 0.075,
    twist = 4.2,
    flareStart = 0,
    flareEnd = 0,
    buttressLobes = 4,
    knots = [],
    seed = 1.0,
    capStart = true,
    capEnd = true,
    vertexShading = true,
    uvRepeatY = 2.6,
  } = opts;

  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const ringRadii: number[][] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseR = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.84));

    // Smooth root buttress flare where trunks/roots plunge into the sandbed
    const startFlareWeight = flareStart > 0 ? Math.pow(Math.max(0, 1 - t / 0.24), 2.1) : 0;
    const endFlareWeight = flareEnd > 0 ? Math.pow(Math.max(0, (t - 0.76) / 0.24), 2.1) : 0;

    const currentRingR: number[] = [];

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const spiral = theta + t * twist + seed;

      // Fluted bark furrows: organic longitudinal ridges + subtle carved channels
      const primaryFlute = Math.sin(spiral * 3.0) * 0.55 + Math.cos(spiral * 5.0 - t * 3.2) * 0.3;
      const barkFurrow = (1.0 - Math.abs(Math.sin(spiral * 4.0 + seed * 0.7))) * 0.35 - 0.175;
      let radialScale = 1.0 + (primaryFlute + barkFurrow) * ridgeAmp;

      // Localized organic knot swells (burls / old branch collars)
      let knotBoost = 0;
      for (const k of knots) {
        const dt = (t - k.t) / k.spread;
        const dAng = Math.atan2(Math.sin(theta - k.theta), Math.cos(theta - k.theta));
        const g = Math.exp(-(dt * dt + dAng * dAng * 0.85));
        knotBoost += g * k.amp;
      }
      radialScale += knotBoost;

      // Flared multi-lobed root buttresses at sand-entry ends
      if (startFlareWeight > 0.001) {
        const lobe = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.cos(theta * buttressLobes + seed), 1.6);
        radialScale += startFlareWeight * flareStart * lobe;
      }
      if (endFlareWeight > 0.001) {
        const lobe = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.cos(theta * buttressLobes - seed), 1.6);
        radialScale += endFlareWeight * flareEnd * lobe;
      }

      const r = Math.max(0.001, baseR * radialScale);
      currentRingR.push(r);

      // Outward-facing convention matching Three.js TubeGeometry (cos*N - sin*B)
      const cos = Math.cos(theta);
      const sin = -Math.sin(theta);
      const nx = cos * N.x + sin * B.x;
      const ny = cos * N.y + sin * B.y;
      const nz = cos * N.z + sin * B.z;

      positions.push(p.x + r * nx, p.y + r * ny, p.z + r * nz);
      uvs.push(u, t * uvRepeatY);

      if (vertexShading) {
        // Subtle painterly bark shading: warmer sunlit upper ridges, deeper crevices & sand collars
        const furrowShade = THREE.MathUtils.clamp((radialScale - 0.92) * 0.45, -0.14, 0.1);
        const sunLift = Math.max(0, ny) * 0.08;
        const collarDarken = (startFlareWeight + endFlareWeight) * 0.14;
        const lum = THREE.MathUtils.clamp(0.95 + furrowShade + sunLift - collarDarken, 0.72, 1.07);
        colors.push(lum * 1.02, lum * 0.98, lum * 0.93);
      }
    }
    ringRadii.push(currentRingR);
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Smooth rounded end cap at t = 1 (weathered tip dome)
  if (capEnd) {
    const pEnd = curve.getPointAt(1);
    const TEnd = frames.tangents[segments];
    const NEnd = frames.normals[segments];
    const BEnd = frames.binormals[segments];
    const lastRing = ringRadii[segments];
    const avgTipR = Math.max(0.0012, lastRing.reduce((acc, v) => acc + v, 0) / lastRing.length);

    const domeRingStart = positions.length / 3;
    const prevRingStart = segments * stride;
    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = -Math.sin(theta);
      const r = Math.max(0.0008, lastRing[j] * 0.52);
      positions.push(
        pEnd.x + TEnd.x * avgTipR * 0.42 + r * (cos * NEnd.x + sin * BEnd.x),
        pEnd.y + TEnd.y * avgTipR * 0.42 + r * (cos * NEnd.y + sin * BEnd.y),
        pEnd.z + TEnd.z * avgTipR * 0.42 + r * (cos * NEnd.z + sin * BEnd.z)
      );
      uvs.push(u, uvRepeatY + 0.08);
      if (vertexShading) colors.push(0.96, 0.92, 0.87);
    }

    for (let j = 0; j < radialSegments; j++) {
      const a = prevRingStart + j;
      const b = domeRingStart + j;
      const c = domeRingStart + j + 1;
      const d = prevRingStart + j + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }

    const apexIdx = positions.length / 3;
    positions.push(
      pEnd.x + TEnd.x * avgTipR * 0.72,
      pEnd.y + TEnd.y * avgTipR * 0.72,
      pEnd.z + TEnd.z * avgTipR * 0.72
    );
    uvs.push(0.5, uvRepeatY + 0.14);
    if (vertexShading) colors.push(0.98, 0.94, 0.89);

    for (let j = 0; j < radialSegments; j++) {
      indices.push(domeRingStart + j, apexIdx, domeRingStart + j + 1);
    }
  }

  // Watertight rounded cap at t = 0
  if (capStart) {
    const pStart = curve.getPointAt(0);
    const TStart = frames.tangents[0];
    const startRing = ringRadii[0];
    const avgStartR = Math.max(0.0012, startRing.reduce((acc, v) => acc + v, 0) / startRing.length);
    const startApexIdx = positions.length / 3;
    positions.push(
      pStart.x - TStart.x * avgStartR * 0.35,
      pStart.y - TStart.y * avgStartR * 0.35,
      pStart.z - TStart.z * avgStartR * 0.35
    );
    uvs.push(0.5, -0.06);
    if (vertexShading) colors.push(0.8, 0.76, 0.72);

    for (let j = 0; j < radialSegments; j++) {
      indices.push(startApexIdx, j, j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (vertexShading) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Blend normals across the j=0 / j=radialSegments UV seam so ink outlines never draw a seam line
  const normAttr = geo.attributes.normal;
  const totalRings = capEnd ? segments + 2 : segments + 1;
  for (let i = 0; i < totalRings; i++) {
    const idx0 = i * stride;
    const idxLast = i * stride + radialSegments;
    const nx = normAttr.getX(idx0) + normAttr.getX(idxLast);
    const ny = normAttr.getY(idx0) + normAttr.getY(idxLast);
    const nz = normAttr.getZ(idx0) + normAttr.getZ(idxLast);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(idx0, nx / len, ny / len, nz / len);
    normAttr.setXYZ(idxLast, nx / len, ny / len, nz / len);
  }
  normAttr.needsUpdate = true;
  return geo;
}

/**
 * Water-worn river cobble with subtle tilted sedimentary strata,
 * natural stream-rounded asymmetry, flat resting base, and delicate mineral banding colors.
 * Returns both the geometry and its exact top Y extent for accurate stone perches.
 */
function createRiverStoneGeometry(
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  detail = 3
): { geo: THREE.BufferGeometry; topY: number } {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const tilt = ((seed * 1.7) % 0.6) - 0.3;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  let maxY = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Broad organic river-worn silhouette
    const macro =
      Math.sin(ux * 2.1 + seed) * 0.085 +
      Math.cos(uy * 2.5 - seed * 1.3) * 0.055 +
      Math.sin(uz * 2.3 + seed * 1.9) * 0.075;

    // Subtle stream-current taper (slightly fuller on one end like a real river cobble)
    const asym = ux * 0.065 * Math.cos(seed) + uz * 0.05 * Math.sin(seed * 1.4);

    // Subtle sedimentary bedding strata along tilted mineral planes
    const strataCoord = uy * cosT + ux * sinT;
    const strata =
      Math.sin(strataCoord * 10.5 + seed * 2.1) * 0.022 +
      Math.cos(strataCoord * 19.0 - seed) * 0.009;

    const scale = 1.0 + macro + asym + strata;
    let x = ux * rx * scale;
    let y = uy * ry * scale;
    let z = uz * rz * scale;

    // Smoothly flattened resting belly so cobbles sit embedded in sand with zero hover
    const flatCutoff = -ry * 0.28;
    if (y < flatCutoff) {
      y = flatCutoff + (y - flatCutoff) * 0.26;
    }

    if (y > maxY) maxY = y;
    pos.setXYZ(i, x, y, z);

    // Subtle sedimentary mineral color variation (slightly darker damp base, softly banded sides, sunlit top)
    const bandTone = Math.sin(strataCoord * 10.5 + seed * 2.1) * 0.045;
    const baseDamp = THREE.MathUtils.smoothstep(uy, -0.9, -0.15) * 0.11 + 0.89;
    const topWarmth = Math.max(0, uy) * 0.055;
    const rCol = THREE.MathUtils.clamp(baseDamp + bandTone + topWarmth, 0.82, 1.06);
    const gCol = THREE.MathUtils.clamp(baseDamp + bandTone * 0.85 + topWarmth * 0.95, 0.82, 1.05);
    const bCol = THREE.MathUtils.clamp(baseDamp + bandTone * 0.65 + topWarmth * 0.72, 0.8, 1.03);
    colors[i * 3] = rCol;
    colors[i * 3 + 1] = gCol;
    colors[i * 3 + 2] = bCol;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return { geo, topY: maxY };
}

/**
 * Compact smooth water-worn micro-pebble for embedding around cobbles and driftwood roots.
 */
function createMicroPebbleGeometry(rx: number, ry: number, rz: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const n =
      Math.sin(ux * 2.4 + seed) * 0.08 +
      Math.cos(uz * 2.6 - seed * 1.5) * 0.07 +
      ux * 0.05;
    const sc = 1.0 + n;
    let y = uy * ry * sc;
    if (y < -ry * 0.3) {
      y = -ry * 0.3 + (y + ry * 0.3) * 0.3;
    }
    pos.setXYZ(i, ux * rx * sc, y, uz * rz * sc);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Low-profile contoured organic moss base pad that hugs the driftwood curvature.
 */
function createMossPadGeometry(rx: number, ry: number, rz: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 14, 9);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const ang = Math.atan2(uz, ux);
    const radial = Math.hypot(ux, uz);

    // Organic lobed perimeter + gentle mossy pillow undulations
    const lobe = 1.0 + Math.sin(ang * 3.0 + seed) * 0.13 + Math.cos(ang * 5.0 - seed * 1.4) * 0.07;
    const pillow = 1.0 + Math.sin(ux * 5.2 + seed) * 0.07 + Math.cos(uz * 5.4 - seed) * 0.07;

    const x = ux * rx * lobe;
    const z = uz * rz * lobe;
    // Slightly cupped underside so the pad drapes over cylindrical driftwood ridges
    const drapeDip = radial * radial * ry * 0.36;
    let y = uy * ry * pillow;
    if (uy < 0) {
      y *= 0.45;
    }
    y -= drapeDip;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Soft velvety organic moss sub-tuft or delicate sunlit tip tuft (smooth normals, zero facets).
 */
function createMossTuftGeometry(rx: number, ry: number, rz: number, seed: number, detailW = 9, detailH = 7): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, detailW, detailH);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const bump =
      1.0 +
      Math.sin(ux * 4.8 + seed) * 0.1 +
      Math.cos(uz * 5.1 - seed * 1.3) * 0.1 +
      Math.sin((ux + uz) * 6.5 + seed) * 0.05;
    let y = uy * ry * bump;
    if (uy < -0.15) {
      y = -0.15 * ry + (y + 0.15 * ry) * 0.35;
    }
    pos.setXYZ(i, ux * rx * bump, y, uz * rz * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vallisneria ribbon blade with sturdy basal sheath, concave light-catching trough,
 * gentle helical twist, graceful current arch, and non-degenerate rounded tip (min width >= 0.008).
 */
function createVallisneriaBladeGeometry(
  height: number,
  width: number,
  curveAmount: number,
  twistAmount: number
): THREE.BufferGeometry {
  const segsX = 3;
  const segsY = 18;
  const geo = new THREE.PlaneGeometry(width, height, segsX, segsY);
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position;
  const halfW = Math.max(0.005, width * 0.5);
  const minWidthRatio = Math.max(0.14, 0.008 / width);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / height, 0, 1);
    const xNorm = THREE.MathUtils.clamp(x / halfW, -1, 1);

    // Authentic tape-grass profile: compact basal sheath -> steady strap -> smoothly rounded tip
    const sheath = 0.64 + THREE.MathUtils.smoothstep(t, 0.0, 0.14) * 0.36;
    const tipTaper = 1.0 - Math.pow(THREE.MathUtils.smoothstep(t, 0.68, 1.0), 1.55) * (1.0 - minWidthRatio);
    const localHalfW = Math.max(0.004, halfW * sheath * tipTaper);
    const lx = xNorm * localHalfW;

    // Subtle concave cross-section trough so blades model light naturally
    const troughZ = (xNorm * xNorm - 0.35) * localHalfW * 0.22 * (1.0 - t * 0.4);

    // Gentle helical twist along the blade length
    const twistAng = t * twistAmount + Math.sin(t * Math.PI * 1.4) * 0.28;
    const cosTw = Math.cos(twistAng);
    const sinTw = Math.sin(twistAng);
    const rx = lx * cosTw - troughZ * sinTw;
    const rz = lx * sinTw + troughZ * cosTw;

    // Graceful outward water-current arch + tiny organic S-sway in silhouette
    const archZ = Math.pow(t, 1.65) * curveAmount;
    const lateralDrift = Math.sin(t * Math.PI * 1.15) * width * 0.24;

    pos.setXYZ(i, rx + lateralDrift, y, rz + archZ);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Java Fern (Microsorum pteropus) arching lanceolate frond:
 * Narrow sturdy basal stipe -> broad lanceolate blade with 3D central midrib crease
 * and gently ruffled/undulated leaf margins -> smooth acuminate tip (min width >= 0.007).
 */
function createJavaFernFrondGeometry(
  length: number,
  maxWidth: number,
  archAmount: number,
  ruffleAmp: number,
  seed: number
): THREE.BufferGeometry {
  const segsX = 6;
  const segsY = 20;
  const geo = new THREE.PlaneGeometry(maxWidth, length, segsX, segsY);
  geo.translate(0, length * 0.5, 0);

  const pos = geo.attributes.position;
  const halfMaxW = Math.max(0.005, maxWidth * 0.5);
  const minHalfW = 0.0038; // full width >= 0.0076 (> 0.005)

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / length, 0, 1);
    const xNorm = THREE.MathUtils.clamp(x / halfMaxW, -1, 1);
    const absX = Math.abs(xNorm);

    // Lanceolate botanical outline: narrow stipe (0..0.16) -> wide blade peaking at t~0.48 -> pointed apex
    let widthRatio: number;
    if (t < 0.16) {
      widthRatio = THREE.MathUtils.lerp(0.11, 0.2, THREE.MathUtils.smoothstep(t, 0.0, 0.16));
    } else if (t < 0.5) {
      const u = (t - 0.16) / 0.34;
      widthRatio = 0.2 + Math.sin(u * Math.PI * 0.5) * 0.8;
    } else {
      const u = (t - 0.5) / 0.5;
      widthRatio = Math.cos(u * Math.PI * 0.49);
      widthRatio = Math.pow(Math.max(0, widthRatio), 0.85);
    }

    // Subtle organic wave modulation in margin width
    const bladeMask = THREE.MathUtils.smoothstep(t, 0.15, 0.28) * THREE.MathUtils.smoothstep(1.0, 0.84, t);
    const marginWave = 1.0 + Math.sin(t * 17.0 + seed) * 0.045 * bladeMask;
    const localHalfW = Math.max(minHalfW, halfMaxW * widthRatio * marginWave);
    const nx = xNorm * localHalfW;

    // 3D sculpted central midrib groove + gently arched lamina
    const midribV = Math.pow(absX, 1.35) * localHalfW * 0.24 * bladeMask;
    // Gently ruffled undulated margins along outer edges
    const edgeWeight = Math.pow(absX, 1.7) * bladeMask;
    const ruffleZ =
      (Math.sin(t * 16.5 + seed + xNorm * 0.9) * 0.72 + Math.cos(t * 25.0 - seed) * 0.28) *
      ruffleAmp *
      edgeWeight;

    // Graceful arching frond curvature
    const archZ = Math.pow(t, 1.55) * archAmount;
    const slightDroopY = y - Math.pow(t, 2.5) * archAmount * 0.16;

    pos.setXYZ(i, nx, slightDroopY, archZ + midribV + ruffleZ);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Anubias barteri var. nana sculpted heart-ovate glossy leaf:
 * Cordate heart-base lobes curving slightly behind the petiole junction,
 * broad ovate lamina with central midrib crease & gentle glossy dome,
 * and blunt ovate apex (min width >= 0.007, zero degenerate triangles).
 */
function createAnubiasLeafGeometry(length: number, width: number, cupAmount = 0.018): THREE.BufferGeometry {
  const segsX = 8;
  const segsY = 12;
  const geo = new THREE.PlaneGeometry(width, length, segsX, segsY);
  // Shift so petiole attaches right near the cordate heart sinus (y = 0)
  geo.translate(0, length * 0.5, 0);

  const pos = geo.attributes.position;
  const halfW = Math.max(0.005, width * 0.5);
  const minHalfW = 0.0038;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / length, 0, 1);
    const xNorm = THREE.MathUtils.clamp(x / halfW, -1, 1);
    const absX = Math.abs(xNorm);

    // Heart-ovate profile: broad lower-mid body (peak around t=0.34), tapering gently to blunt ovate apex
    let widthFactor: number;
    if (t < 0.34) {
      const u = t / 0.34;
      widthFactor = 0.28 + Math.sin(u * Math.PI * 0.5) * 0.72;
    } else {
      const u = (t - 0.34) / 0.66;
      widthFactor = Math.pow(Math.max(0, Math.cos(u * Math.PI * 0.485)), 0.78);
    }
    const localHalfW = Math.max(minHalfW, halfW * widthFactor);
    const nx = xNorm * localHalfW;

    // Cordate heart-base lobe pullback near t = 0 on the two outer lobes
    const baseMask = Math.pow(1.0 - t, 2.6);
    const heartLobePull = -baseMask * Math.sin(absX * Math.PI * 0.92) * length * 0.14;

    // Gentle forward arch + slight drooping tip
    const archDrop = Math.pow(t, 1.8) * length * 0.14;
    // Central midrib crease (V-groove in center) + convex glossy dome across each half
    const midribCrease = -Math.exp(-absX * absX * 14.0) * cupAmount * 0.65 * Math.sin(t * Math.PI);
    const lobeDome = Math.sin(absX * Math.PI) * cupAmount * Math.sin(t * Math.PI);

    // Orient leaf blade extending forward along +Z and gently tilted upward/arched from petiole tip
    const ny = (y + heartLobePull) * 0.24 - archDrop * 0.45 + lobeDome + midribCrease;
    const nz = (y + heartLobePull) * 0.96;

    pos.setXYZ(i, nx, ny, nz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Plump sculpted 3D heart-notched Floating Frogbit pad:
 * Smooth convex upper lamina + rounded fleshy rim + spongy buoyant underwater cushion,
 * UV-mapped 1:1 to `createFrogbitTexture()` with zero degenerate triangles.
 */
function createFrogbitPadGeometry(radius: number): THREE.BufferGeometry {
  const segsAng = 26;
  const rings = 4; // radial rings from inner hub to fleshy margin
  const thick = radius * 0.18;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Smooth heart-notch radius profile: authentic rounded sinus indentation at angle = 0 (+X)
  const padRadiusAt = (ang: number): number => {
    const dNotch = Math.atan2(Math.sin(ang), Math.cos(ang));
    const notch = 0.56 * Math.exp(-Math.pow(dNotch / 0.42, 2));
    const heartLobes = 0.08 * Math.exp(-Math.pow((Math.abs(dNotch) - 0.78) / 0.46, 2));
    const subtleRound = 0.03 * Math.cos(ang * 2.0);
    return radius * Math.max(0.32, 1.0 - notch + heartLobes + subtleRound);
  };

  // Helper to append a hemisphere surface (top or bottom)
  // Top: rFrac goes 0.09 -> 1.0 (plus center vertex), Bottom: mirrors underneath
  const addDome = (isTop: boolean): { rimStart: number } => {
    const centerIdx = positions.length / 3;
    const centerY = isTop ? thick * 0.28 : -thick * 0.78;
    positions.push(radius * 0.04, centerY, 0);
    uvs.push(0.52, 0.5);

    const ringStart = positions.length / 3;
    const rFracs = [0.22, 0.52, 0.82, 1.0];

    for (let rIdx = 0; rIdx < rings; rIdx++) {
      const rf = rFracs[rIdx];
      for (let aIdx = 0; aIdx <= segsAng; aIdx++) {
        const ang = (aIdx / segsAng) * Math.PI * 2;
        const R = padRadiusAt(ang);
        const rad = R * rf;
        const px = Math.cos(ang) * rad;
        const pz = Math.sin(ang) * rad;

        // Upper dome rises gently then curls smoothly down into the fleshy rounded rim
        let py: number;
        if (isTop) {
          const dome = Math.sin(rf * Math.PI * 0.84) * thick * 0.62 + (1 - rf) * thick * 0.24;
          const rimRoll = rf > 0.82 ? -Math.pow((rf - 0.82) / 0.18, 2) * thick * 0.22 : 0;
          py = Math.max(thick * 0.08, dome + rimRoll);
        } else {
          // Spongy buoyant air-cushion belly beneath water line
          py = -Math.max(0.08, Math.sqrt(Math.max(0.01, 1.0 - rf * rf * 0.94)) * 0.82) * thick;
        }

        positions.push(px, py, pz);
        uvs.push(
          THREE.MathUtils.clamp(0.5 + px / (radius * 2.2), 0.02, 0.98),
          THREE.MathUtils.clamp(0.5 - pz / (radius * 2.2), 0.02, 0.98)
        );
      }
    }

    const stride = segsAng + 1;
    // Center fan
    for (let j = 0; j < segsAng; j++) {
      const a = ringStart + j;
      const b = ringStart + j + 1;
      if (isTop) {
        indices.push(centerIdx, b, a);
      } else {
        indices.push(centerIdx, a, b);
      }
    }
    // Concentric quads
    for (let r = 0; r < rings - 1; r++) {
      const r0 = ringStart + r * stride;
      const r1 = ringStart + (r + 1) * stride;
      for (let j = 0; j < segsAng; j++) {
        const a = r0 + j;
        const b = r0 + j + 1;
        const c = r1 + j + 1;
        const d = r1 + j;
        if (isTop) {
          indices.push(a, b, c);
          indices.push(a, c, d);
        } else {
          indices.push(a, c, b);
          indices.push(a, d, c);
        }
      }
    }

    return { rimStart: ringStart + (rings - 1) * stride };
  };

  const top = addDome(true);
  const bot = addDome(false);

  // Stitch outer rounded fleshy margin bevel between top rim and bottom rim
  for (let j = 0; j < segsAng; j++) {
    const t0 = top.rimStart + j;
    const t1 = top.rimStart + j + 1;
    const b0 = bot.rimStart + j;
    const b1 = bot.rimStart + j + 1;
    indices.push(t0, t1, b1);
    indices.push(t0, b1, b0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Blend radial seam normals (aIdx=0 and aIdx=segsAng) across both domes so outlines stay spotless
  const normAttr = geo.attributes.normal;
  const stride = segsAng + 1;
  const domeOffsets = [1, 1 + rings * stride + 1];
  for (const base of domeOffsets) {
    for (let r = 0; r < rings; r++) {
      const i0 = base + r * stride;
      const iLast = i0 + segsAng;
      const nx = normAttr.getX(i0) + normAttr.getX(iLast);
      const ny = normAttr.getY(i0) + normAttr.getY(iLast);
      const nz = normAttr.getZ(i0) + normAttr.getZ(iLast);
      const len = Math.hypot(nx, ny, nz) || 1;
      normAttr.setXYZ(i0, nx / len, ny / len, nz / len);
      normAttr.setXYZ(iLast, nx / len, ny / len, nz / len);
    }
  }
  normAttr.needsUpdate = true;
  return geo;
}

/**
 * Helper to estimate local sand slope so embedded micro-pebbles sit flush with sand ripples.
 */
function alignToSandSlope(obj: THREE.Object3D, x: number, z: number, yaw: number): void {
  const eps = 0.04;
  const hx = (sandHeightAt(x + eps, z) - sandHeightAt(x - eps, z)) / (2 * eps);
  const hz = (sandHeightAt(x, z + eps) - sandHeightAt(x, z - eps)) / (2 * eps);
  obj.rotation.set(Math.atan(hz) * 0.75, yaw, -Math.atan(hx) * 0.75);
}

// -----------------------------------------------------------------------------
// Main Aquascape Builder
// -----------------------------------------------------------------------------

export function createAquascape(waterRig: WaterRig): AquascapeRig {
  const group = new THREE.Group();
  const swayItems: SwayItem[] = [];
  const colliders: TankColliders = { capsules: [], spheres: [] };

  const sandTex = createSandTexture();
  const woodTex = createDriftwoodTexture();
  const stoneTex = createStoneTexture();
  const mossTex = createMossTexture();

  // Procedural botanical leaf-vein textures
  const vallisTex = createVallisneriaTexture();
  const fernTex = createJavaFernTexture();
  const anubiasTex = createAnubiasTexture();
  const frogbitTex = createFrogbitTexture();

  // ---------------------------------------------------------------------------
  // 1. Undulating Sandbed + Side Glass Strata Skirt
  // ---------------------------------------------------------------------------
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    color: '#f2e2c2',
    roughness: 0.9,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(sandMat, waterRig.causticUniforms, 1.25);

  const sandGeo = new THREE.PlaneGeometry(INNER_HALF_W * 2, INNER_HALF_D * 2, 44, 44);
  sandGeo.rotateX(-Math.PI * 0.5);
  const sPos = sandGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const z = sPos.getZ(i);
    sPos.setY(i, sandHeightAt(x, z));
  }
  sandGeo.computeVertexNormals();
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.receiveShadow = true;
  group.add(sandMesh);

  const skirtMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    color: '#cfb68b',
    roughness: 0.94,
    side: THREE.DoubleSide,
  });

  const buildSandSkirt = (side: 'front' | 'back' | 'left' | 'right') => {
    const segs = 36;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const baseY = 0.025;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const u = THREE.MathUtils.lerp(-1, 1, t);
      let x = 0;
      let z = 0;
      if (side === 'front') {
        x = u * INNER_HALF_W;
        z = INNER_HALF_D;
      } else if (side === 'back') {
        x = -u * INNER_HALF_W;
        z = -INNER_HALF_D;
      } else if (side === 'right') {
        x = INNER_HALF_W;
        z = -u * INNER_HALF_D;
      } else {
        x = -INNER_HALF_W;
        z = u * INNER_HALF_D;
      }
      const topY = sandHeightAt(x, z);
      positions.push(x, baseY, z);
      uvs.push(t * 2, 0);
      positions.push(x, topY, z);
      uvs.push(t * 2, 0.5);
    }

    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, skirtMat);
    m.receiveShadow = true;
    group.add(m);
  };

  buildSandSkirt('front');
  buildSandSkirt('back');
  buildSandSkirt('left');
  buildSandSkirt('right');

  // ---------------------------------------------------------------------------
  // 2. Embedded Sedimentary River Cobbles & Micro-Pebble Scatter
  // ---------------------------------------------------------------------------
  const stonePerches: THREE.Vector3[] = [];
  const stoneSpecs = [
    { x: -0.68, z: 0.42, rx: 0.24, ry: 0.16, rz: 0.2, rot: 0.4, tint: '#a69f90', seed: 1.1 },
    { x: -0.38, z: 0.62, rx: 0.17, ry: 0.12, rz: 0.15, rot: -0.6, tint: '#948e82', seed: 2.3 },
    { x: 0.34, z: 0.48, rx: 0.23, ry: 0.15, rz: 0.19, rot: 1.1, tint: '#ada493', seed: 3.7 },
    { x: 0.68, z: 0.28, rx: 0.26, ry: 0.18, rz: 0.22, rot: -0.25, tint: '#969086', seed: 4.5 },
    { x: 0.52, z: -0.35, rx: 0.22, ry: 0.16, rz: 0.18, rot: 0.85, tint: '#a29b8e', seed: 5.9 },
    { x: -0.78, z: -0.22, rx: 0.21, ry: 0.15, rz: 0.18, rot: -1.2, tint: '#918c81', seed: 6.4 },
    { x: -0.1, z: 0.68, rx: 0.1, ry: 0.065, rz: 0.085, rot: 0.2, tint: '#b5ab99', seed: 7.2 },
    { x: 0.15, z: 0.72, rx: 0.08, ry: 0.055, rz: 0.07, rot: 1.4, tint: '#a29a8a', seed: 8.6 },
    { x: -0.82, z: 0.72, rx: 0.11, ry: 0.075, rz: 0.095, rot: -0.7, tint: '#aaa190', seed: 9.1 },
  ];

  for (const s of stoneSpecs) {
    const mat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: s.tint,
      roughness: 0.74,
      metalness: 0.02,
      vertexColors: true,
    });
    enhanceUnderwaterMaterial(mat, waterRig.causticUniforms, 0.92);
    const detail = s.rx >= 0.15 ? 3 : 2;
    const { geo, topY } = createRiverStoneGeometry(s.rx, s.ry, s.rz, s.seed, detail);
    const mesh = new THREE.Mesh(geo, mat);
    const sy = sandHeightAt(s.x, s.z);
    // Nest cobble firmly into the sandbed with its flattened belly embedded
    const cy = sy + s.ry * 0.24;
    mesh.position.set(s.x, cy, s.z);
    mesh.rotation.y = s.rot;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    colliders.spheres.push({
      center: new THREE.Vector3(s.x, cy, s.z),
      radius: Math.max(s.rx, s.ry, s.rz) * 0.95,
    });

    if (s.rx >= 0.2) {
      stonePerches.push(new THREE.Vector3(s.x, cy + topY * 0.96, s.z));
    }
  }

  // 30+ smooth water-worn micro-pebbles tucked around stone bases, driftwood roots, and sand ripples
  const pebblePalette = ['#b4aa98', '#989184', '#c1b59f', '#847e74', '#a89f8e'];
  const pebbleMaterials = pebblePalette.map((tint) => {
    const m = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: tint,
      roughness: 0.72,
      metalness: 0.02,
    });
    enhanceUnderwaterMaterial(m, waterRig.causticUniforms, 0.95);
    return m;
  });

  // Curated natural scatter anchors: stone base collars + driftwood root buttresses + sand-ripple trails
  const pebbleSpecs: Array<{ x: number; z: number; rx: number; ry: number; rz: number }> = [
    // Around left-front cobble (-0.68, 0.42) & (-0.38, 0.62)
    { x: -0.89, z: 0.48, rx: 0.052, ry: 0.032, rz: 0.044 },
    { x: -0.52, z: 0.53, rx: 0.046, ry: 0.026, rz: 0.038 },
    { x: -0.62, z: 0.65, rx: 0.038, ry: 0.022, rz: 0.032 },
    { x: -0.24, z: 0.73, rx: 0.044, ry: 0.025, rz: 0.036 },
    { x: -0.46, z: 0.78, rx: 0.032, ry: 0.019, rz: 0.028 },
    { x: -0.71, z: 0.64, rx: 0.029, ry: 0.018, rz: 0.025 },
    // Tucked around left driftwood trunk buttress (-0.74, 0.18) & root1 (-0.48, 0.48)
    { x: -0.82, z: 0.28, rx: 0.048, ry: 0.028, rz: 0.039 },
    { x: -0.63, z: 0.16, rx: 0.041, ry: 0.024, rz: 0.034 },
    { x: -0.72, z: 0.05, rx: 0.035, ry: 0.021, rz: 0.031 },
    { x: -0.56, z: 0.36, rx: 0.036, ry: 0.02, rz: 0.029 },
    { x: -0.34, z: 0.44, rx: 0.031, ry: 0.019, rz: 0.026 },
    // Around front-right cobbles (0.34, 0.48) & (0.68, 0.28)
    { x: 0.18, z: 0.55, rx: 0.045, ry: 0.026, rz: 0.038 },
    { x: 0.48, z: 0.63, rx: 0.054, ry: 0.031, rz: 0.043 },
    { x: 0.56, z: 0.54, rx: 0.034, ry: 0.02, rz: 0.029 },
    { x: 0.31, z: 0.71, rx: 0.039, ry: 0.022, rz: 0.033 },
    { x: 0.54, z: 0.32, rx: 0.042, ry: 0.025, rz: 0.035 },
    { x: 0.86, z: 0.46, rx: 0.049, ry: 0.029, rz: 0.041 },
    { x: 0.92, z: 0.28, rx: 0.036, ry: 0.021, rz: 0.031 },
    // Tucked around right driftwood buttress (0.84, 0.36) & right rootlet (0.45, 0.36)
    { x: 0.75, z: 0.54, rx: 0.043, ry: 0.025, rz: 0.035 },
    { x: 0.88, z: 0.16, rx: 0.033, ry: 0.019, rz: 0.028 },
    { x: 0.39, z: 0.27, rx: 0.037, ry: 0.022, rz: 0.031 },
    // Around rear stones & rear stabilizing root (0.02, -0.56)
    { x: 0.34, z: -0.44, rx: 0.047, ry: 0.028, rz: 0.038 },
    { x: 0.66, z: -0.48, rx: 0.039, ry: 0.023, rz: 0.034 },
    { x: -0.62, z: -0.34, rx: 0.044, ry: 0.026, rz: 0.036 },
    { x: -0.92, z: -0.14, rx: 0.038, ry: 0.022, rz: 0.032 },
    { x: -0.06, z: -0.52, rx: 0.045, ry: 0.027, rz: 0.038 },
    { x: 0.11, z: -0.49, rx: 0.034, ry: 0.02, rz: 0.029 },
    // Foreground sunlit sand-ripple natural gravel accents
    { x: -0.19, z: 0.58, rx: 0.033, ry: 0.018, rz: 0.027 },
    { x: 0.02, z: 0.61, rx: 0.039, ry: 0.021, rz: 0.031 },
    { x: 0.08, z: 0.79, rx: 0.028, ry: 0.017, rz: 0.024 },
    { x: -0.04, z: 0.82, rx: 0.031, ry: 0.018, rz: 0.026 },
    { x: -0.69, z: 0.82, rx: 0.035, ry: 0.02, rz: 0.03 },
  ];

  // Reuse 6 varied sculpted micro-pebble unit geometries, batched per material into 4 draw calls!
  const pebbleProtos = [0, 1, 2, 3, 4, 5].map((idx) =>
    createMicroPebbleGeometry(1, 1, 1, 11.3 + idx * 3.7)
  );
  const pebbleBuckets: THREE.BufferGeometry[][] = pebbleMaterials.map(() => []);
  const tmpDummy = new THREE.Object3D();

  pebbleSpecs.forEach((p, idx) => {
    const proto = pebbleProtos[idx % pebbleProtos.length];
    const bucketIdx = idx % pebbleMaterials.length;
    tmpDummy.scale.set(p.rx, p.ry, p.rz);
    const sy = sandHeightAt(p.x, p.z);
    tmpDummy.position.set(p.x, sy + p.ry * 0.2, p.z);
    alignToSandSlope(tmpDummy, p.x, p.z, idx * 1.37 + 0.4);
    tmpDummy.updateMatrix();
    const cloned = proto.clone();
    cloned.applyMatrix4(tmpDummy.matrix);
    pebbleBuckets[bucketIdx].push(cloned);
  });

  pebbleBuckets.forEach((geos, bIdx) => {
    if (geos.length === 0) return;
    const merged = mergeGeometries(geos, false);
    if (!merged) return;
    const batchMesh = new THREE.Mesh(merged, pebbleMaterials[bIdx]);
    batchMesh.receiveShadow = true;
    group.add(batchMesh);
  });

  // ---------------------------------------------------------------------------
  // 3. Gnarled Warm Chestnut Driftwood Centerpiece + Layered Feathery Moss Carpets
  // ---------------------------------------------------------------------------
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#ab7446', // Warm sunlit chestnut enhanced with underwater caustics
    roughness: 0.81,
    metalness: 0.02,
    vertexColors: true,
  });
  enhanceUnderwaterMaterial(woodMat, waterRig.causticUniforms, 0.78);

  const mainTrunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, sandHeightAt(-0.74, 0.18) - 0.05, 0.18),
    new THREE.Vector3(-0.48, 0.62, 0.04),
    new THREE.Vector3(-0.12, 0.82, -0.08),
    new THREE.Vector3(0.32, 0.76, -0.02),
    new THREE.Vector3(0.68, 0.56, 0.16),
    new THREE.Vector3(0.84, sandHeightAt(0.84, 0.36) - 0.03, 0.36),
  ]);
  const mainTrunk = new THREE.Mesh(
    createTaperedBranchGeometry(mainTrunkCurve, 42, 18, 0.155, 0.062, {
      ridgeAmp: 0.105,
      twist: 4.8,
      flareStart: 0.42,
      flareEnd: 0.38,
      buttressLobes: 4,
      knots: [
        { t: 0.27, theta: 1.1, amp: 0.18, spread: 0.075 },
        { t: 0.58, theta: -0.6, amp: 0.15, spread: 0.07 },
      ],
      seed: 1.4,
      uvRepeatY: 3.2,
    }),
    woodMat
  );
  mainTrunk.castShadow = true;
  mainTrunk.receiveShadow = true;
  group.add(mainTrunk);
  addCurveCapsules(colliders.capsules, mainTrunkCurve, 8, 0.16, 0.065, 0.03);

  const spireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, 0.64, 0.01),
    new THREE.Vector3(-0.56, 0.98, -0.14),
    new THREE.Vector3(-0.62, 1.32, -0.22),
    new THREE.Vector3(-0.54, 1.56, -0.24),
  ]);
  const spire = new THREE.Mesh(
    createTaperedBranchGeometry(spireCurve, 28, 16, 0.125, 0.034, {
      ridgeAmp: 0.11,
      twist: 5.4,
      flareStart: 0.18,
      knots: [{ t: 0.42, theta: 2.3, amp: 0.17, spread: 0.09 }],
      seed: 2.8,
      uvRepeatY: 2.5,
    }),
    woodMat
  );
  spire.castShadow = true;
  spire.receiveShadow = true;
  group.add(spire);
  addCurveCapsules(colliders.capsules, spireCurve, 6, 0.13, 0.042, 0.03);

  const twigCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.78, -0.04),
    new THREE.Vector3(0.48, 0.96, -0.18),
    new THREE.Vector3(0.72, 1.06, -0.26),
  ]);
  const twig = new THREE.Mesh(
    createTaperedBranchGeometry(twigCurve, 22, 12, 0.068, 0.018, {
      ridgeAmp: 0.095,
      twist: 4.5,
      flareStart: 0.16,
      knots: [{ t: 0.45, theta: 0.4, amp: 0.14, spread: 0.11 }],
      seed: 4.1,
      uvRepeatY: 2.0,
    }),
    woodMat
  );
  twig.castShadow = true;
  twig.receiveShadow = true;
  group.add(twig);
  addCurveCapsules(colliders.capsules, twigCurve, 4, 0.072, 0.025, 0.02);

  // Sweeping curved front-left root hugging the river stone into the sand
  const rootCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.69, -0.02),
    new THREE.Vector3(-0.44, 0.56, 0.18),
    new THREE.Vector3(-0.52, 0.41, 0.34),
    new THREE.Vector3(-0.48, sandHeightAt(-0.48, 0.48) - 0.03, 0.48),
  ]);
  const root1 = new THREE.Mesh(
    createTaperedBranchGeometry(rootCurve1, 20, 12, 0.074, 0.028, {
      ridgeAmp: 0.095,
      twist: 4.0,
      flareStart: 0.16,
      flareEnd: 0.34,
      buttressLobes: 3,
      seed: 5.5,
      uvRepeatY: 2.0,
    }),
    woodMat
  );
  root1.castShadow = true;
  root1.receiveShadow = true;
  group.add(root1);
  addCurveCapsules(colliders.capsules, rootCurve1, 4, 0.076, 0.032, 0.02);

  // Back stabilizing sweeping root entering rear sandbed
  const rootCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.8, -0.07),
    new THREE.Vector3(0.08, 0.62, -0.32),
    new THREE.Vector3(0.02, sandHeightAt(0.02, -0.56) - 0.03, -0.56),
  ]);
  const root2 = new THREE.Mesh(
    createTaperedBranchGeometry(rootCurve2, 20, 12, 0.076, 0.03, {
      ridgeAmp: 0.09,
      twist: 3.6,
      flareStart: 0.15,
      flareEnd: 0.32,
      buttressLobes: 3,
      seed: 6.7,
      uvRepeatY: 2.0,
    }),
    woodMat
  );
  root2.castShadow = true;
  root2.receiveShadow = true;
  group.add(root2);
  addCurveCapsules(colliders.capsules, rootCurve2, 4, 0.078, 0.032, 0.02);

  // --- Aged Spiderwood Secondary Forks & Twisted Rootlets ---

  // 1) Weathered upper fork rising gracefully off the main spire
  const spireForkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.58, 1.14, -0.18),
    new THREE.Vector3(-0.44, 1.35, -0.28),
    new THREE.Vector3(-0.29, 1.5, -0.34),
    new THREE.Vector3(-0.18, 1.58, -0.35),
  ]);
  const spireFork = new THREE.Mesh(
    createTaperedBranchGeometry(spireForkCurve, 18, 10, 0.052, 0.012, {
      ridgeAmp: 0.095,
      twist: 5.2,
      flareStart: 0.18,
      seed: 8.1,
      uvRepeatY: 1.8,
    }),
    woodMat
  );
  spireFork.castShadow = true;
  spireFork.receiveShadow = true;
  group.add(spireFork);
  addCurveCapsules(colliders.capsules, spireForkCurve, 3, 0.052, 0.018, 0.018);

  // 2) Gnarled left-reaching spiderwood counter-fork off the spire
  const spireTwigCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.55, 0.96, -0.13),
    new THREE.Vector3(-0.69, 1.12, -0.06),
    new THREE.Vector3(-0.82, 1.24, 0.02),
  ]);
  const spireTwig = new THREE.Mesh(
    createTaperedBranchGeometry(spireTwigCurve, 14, 10, 0.044, 0.011, {
      ridgeAmp: 0.09,
      twist: 4.6,
      flareStart: 0.16,
      seed: 9.4,
      uvRepeatY: 1.4,
    }),
    woodMat
  );
  spireTwig.castShadow = true;
  spireTwig.receiveShadow = true;
  group.add(spireTwig);
  addCurveCapsules(colliders.capsules, spireTwigCurve, 2, 0.044, 0.018, 0.016);

  // 3) Delicate weathered outer fork splitting off the right branch
  const twigForkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.46, 0.94, -0.17),
    new THREE.Vector3(0.61, 1.11, -0.08),
    new THREE.Vector3(0.75, 1.25, 0.01),
  ]);
  const twigFork = new THREE.Mesh(
    createTaperedBranchGeometry(twigForkCurve, 14, 9, 0.036, 0.01, {
      ridgeAmp: 0.085,
      twist: 5.0,
      flareStart: 0.14,
      seed: 10.7,
      uvRepeatY: 1.4,
    }),
    woodMat
  );
  twigFork.castShadow = true;
  group.add(twigFork);

  // 4) Twisted creeping secondary rootlet curling past the front-left stone into sand
  const rootletFrontCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, 0.51, 0.23),
    new THREE.Vector3(-0.37, 0.39, 0.37),
    new THREE.Vector3(-0.24, sandHeightAt(-0.24, 0.52) - 0.025, 0.52),
  ]);
  const rootletFront = new THREE.Mesh(
    createTaperedBranchGeometry(rootletFrontCurve, 14, 9, 0.034, 0.012, {
      ridgeAmp: 0.085,
      twist: 4.8,
      flareEnd: 0.25,
      seed: 12.2,
      uvRepeatY: 1.5,
    }),
    woodMat
  );
  rootletFront.castShadow = true;
  rootletFront.receiveShadow = true;
  group.add(rootletFront);

  // 5) Creeping secondary rootlet off right arch dipping behind the front-right stone
  const rootletRightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.58, 0.61, 0.11),
    new THREE.Vector3(0.5, 0.45, 0.25),
    new THREE.Vector3(0.45, sandHeightAt(0.45, 0.36) - 0.025, 0.36),
  ]);
  const rootletRight = new THREE.Mesh(
    createTaperedBranchGeometry(rootletRightCurve, 14, 9, 0.042, 0.015, {
      ridgeAmp: 0.085,
      twist: 4.2,
      flareStart: 0.15,
      flareEnd: 0.28,
      seed: 13.6,
      uvRepeatY: 1.5,
    }),
    woodMat
  );
  rootletRight.castShadow = true;
  rootletRight.receiveShadow = true;
  group.add(rootletRight);
  addCurveCapsules(colliders.capsules, rootletRightCurve, 3, 0.042, 0.018, 0.015);

  // 6) Gnarled secondary brace rootlet anchoring the left trunk back into the sand
  const rootletLeftBackCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.48, 0.11),
    new THREE.Vector3(-0.75, 0.38, 0.01),
    new THREE.Vector3(-0.86, sandHeightAt(-0.86, -0.06) - 0.025, -0.06),
  ]);
  const rootletLeftBack = new THREE.Mesh(
    createTaperedBranchGeometry(rootletLeftBackCurve, 14, 10, 0.048, 0.017, {
      ridgeAmp: 0.09,
      twist: 3.8,
      flareStart: 0.15,
      flareEnd: 0.3,
      seed: 15.1,
      uvRepeatY: 1.5,
    }),
    woodMat
  );
  rootletLeftBack.castShadow = true;
  rootletLeftBack.receiveShadow = true;
  group.add(rootletLeftBack);
  addCurveCapsules(colliders.capsules, rootletLeftBackCurve, 3, 0.048, 0.02, 0.015);

  // --- Layered Organic Feathery Moss Carpets ---
  const mossBaseMat = new THREE.MeshStandardMaterial({
    map: mossTex,
    color: '#528734', // Deep velvety forest moss cushion pad
    roughness: 0.92,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(mossBaseMat, waterRig.causticUniforms, 0.78);

  const mossMidMat = new THREE.MeshStandardMaterial({
    map: mossTex,
    color: '#76b042', // Lush mid-tone velvet sub-tufts
    roughness: 0.88,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(mossMidMat, waterRig.causticUniforms, 0.88);

  const mossTipMat = new THREE.MeshStandardMaterial({
    map: mossTex,
    color: '#a8d656', // Sunlit chartreuse-lime fresh highlight tips
    roughness: 0.82,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(mossTipMat, waterRig.causticUniforms, 0.95);

  // Reusable sculpted organic pad & tuft prototypes
  const mossPadProtos = [0, 1, 2].map((i) => createMossPadGeometry(1.24, 0.32, 1.08, 3.1 + i * 2.4));
  const mossTuftProtos = [0, 1, 2, 3].map((i) => createMossTuftGeometry(1.0, 0.56, 0.92, 6.2 + i * 1.9, 9, 7));
  const mossTipProtos = [0, 1, 2].map((i) => createMossTuftGeometry(0.95, 0.72, 0.88, 12.5 + i * 2.7, 7, 5));

  const shrimpPerches: THREE.Vector3[] = [];
  const plantPearlPoints: THREE.Vector3[] = [];

  const mossPatches: Array<{ curve: THREE.CatmullRomCurve3; t: number; scale: number; yOff: number }> = [
    { curve: mainTrunkCurve, t: 0.24, scale: 0.105, yOff: 0.075 },
    { curve: mainTrunkCurve, t: 0.34, scale: 0.115, yOff: 0.082 },
    { curve: mainTrunkCurve, t: 0.45, scale: 0.12, yOff: 0.084 },
    { curve: mainTrunkCurve, t: 0.56, scale: 0.11, yOff: 0.078 },
    { curve: mainTrunkCurve, t: 0.67, scale: 0.095, yOff: 0.068 },
    { curve: mainTrunkCurve, t: 0.77, scale: 0.082, yOff: 0.058 },
    { curve: spireCurve, t: 0.38, scale: 0.088, yOff: 0.052 },
    { curve: spireCurve, t: 0.58, scale: 0.074, yOff: 0.044 },
    { curve: twigCurve, t: 0.45, scale: 0.064, yOff: 0.038 },
    // Cozy crevice cushions nestled right into natural branch crotches
    { curve: rootCurve1, t: 0.18, scale: 0.076, yOff: 0.048 },
    { curve: spireForkCurve, t: 0.18, scale: 0.062, yOff: 0.036 },
  ];

  // Batch all ~154 layered moss base pads, velvet mid-tufts, and lime tips into 3 single draw calls!
  const mossBaseGeos: THREE.BufferGeometry[] = [];
  const mossMidGeos: THREE.BufferGeometry[] = [];
  const mossTipGeos: THREE.BufferGeometry[] = [];
  const parentMat = new THREE.Matrix4();
  const childObj = new THREE.Object3D();
  const worldMat = new THREE.Matrix4();

  mossPatches.forEach((mp, idx) => {
    const rand = seededRand(400 + idx * 37);
    const pt = mp.curve.getPointAt(mp.t);
    const tang = mp.curve.getTangentAt(mp.t);
    const branchYaw = Math.atan2(tang.x, tang.z);

    tmpDummy.position.set(pt.x, pt.y + mp.yOff, pt.z);
    tmpDummy.rotation.set(0, branchYaw, 0);
    tmpDummy.scale.set(1, 1, 1);
    tmpDummy.updateMatrix();
    parentMat.copy(tmpDummy.matrix);

    // 1) Flattened mossy base pad hugging the driftwood ridge
    childObj.position.set(0, -mp.scale * 0.05, 0);
    childObj.rotation.set(0, 0, 0);
    childObj.scale.set(mp.scale * 0.96, mp.scale * 0.92, mp.scale * 1.18);
    childObj.updateMatrix();
    worldMat.multiplyMatrices(parentMat, childObj.matrix);
    const baseClone = mossPadProtos[idx % mossPadProtos.length].clone();
    baseClone.applyMatrix4(worldMat);
    mossBaseGeos.push(baseClone);

    // 2) Fine bumpy velvet sub-tufts layered naturally across the pad
    const subCount = 7;
    let peakLocalY = mp.scale * 0.24;
    for (let k = 0; k < subCount; k++) {
      const ang = (k / subCount) * Math.PI * 2 + idx * 0.85 + rand() * 0.35;
      const radFactor = k === 0 ? 0.12 : 0.34 + rand() * 0.38;
      const sx = Math.cos(ang) * mp.scale * radFactor * 0.9;
      const sz = Math.sin(ang) * mp.scale * radFactor * 1.12;
      const tuftR = mp.scale * (0.34 + rand() * 0.18);
      const tuftH = mp.scale * (0.28 + (k === 0 ? 0.14 : rand() * 0.14));
      const sy = mp.scale * (0.04 + (1.0 - radFactor * 0.65) * 0.14);

      childObj.position.set(sx, sy, sz);
      childObj.rotation.set(0, rand() * Math.PI * 2, 0);
      childObj.scale.set(tuftR, tuftH, tuftR * (0.9 + rand() * 0.25));
      childObj.updateMatrix();
      worldMat.multiplyMatrices(parentMat, childObj.matrix);
      const tuftClone = mossTuftProtos[(idx + k) % mossTuftProtos.length].clone();
      tuftClone.applyMatrix4(worldMat);
      mossMidGeos.push(tuftClone);

      if (radFactor < 0.45) {
        peakLocalY = Math.max(peakLocalY, sy + tuftH * 0.52);
      }
    }

    // 3) Tiny sunlit chartreuse-lime highlight tips perched on the upper cushion crest
    const tipCount = 6;
    for (let h = 0; h < tipCount; h++) {
      const ang = (h / tipCount) * Math.PI * 2 + idx * 1.3 + rand() * 0.4;
      const rFrac = 0.08 + rand() * 0.52;
      const tx = Math.cos(ang) * mp.scale * rFrac * 0.78;
      const tz = Math.sin(ang) * mp.scale * rFrac * 0.95;
      const tipR = mp.scale * (0.16 + rand() * 0.1);
      const tipH = mp.scale * (0.2 + rand() * 0.12);
      const ty = mp.scale * (0.15 + (1.0 - rFrac * 0.7) * 0.14);

      childObj.position.set(tx, ty, tz);
      childObj.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
      childObj.scale.set(tipR, tipH, tipR * (0.85 + rand() * 0.3));
      childObj.updateMatrix();
      worldMat.multiplyMatrices(parentMat, childObj.matrix);
      const tipClone = mossTipProtos[(idx + h) % mossTipProtos.length].clone();
      tipClone.applyMatrix4(worldMat);
      mossTipGeos.push(tipClone);
    }

    // Accurate shrimp perch seated cleanly right atop the layered moss cushion
    shrimpPerches.push(new THREE.Vector3(pt.x, pt.y + mp.yOff + peakLocalY + 0.008, pt.z));
    if (idx % 2 === 0) {
      plantPearlPoints.push(new THREE.Vector3(pt.x, pt.y + mp.yOff + peakLocalY + 0.024, pt.z));
    }
  });

  const mergedMossBase = mergeGeometries(mossBaseGeos, false);
  if (mergedMossBase) {
    const m = new THREE.Mesh(mergedMossBase, mossBaseMat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  const mergedMossMid = mergeGeometries(mossMidGeos, false);
  if (mergedMossMid) {
    const m = new THREE.Mesh(mergedMossMid, mossMidMat);
    m.receiveShadow = true;
    group.add(m);
  }
  const mergedMossTip = mergeGeometries(mossTipGeos, false);
  if (mergedMossTip) {
    const m = new THREE.Mesh(mergedMossTip, mossTipMat);
    m.userData.skipOutline = true;
    group.add(m);
  }

  // ---------------------------------------------------------------------------
  // 4. Botanical Aquatic Flora (Real 3D Transform Sway — ZERO Outline Ghosting!)
  // ---------------------------------------------------------------------------

  // --- A. Vallisneria Ribbons with Veined Blade Texture & Basal Crown Rosettes ---
  const vallisMat = new THREE.MeshStandardMaterial({
    map: vallisTex,
    color: '#ffffff',
    roughness: 0.48,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(vallisMat, waterRig.causticUniforms, 0.58);

  const crownMat = new THREE.MeshStandardMaterial({
    color: '#385f2c',
    roughness: 0.85,
    metalness: 0.0,
  });
  enhanceUnderwaterMaterial(crownMat, waterRig.causticUniforms, 0.4);

  const vallisClusters = [
    { x: -0.92, z: 0.18, count: 7, minH: 1.0, maxH: 1.54 },
    { x: -0.78, z: -0.72, count: 6, minH: 1.12, maxH: 1.6 },
    { x: 0.86, z: -0.68, count: 6, minH: 0.95, maxH: 1.46 },
    { x: 0.94, z: 0.05, count: 5, minH: 0.72, maxH: 1.16 },
  ];

  const crownGeo = new THREE.CylinderGeometry(0.032, 0.044, 0.055, 8);

  vallisClusters.forEach((cluster, ci) => {
    // 2 compact basal crown rosettes per cluster tucked cleanly into the sand
    const subRosettes = [
      { x: cluster.x, z: cluster.z },
      {
        x: THREE.MathUtils.clamp(cluster.x + (cluster.x > 0 ? -0.075 : 0.075), -INNER_HALF_W + 0.12, INNER_HALF_W - 0.12),
        z: THREE.MathUtils.clamp(cluster.z + (cluster.z > 0 ? -0.065 : 0.065), -INNER_HALF_D + 0.12, INNER_HALF_D - 0.12),
      },
    ];

    for (const sr of subRosettes) {
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.set(sr.x, sandHeightAt(sr.x, sr.z) + 0.008, sr.z);
      crown.castShadow = true;
      crown.receiveShadow = true;
      group.add(crown);
    }

    // Angle blades generally inward away from nearby glass panes so they arch gracefully inside the tank
    const inwardYaw = Math.atan2(-cluster.x, -cluster.z);

    for (let i = 0; i < cluster.count; i++) {
      const sr = subRosettes[i % subRosettes.length];
      const ang = (i / cluster.count) * Math.PI * 2 + ci * 0.9;
      const ox = sr.x + Math.cos(ang) * 0.024;
      const oz = sr.z + Math.sin(ang) * 0.024;
      const h = THREE.MathUtils.lerp(cluster.minH, cluster.maxH, ((i * 37 + ci * 13) % 10) / 10);
      const w = 0.074 + (i % 3) * 0.015;
      const curveAmt = 0.15 + (i % 3) * 0.055;
      const twistAmt = (i % 2 === 0 ? 1 : -1) * (0.85 + (i % 3) * 0.35);

      const bladeGeo = createVallisneriaBladeGeometry(h, w, curveAmt, twistAmt);
      const blade = new THREE.Mesh(bladeGeo, vallisMat);
      const sy = sandHeightAt(ox, oz) - 0.015;
      blade.position.set(ox, sy, oz);
      // Fan blades gently around the inward-facing arc so none clip the side glass
      blade.rotation.y = inwardYaw + ((i / Math.max(1, cluster.count - 1)) - 0.5) * 1.85;
      blade.castShadow = true;
      blade.receiveShadow = true;
      group.add(blade);

      swayItems.push({
        obj: blade,
        baseRotX: 0,
        baseRotZ: 0,
        ampX: 0.042,
        ampZ: 0.052,
        speed: 1.02 + (i % 3) * 0.16,
        phase: ox * 2.5 + oz * 3.1 + i * 0.72,
      });

      if (i === 0 || i === 3) {
        plantPearlPoints.push(new THREE.Vector3(ox, Math.min(WATER_Y - 0.18, sy + h * 0.78), oz));
      }
    }
  });

  // --- B. Java Fern: Dark Knotted Creeping Rhizome + Arching Ruffled Lanceolate Fronds ---
  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    color: '#ffffff',
    roughness: 0.52,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(fernMat, waterRig.causticUniforms, 0.55);

  const fernRhizomeMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#3f522b', // Dark knotted greenish-brown creeping rhizome
    roughness: 0.88,
    metalness: 0.0,
    vertexColors: true,
  });
  enhanceUnderwaterMaterial(fernRhizomeMat, waterRig.causticUniforms, 0.45);

  const fernAnchorRootMat = new THREE.MeshStandardMaterial({
    color: '#4a3d2b',
    roughness: 0.92,
  });

  const fernSpots = [
    { x: -0.58, z: -0.34, rot: 0.4, scale: 1.05 },
    { x: 0.12, z: -0.68, rot: -0.25, scale: 1.15 },
    { x: 0.62, z: -0.32, rot: -0.85, scale: 0.92 },
    { x: -0.84, z: 0.56, rot: 0.95, scale: 0.74 },
  ];

  fernSpots.forEach((fs, fIdx) => {
    const fernGroup = new THREE.Group();
    const sy = sandHeightAt(fs.x, fs.z);
    fernGroup.position.set(fs.x, sy, fs.z);
    fernGroup.rotation.y = fs.rot;

    // Visible dark knotted creeping rhizome resting right on the substrate surface
    const rzLen = 0.2 * fs.scale;
    const rhizomeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-rzLen * 0.55, 0.016, 0.015),
      new THREE.Vector3(-rzLen * 0.12, 0.026, -0.012),
      new THREE.Vector3(rzLen * 0.28, 0.022, 0.016),
      new THREE.Vector3(rzLen * 0.58, 0.012, -0.008),
    ]);
    const rhizomeMesh = new THREE.Mesh(
      createTaperedBranchGeometry(rhizomeCurve, 14, 8, 0.028 * fs.scale, 0.018 * fs.scale, {
        ridgeAmp: 0.14,
        twist: 2.5,
        knots: [
          { t: 0.25, theta: 0.6, amp: 0.22, spread: 0.12 },
          { t: 0.62, theta: 2.1, amp: 0.2, spread: 0.12 },
        ],
        seed: 20 + fIdx * 3.1,
        uvRepeatY: 1.4,
      }),
      fernRhizomeMat
    );
    rhizomeMesh.castShadow = true;
    rhizomeMesh.receiveShadow = true;
    fernGroup.add(rhizomeMesh);

    // Fine dark anchoring root tendrils gripping into the sandbed
    for (let r = 0; r < 5; r++) {
      const rt = 0.15 + (r / 4) * 0.7;
      const rp = rhizomeCurve.getPointAt(rt);
      const side = r % 2 === 0 ? 1 : -1;
      const rootTendril = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.002, 0.065 * fs.scale, 5),
        fernAnchorRootMat
      );
      rootTendril.position.set(rp.x, rp.y - 0.018, rp.z + side * 0.016);
      rootTendril.rotation.set(side * 0.55, 0, (r - 2) * 0.18);
      rootTendril.userData.skipOutline = true;
      fernGroup.add(rootTendril);
    }

    // 7 arching lanceolate fronds emerging organically along the knotted rhizome
    const frondCount = 7;
    for (let f = 0; f < frondCount; f++) {
      const frac = f / (frondCount - 1);
      const anchor = rhizomeCurve.getPointAt(0.12 + frac * 0.76);
      const frondPivot = new THREE.Group();
      frondPivot.position.set(anchor.x, anchor.y + 0.006, anchor.z);

      const isInner = f === 2 || f === 4;
      const fYaw = (frac - 0.5) * 2.4 + (f % 2 === 0 ? 0.35 : -0.35);
      const baseTiltX = isInner ? 0.1 : 0.22 + (f % 3) * 0.08;
      const baseTiltZ = (frac - 0.5) * 0.22;
      frondPivot.rotation.set(baseTiltX, fYaw, baseTiltZ);

      const frondLen = (isInner ? 0.52 + (f % 2) * 0.14 : 0.66 + (f % 3) * 0.15) * fs.scale;
      const frondW = (isInner ? 0.115 : 0.135 + (f % 2) * 0.022) * fs.scale;
      const archAmt = (0.14 + (f % 3) * 0.05) * fs.scale;
      const ruffleAmt = 0.013 * fs.scale;

      const frondGeo = createJavaFernFrondGeometry(frondLen, frondW, archAmt, ruffleAmt, fIdx * 5 + f * 1.7);
      const frondMesh = new THREE.Mesh(frondGeo, fernMat);
      frondMesh.castShadow = true;
      frondMesh.receiveShadow = true;
      frondPivot.add(frondMesh);

      fernGroup.add(frondPivot);
      swayItems.push({
        obj: frondPivot,
        baseRotX: baseTiltX,
        baseRotZ: baseTiltZ,
        ampX: 0.036,
        ampZ: 0.038,
        speed: 0.9 + (f % 4) * 0.12,
        phase: fs.x * 3.0 + fs.z * 2.1 + f * 0.95,
      });
    }

    group.add(fernGroup);
    plantPearlPoints.push(new THREE.Vector3(fs.x, sy + 0.64 * fs.scale, fs.z));
  });

  // --- C. Anubias Rosettes: Creeping Dark Green Rhizome + Curved Petioles + Glossy Heart-Ovate Leaves ---
  const anubiasMat = new THREE.MeshStandardMaterial({
    map: anubiasTex,
    color: '#ffffff',
    roughness: 0.36, // Darker emerald waxy sheen
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  enhanceUnderwaterMaterial(anubiasMat, waterRig.causticUniforms, 0.58);

  const anubiasRhizomeMat = new THREE.MeshStandardMaterial({
    color: '#2c542c',
    roughness: 0.72,
    metalness: 0.02,
    vertexColors: true,
  });
  enhanceUnderwaterMaterial(anubiasRhizomeMat, waterRig.causticUniforms, 0.45);

  const anubiasPetioleMat = new THREE.MeshStandardMaterial({
    color: '#366b36',
    roughness: 0.55,
    metalness: 0.01,
    vertexColors: true,
  });
  enhanceUnderwaterMaterial(anubiasPetioleMat, waterRig.causticUniforms, 0.5);

  const anubiasRootMat = new THREE.MeshStandardMaterial({
    color: '#9db07b', // Classic pale sage-ivory Anubias anchoring roots
    roughness: 0.85,
  });

  const anubiasSpots = [
    { x: -0.45, z: 0.42, rot: 0.6, scale: 1.0 },
    { x: 0.25, z: 0.28, rot: -0.4, scale: 1.05 },
    { x: 0.72, z: 0.46, rot: 2.1, scale: 0.94 },
  ];

  // Shared heart-ovate Anubias leaf geometries (young inner & mature outer)
  const anubiasLeafSmall = createAnubiasLeafGeometry(0.145, 0.115, 0.014);
  const anubiasLeafLarge = createAnubiasLeafGeometry(0.195, 0.155, 0.019);

  anubiasSpots.forEach((as, aIdx) => {
    const sy = sandHeightAt(as.x, as.z);
    const tuftGroup = new THREE.Group();
    tuftGroup.position.set(as.x, sy, as.z);
    tuftGroup.rotation.y = as.rot;

    // Visible plump dark-green creeping rhizome tucked against adjacent stones
    const rzCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.085 * as.scale, 0.02, 0.014),
      new THREE.Vector3(-0.015 * as.scale, 0.028, -0.008),
      new THREE.Vector3(0.065 * as.scale, 0.024, 0.01),
    ]);
    const rzMesh = new THREE.Mesh(
      createTaperedBranchGeometry(rzCurve, 12, 8, 0.024 * as.scale, 0.017 * as.scale, {
        ridgeAmp: 0.09,
        twist: 1.6,
        knots: [{ t: 0.5, theta: 1.2, amp: 0.16, spread: 0.16 }],
        seed: 31 + aIdx * 4.2,
      }),
      anubiasRhizomeMat
    );
    rzMesh.castShadow = true;
    rzMesh.receiveShadow = true;
    tuftGroup.add(rzMesh);

    // Pale sage anchoring roots hugging down into the substrate/stone gap
    for (let r = 0; r < 5; r++) {
      const rp = rzCurve.getPointAt(0.15 + (r / 4) * 0.7);
      const side = r % 2 === 0 ? 1 : -1;
      const rootMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.0018, 0.058 * as.scale, 5),
        anubiasRootMat
      );
      rootMesh.position.set(rp.x, rp.y - 0.014, rp.z + side * 0.015);
      rootMesh.rotation.set(side * 0.58, 0, (r - 2) * 0.22);
      rootMesh.userData.skipOutline = true;
      tuftGroup.add(rootMesh);
    }

    // 7 sculpted heart-ovate leaves supported on slender curved petioles
    const leafCount = 7;
    for (let l = 0; l < leafCount; l++) {
      const isYoung = l >= 5;
      const anchorT = isYoung ? 0.52 + (l - 5) * 0.22 : 0.14 + (l / 4) * 0.72;
      const anchor = rzCurve.getPointAt(anchorT);
      const ang = (l / leafCount) * Math.PI * 2 + aIdx * 0.9 + 0.35;

      const leafPivot = new THREE.Group();
      leafPivot.position.set(anchor.x, anchor.y + 0.006, anchor.z);
      leafPivot.rotation.y = ang;

      const stemH = (isYoung ? 0.115 : 0.135 + (l % 3) * 0.032) * as.scale;
      const stemOut = (isYoung ? 0.045 : 0.085 + (l % 2) * 0.025) * as.scale;

      // Curved 3D petiole (stem) arcing smoothly upward and outward from the rhizome
      const petioleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, stemH * 0.62, stemOut * 0.36),
        new THREE.Vector3(0, stemH, stemOut),
      ]);
      const petioleGeo = createTaperedBranchGeometry(petioleCurve, 8, 6, 0.0085 * as.scale, 0.0058 * as.scale, {
        ridgeAmp: 0.03,
        twist: 0.5,
        capStart: false,
        capEnd: false,
      });
      const petioleMesh = new THREE.Mesh(petioleGeo, anubiasPetioleMat);
      petioleMesh.castShadow = true;
      leafPivot.add(petioleMesh);

      // Sculpted heart-ovate glossy leaf attached directly at the tip of the petiole
      const leafMesh = new THREE.Mesh(isYoung ? anubiasLeafSmall : anubiasLeafLarge, anubiasMat);
      const leafScale = (isYoung ? 0.88 : 0.94 + (l % 3) * 0.08) * as.scale;
      leafMesh.scale.setScalar(leafScale);
      leafMesh.position.set(0, stemH, stemOut);
      // Natural spreading poise catching overhead sunlight
      leafMesh.rotation.set(isYoung ? -0.35 : -0.12 + (l % 2) * 0.16, 0, ((l % 3) - 1) * 0.12);
      leafMesh.castShadow = true;
      leafMesh.receiveShadow = true;
      leafPivot.add(leafMesh);

      tuftGroup.add(leafPivot);

      swayItems.push({
        obj: leafPivot,
        baseRotX: 0,
        baseRotZ: 0,
        ampX: 0.022,
        ampZ: 0.024,
        speed: 0.8 + (l % 3) * 0.12,
        phase: as.x * 4.0 + as.z * 2.5 + l * 0.85,
      });
    }

    group.add(tuftGroup);
  });

  // --- D. Floating Frogbit Pads: Plump Heart-Notched Pads + Feathery Branching Root Curtains ---
  const floatingPads: Array<{
    group: THREE.Group;
    rootCurtain: THREE.Group;
    bx: number;
    bz: number;
    phase: number;
  }> = [];

  const padMat = new THREE.MeshStandardMaterial({
    map: frogbitTex,
    color: '#ffffff',
    roughness: 0.42, // Subtle glossy floating leaf surface
    metalness: 0.02,
  });

  const rootPrimaryMat = new THREE.MeshBasicMaterial({
    color: '#d8ceb0',
    transparent: true,
    opacity: 0.62,
  });

  const rootFeatherMat = new THREE.MeshBasicMaterial({
    color: '#e6dec5',
    transparent: true,
    opacity: 0.44,
  });

  const padUnitGeo = createFrogbitPadGeometry(0.115);

  const padCoords = [
    { x: -0.78, z: -0.68, s: 1.05 },
    { x: -0.58, z: -0.82, s: 0.78 },
    { x: -0.88, z: -0.46, s: 0.68 },
    { x: 0.76, z: -0.78, s: 0.95 },
    { x: 0.58, z: -0.88, s: 0.65 },
    { x: -0.42, z: -0.64, s: 0.58 },
  ];

  padCoords.forEach((pc, i) => {
    const rand = seededRand(950 + i * 29);
    const pg = new THREE.Group();

    // Primary plump sculpted heart-notched floating pad
    const mainPad = new THREE.Mesh(padUnitGeo, padMat);
    mainPad.scale.setScalar(pc.s);
    mainPad.rotation.y = i * 1.4;
    mainPad.castShadow = true;
    mainPad.receiveShadow = true;
    pg.add(mainPad);

    // 1–2 small budding daughter pads in natural floating rosette formation
    const budCount = pc.s >= 0.75 ? 2 : 1;
    for (let b = 0; b < budCount; b++) {
      const budAng = i * 1.4 + 2.1 + b * 1.85;
      const budScale = pc.s * (0.48 - b * 0.1);
      const dist = (0.095 + budScale * 0.045) * pc.s;
      const bud = new THREE.Mesh(padUnitGeo, padMat);
      bud.scale.setScalar(budScale);
      bud.position.set(Math.cos(budAng) * dist, 0.002, Math.sin(budAng) * dist);
      bud.rotation.y = budAng + Math.PI;
      bud.castShadow = true;
      pg.add(bud);
    }

    // Delicate branching feathery underwater root curtain (batched into 2 draw calls per pad!)
    const rootCurtain = new THREE.Group();
    const strandCount = pc.s >= 0.8 ? 5 : 4;
    const primaryRootGeos: THREE.BufferGeometry[] = [];
    const featherHairGeos: THREE.BufferGeometry[] = [];
    const hairDummy = new THREE.Object3D();

    for (let r = 0; r < strandCount; r++) {
      const rAng = (r / strandCount) * Math.PI * 2 + i * 0.7;
      const rx0 = Math.cos(rAng) * 0.022 * pc.s;
      const rz0 = Math.sin(rAng) * 0.022 * pc.s;
      const len = (0.2 + r * 0.062 + rand() * 0.05) * pc.s;
      const swayX = (rand() - 0.5) * 0.04 * pc.s;
      const swayZ = (rand() - 0.5) * 0.04 * pc.s;

      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(rx0, -0.005, rz0),
        new THREE.Vector3(rx0 + swayX * 0.55, -len * 0.36, rz0 - swayZ * 0.45),
        new THREE.Vector3(rx0 - swayX * 0.45, -len * 0.72, rz0 + swayZ * 0.65),
        new THREE.Vector3(rx0 + swayX * 0.3, -len, rz0 + swayZ * 0.25),
      ]);

      primaryRootGeos.push(
        createTaperedBranchGeometry(rootCurve, 8, 4, 0.0036, 0.0014, {
          ridgeAmp: 0,
          twist: 0,
          capStart: false,
          capEnd: false,
          vertexShading: false,
        })
      );

      const hairCount = 5;
      for (let h = 0; h < hairCount; h++) {
        const ht = 0.2 + (h / (hairCount - 1)) * 0.66;
        const hp = rootCurve.getPointAt(ht);
        const hAng = rAng + h * 1.85 + rand() * 0.6;
        const hairLen = (0.028 + (1 - Math.abs(ht - 0.5)) * 0.026) * pc.s;
        const hairGeo = new THREE.CylinderGeometry(0.0015, 0.0007, hairLen, 3);
        hairDummy.position.set(
          hp.x + Math.cos(hAng) * hairLen * 0.34,
          hp.y - hairLen * 0.34,
          hp.z + Math.sin(hAng) * hairLen * 0.34
        );
        hairDummy.rotation.set(Math.sin(hAng) * 0.85, 0, -Math.cos(hAng) * 0.85);
        hairDummy.scale.set(1, 1, 1);
        hairDummy.updateMatrix();
        hairGeo.applyMatrix4(hairDummy.matrix);
        featherHairGeos.push(hairGeo);
      }
    }

    const mergedPrimaryRoots = mergeGeometries(primaryRootGeos, false);
    if (mergedPrimaryRoots) {
      const m = new THREE.Mesh(mergedPrimaryRoots, rootPrimaryMat);
      m.userData.skipOutline = true;
      rootCurtain.add(m);
    }
    const mergedFeatherHairs = mergeGeometries(featherHairGeos, false);
    if (mergedFeatherHairs) {
      const m = new THREE.Mesh(mergedFeatherHairs, rootFeatherMat);
      m.userData.skipOutline = true;
      rootCurtain.add(m);
    }

    pg.add(rootCurtain);
    pg.position.set(pc.x, WATER_Y + 0.005, pc.z);
    group.add(pg);
    floatingPads.push({ group: pg, rootCurtain, bx: pc.x, bz: pc.z, phase: i * 1.7 });
  });

  // Invisible generous hit-spheres for clickable Botanical Field Cards!
  const plantPickables: THREE.Object3D[] = [];
  const plantHitMat = new THREE.MeshBasicMaterial({ visible: false });
  const addPlantHit = (plantId: string, x: number, y: number, z: number, radius: number) => {
    const hit = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), plantHitMat);
    hit.position.set(x, y, z);
    hit.userData.plantId = plantId;
    hit.userData.skipOutline = true;
    group.add(hit);
    plantPickables.push(hit);
  };

  for (const vc of vallisClusters) {
    const sy = sandHeightAt(vc.x, vc.z);
    addPlantHit('vallisneria', vc.x, sy + 0.55, vc.z, 0.24);
    addPlantHit('vallisneria', vc.x, sy + 1.05, vc.z, 0.22);
  }
  for (const fs of fernSpots) {
    const sy = sandHeightAt(fs.x, fs.z);
    addPlantHit('javaFern', fs.x, sy + 0.36 * fs.scale, fs.z, 0.24 * fs.scale);
  }
  for (const as of anubiasSpots) {
    const sy = sandHeightAt(as.x, as.z);
    addPlantHit('anubias', as.x, sy + 0.16, as.z, 0.2);
  }
  for (const sp of shrimpPerches) {
    addPlantHit('moss', sp.x, sp.y - 0.02, sp.z, 0.14);
  }
  for (const pc of padCoords) {
    addPlantHit('frogbit', pc.x, WATER_Y, pc.z, 0.15 * pc.s);
  }

  return {
    group,
    shrimpPerches,
    plantPearlPoints,
    stonePerches,
    plantPickables,
    colliders,
    habitat: {
      driftwoodCount: 1,
      mossPatchCount: mossPatches.length,
      plantClusterCount: vallisClusters.length + fernSpots.length + anubiasSpots.length,
      stoneCount: stoneSpecs.length,
      openWaterLiters: 18,
    },
    update(time: number) {
      for (const sw of swayItems) {
        sw.obj.rotation.x = sw.baseRotX + Math.sin(time * sw.speed + sw.phase) * sw.ampX;
        sw.obj.rotation.z = sw.baseRotZ + Math.cos(time * sw.speed * 0.85 + sw.phase) * sw.ampZ;
      }
      for (const fp of floatingPads) {
        const driftX = fp.bx + Math.sin(time * 0.32 + fp.phase) * 0.045;
        const driftZ = fp.bz + Math.cos(time * 0.28 + fp.phase * 1.3) * 0.045;
        const wy = WATER_Y + waterWaveOffset(driftX, driftZ, time) + 0.005;
        fp.group.position.set(driftX, wy, driftZ);
        fp.group.rotation.y = fp.phase + Math.sin(time * 0.4 + fp.phase) * 0.18;
        fp.group.rotation.x = Math.cos(time * 1.15 + fp.phase) * 0.042;
        fp.group.rotation.z = Math.sin(time * 1.3 + fp.phase) * 0.048;

        // Gentle delayed trailing sway for underwater feathery frogbit root curtains
        fp.rootCurtain.rotation.x = Math.sin(time * 0.95 + fp.phase - 0.6) * 0.075;
        fp.rootCurtain.rotation.z = Math.cos(time * 0.82 + fp.phase - 0.5) * 0.085;
      }
    },
  };
}
