import * as THREE from 'three';
import { WindowSceneId } from './environment';
import { mergeGroupByMaterial } from './mergeUtils';

export interface OutsideWorldRig {
  group: THREE.Group;
  setScene: (sceneId: WindowSceneId) => void;
  update: (time: number, dt: number) => void;
}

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

// =============================================================================
// Hand-Painted Gouache & Sepia-Ink Alpha-Cutout Botanical Textures
// =============================================================================

/**
 * Hand-painted 5-petal apple/cherry blossom spray with tiny leaves, golden stamens & delicate sepia ink!
 */
function createBlossomClusterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Subtle green leaves tucked behind blossoms
  const leafSpots: Array<[number, number, number, number]> = [
    [66, 98, -0.7, 34],
    [192, 112, 0.65, 34],
    [118, 198, 0.25, 32],
    [146, 56, -0.35, 30],
    [82, 166, -1.1, 28],
  ];
  for (const [lx, ly, rot, len] of leafSpots) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = '#73a156';
    ctx.strokeStyle = 'rgba(72, 64, 48, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0);
    ctx.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(182, 214, 134, 0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(len * 0.85, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Cluster of 7 painted 5-petal blossoms
  const flowers: Array<[number, number, number, string]> = [
    [128, 124, 34, '#fff4f5'],
    [84, 114, 29, '#fce0e6'],
    [172, 118, 30, '#fff2f4'],
    [116, 74, 27, '#fad6df'],
    [154, 166, 28, '#fce2e8'],
    [94, 164, 25, '#fff6f7'],
    [164, 80, 24, '#f8cfd9'],
  ];

  for (const [fx, fy, rad, col] of flowers) {
    ctx.save();
    ctx.translate(fx, fy);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + fx * 0.03;
      ctx.save();
      ctx.rotate(a);
      const grad = ctx.createRadialGradient(rad * 0.45, 0, 2, rad * 0.55, 0, rad * 0.65);
      grad.addColorStop(0, '#fffafb');
      grad.addColorStop(0.65, col);
      grad.addColorStop(1, '#efb8c6');
      ctx.fillStyle = grad;
      ctx.strokeStyle = 'rgba(132, 92, 98, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(rad * 0.52, 0, rad * 0.48, rad * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Golden pollen stamen center
    ctx.fillStyle = '#e5a942';
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3b8';
    for (let s = 0; s < 5; s++) {
      const sa = (s / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(sa) * rad * 0.23, Math.sin(sa) * rad * 0.23, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Hand-painted feathery orchard foliage cluster (white-tinted neutral base so seasonal tinting
 * transforms cleanly between spring sage-emerald and fiery crimson-gold autumn!).
 */
function createFoliageClusterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(4117);
  ctx.clearRect(0, 0, 256, 256);

  // Subtle central woody twig
  ctx.strokeStyle = 'rgba(72, 54, 38, 0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 224);
  ctx.quadraticCurveTo(124, 140, 130, 56);
  ctx.stroke();

  // 15 overlapping painterly leaves with light/mid/deep gouache shading & sepia outlines
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + rand() * 0.3;
    const dist = 24 + (i % 3) * 26 + rand() * 14;
    const lx = 128 + Math.cos(ang) * dist;
    const ly = 124 + Math.sin(ang) * dist;
    const len = 34 + rand() * 20;
    const wid = 16 + rand() * 10;
    const shade = 0.74 + (1 - ly / 256) * 0.26 + (rand() - 0.5) * 0.12;
    const v = Math.min(255, Math.max(120, Math.round(shade * 238)));
    const g = Math.min(255, Math.max(135, Math.round(shade * 252)));
    const b = Math.min(255, Math.max(115, Math.round(shade * 212)));

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + (rand() - 0.5) * 0.45);
    ctx.fillStyle = `rgb(${v},${g},${b})`;
    ctx.strokeStyle = 'rgba(64, 62, 46, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, 0);
    ctx.quadraticCurveTo(0, -wid, len * 0.55, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.45, 0);
    ctx.fill();
    ctx.stroke();

    // Fine bright central vein
    ctx.strokeStyle = 'rgba(255, 255, 235, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-len * 0.35, 0);
    ctx.lineTo(len * 0.42, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Feathery upright Tuscan cypress evergreen bough spray.
 */
function createCypressSprayTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 256);
  const rand = seededRand(4327);
  ctx.clearRect(0, 0, 192, 256);

  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const cx = 96 + (rand() - 0.5) * (76 * (1 - t * 0.65));
    const cy = 228 - t * 188 + (rand() - 0.5) * 16;
    const len = 34 + (1 - t) * 26;
    const ang = -Math.PI * 0.5 + (cx - 96) * 0.008 + (rand() - 0.5) * 0.35;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const bright = 0.72 + t * 0.25 + (rand() - 0.5) * 0.14;
    ctx.fillStyle = `rgb(${Math.round(74 * bright)}, ${Math.round(118 * bright)}, ${Math.round(64 * bright)})`;
    ctx.strokeStyle = 'rgba(42, 60, 36, 0.20)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.45, -13, len, 0);
    ctx.quadraticCurveTo(len * 0.45, 13, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp 3-lobed English ivy leaf sprig for cottage facade & garden wall.
 */
function createIvySprigTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  const leaves: Array<[number, number, number, number, string]> = [
    [64, 52, 0, 34, '#5e8e44'],
    [36, 82, -0.65, 26, '#4f7c3c'],
    [92, 82, 0.65, 26, '#6ca04d'],
    [64, 96, 0.12, 24, '#79ad55'],
  ];
  for (const [x, y, rot, s, col] of leaves) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(48, 66, 38, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.35, -s * 0.25);
    ctx.lineTo(s * 0.9, -s * 0.12);
    ctx.lineTo(s * 0.45, s * 0.45);
    ctx.lineTo(0, s * 0.72);
    ctx.lineTo(-s * 0.45, s * 0.45);
    ctx.lineTo(-s * 0.9, -s * 0.12);
    ctx.lineTo(-s * 0.35, -s * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Hand-painted sunlit meadow grass & leafy garden tuft card (replaces green domes!).
 */
function createGrassTuftTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(4519);
  ctx.clearRect(0, 0, 256, 256);

  for (let i = 0; i < 24; i++) {
    const bx = 36 + (i / 23) * 184 + (rand() - 0.5) * 14;
    const lean = (bx - 128) * 0.45 + (rand() - 0.5) * 42;
    const h = 105 + rand() * 125;
    const w = 6 + rand() * 6;
    const bright = 0.76 + (h / 230) * 0.24;
    const r = Math.round(110 * bright);
    const g = Math.round(166 * bright);
    const b = Math.round(74 * bright);

    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.strokeStyle = 'rgba(58, 78, 42, 0.20)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.5, 252);
    ctx.quadraticCurveTo(bx + lean * 0.45, 252 - h * 0.55, bx + lean, 252 - h);
    ctx.quadraticCurveTo(bx + lean * 0.45 + w * 0.6, 252 - h * 0.55, bx + w * 0.5, 252);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Detailed 5-petal white daisy / golden buttercup sprig card with leafy stems.
 */
function createWildflowerCardTexture(kind: 'daisy' | 'buttercup' | 'foxglove' | 'lavender'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 256);
  ctx.clearRect(0, 0, 192, 256);

  if (kind === 'foxglove' || kind === 'lavender') {
    const isFox = kind === 'foxglove';
    // Slender green floral stalks
    const stalks = isFox ? [72, 118] : [60, 96, 132];
    for (const sx of stalks) {
      const topY = isFox ? 28 + (sx % 20) : 42 + (sx % 24);
      ctx.strokeStyle = '#538240';
      ctx.lineWidth = isFox ? 5 : 3.5;
      ctx.beginPath();
      ctx.moveTo(sx, 252);
      ctx.quadraticCurveTo(sx + (sx - 96) * 0.14, 145, sx + (sx - 96) * 0.08, topY);
      ctx.stroke();

      // Cascading bell blossoms (foxglove) or tiered violet whorls (lavender)
      const count = isFox ? 8 : 10;
      for (let b = 0; b < count; b++) {
        const t = b / (count - 1);
        const by = topY + 12 + t * (162 - topY * 0.35);
        const side = b % 2 === 0 ? -1 : 1;
        const bx = sx + side * (isFox ? 12 : 7);
        const br = isFox ? 10 + t * 5 : 6 + t * 2.5;
        ctx.fillStyle = isFox
          ? b % 3 === 0 ? '#e896b2' : '#d66e94'
          : b % 2 === 0 ? '#8a6ec4' : '#a48ad8';
        ctx.strokeStyle = 'rgba(86, 56, 74, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(bx, by, br * (isFox ? 1.1 : 0.85), br * (isFox ? 0.72 : 1.1), side * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else {
    const isDaisy = kind === 'daisy';
    const blooms: Array<[number, number, number]> = [
      [56, 108, 22],
      [104, 72, 24],
      [142, 122, 20],
      [82, 148, 19],
    ];
    for (const [bx, by, rad] of blooms) {
      ctx.strokeStyle = '#5a8a44';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(96 + (bx - 96) * 0.35, 252);
      ctx.quadraticCurveTo(bx, (252 + by) * 0.52, bx, by);
      ctx.stroke();

      const petals = isDaisy ? 9 : 6;
      for (let p = 0; p < petals; p++) {
        const a = (p / petals) * Math.PI * 2;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(a);
        ctx.fillStyle = isDaisy ? '#fffaf0' : '#f7cc4d';
        ctx.strokeStyle = 'rgba(92, 78, 58, 0.20)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(rad * 0.55, 0, rad * 0.48, rad * (isDaisy ? 0.22 : 0.36), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = isDaisy ? '#f0bc42' : '#d98c24';
      ctx.beginPath();
      ctx.arc(bx, by, rad * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTerracottaTileTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(3119);
  ctx.fillStyle = '#c86c43';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 12;
  const cols = 10;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw + (r % 2) * (cw * 0.5) - cw * 0.5;
      const y = r * rh;
      const shade = rand();
      ctx.fillStyle =
        shade < 0.28 ? '#d1784d' : shade < 0.56 ? '#bc5d38' : shade < 0.85 ? '#da8c59' : '#a85334';
      ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      // Warm sunlit lip + dark shadow under overlap
      ctx.fillStyle = 'rgba(255, 224, 184, 0.18)';
      ctx.fillRect(x + 1, y + 1, cw - 2, 2.5);
      ctx.fillStyle = 'rgba(64, 28, 16, 0.34)';
      ctx.fillRect(x, y + rh - 3, cw, 3);
      if (rand() > 0.88) {
        // Subtle weathered roof lichen spot
        ctx.fillStyle = 'rgba(132, 152, 88, 0.35)';
        ctx.beginPath();
        ctx.arc(x + cw * 0.5, y + rh * 0.5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.8, 2.2);
  return tex;
}

function createPlasterStoneTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(3347);
  ctx.fillStyle = '#efe2c7';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 75; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 10 + rand() * 32;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(206, 184, 144, 0.30)' : 'rgba(255, 250, 236, 0.28)');
    g.addColorStop(1, 'rgba(239, 226, 199, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Weathered lower stone foundation blocks
  for (let i = 0; i < 24; i++) {
    const bx = rand() * 232;
    const by = 175 + rand() * 76;
    const bw = 18 + rand() * 22;
    const bh = 10 + rand() * 10;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(176, 160, 132, 0.52)' : 'rgba(148, 134, 108, 0.42)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(92, 78, 60, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bx, by, bw, bh);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createFieldstoneTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(3697);
  ctx.fillStyle = '#b9b09a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 85; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 24;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const pick = rand();
    if (pick < 0.4) g.addColorStop(0, 'rgba(116, 106, 88, 0.32)');
    else if (pick < 0.78) g.addColorStop(0, 'rgba(232, 224, 202, 0.30)');
    else g.addColorStop(0, 'rgba(104, 134, 72, 0.34)'); // mossy stone patch
    g.addColorStop(1, 'rgba(185, 176, 154, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createMeadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(3571);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#9ac26a');
  grad.addColorStop(0.5, '#7ea853');
  grad.addColorStop(1, '#669044');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 32;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(210, 228, 122, 0.30)' : 'rgba(66, 108, 48, 0.25)');
    g.addColorStop(1, 'rgba(125, 169, 82, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tiny scattered distant meadow daisy/buttercup paint dabs
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 250, 225, 0.45)' : 'rgba(246, 214, 96, 0.42)';
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 1.4 + rand() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

/**
 * MAX-DETAIL 3D Storybook World outside the open sunroom window (`z < -3.8`):
 * Uses GPU-instanced hand-painted gouache & sepia-ink alpha-cutout foliage/blossom/cypress/
 * grass/wildflower sprigs (zero sphere-blobs!) paired with detailed architectural masonry,
 * multi-pane shuttered cottage windows, dormers, branching orchard trees, chiseled fieldstone
 * garden wall, wooden picket gate, chimney smoke, drifting clouds, and 4 live seasonal moods!
 */
export function createOutsideWorld(): OutsideWorldRig {
  const group = new THREE.Group();
  const rand = seededRand(9041);

  // =========================================================================
  // 1. CURVED LUMINOUS WATERCOLOR SKY BACKDROP (FOG-FREE, LIVE MOOD GRADIENT)
  // =========================================================================
  const skyUniforms = {
    uTop: { value: new THREE.Color('#8ec0db') },
    uMid: { value: new THREE.Color('#dbe8dc') },
    uHorizon: { value: new THREE.Color('#fff1cc') },
    uSunPos: { value: new THREE.Vector2(0.42, 0.72) },
    uSunColor: { value: new THREE.Color('#fff5cf') },
    uSunStrength: { value: 0.48 },
    uStars: { value: 0.0 },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    depthWrite: false,
    fog: false,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec2 uSunPos;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      uniform float uStars;
      uniform float uTime;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 col = mix(uHorizon, uMid, smoothstep(0.08, 0.52, vUv.y));
        col = mix(col, uTop, smoothstep(0.48, 0.96, vUv.y));

        float sunGlow = smoothstep(0.48, 0.0, length(vUv - uSunPos));
        col += uSunColor * sunGlow * uSunStrength;

        if (uStars > 0.01) {
          vec2 sUv = vUv * vec2(34.0, 22.0);
          vec2 cell = floor(sUv);
          vec2 f = fract(sUv) - 0.5;
          float rnd = hash21(cell);
          float tw = 0.55 + 0.45 * sin(uTime * 2.5 + rnd * 30.0);
          float star = step(0.91, rnd) * step(0.45, vUv.y) * smoothstep(0.16, 0.02, length(f)) * tw;
          col += vec3(1.0, 0.96, 0.84) * star * uStars;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyGeo = new THREE.CylinderGeometry(38, 38, 28, 32, 1, true, Math.PI * 0.62, Math.PI * 0.76);
  skyGeo.scale(-1, 1, 1);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(2.45, 7.2, -3.5);
  skyDome.userData.skipOutline = true;
  group.add(skyDome);

  // =========================================================================
  // 2. SOFT LAYERED 3D DRIFTING WATERCOLOR CLOUDS + TWILIGHT CRESCENT MOON
  // =========================================================================
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#fff8ea',
    emissive: new THREE.Color('#f7e8cc'),
    emissiveIntensity: 0.32,
    roughness: 0.95,
    fog: false,
  });
  const clouds: Array<{ group: THREE.Group; speed: number }> = [];
  const cloudSpecs = [
    { x: -4.5, y: 7.4, z: -26.0, sc: 1.35, sp: 0.16 },
    { x: 4.8, y: 8.6, z: -29.0, sc: 1.65, sp: 0.12 },
    { x: 11.5, y: 6.9, z: -25.0, sc: 1.2, sp: 0.19 },
    { x: -1.2, y: 5.8, z: -23.5, sc: 0.95, sp: 0.21 },
    { x: 7.2, y: 6.4, z: -27.5, sc: 1.15, sp: 0.15 },
  ];
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  for (const cs of cloudSpecs) {
    const cg = new THREE.Group();
    cg.position.set(cs.x, cs.y, cs.z);
    const puffs = [
      { ox: 0, oy: 0.15, oz: 0, rx: 1.55, ry: 0.78, rz: 0.85 },
      { ox: -1.15, oy: -0.1, oz: 0.2, rx: 1.1, ry: 0.58, rz: 0.7 },
      { ox: 1.2, oy: -0.05, oz: -0.15, rx: 1.18, ry: 0.62, rz: 0.72 },
      { ox: 0.4, oy: 0.45, oz: 0.1, rx: 0.92, ry: 0.64, rz: 0.65 },
      { ox: -0.5, oy: 0.35, oz: -0.1, rx: 0.8, ry: 0.52, rz: 0.6 },
    ];
    for (const p of puffs) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set(p.ox, p.oy, p.oz);
      m.scale.set(p.rx, p.ry, p.rz);
      m.userData.skipOutline = true;
      cg.add(m);
    }
    cg.scale.setScalar(cs.sc);
    mergeGroupByMaterial(cg);
    cg.userData.noMerge = true;
    group.add(cg);
    clouds.push({ group: cg, speed: cs.sp });
  }

  const moonGroup = new THREE.Group();
  moonGroup.userData.noMerge = true;
  moonGroup.position.set(6.4, 8.8, -28.0);
  const moonMat = new THREE.MeshBasicMaterial({ color: '#fff4cb', fog: false });
  const moonShape = new THREE.Shape();
  moonShape.absarc(0, 0, 1.05, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0.42, 0.26, 0.92, 0, Math.PI * 2, true);
  moonShape.holes.push(hole);
  const moonMesh = new THREE.Mesh(new THREE.ShapeGeometry(moonShape, 24), moonMat);
  moonMesh.userData.skipOutline = true;
  moonGroup.add(moonMesh);
  moonGroup.visible = false;
  group.add(moonGroup);

  // =========================================================================
  // 3. SHARED HIGH-DETAIL HAND-PAINTED MATERIALS
  // =========================================================================
  const prepFoliageTex = (tex: THREE.CanvasTexture) => {
    tex.anisotropy = 4;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  };
  const blossomTex = prepFoliageTex(createBlossomClusterTexture());
  const foliageTex = prepFoliageTex(createFoliageClusterTexture());
  const cypressTex = prepFoliageTex(createCypressSprayTexture());
  const ivyTex = prepFoliageTex(createIvySprigTexture());
  const grassTex = prepFoliageTex(createGrassTuftTexture());
  const fieldstoneTex = createFieldstoneTexture();

  // Soft rounded falling blossom-petal / autumn-leaf card texture (zero rectangular edges!)
  const [petalCanvas, petalCtx] = makeCanvas(64, 64);
  petalCtx.clearRect(0, 0, 64, 64);
  const pGrad = petalCtx.createRadialGradient(32, 32, 3, 32, 32, 26);
  pGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  pGrad.addColorStop(0.75, 'rgba(255, 246, 248, 0.92)');
  pGrad.addColorStop(1, 'rgba(255, 240, 244, 0)');
  petalCtx.fillStyle = pGrad;
  petalCtx.beginPath();
  petalCtx.ellipse(32, 32, 26, 17, 0.2, 0, Math.PI * 2);
  petalCtx.fill();
  const petalSoftTex = new THREE.CanvasTexture(petalCanvas);
  petalSoftTex.colorSpace = THREE.SRGBColorSpace;

  const blossomCardMat = new THREE.MeshStandardMaterial({
    map: blossomTex,
    color: '#ffffff',
    alphaTest: 0.25,
    alphaToCoverage: true,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const foliageCardMat = new THREE.MeshStandardMaterial({
    map: foliageTex,
    color: '#79ad52',
    alphaTest: 0.25,
    alphaToCoverage: true,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const cypressCardMat = new THREE.MeshStandardMaterial({
    map: cypressTex,
    color: '#ffffff',
    alphaTest: 0.25,
    alphaToCoverage: true,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const ivyCardMat = new THREE.MeshStandardMaterial({
    map: ivyTex,
    color: '#ffffff',
    alphaTest: 0.25,
    alphaToCoverage: true,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const grassCardMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    color: '#ffffff',
    alphaTest: 0.24,
    alphaToCoverage: true,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });

  const meadowMat = new THREE.MeshStandardMaterial({
    map: createMeadowTexture(),
    color: '#ffffff',
    roughness: 0.92,
  });
  const hillMidMat = new THREE.MeshStandardMaterial({ color: '#88b566', roughness: 0.94 });
  const hillFarMat = new THREE.MeshStandardMaterial({ color: '#9dbda2', roughness: 0.96 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4a33', roughness: 0.92 });
  const stoneWallMat = new THREE.MeshStandardMaterial({ map: fieldstoneTex, color: '#dfd6c2', roughness: 0.92 });
  const stoneWarmMat = new THREE.MeshStandardMaterial({ map: fieldstoneTex, color: '#efe5ce', roughness: 0.9 });
  const woodGateMat = new THREE.MeshStandardMaterial({ color: '#a2764c', roughness: 0.86 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#8e6a48', roughness: 0.84 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#3b3530', roughness: 0.65, metalness: 0.35 });
  const mullionMat = new THREE.MeshStandardMaterial({ color: '#f4ecd8', roughness: 0.8 });
  const cottageWallMat = new THREE.MeshStandardMaterial({
    map: createPlasterStoneTexture(),
    color: '#ffffff',
    roughness: 0.9,
  });
  const cottageRoofMat = new THREE.MeshStandardMaterial({
    map: createTerracottaTileTexture(),
    color: '#ffffff',
    roughness: 0.82,
  });
  const cottageWindowMat = new THREE.MeshStandardMaterial({
    color: '#d8e6ea',
    emissive: new THREE.Color('#ffca72'),
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  // =========================================================================
  // 4. SCULPTED ROLLING MEADOW GROUND + LAYERED DISTANT HILLS
  // =========================================================================
  function meadowY(x: number, z: number): number {
    const dist = Math.max(0, -z - 4.0);
    const slope = dist * 0.145;
    const rightRise = Math.max(0, x - 2.6) * 0.16;
    const undul = Math.sin(x * 0.35 + z * 0.22) * 0.22 + Math.cos(x * 0.18 - z * 0.3) * 0.16;
    return 0.85 + slope + rightRise + undul;
  }

  const groundGeo = new THREE.PlaneGeometry(28, 22, 34, 28);
  groundGeo.rotateX(-Math.PI * 0.5);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i) + 2.45;
    // Keep the meadow lip behind the plaster at z = -3.55, even up the hill.
    const gz = Math.min(-3.68, gPos.getZ(i) - 14.5);
    gPos.setXYZ(i, gx, meadowY(gx, gz), gz);
  }
  groundGeo.computeVertexNormals();
  const groundMesh = new THREE.Mesh(groundGeo, meadowMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  const buildHillRange = (zCenter: number, baseY: number, amp: number, width: number, mat: THREE.Material, seedOff: number) => {
    const hGeo = new THREE.PlaneGeometry(width, 14, 36, 10);
    hGeo.rotateX(-Math.PI * 0.5);
    const hp = hGeo.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      const hx = hp.getX(i) + 2.45;
      const hz = hp.getZ(i);
      const ridge = Math.cos((hz / 7.0) * Math.PI * 0.5);
      const wave =
        Math.sin(hx * 0.21 + seedOff) * amp +
        Math.cos(hx * 0.43 - seedOff * 1.4) * (amp * 0.42);
      const hy = baseY + Math.max(0, ridge) * (amp * 1.35 + wave);
      hp.setXYZ(i, hx, hy, hz + zCenter);
    }
    hGeo.computeVertexNormals();
    group.add(new THREE.Mesh(hGeo, mat));
  };

  buildHillRange(-21.5, 2.2, 1.35, 40, hillMidMat, 0.7);
  buildHillRange(-29.5, 3.1, 1.95, 52, hillFarMat, 2.4);

  // =========================================================================
  // 5. INSTANCED FOLIAGE COLLECTORS (1,400+ CRISP PAINTED SPRIGS IN ~8 DRAW CALLS!)
  // =========================================================================
  interface CardInstance {
    pos: THREE.Vector3;
    rot: THREE.Euler;
    scale: THREE.Vector3;
  }
  const blossomCards: CardInstance[] = [];
  const foliageCards: CardInstance[] = [];
  const cypressCards: CardInstance[] = [];
  const ivyCards: CardInstance[] = [];
  const grassCards: CardInstance[] = [];

  const cardGeo = new THREE.PlaneGeometry(1, 1);
  const rootedCardGeo = new THREE.PlaneGeometry(1, 1);
  rootedCardGeo.translate(0, 0.5, 0);

  function buildInstancedCards(
    list: CardInstance[],
    geo: THREE.BufferGeometry,
    mat: THREE.Material
  ): THREE.InstancedMesh {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    const dummy = new THREE.Object3D();
    list.forEach((item, idx) => {
      dummy.position.copy(item.pos);
      dummy.rotation.copy(item.rot);
      dummy.scale.copy(item.scale);
      dummy.updateMatrix();
      im.setMatrixAt(idx, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.userData.skipOutline = true; // Crisp sepia-ink strokes are already hand-painted into every sprig!
    group.add(im);
    return im;
  }

  // =========================================================================
  // 6. WINDING FLAGSTONE PATH, CHISELED DRY-STONE FIELDSTONE WALL & DETAILED GATE
  // =========================================================================
  const pathPoints: Array<[number, number]> = [
    [2.88, -4.5],
    [2.76, -5.2],
    [2.64, -5.9],
    [2.58, -6.6],
    [2.54, -7.3],
    [2.48, -8.0],
    [2.32, -8.8],
    [2.10, -9.5],
    [1.86, -10.2],
  ];
  const flagGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.055, 6);
  for (let i = 0; i < pathPoints.length; i++) {
    const [px, pz] = pathPoints[i];
    for (let sub = 0; sub < 3; sub++) {
      const fx = px + (sub - 1) * 0.22 + (rand() - 0.5) * 0.09;
      const fz = pz + (rand() - 0.5) * 0.26;
      const st = new THREE.Mesh(flagGeo, (i + sub) % 2 === 0 ? stoneWarmMat : stoneWallMat);
      st.scale.set(0.65 + rand() * 0.55, 1, 0.55 + rand() * 0.45);
      st.position.set(fx, meadowY(fx, fz) + 0.02, fz);
      st.rotation.y = rand() * Math.PI;
      group.add(st);
    }
  }

  // Chiseled irregular dry-stone fieldstone masonry blocks (NO round balls!)
  function createChiseledStoneGeo(w: number, h: number, d: number, seed: number): THREE.BufferGeometry {
    const g = new THREE.BoxGeometry(w, h, d, 3, 2, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const ch = 1.0 - 0.12 * (Math.abs(vx) / (w * 0.5)) * (Math.abs(vy) / (h * 0.5));
      const n = Math.sin(vx * 18 + seed) * 0.015 + Math.cos(vz * 16 - seed) * 0.014;
      p.setXYZ(i, vx * ch + n, vy * (0.94 + Math.sin(vx * 12 + seed) * 0.07), vz * ch + n);
    }
    g.computeVertexNormals();
    return g;
  }
  const stoneBlockGeos = [
    createChiseledStoneGeo(0.36, 0.15, 0.28, 1.3),
    createChiseledStoneGeo(0.28, 0.14, 0.27, 4.7),
    createChiseledStoneGeo(0.42, 0.16, 0.29, 8.2),
  ];

  // Build 4 staggered dry-stone courses curving across z ~ -7.65 with gate opening at x in [2.10, 2.94]
  for (let row = 0; row < 4; row++) {
    const isCoping = row === 3;
    const step = isCoping ? 0.36 : 0.34;
    for (let s = -18; s <= 18; s++) {
      const wx = 2.52 + s * step + (row % 2) * 0.15;
      if (wx > 2.04 && wx < 3.0) continue;
      const wz = -7.65 - Math.abs(s) * 0.055 - Math.sin(s * 0.24) * 0.18;
      const wy = meadowY(wx, wz);
      const geo = stoneBlockGeos[(Math.abs(s) + row) % stoneBlockGeos.length];
      const block = new THREE.Mesh(geo, (s + row) % 2 === 0 ? stoneWallMat : stoneWarmMat);
      block.scale.set(isCoping ? 1.05 : 0.92 + rand() * 0.2, isCoping ? 0.72 : 1.0, isCoping ? 1.12 : 1.0);
      block.position.set(wx, wy + 0.08 + row * 0.145, wz + (rand() - 0.5) * 0.03);
      block.rotation.y = (rand() - 0.5) * 0.14;
      group.add(block);

      // Trailing ivy sprigs cascading gently over the stone wall top!
      if (isCoping && (Math.abs(s) % 3 === 1)) {
        for (let iv = 0; iv < 3; iv++) {
          ivyCards.push({
            pos: new THREE.Vector3(wx + (rand() - 0.5) * 0.2, wy + 0.56 - iv * 0.12, wz + 0.18),
            rot: new THREE.Euler((rand() - 0.5) * 0.25, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.5),
            scale: new THREE.Vector3(0.26, 0.26, 1),
          });
        }
      }
    }
  }

  // Detailed Stone Gateposts + Wooden Picket Gate with Z-brace & wrought-iron strap hinges!
  const gateGroup = new THREE.Group();
  const gateY = meadowY(2.52, -7.65);
  gateGroup.position.set(2.52, gateY, -7.65);
  for (const sx of [-0.47, 0.47]) {
    for (let c = 0; c < 4; c++) {
      const course = new THREE.Mesh(stoneBlockGeos[c % 3], c % 2 === 0 ? stoneWarmMat : stoneWallMat);
      course.scale.set(0.72, 1.32, 0.95);
      course.position.set(sx, 0.10 + c * 0.19, 0);
      gateGroup.add(course);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.32), stoneWarmMat);
    cap.position.set(sx, 0.87, 0);
    gateGroup.add(cap);
  }
  for (let p = -3; p <= 3; p++) {
    const h = 0.72 - Math.abs(p) * 0.015;
    const picket = new THREE.Mesh(new THREE.BoxGeometry(0.062, h, 0.028), woodGateMat);
    picket.position.set(p * 0.108, 0.04 + h * 0.5, 0);
    gateGroup.add(picket);
  }
  for (const ry of [0.22, 0.56]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.052, 0.04), woodGateMat);
    rail.position.set(0, ry, -0.022);
    gateGroup.add(rail);
  }
  const diagBrace = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.045, 0.032), woodGateMat);
  diagBrace.position.set(0, 0.39, -0.025);
  diagBrace.rotation.z = 0.44;
  gateGroup.add(diagBrace);
  for (const hy of [0.22, 0.56]) {
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.042), ironMat);
    hinge.position.set(-0.30, hy, 0.008);
    gateGroup.add(hinge);
  }
  group.add(gateGroup);

  // =========================================================================
  // 7. LUSH INSTANCED WILDFLOWER MEADOW & LEAFY GARDEN BEDS (ZERO BLOBS!)
  // =========================================================================
  const wfMats = {
    foxglove: new THREE.MeshStandardMaterial({
      map: prepFoliageTex(createWildflowerCardTexture('foxglove')),
      alphaTest: 0.24,
      alphaToCoverage: true,
      roughness: 0.84,
      side: THREE.DoubleSide,
    }),
    lavender: new THREE.MeshStandardMaterial({
      map: prepFoliageTex(createWildflowerCardTexture('lavender')),
      alphaTest: 0.24,
      alphaToCoverage: true,
      roughness: 0.86,
      side: THREE.DoubleSide,
    }),
    daisy: new THREE.MeshStandardMaterial({
      map: prepFoliageTex(createWildflowerCardTexture('daisy')),
      alphaTest: 0.24,
      alphaToCoverage: true,
      roughness: 0.82,
      side: THREE.DoubleSide,
    }),
    buttercup: new THREE.MeshStandardMaterial({
      map: prepFoliageTex(createWildflowerCardTexture('buttercup')),
      alphaTest: 0.24,
      alphaToCoverage: true,
      roughness: 0.82,
      side: THREE.DoubleSide,
    }),
  };

  const wfBuckets: Record<'foxglove' | 'lavender' | 'daisy' | 'buttercup', CardInstance[]> = {
    foxglove: [],
    lavender: [],
    daisy: [],
    buttercup: [],
  };

  // Scatter 160+ lush swaying meadow grass tufts across the foreground & wall border!
  for (let i = 0; i < 165; i++) {
    const gx = -1.2 + rand() * 8.2;
    const gz = -4.3 - rand() * 5.8;
    // Keep the winding stone path cleanly open
    if (Math.abs(gx - 2.6) < 0.52 && gz > -8.6) continue;
    const gy = meadowY(gx, gz) - 0.03;
    const sc = 0.34 + rand() * 0.34;
    const yaw = rand() * Math.PI;
    // Crossed twin-card grass tuft for rich 3D parallax from any angle!
    grassCards.push({
      pos: new THREE.Vector3(gx, gy, gz),
      rot: new THREE.Euler(0, yaw, (rand() - 0.5) * 0.14),
      scale: new THREE.Vector3(sc, sc * (0.85 + rand() * 0.35), 1),
    });
    grassCards.push({
      pos: new THREE.Vector3(gx, gy, gz),
      rot: new THREE.Euler(0, yaw + Math.PI * 0.5, (rand() - 0.5) * 0.14),
      scale: new THREE.Vector3(sc * 0.9, sc * (0.8 + rand() * 0.3), 1),
    });
  }

  // Lush wildflower clusters flanking both sides of the stone path & dry-stone wall
  const wildflowerSpots: Array<[number, number, 'foxglove' | 'lavender' | 'daisy' | 'buttercup', number]> = [
    [1.25, -6.5, 'foxglove', 0.82],
    [1.62, -7.1, 'foxglove', 0.78],
    [0.85, -6.8, 'foxglove', 0.76],
    [1.82, -6.7, 'lavender', 0.62],
    [3.18, -6.9, 'lavender', 0.65],
    [3.55, -7.1, 'foxglove', 0.72],
    [1.15, -5.6, 'daisy', 0.48],
    [1.72, -5.9, 'lavender', 0.55],
    [2.05, -5.4, 'buttercup', 0.44],
    [3.38, -5.8, 'daisy', 0.52],
    [3.78, -5.3, 'daisy', 0.5],
    [3.12, -5.2, 'buttercup', 0.45],
    [1.48, -5.0, 'buttercup', 0.44],
    [2.12, -6.4, 'daisy', 0.46],
    [3.52, -6.4, 'buttercup', 0.48],
    [0.55, -5.9, 'daisy', 0.52],
    [4.12, -6.1, 'lavender', 0.58],
    [1.42, -8.3, 'lavender', 0.6],
    [3.22, -8.4, 'foxglove', 0.74],
  ];

  for (const [fx, fz, kind, sc] of wildflowerSpots) {
    const fy = meadowY(fx, fz) - 0.02;
    for (let k = 0; k < 3; k++) {
      const ox = (rand() - 0.5) * 0.34;
      const oz = (rand() - 0.5) * 0.28;
      const yaw = (k / 3) * Math.PI + rand() * 0.4;
      wfBuckets[kind].push({
        pos: new THREE.Vector3(fx + ox, fy, fz + oz),
        rot: new THREE.Euler((rand() - 0.5) * 0.1, yaw, (rand() - 0.5) * 0.12),
        scale: new THREE.Vector3(sc * (0.85 + rand() * 0.25), sc * (0.9 + rand() * 0.25), 1),
      });
    }
  }

  // =========================================================================
  // 8. STORYBOOK CREAM-AND-TERRACOTTA COTTAGE (MAX ARCHITECTURAL DETAIL!)
  // =========================================================================
  const cottage = new THREE.Group();
  const cotX = 1.48;
  const cotZ = -11.4;
  const cotY = meadowY(cotX, cotZ) - 0.18;
  cottage.position.set(cotX, cotY, cotZ);
  cottage.rotation.y = 0.24;

  // Stone foundation plinth + cream plaster main house body
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 1.72), stoneWallMat);
  plinth.position.set(0, 0.12, 0);
  cottage.add(plinth);

  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.56, 1.65), cottageWallMat);
  mainBody.position.set(0, 0.92, 0);
  cottage.add(mainBody);

  // Decorative alternating stone corner quoins on front corners!
  for (const sx of [-1.14, 1.14]) {
    for (let q = 0; q < 6; q++) {
      const quoin = new THREE.Mesh(
        new THREE.BoxGeometry(q % 2 === 0 ? 0.16 : 0.11, 0.18, q % 2 === 0 ? 0.11 : 0.16),
        stoneWarmMat
      );
      quoin.position.set(sx, 0.34 + q * 0.23, 0.82);
      cottage.add(quoin);
    }
  }

  // Gable triangular walls
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.84, 0);
  gableShape.lineTo(0.84, 0);
  gableShape.lineTo(0, 1.05);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 2.32, bevelEnabled: false });
  gableGeo.translate(0, 0, -1.16);
  gableGeo.rotateY(Math.PI * 0.5);
  const gable = new THREE.Mesh(gableGeo, cottageWallMat);
  gable.position.set(0, 1.68, 0);
  cottage.add(gable);

  // Pitched terracotta roof slopes + exposed timber fascia eaves + scalloped ridge tiles
  const roofSlopeGeo = new THREE.BoxGeometry(2.64, 0.12, 1.54);
  const roofFront = new THREE.Mesh(roofSlopeGeo, cottageRoofMat);
  roofFront.position.set(0, 2.14, 0.54);
  roofFront.rotation.x = 0.84;
  cottage.add(roofFront);

  const roofBack = new THREE.Mesh(roofSlopeGeo, cottageRoofMat);
  roofBack.position.set(0, 2.14, -0.54);
  roofBack.rotation.x = -0.84;
  cottage.add(roofBack);

  const eaveFascia = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.08, 0.08), woodGateMat);
  eaveFascia.position.set(0, 1.56, 1.12);
  cottage.add(eaveFascia);

  for (let rt = -6; rt <= 6; rt++) {
    const ridgeTile = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.22, 8), cottageRoofMat);
    ridgeTile.rotation.z = Math.PI * 0.5;
    ridgeTile.position.set(rt * 0.20, 2.72, 0);
    cottage.add(ridgeTile);
  }

  // Helper to build a detailed multi-pane cottage window with stone sill, mullions & wooden shutters!
  function buildDetailedWindow(w: number, h: number, addShutters: boolean, addFlowerBox: boolean) {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06), woodGateMat);
    wg.add(frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cottageWindowMat);
    glass.position.z = 0.036;
    wg.add(glass);
    // Crisp white windowpane mullions (crossbars)
    const mV = new THREE.Mesh(new THREE.BoxGeometry(0.024, h, 0.025), mullionMat);
    mV.position.z = 0.04;
    wg.add(mV);
    const mH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.024, 0.025), mullionMat);
    mH.position.z = 0.04;
    wg.add(mH);
    // Stone windowsill & timber lintel
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.06, 0.12), stoneWarmMat);
    sill.position.set(0, -h * 0.5 - 0.05, 0.04);
    wg.add(sill);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.06, 0.09), woodGateMat);
    lintel.position.set(0, h * 0.5 + 0.05, 0.02);
    wg.add(lintel);

    if (addShutters) {
      for (const side of [-1, 1]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, h + 0.04, 0.035), shutterMat);
        sh.position.set(side * (w * 0.76), 0, 0.03);
        sh.rotation.y = -side * 0.18;
        wg.add(sh);
      }
    }
    if (addFlowerBox) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.09, 0.11), woodGateMat);
      box.position.set(0, -h * 0.5 - 0.11, 0.08);
      wg.add(box);
    }
    return wg;
  }

  // Two detailed gabled dormer windows on the front roof!
  for (const dx of [-0.54, 0.54]) {
    const dorm = new THREE.Group();
    dorm.position.set(dx, 1.92, 0.72);
    dorm.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.52), cottageWallMat));
    const dRoofL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.62), cottageRoofMat);
    dRoofL.position.set(-0.14, 0.30, 0.04);
    dRoofL.rotation.z = 0.65;
    dorm.add(dRoofL);
    const dRoofR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.62), cottageRoofMat);
    dRoofR.position.set(0.14, 0.30, 0.04);
    dRoofR.rotation.z = -0.65;
    dorm.add(dRoofR);
    const dWin = buildDetailedWindow(0.24, 0.26, false, false);
    dWin.position.set(0, -0.02, 0.25);
    dorm.add(dWin);
    cottage.add(dorm);
  }

  // Cozy left stone/plaster annex with sloped terracotta roof & shuttered window
  const annex = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.08, 1.32), cottageWallMat);
  annex.position.set(-1.62, 0.54, 0.06);
  cottage.add(annex);
  const annexRoof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.10, 1.56), cottageRoofMat);
  annexRoof.position.set(-1.64, 1.20, 0.06);
  annexRoof.rotation.z = 0.28;
  cottage.add(annexRoof);

  // Detailed Front Door + Tiled Porch Awning + Timber Brackets
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.90, 0.08), woodGateMat);
  doorFrame.position.set(0.05, 0.52, 0.82);
  cottage.add(doorFrame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.82, 0.06), shutterMat);
  door.position.set(0.05, 0.50, 0.845);
  cottage.add(door);
  const doorHandle = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 5), ironMat);
  doorHandle.position.set(0.19, 0.48, 0.89);
  cottage.add(doorHandle);
  const doorAwning = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.07, 0.36), cottageRoofMat);
  doorAwning.position.set(0.05, 1.02, 0.98);
  doorAwning.rotation.x = 0.35;
  cottage.add(doorAwning);
  for (const bx of [-0.26, 0.36]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.05), woodGateMat);
    post.position.set(bx, 0.50, 1.08);
    cottage.add(post);
  }

  // Ground-floor shuttered cottage windows + flowerboxes
  const win1 = buildDetailedWindow(0.34, 0.38, true, true);
  win1.position.set(-0.62, 0.88, 0.835);
  cottage.add(win1);

  const win2 = buildDetailedWindow(0.34, 0.38, true, true);
  win2.position.set(0.72, 0.88, 0.835);
  cottage.add(win2);

  const winAnnex = buildDetailedWindow(0.30, 0.34, true, false);
  winAnnex.position.set(-1.56, 0.60, 0.725);
  cottage.add(winAnnex);

  // Stone Chimney + Twin Terracotta Chimney Pots
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.92, 0.38), stoneWarmMat);
  chimney.position.set(0.38, 2.76, -0.06);
  cottage.add(chimney);
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), stoneWallMat);
  chimneyCap.position.set(0.38, 3.24, -0.06);
  cottage.add(chimneyCap);
  for (const cx of [0.30, 0.46]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 8), cottageRoofMat);
    pot.position.set(cx, 3.34, -0.06);
    cottage.add(pot);
  }

  group.add(cottage);
  cottage.updateMatrixWorld(true);

  // Delicate branching 3D climbing ivy vines + 55+ individual ivy leaf sprigs on cottage facade!
  const cotToWorld = (lx: number, ly: number, lz: number) =>
    new THREE.Vector3(lx, ly, lz).applyMatrix4(cottage.matrixWorld);

  for (let v = 0; v < 3; v++) {
    const ivyPts = [
      new THREE.Vector3(-1.02 + v * 0.09, 0.12, 0.85),
      new THREE.Vector3(-0.98 + v * 0.14, 0.68, 0.86),
      new THREE.Vector3(-0.88 + v * 0.11, 1.24, 0.86),
      new THREE.Vector3(-0.74 + v * 0.18, 1.56, 0.87),
    ];
    const vCurve = new THREE.CatmullRomCurve3(ivyPts);
    const vineMesh = new THREE.Mesh(new THREE.TubeGeometry(vCurve, 10, 0.012, 5, false), trunkMat);
    vineMesh.userData.skipOutline = true;
    cottage.add(vineMesh);
    for (let k = 1; k <= 16; k++) {
      const pt = vCurve.getPointAt(k / 16.5);
      const wp = cotToWorld(pt.x + (rand() - 0.5) * 0.16, pt.y + (rand() - 0.5) * 0.1, pt.z + 0.03);
      ivyCards.push({
        pos: wp,
        rot: new THREE.Euler((rand() - 0.5) * 0.2, 0.24 + (rand() - 0.5) * 0.45, (rand() - 0.5) * 0.6),
        scale: new THREE.Vector3(0.24 + rand() * 0.12, 0.24 + rand() * 0.12, 1),
      });
    }
  }

  // Rising 3D translucent chimney smoke wisps (1 InstancedMesh draw call!)
  const chimneyWorld = cotToWorld(0.38, 3.44, -0.06);
  const smokeMat = new THREE.MeshBasicMaterial({
    color: '#fffaf0',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const smokeCount = 8;
  const smokeInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 8, 6), smokeMat, smokeCount);
  smokeInst.userData.skipOutline = true;
  smokeInst.userData.noMerge = true;
  group.add(smokeInst);
  const smokePhases = Array.from({ length: smokeCount }, (_, i) => i / smokeCount);
  const _instDummy = new THREE.Object3D();

  // =========================================================================
  // 9. FEATHERY TUSCAN CYPRESSES & BRANCHING BLOSSOM/ORCHARD TREES (ZERO BLOBS!)
  // =========================================================================
  function buildFeatheryCypress(x: number, z: number, height: number) {
    const by = meadowY(x, z) - 0.08;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, height * 0.78, 7), trunkMat);
    trunk.position.set(x, by + height * 0.39, z);
    group.add(trunk);

    // 48 layered feathery painted cypress spray cards tapering to a slender Tuscan tip!
    for (let i = 0; i < 48; i++) {
      const t = i / 47;
      const rad = THREE.MathUtils.lerp(0.42, 0.04, Math.pow(t, 1.05)) * (0.75 + rand() * 0.45);
      const ang = i * 2.39996; // Golden angle phyllotaxis!
      const py = by + height * (0.16 + t * 0.84);
      const sc = THREE.MathUtils.lerp(0.72, 0.32, t) * (0.85 + rand() * 0.3);
      cypressCards.push({
        pos: new THREE.Vector3(x + Math.cos(ang) * rad, py, z + Math.sin(ang) * rad),
        rot: new THREE.Euler((rand() - 0.5) * 0.25, ang + Math.PI * 0.5, (rand() - 0.5) * 0.22),
        scale: new THREE.Vector3(sc, sc * 1.25, 1),
      });
    }
  }

  buildFeatheryCypress(-0.08, -13.2, 4.3);
  buildFeatheryCypress(-0.82, -13.9, 3.6);
  buildFeatheryCypress(4.35, -16.8, 3.4);
  buildFeatheryCypress(-2.6, -15.2, 3.8);

  /**
   * Sculpted branching orchard tree: real tapered trunk splitting into 4–5 crooked limbs,
   * crowned by 65–85 airy hand-painted blossom or orchard leaf sprig cards!
   */
  function buildBranchingTree(x: number, z: number, scale: number, isBlossom: boolean) {
    const by = meadowY(x, z) - 0.08;
    const treeGroup = new THREE.Group();
    treeGroup.position.set(x, by, z);

    // Curved tapered main trunk
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3((rand() - 0.5) * 0.08 * scale, 0.65 * scale, (rand() - 0.5) * 0.08 * scale),
      new THREE.Vector3((rand() - 0.5) * 0.12 * scale, 1.32 * scale, (rand() - 0.5) * 0.1 * scale),
    ]);
    treeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 8, 0.095 * scale, 7, false), trunkMat));

    const crownTop = trunkCurve.getPointAt(1);
    const branchTips: THREE.Vector3[] = [];
    const limbCount = 5;
    for (let b = 0; b < limbCount; b++) {
      const a = (b / limbCount) * Math.PI * 2 + rand() * 0.4;
      const reach = (0.58 + rand() * 0.34) * scale;
      const rise = (0.48 + rand() * 0.38) * scale;
      const mid = new THREE.Vector3(
        crownTop.x + Math.cos(a) * reach * 0.55,
        crownTop.y + rise * 0.6,
        crownTop.z + Math.sin(a) * reach * 0.55
      );
      const tip = new THREE.Vector3(
        crownTop.x + Math.cos(a) * reach,
        crownTop.y + rise,
        crownTop.z + Math.sin(a) * reach
      );
      const lCurve = new THREE.CatmullRomCurve3([crownTop.clone(), mid, tip]);
      treeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(lCurve, 6, 0.042 * scale, 5, false), trunkMat));
      branchTips.push(tip.clone().add(new THREE.Vector3(x, by, z)));
      branchTips.push(mid.clone().add(new THREE.Vector3(x, by, z)));
    }
    branchTips.push(new THREE.Vector3(x + crownTop.x, by + crownTop.y + 0.45 * scale, z + crownTop.z));
    group.add(treeGroup);

    // Populate airy hand-painted blossom/foliage sprig cards around every real branch tip!
    const targetList = isBlossom ? blossomCards : foliageCards;
    const perTip = isBlossom ? 8 : 7;
    for (const tip of branchTips) {
      for (let k = 0; k < perTip; k++) {
        const theta = rand() * Math.PI * 2;
        const phi = (rand() - 0.35) * Math.PI * 0.7;
        const r = (0.12 + rand() * 0.44) * scale;
        const pos = new THREE.Vector3(
          tip.x + Math.cos(theta) * Math.cos(phi) * r,
          tip.y + Math.sin(phi) * r * 0.75,
          tip.z + Math.sin(theta) * Math.cos(phi) * r
        );
        const sc = (0.58 + rand() * 0.38) * scale;
        targetList.push({
          pos,
          rot: new THREE.Euler((rand() - 0.5) * 0.6, rand() * Math.PI * 2, (rand() - 0.5) * 0.55),
          scale: new THREE.Vector3(sc, sc, 1),
        });
      }
    }
  }

  // Hero blooming apple/cherry trees + lush green orchard trees matching the painting!
  buildBranchingTree(-0.28, -9.8, 1.05, true);
  buildBranchingTree(3.62, -12.4, 0.96, true);
  buildBranchingTree(5.45, -10.7, 1.02, true);
  buildBranchingTree(2.85, -13.9, 1.22, false);
  buildBranchingTree(-2.9, -12.4, 1.28, false);
  buildBranchingTree(7.2, -14.2, 1.25, false);
  buildBranchingTree(0.95, -16.8, 1.32, false);
  buildBranchingTree(5.6, -17.5, 1.35, false);

  // Wooden Post-and-Rail Pasture Fence winding up the sunny right hillside
  for (let i = 0; i < 6; i++) {
    const x0 = 3.55 + i * 0.72;
    const z0 = -11.6 - i * 0.42;
    const y0 = meadowY(x0, z0);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.64, 0.085), woodGateMat);
    post.position.set(x0, y0 + 0.3, z0);
    group.add(post);
    if (i < 5) {
      const x1 = 3.55 + (i + 1) * 0.72;
      const z1 = -11.6 - (i + 1) * 0.42;
      const y1 = meadowY(x1, z1);
      const len = Math.hypot(x1 - x0, z1 - z0);
      for (const ry of [0.24, 0.46]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.052, 0.042), woodGateMat);
        rail.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + ry, (z0 + z1) * 0.5);
        rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
        group.add(rail);
      }
    }
  }

  // =========================================================================
  // 10. FOREGROUND SWAYING APPLE-BLOSSOM BOUGHS RIGHT OUTSIDE THE WINDOW!
  //     Real forked dark-bark twigs + crisp hand-painted blossom & leaf sprigs!
  // =========================================================================
  const swayBoughs: Array<{ group: THREE.Group; phase: number; amp: number }> = [];

  function buildForegroundBlossomBough(anchorX: number, anchorY: number, anchorZ: number, dirX: number) {
    const bg = new THREE.Group();
    bg.position.set(anchorX, anchorY, anchorZ);

    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(dirX * 0.62, -0.16, -0.10),
      new THREE.Vector3(dirX * 1.24, -0.38, -0.18),
      new THREE.Vector3(dirX * 1.78, -0.32, -0.12),
    ]);
    bg.add(new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 14, 0.026, 6, false), trunkMat));

    const twig1 = new THREE.CatmullRomCurve3([
      mainCurve.getPointAt(0.42),
      mainCurve.getPointAt(0.42).add(new THREE.Vector3(dirX * 0.28, -0.22, 0.06)),
      mainCurve.getPointAt(0.42).add(new THREE.Vector3(dirX * 0.52, -0.36, 0.08)),
    ]);
    bg.add(new THREE.Mesh(new THREE.TubeGeometry(twig1, 8, 0.015, 5, false), trunkMat));

    const twig2 = new THREE.CatmullRomCurve3([
      mainCurve.getPointAt(0.66),
      mainCurve.getPointAt(0.66).add(new THREE.Vector3(dirX * 0.24, 0.16, -0.05)),
      mainCurve.getPointAt(0.66).add(new THREE.Vector3(dirX * 0.48, 0.22, -0.08)),
    ]);
    bg.add(new THREE.Mesh(new THREE.TubeGeometry(twig2, 8, 0.014, 5, false), trunkMat));

    // Attach crisp hand-painted 5-petal blossom & leaf sprig cards directly along the swaying twigs!
    const curves = [mainCurve, twig1, twig2];
    for (const crv of curves) {
      const n = crv === mainCurve ? 11 : 6;
      for (let k = 1; k <= n; k++) {
        const pt = crv.getPointAt(k / (n + 0.5));
        const isBlos = k % 3 !== 0;
        const card = new THREE.Mesh(cardGeo, isBlos ? blossomCardMat : foliageCardMat);
        const sc = isBlos ? 0.36 + rand() * 0.16 : 0.30 + rand() * 0.14;
        card.scale.set(sc, sc, 1);
        card.position.set(pt.x + (rand() - 0.5) * 0.08, pt.y + (rand() - 0.5) * 0.07, pt.z + (rand() - 0.5) * 0.06);
        card.rotation.set((rand() - 0.5) * 0.4, (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.7);
        card.userData.skipOutline = true;
        bg.add(card);
      }
    }

    mergeGroupByMaterial(bg);
    bg.userData.noMerge = true;
    group.add(bg);
    return bg;
  }

  swayBoughs.push({ group: buildForegroundBlossomBough(0.55, 4.42, -4.42, 1), phase: 0.3, amp: 0.028 });
  swayBoughs.push({ group: buildForegroundBlossomBough(4.42, 3.82, -4.72, -1), phase: 2.1, amp: 0.026 });

  // Commit all GPU-instanced painted botanical cards (hundreds of detailed leaves/blossoms in 9 draw calls!)
  buildInstancedCards(blossomCards, cardGeo, blossomCardMat);
  buildInstancedCards(foliageCards, cardGeo, foliageCardMat);
  buildInstancedCards(cypressCards, cardGeo, cypressCardMat);
  buildInstancedCards(ivyCards, cardGeo, ivyCardMat);
  buildInstancedCards(grassCards, rootedCardGeo, grassCardMat);
  buildInstancedCards(wfBuckets.foxglove, rootedCardGeo, wfMats.foxglove);
  buildInstancedCards(wfBuckets.lavender, rootedCardGeo, wfMats.lavender);
  buildInstancedCards(wfBuckets.daisy, rootedCardGeo, wfMats.daisy);
  buildInstancedCards(wfBuckets.buttercup, rootedCardGeo, wfMats.buttercup);

  // =========================================================================
  // 11. TWILIGHT WARM HANGING PAPER LANTERNS OUTSIDE THE EAVE
  // =========================================================================
  const lanternsGroup = new THREE.Group();
  lanternsGroup.userData.noMerge = true;
  lanternsGroup.visible = false;
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffcf76',
    emissive: new THREE.Color('#ff9d38'),
    emissiveIntensity: 1.5,
    roughness: 0.4,
  });
  const lanterns: Array<{ pivot: THREE.Group; phase: number }> = [];
  const lanternPositions: Array<[number, number, number, number]> = [
    [1.68, 3.88, -4.55, 0.20],
    [2.32, 4.02, -4.65, 0.16],
    [3.12, 3.82, -4.58, 0.22],
  ];
  for (let i = 0; i < lanternPositions.length; i++) {
    const [lx, ly, lz, lr] = lanternPositions[i];
    const pivot = new THREE.Group();
    pivot.position.set(lx, ly + 0.5, lz);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), trunkMat);
    cord.position.y = -0.25;
    cord.userData.skipOutline = true;
    pivot.add(cord);
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(lr * 0.48, lr * 0.48, 0.035, 10), trunkMat);
    capT.position.y = -0.52 + lr * 1.15;
    pivot.add(capT);
    const body = new THREE.Mesh(new THREE.SphereGeometry(lr, 12, 10), lanternMat);
    body.scale.set(0.85, 1.18, 0.85);
    body.position.y = -0.52;
    pivot.add(body);
    const capB = capT.clone();
    capB.position.y = -0.52 - lr * 1.15;
    pivot.add(capB);
    mergeGroupByMaterial(pivot);
    lanternsGroup.add(pivot);
    lanterns.push({ pivot, phase: i * 1.9 });
  }
  group.add(lanternsGroup);

  // =========================================================================
  // 12. 3D DRIFTING PETALS / FALLING AUTUMN LEAVES / FALLING 3D RAIN STREAKS
  //     (Single InstancedMesh = 1 draw call instead of 36!)
  // =========================================================================
  const particleCount = 36;
  const leafGeo = new THREE.PlaneGeometry(0.085, 0.065);
  const rainGeo = new THREE.BoxGeometry(0.011, 0.36, 0.011);
  const petalMat = new THREE.MeshBasicMaterial({
    map: petalSoftTex,
    color: '#fce3e8',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rainMat = new THREE.MeshBasicMaterial({ color: '#d8ebf2', transparent: true, opacity: 0.45 });

  const weatherInst = new THREE.InstancedMesh(leafGeo, petalMat, particleCount);
  weatherInst.userData.skipOutline = true;
  weatherInst.userData.noMerge = true;
  group.add(weatherInst);

  const weatherItems: Array<{ x: number; y: number; z: number; sp: number; ph: number }> = [];
  for (let i = 0; i < particleCount; i++) {
    const wx = 0.4 + rand() * 4.4;
    const wy = 1.0 + rand() * 3.8;
    const wz = -4.2 - rand() * 4.8;
    weatherItems.push({ x: wx, y: wy, z: wz, sp: 0.30 + rand() * 0.24, ph: rand() * Math.PI * 2 });
  }

  // Collapse all 250+ static dry-stone wall blocks, flagstones, cottage details, fences & trunks into ~12 merged draw calls!
  skyDome.userData.noMerge = true;
  mergeGroupByMaterial(group);
  // Distant exterior world fades out of ink outlines cleanly anyway — skip entire subtree in Pass 2!
  group.userData.skipOutline = true;

  let currentScene: WindowSceneId = 'garden';

  function applyScene(sceneId: WindowSceneId) {
    currentScene = sceneId;
    moonGroup.visible = sceneId === 'twilight';
    lanternsGroup.visible = sceneId === 'twilight';

    if (sceneId === 'garden') {
      skyUniforms.uTop.value.set('#8ec0db');
      skyUniforms.uMid.value.set('#dbe8dc');
      skyUniforms.uHorizon.value.set('#fff1cc');
      skyUniforms.uSunColor.value.set('#fff5cf');
      skyUniforms.uSunStrength.value = 0.48;
      skyUniforms.uStars.value = 0.0;
      cloudMat.color.set('#fff8ea');
      cloudMat.emissive.set('#f7e8cc');
      meadowMat.color.set('#ffffff');
      hillMidMat.color.set('#88b566');
      hillFarMat.color.set('#9dbda2');
      blossomCardMat.color.set('#ffffff');
      foliageCardMat.color.set('#79ad52');
      cypressCardMat.color.set('#ffffff');
      grassCardMat.color.set('#ffffff');
      cottageWindowMat.emissiveIntensity = 0.22;
      petalMat.color.set('#fce3e8');
      weatherInst.geometry = leafGeo;
      weatherInst.material = petalMat;
      weatherInst.visible = true;
    } else if (sceneId === 'autumn') {
      skyUniforms.uTop.value.set('#b4bdd4');
      skyUniforms.uMid.value.set('#f4cfa6');
      skyUniforms.uHorizon.value.set('#ffcf8a');
      skyUniforms.uSunColor.value.set('#ffba6b');
      skyUniforms.uSunStrength.value = 0.62;
      skyUniforms.uStars.value = 0.0;
      cloudMat.color.set('#ffead2');
      cloudMat.emissive.set('#e8b282');
      meadowMat.color.set('#dec68c');
      hillMidMat.color.set('#bd8250');
      hillFarMat.color.set('#b48d7e');
      blossomCardMat.color.set('#e65b32');
      foliageCardMat.color.set('#df8636');
      cypressCardMat.color.set('#c49862');
      grassCardMat.color.set('#d8be7c');
      cottageWindowMat.emissiveIntensity = 0.55;
      petalMat.color.set('#e45b2a');
      weatherInst.geometry = leafGeo;
      weatherInst.material = petalMat;
      weatherInst.visible = true;
    } else if (sceneId === 'rain') {
      skyUniforms.uTop.value.set('#6f8594');
      skyUniforms.uMid.value.set('#96abb2');
      skyUniforms.uHorizon.value.set('#bdd0cf');
      skyUniforms.uSunStrength.value = 0.08;
      skyUniforms.uStars.value = 0.0;
      cloudMat.color.set('#9aaab2');
      cloudMat.emissive.set('#6e7f88');
      meadowMat.color.set('#89a67c');
      hillMidMat.color.set('#5e7c72');
      hillFarMat.color.set('#7a9498');
      blossomCardMat.color.set('#9ab098');
      foliageCardMat.color.set('#4c764e');
      cypressCardMat.color.set('#7c9884');
      grassCardMat.color.set('#82a27c');
      cottageWindowMat.emissiveIntensity = 1.55;
      weatherInst.geometry = rainGeo;
      weatherInst.material = rainMat;
      weatherInst.visible = true;
    } else {
      // Lantern Twilight
      skyUniforms.uTop.value.set('#222a4e');
      skyUniforms.uMid.value.set('#584468');
      skyUniforms.uHorizon.value.set('#d48668');
      skyUniforms.uSunStrength.value = 0.12;
      skyUniforms.uStars.value = 0.95;
      cloudMat.color.set('#685674');
      cloudMat.emissive.set('#42334e');
      meadowMat.color.set('#5a6d62');
      hillMidMat.color.set('#384458');
      hillFarMat.color.set('#323854');
      blossomCardMat.color.set('#7e6c88');
      foliageCardMat.color.set('#38524a');
      cypressCardMat.color.set('#4e6268');
      grassCardMat.color.set('#586c66');
      cottageWindowMat.emissiveIntensity = 2.0;
      weatherInst.visible = false;
    }
  }

  applyScene('garden');

  return {
    group,
    setScene: applyScene,
    update(time: number, dt: number) {
      const cdt = Math.min(dt, 0.05);
      skyUniforms.uTime.value = time;

      for (const c of clouds) {
        c.group.position.x += c.speed * cdt;
        if (c.group.position.x > 16.5) c.group.position.x = -12.5;
      }

      for (const sb of swayBoughs) {
        sb.group.rotation.z = Math.sin(time * 1.15 + sb.phase) * sb.amp;
        sb.group.rotation.x = Math.cos(time * 0.85 + sb.phase) * (sb.amp * 0.65);
      }

      for (let i = 0; i < smokeCount; i++) {
        const life = (time * 0.22 + smokePhases[i]) % 1.0;
        _instDummy.position.set(
          chimneyWorld.x + life * 0.85 + Math.sin(time * 1.2 + smokePhases[i] * 6) * 0.12,
          chimneyWorld.y + life * 1.9,
          chimneyWorld.z - life * 0.25
        );
        _instDummy.rotation.set(0, 0, 0);
        _instDummy.scale.setScalar(0.45 + life * 1.65);
        _instDummy.updateMatrix();
        smokeInst.setMatrixAt(i, _instDummy.matrix);
      }
      smokeInst.instanceMatrix.needsUpdate = true;

      if (lanternsGroup.visible) {
        for (const l of lanterns) {
          l.pivot.rotation.z = Math.sin(time * 1.25 + l.phase) * 0.08;
        }
      }

      if (weatherInst.visible) {
        const isRain = currentScene === 'rain';
        _instDummy.scale.set(1, 1, 1);
        for (let i = 0; i < weatherItems.length; i++) {
          const w = weatherItems[i];
          if (isRain) {
            w.y -= cdt * 5.8;
            w.x -= cdt * 0.9;
            if (w.y < 0.8) {
              w.y = 4.9;
              w.x = 0.6 + ((w.ph * 1.7) % 4.2);
            }
            _instDummy.position.set(w.x, w.y, w.z);
            _instDummy.rotation.set(0, 0, -0.15);
          } else {
            w.y -= cdt * w.sp;
            w.x += Math.sin(time * 1.4 + w.ph) * cdt * 0.35 + cdt * 0.12;
            if (w.y < 0.9 || w.x > 5.2) {
              w.y = 4.6 + (w.ph % 0.6);
              w.x = 0.4 + ((w.ph * 2.1) % 3.8);
            }
            _instDummy.position.set(w.x, w.y, w.z);
            _instDummy.rotation.set(time * 1.5 + w.ph, time * 1.1, Math.sin(time + w.ph));
          }
          _instDummy.updateMatrix();
          weatherInst.setMatrixAt(i, _instDummy.matrix);
        }
        weatherInst.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
