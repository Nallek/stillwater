import * as THREE from 'three';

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

export function createSandTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(108);

  ctx.fillStyle = '#e7d5b3';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 65; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 28 + rand() * 75;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const warm = rand() > 0.5;
    g.addColorStop(0, warm ? 'rgba(211, 180, 134, 0.22)' : 'rgba(250, 240, 218, 0.24)');
    g.addColorStop(1, 'rgba(231, 213, 179, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const s = 0.8 + rand() * 2.1;
    const tone = rand();
    if (tone < 0.35) ctx.fillStyle = 'rgba(148, 118, 82, 0.32)';
    else if (tone < 0.7) ctx.fillStyle = 'rgba(255, 249, 232, 0.42)';
    else ctx.fillStyle = 'rgba(176, 146, 108, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  return tex;
}

export function createDriftwoodTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(204);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#724d31');
  grad.addColorStop(0.5, '#5d3d26');
  grad.addColorStop(1, '#4b301d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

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
  tex.repeat.set(2, 3);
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

  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(65, 60, 54, 0.22)' : 'rgba(225, 220, 208, 0.22)';
    ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createMossTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(515);

  ctx.fillStyle = '#5c8a3d';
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
