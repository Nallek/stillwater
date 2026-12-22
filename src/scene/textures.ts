import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// A quarter-cut veneer. Warp the fine fibres around two eyes in the grain.
export function createWalnutTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 192);
  const rand = seededRand(302);
  ctx.fillStyle = '#945339';
  ctx.fillRect(0, 0, 1024, 192);
  const grain = (x: number, y: number) => {
    const d = (x - 285) / 115, f = (x - 792) / 90;
    return y + 4 * Math.sin(x * .015 + y * .016) + 8 * Math.sin(x * .006 - y * .008)
      + 33 * Math.exp(-d * d - ((y - 98) ** 2) / 3700)
      - 23 * Math.exp(-f * f - ((y - 42) ** 2) / 1780);
  };
  for (let j = 0; j < 990; j++) {
    const y = rand() * 252 - 30;
    const x0 = rand() * 1230 - 210;
    const start = j < 240 ? 0 : x0, end = j < 240 ? 1025 : x0 + rand() * 280;
    ctx.beginPath();
    ctx.lineWidth = j < 240 ? .4 + rand() ** 5 * 16 : .25 + rand() * .96;
    ctx.strokeStyle = rand() < .35 ? 'rgba(255,188,100,.115)' : 'rgba(44,15,11,.22)';
    for (let x = start; x <= end + 6; x += 6) ctx.lineTo(x, grain(x, y) + rand() * .52);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createWoodTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(42);

  const baseGrad = ctx.createLinearGradient(0, 0, 512, 512);
  baseGrad.addColorStop(0, '#b98350');
  baseGrad.addColorStop(0.5, '#a97242');
  baseGrad.addColorStop(1, '#986336');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 240; i++) {
    const y = rand() * 512;
    const h = 1.5 + rand() * 5;
    const dark = rand() > 0.45;
    ctx.strokeStyle = dark
      ? `rgba(82, 46, 20, ${0.07 + rand() * 0.12})`
      : `rgba(232, 186, 134, ${0.06 + rand() * 0.1})`;
    ctx.lineWidth = h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    const wave = (rand() - 0.5) * 14;
    ctx.bezierCurveTo(170, y + wave, 340, y - wave, 512, y + (rand() - 0.5) * 6);
    ctx.stroke();
  }

  // Fine open pores and chatoyance between the planks.
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rand() < 0.6 ? '#43252429' : '#ffe8b82b';
    ctx.fillRect(rand()*512, rand()*512, 0.8 + rand()*7, 0.5 + rand());
  }
  const seams = [128, 256, 384];
  for (const sy of seams) {
    ctx.strokeStyle = 'rgba(62, 34, 15, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(512, sy);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 202, 150, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, sy + 2.5);
    ctx.lineTo(512, sy + 2.5);
    ctx.stroke();
  }

  for (let k = 0; k < 4; k++) {
    const kx = 60 + rand() * 390;
    const ky = 40 + rand() * 430;
    const kr = 12 + rand() * 16;
    for (let r = kr; r > 2; r -= 3.5) {
      ctx.strokeStyle = 'rgba(74, 41, 18, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(kx, ky, r * 1.9, r * 0.72, 0.08, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  return tex;
}

// Grains are painted with separate light and shadow rims. Wrap stamps
// that straddle a tile boundary so the bed can grow without visible seams.
function mineral(ctx: CanvasRenderingContext2D, w: number, h: number, x: number, y: number,
  rx: number, ry: number, tilt: number, color: string, wrapY: boolean) {
  const paint = (a: number, b: number) => {
    ctx.save();
    ctx.translate(a, b);
    ctx.rotate(tilt);
    ctx.scale(rx, ry);
    ctx.beginPath();
    ctx.ellipse(.09, .22, 1.08, 1.02, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#301c2c63';
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-1, .04);
    ctx.bezierCurveTo(-.99, -.71, -.4, -1.14, .24, -.97);
    ctx.bezierCurveTo(.85, -.91, 1.22, .02, .8, .58);
    ctx.bezierCurveTo(.45, 1.19, -.94, .93, -1, .04);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-.26, -.58, .48, .19, -.38, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c675';
    ctx.fill();
    ctx.restore();
  };
  paint(x, y);
  const span = rx * 1.5;
  const dx = x < span ? w : x > w - span ? -w : 0;
  const dy = !wrapY ? 0 : y < span ? h : y > h - span ? -h : 0;
  if (dx) paint(x + dx, y);
  if (dy) paint(x, y + dy);
  if (dx && dy) paint(x + dx, y + dy);
}

export function createSandTexture(): THREE.CanvasTexture {
  const n = 768;
  const [c, ctx] = makeCanvas(n, n);
  const rand = seededRand(108);
  ctx.fillStyle = '#e5d4b3';
  ctx.fillRect(0, 0, n, n);
  const tau = Math.PI * 2;
  // Discontinuous swashes of fine quartz along the current.
  for (let i = 0; i < 37000; i++) {
    const u = rand(), v = rand();
    const phase = v * 6 + .45 * Math.sin(tau * u) + .13 * Math.sin(tau * (3 * u - v)) + .23 * Math.sin(tau * (2 * v - u));
    const ridge = .5 + .5 * Math.cos(phase * tau);
    const tone = rand() * .62 + .38 * ridge;
    const x = u * n, y = v * n;
    const radius = .38 + rand() ** 3 * 2.4;
    ctx.fillStyle = tone > .63 ? '#fff8dc9c' : tone < .29 ? '#96634c61' : '#bc875733';
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 1.45, radius, .38 * Math.cos(tau * u), 0, tau);
    ctx.fill();
  }
  const palette = ['#86543b', '#ac7150', '#efd4a4', '#7a655e', '#d6a571', '#fff1d0', '#9f8671', '#ebcba6'];
  for (let i = 0; i < 2600; i++) {
    const x = rand() * n, y = rand() * n;
    const r = .48 + rand() ** 5 * 3.75;
    mineral(ctx, n, n, x, y, r, r * (.48 + rand() * .46), rand() * 2 - 1, palette[i % palette.length], true);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// Exposed bed in section. The larger pebbles lie between the pale sand
// cap and a fine, much darker layer of planted aquarium soil.
export function createStrata(): THREE.CanvasTexture {
  const w = 1024, h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const rand = seededRand(781);
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  for (const [y, color] of ['#ebd3a6', '#dab686', '#906349', '#514039', '#3a2d30', '#241d26'].entries())
    gradient.addColorStop(y / 5, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  const seam = (x: number) => {
    const a = x * Math.PI * 2 / w;
    return 91 + 17 * Math.sin(a + .3) + 10 * Math.cos(a * 3) + 6 * Math.sin(a * 7 + .8);
  };
  for (let i = 0; i < 18500; i++) {
    const x = rand() * w, y = rand() * h, f = rand();
    ctx.fillStyle = f < .37 ? '#35212e54' : f < .61 ? '#fde1aa65' : '#a368404a';
    const s = .4 + rand() ** 2 * (y < seam(x) ? 2 : 4.8);
    ctx.fillRect(x, y, s, s * .73);
  }
  const layers = [
    ['#453034', '#513933', '#604036', '#342634', '#6f5544', '#372b2e'],
    ['#866147', '#b0784c', '#523e3d', '#636564', '#bc9767', '#64483d', '#886957', '#b66d43'],
    ['#dab987', '#f1d8a1', '#b4845e', '#927360', '#ce9d70']
  ];
  for (let layer = 0; layer < 3; layer++) {
    const palette = layers[layer];
    for (let i = 0; i < (layer === 1 ? 1250 : 2100); i++) {
      const x = rand() * w, band = seam(x);
      const y = layer === 0 ? band + rand() * 171 : layer === 1 ? band + (rand() - .28) * 72 : band * rand();
      const r = layer === 0 ? 2 + rand() ** 2 * 5.8 : layer === 1 ? 2 + rand() ** 3 * 12 : .6 + rand() ** 4 * 3.8;
      mineral(ctx, w, h, x, y, r, r * (.55 + rand() * .41), rand() - .5, palette[i % palette.length], false);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export function createDriftwoodTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(204);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#bb8150');
  grad.addColorStop(0.5, '#805333');
  grad.addColorStop(1, '#532e20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Split fibers with a narrow sun-bleached lip.
  for (let i = 0; i < 36; i++) {
    const x = rand() * 512;
    const y = rand() * 380;
    for (let j = 0; j < 2; j++) {
      ctx.strokeStyle = j ? '#eeb17894' : '#210f0f99';
      ctx.lineWidth = j ? 2 : 6;
      ctx.beginPath();
      ctx.moveTo(x + j*3, y);
      ctx.bezierCurveTo(x+18, y+48, x-14, y+65, x+4+j*3, y+116);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 320; i++) {
    const x = rand() * 512;
    ctx.strokeStyle =
      rand() > 0.4
        ? `rgba(38, 22, 12, ${0.18 + rand() * 0.22})`
        : `rgba(155, 114, 78, ${0.12 + rand() * 0.16})`;
    ctx.lineWidth = 1 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const sway = (rand() - 0.5) * 26;
    ctx.bezierCurveTo(x + sway, 170, x - sway, 340, x + (rand() - 0.5) * 14, 512);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy=4;
  return tex;
}

export function createStoneTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(309);

  ctx.fillStyle = '#9c9689';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 10 + rand() * 44;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const pick = rand();
    const col =
      pick < 0.35
        ? 'rgba(116, 112, 102, 0.3)'
        : pick < 0.7
          ? 'rgba(184, 178, 165, 0.28)'
          : 'rgba(116, 134, 96, 0.18)';
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(156, 150, 137, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  mineralVeins(ctx, 0.6);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(65, 60, 54, 0.22)' : 'rgba(225, 220, 208, 0.22)';
    ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function mineralVeins(ctx: CanvasRenderingContext2D, opacity: number) {
  ctx.save();
  ctx.globalAlpha = opacity;
  for (const base of [74, 86, 172]) {
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      ctx.lineTo(i*4, base + Math.sin(i*Math.PI/32) * 12 + 1.6*Math.cos(i*4) + 6*Math.cos(i*Math.PI/8));
    }
    ctx.strokeStyle = '#58373391';
    ctx.lineWidth = base === 74 ? 11 : 4;
    ctx.stroke();
    ctx.strokeStyle = '#fff6dfee';
    ctx.lineWidth = base === 74 ? 6 : 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

export function createAnubiasTexture() {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 238, 45, 0);
  grad.addColorStop(0, '#115037');
  grad.addColorStop(0.55, '#439947');
  grad.addColorStop(1, '#8bc54e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const y = 277 - i * 24;
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(128 + side * 75, y-18, 128 + side*127, y-93);
      ctx.strokeStyle = '#0c382b70';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#c3f16d53';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#cff28788';
  ctx.fillRect(126, 0, 4, 256);
  const rng=seededRand(274);
  for(let i=0;i<900;i++){
    ctx.fillStyle=i%3===0?'#b4d67740':'#154c2944';
    ctx.fillRect(rng()*256,rng()*256,.25+rng()*1.8,.5+rng()*1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMossTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(515);

  ctx.fillStyle = '#70a84a';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 2 + rand() * 7;
    const pick = rand();
    if (pick < 0.3) ctx.fillStyle = 'rgba(143, 184, 74, 0.55)';
    else if (pick < 0.65) ctx.fillStyle = 'rgba(72, 116, 46, 0.5)';
    else ctx.fillStyle = 'rgba(48, 84, 34, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 1350; i++) {
    ctx.fillStyle = i % 3 ? '#daf677ad' : '#174525b5';
    ctx.beginPath();
    ctx.ellipse(rand()*256, rand()*256, 1, 2.5 + rand()*3, rand()*2-1, 0, Math.PI*2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createSketchbookPageTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 384);

  ctx.fillStyle = '#f6eedc';
  ctx.fillRect(0, 0, 512, 384);

  const spine = ctx.createLinearGradient(236, 0, 276, 0);
  spine.addColorStop(0, 'rgba(90, 68, 46, 0)');
  spine.addColorStop(0.5, 'rgba(90, 68, 46, 0.28)');
  spine.addColorStop(1, 'rgba(90, 68, 46, 0)');
  ctx.fillStyle = spine;
  ctx.fillRect(236, 0, 40, 384);

  ctx.strokeStyle = 'rgba(54, 42, 31, 0.68)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(118, 320);
  ctx.quadraticCurveTo(106, 210, 128, 92);
  ctx.stroke();

  const drawLeaf = (cx: number, cy: number, ang: number, len: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(124, 166, 98, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.45, -len * 0.32, len, 0);
    ctx.quadraticCurveTo(len * 0.45, len * 0.32, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(114, 260, -0.7, 56);
  drawLeaf(115, 250, -2.4, 52);
  drawLeaf(116, 200, -0.55, 64);
  drawLeaf(115, 190, -2.55, 58);
  drawLeaf(121, 140, -0.45, 52);
  drawLeaf(120, 134, -2.6, 46);

  ctx.fillStyle = 'rgba(232, 160, 74, 0.35)';
  ctx.beginPath();
  ctx.ellipse(368, 152, 42, 18, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(408, 148);
  ctx.lineTo(436, 130);
  ctx.lineTo(432, 166);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(48, 36, 26, 0.8)';
  ctx.beginPath();
  ctx.arc(342, 148, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(72, 56, 42, 0.34)';
  ctx.lineWidth = 1.6;
  for (let row = 0; row < 5; row++) {
    const y = 228 + row * 22;
    ctx.beginPath();
    ctx.moveTo(298, y);
    ctx.lineTo(445 - (row % 2) * 28, y + (row % 3 - 1) * 1.5);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
