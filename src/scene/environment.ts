import * as THREE from 'three';
import { createSketchbookPageTexture, createWoodTexture } from './textures';

export type WindowSceneId = 'garden' | 'autumn' | 'rain' | 'twilight';

export interface EnvironmentRig {
  group: THREE.Group;
  deskCausticUniforms: {
    uTime: { value: number };
    uIntensity: { value: number };
    uColor: { value: THREE.Color };
  };
  lampLight: THREE.PointLight;
  lampBulbMat: THREE.MeshStandardMaterial;
  setWindowScene: (scene: WindowSceneId) => void;
  update: (time: number) => void;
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

function createClothCoverTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(711);

  ctx.fillStyle = '#536550';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven linen warp & weft grain
  for (let i = 0; i < 256; i += 3) {
    ctx.fillStyle = i % 6 === 0 ? 'rgba(255, 248, 232, 0.055)' : 'rgba(28, 38, 26, 0.075)';
    ctx.fillRect(0, i, 256, 1.5);
    ctx.fillRect(i, 0, 1.5, 256);
  }
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(235, 228, 206, 0.06)' : 'rgba(30, 40, 28, 0.07)';
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 4, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createPageEdgeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const rand = seededRand(823);

  ctx.fillStyle = '#efe4cd';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 2; y < 128; y += 4) {
    const shade = 0.14 + rand() * 0.18;
    ctx.fillStyle = `rgba(116, 92, 62, ${shade.toFixed(3)})`;
    ctx.fillRect(0, y, 128, 1.2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCorkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(907);

  ctx.fillStyle = '#c4935f';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 950; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rx = 1.5 + rand() * 5.5;
    const ry = 1.2 + rand() * 4.0;
    const pick = rand();
    if (pick < 0.36) ctx.fillStyle = 'rgba(128, 84, 44, 0.34)';
    else if (pick < 0.72) ctx.fillStyle = 'rgba(224, 184, 134, 0.32)';
    else ctx.fillStyle = 'rgba(94, 58, 28, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createStonewareTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(1031);

  // Soft warm oatmeal glaze transitioning subtly toward toasted clay near the foot
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#f1e7d4');
  grad.addColorStop(0.76, '#ece0ca');
  grad.addColorStop(0.87, '#d9c1a1');
  grad.addColorStop(1.0, '#c69e74');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal wheel-thrown glaze ripples
  for (let i = 0; i < 45; i++) {
    const y = rand() * 512;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 250, 240, 0.08)' : 'rgba(138, 108, 78, 0.06)';
    ctx.fillRect(0, y, 512, 2 + rand() * 5);
  }

  // Authentic toasted iron stoneware speckles
  for (let i = 0; i < 620; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.7 + rand() * 1.8;
    ctx.fillStyle =
      rand() > 0.3
        ? `rgba(92, 64, 42, ${(0.22 + rand() * 0.36).toFixed(3)})`
        : `rgba(146, 108, 72, ${(0.2 + rand() * 0.25).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createTerracottaTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(1217);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#cc7750');
  grad.addColorStop(0.55, '#c26b45');
  grad.addColorStop(1.0, '#ab5b38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Faint potter's striations & warm mineral bloom
  for (let i = 0; i < 60; i++) {
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(244, 212, 186, 0.08)' : 'rgba(105, 48, 28, 0.08)';
    ctx.fillRect(0, y, 256, 1.5 + rand() * 3.5);
  }
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(245, 224, 202, 0.12)' : 'rgba(92, 42, 22, 0.12)';
    ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createHeartLeafTexture(baseHex: string, veinHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(1, '#79a85d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle center midrib & curving peperomia/pothos lateral veins
  ctx.strokeStyle = veinHex;
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(128, 246);
  ctx.lineTo(128, 18);
  ctx.stroke();

  const veinPairs = [
    { y0: 215, y1: 145, spread: 88 },
    { y0: 175, y1: 100, spread: 96 },
    { y0: 132, y1: 64, spread: 78 },
    { y0: 90, y1: 38, spread: 52 },
  ];
  ctx.lineWidth = 2.6;
  for (const vp of veinPairs) {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(128, vp.y0);
      ctx.quadraticCurveTo(128 + dir * vp.spread * 0.55, vp.y0 - 16, 128 + dir * vp.spread, vp.y1);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBeveledPlankGeometry(
  length: number,
  height: number,
  depth: number,
  topBevel: number,
  uvOffsetX: number,
  uvOffsetZ: number
): THREE.BufferGeometry {
  const hd = depth * 0.5;
  const b = Math.min(topBevel, hd * 0.2, height * 0.25);
  const bb = b * 0.7;

  // Profile in (X = z-axis depth, Y = y-axis height), top sits flush at y = 0
  const profile = new THREE.Shape();
  profile.moveTo(-hd + bb, -height);
  profile.lineTo(hd - bb, -height);
  profile.lineTo(hd, -height + bb);
  profile.lineTo(hd, -b);
  profile.lineTo(hd - b, 0);
  profile.lineTo(-hd + b, 0);
  profile.lineTo(-hd, -b);
  profile.lineTo(-hd, -height + bb);
  profile.closePath();

  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
  });
  // Extrude runs along +Z; rotateY(+PI/2) maps +Z -> +X, +X -> -Z
  geo.translate(0, 0, -length * 0.5);
  geo.rotateY(Math.PI * 0.5);
  geo.computeVertexNormals();

  // Remap planar box UVs so wood grain runs strictly along the plank length (X)
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.abs(nrm.getY(i));
    const u = x * 0.22 + uvOffsetX;
    const v = ny > 0.5 ? z * 0.26 + uvOffsetZ : y * 0.5 + uvOffsetZ;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

function createBullnoseTrimGeometry(length: number, depth: number, height: number): THREE.BufferGeometry {
  // Profile in (X = forward protrusion, Y = vertical), top flush at y = 0
  const shape = new THREE.Shape();
  shape.moveTo(0, -height);
  shape.lineTo(depth * 0.68, -height);
  shape.quadraticCurveTo(depth, -height, depth, -height * 0.56);
  shape.lineTo(depth, -height * 0.26);
  shape.quadraticCurveTo(depth, 0, depth * 0.58, 0);
  shape.lineTo(0, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 8,
  });
  geo.translate(0, 0, -length * 0.5);
  // Rotate so +Z (extrusion) -> +X (desk width), and +X (protrusion) -> +Z (desk front)
  geo.rotateY(-Math.PI * 0.5);
  // Flip X symmetry back cleanly? rotateY(-PI/2) maps +Z -> -X and +X -> +Z!
  // Since extrusion is symmetric around 0, +Z -> -X still spans [-length/2, +length/2] along X!
  geo.computeVertexNormals();

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.24, (pos.getY(i) + pos.getZ(i)) * 0.45);
  }
  uv.needsUpdate = true;
  return geo;
}

function pageArchHeight(u: number, v: number): number {
  // u in [0, 1] across left & right spread; center spine gutter at u = 0.5
  const side = Math.abs(u - 0.5) * 2.0; // 0 at spine, 1 at outer fore-edge
  const arch = Math.sin(Math.pow(side, 0.66) * Math.PI) * 0.036 + side * 0.006;
  // Tiny delicate upward paper corner lift on the lower-right page corner
  const cornerCurl =
    u > 0.78 && v < 0.28 ? Math.pow((u - 0.78) / 0.22, 2.0) * Math.pow((0.28 - v) / 0.28, 2.0) * 0.011 : 0;
  return arch + cornerCurl;
}

function createArchedSpreadGeometry(width: number, depth: number, segX = 32, segZ = 14): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const v = iz / segZ; // v=1 -> top edge (-Z), v=0 -> bottom edge (+Z)
    const z = (0.5 - v) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * width;
      const y = pageArchHeight(u, v);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const row = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      // Counter-clockwise upward (+Y) normal winding
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createArchedPageSkirtGeometry(
  width: number,
  depth: number,
  baseYOffset: number,
  segX = 32
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertCursor = 0;

  const addEdgeRibbon = (vEdge: number, zPos: number, flip: boolean) => {
    const start = vertCursor;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * width;
      const topY = pageArchHeight(u, vEdge);
      positions.push(x, topY, zPos);
      uvs.push(u * 2.0, 1.0);
      positions.push(x, baseYOffset, zPos);
      uvs.push(u * 2.0, 0.0);
      vertCursor += 2;
    }
    for (let ix = 0; ix < segX; ix++) {
      const a = start + ix * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (flip) {
        indices.push(a, c, d);
        indices.push(a, d, b);
      } else {
        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }
  };

  // Front/bottom edge (+Z, v = 0) and back/top edge (-Z, v = 1)
  addEdgeRibbon(0, depth * 0.5, false);
  addEdgeRibbon(1, -depth * 0.5, true);

  // Left (-X, u = 0) and right (+X, u = 1) fore-edges
  const addSideRibbon = (uEdge: number, xPos: number, flip: boolean) => {
    const start = vertCursor;
    const segZ = 10;
    for (let iz = 0; iz <= segZ; iz++) {
      const v = iz / segZ;
      const z = (0.5 - v) * depth;
      const topY = pageArchHeight(uEdge, v);
      positions.push(xPos, topY, z);
      uvs.push(v * 2.0, 1.0);
      positions.push(xPos, baseYOffset, z);
      uvs.push(v * 2.0, 0.0);
      vertCursor += 2;
    }
    for (let iz = 0; iz < segZ; iz++) {
      const a = start + iz * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (flip) {
        indices.push(a, c, d);
        indices.push(a, d, b);
      } else {
        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }
  };

  addSideRibbon(0, -width * 0.5, false);
  addSideRibbon(1, width * 0.5, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createRibbonBookmarkGeometry(curve: THREE.CatmullRomCurve3, width: number, segments = 32): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    side.crossVectors(up, tangent);
    if (side.lengthSq() < 0.0001) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    const hw = width * 0.5;
    positions.push(p.x - side.x * hw, p.y - side.y * hw, p.z - side.z * hw);
    uvs.push(0, t);
    positions.push(p.x, p.y, p.z);
    uvs.push(0.5, t);
    positions.push(p.x + side.x * hw, p.y + side.y * hw, p.z + side.z * hw);
    uvs.push(1, t);
  }

  // Swallowtail notch at the very tip
  const tipStart = segments * 3;
  const endP = curve.getPoint(1);
  const endTan = curve.getTangent(1).normalize();
  const notch = 0.022;
  positions[tipStart * 3 + 3] = endP.x - endTan.x * notch;
  positions[tipStart * 3 + 4] = endP.y - endTan.y * notch;
  positions[tipStart * 3 + 5] = endP.z - endTan.z * notch;

  for (let i = 0; i < segments; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    indices.push(r0, r0 + 1, r1 + 1);
    indices.push(r0, r1 + 1, r1);
    indices.push(r0 + 1, r0 + 2, r1 + 2);
    indices.push(r0 + 1, r1 + 2, r1 + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createHeartLeafGeometry(length = 0.25, maxHalfWidth = 0.115): THREE.BufferGeometry {
  const segS = 10; // across width (-1..1)
  const segT = 12; // along length (0..1)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let it = 0; it <= segT; it++) {
    const t = it / segT;
    // Full heart silhouette: swells rapidly near base into twin rounded lobes, tapers smoothly to a drip-tip
    const profile =
      t < 0.001
        ? 0.02
        : Math.sin(Math.pow(t, 0.5) * Math.PI) * (0.72 + 0.34 * Math.pow(1 - t, 0.7));
    const halfW = maxHalfWidth * profile;

    for (let is = 0; is <= segS; is++) {
      const s = (is / segS) * 2 - 1; // -1..1
      const absS = Math.abs(s);

      const x = s * halfW;
      // Heart basal cleft: pulls lateral base lobes gently backward behind the petiole attachment
      const lobeBack = Math.sin(absS * Math.PI * 0.85) * Math.pow(1 - t, 2.35) * length * 0.26;
      const z = t * length - lobeBack;

      // Natural botanical 3D cupping: gentle midrib V-trough + graceful longitudinal arch
      const cup = absS * absS * 0.024 * Math.sin(t * Math.PI);
      const arch = Math.sin(t * Math.PI) * 0.028 - t * t * 0.032;
      const y = cup + arch;

      positions.push(x, y, z);
      uvs.push(s * 0.5 + 0.5, t);
    }
  }

  const row = segS + 1;
  for (let it = 0; it < segT; it++) {
    for (let is = 0; is < segS; is++) {
      const a = it * row + is;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createEnvironment(): EnvironmentRig {
  const group = new THREE.Group();
  const woodTex = createWoodTexture();

  // =========================================================================
  // 1. BEVELED OAK PLANKS DESK + BULLNOSE FRONT TRIM + APRON & CORNER LEGS
  // =========================================================================
  const deskGroup = new THREE.Group();
  const deskCenterX = -0.35;
  const deskCenterZ = -0.2;
  const deskWidth = 10.5;
  const deskDepth = 6.2;
  const plankCount = 5;
  const plankGap = 0.012;
  const plankDepth = (deskDepth - plankGap * (plankCount - 1)) / plankCount;
  const plankTints = ['#ffffff', '#f5e7d5', '#eddac4', '#f4e3cf', '#ead6bf'];

  for (let i = 0; i < plankCount; i++) {
    const plankMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: plankTints[i],
      roughness: 0.68 + (i % 2) * 0.04,
      metalness: 0.02,
    });
    const plankGeo = createBeveledPlankGeometry(
      deskWidth - 0.04,
      0.32,
      plankDepth,
      0.018,
      i * 0.37,
      i * 0.29
    );
    const plank = new THREE.Mesh(plankGeo, plankMat);
    const zPos = deskCenterZ - deskDepth * 0.5 + plankDepth * 0.5 + i * (plankDepth + plankGap);
    plank.position.set(deskCenterX, 0.0, zPos);
    plank.receiveShadow = true;
    plank.castShadow = true;
    deskGroup.add(plank);
  }

  // Dark recessed shadow sub-slab beneath plank seams
  const seamSubMat = new THREE.MeshStandardMaterial({ color: '#3b2412', roughness: 0.95 });
  const seamSub = new THREE.Mesh(new THREE.BoxGeometry(deskWidth - 0.14, 0.26, deskDepth - 0.14), seamSubMat);
  seamSub.position.set(deskCenterX, -0.175, deskCenterZ);
  deskGroup.add(seamSub);

  // Warm chamfered bullnose front trim & subtle end-grain side moldings
  const trimMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#ebd4b7',
    roughness: 0.62,
    metalness: 0.03,
  });
  const frontBullnose = new THREE.Mesh(createBullnoseTrimGeometry(deskWidth + 0.08, 0.075, 0.335), trimMat);
  frontBullnose.position.set(deskCenterX, 0.0, deskCenterZ + deskDepth * 0.5 - 0.008);
  frontBullnose.receiveShadow = true;
  frontBullnose.castShadow = true;
  deskGroup.add(frontBullnose);

  const sideTrimGeo = new THREE.BoxGeometry(0.055, 0.32, deskDepth + 0.06);
  const leftTrim = new THREE.Mesh(sideTrimGeo, trimMat);
  leftTrim.position.set(deskCenterX - deskWidth * 0.5, -0.16, deskCenterZ + 0.015);
  leftTrim.receiveShadow = true;
  deskGroup.add(leftTrim);

  const rightTrim = leftTrim.clone();
  rightTrim.position.x = deskCenterX + deskWidth * 0.5;
  deskGroup.add(rightTrim);

  // Sculpted wooden apron molding, drawer hints & corner legs underneath
  const underMat = new THREE.MeshStandardMaterial({
    color: '#6e492b',
    roughness: 0.84,
  });
  const underTrimMat = new THREE.MeshStandardMaterial({
    color: '#825735',
    roughness: 0.78,
  });

  const apron = new THREE.Mesh(new THREE.BoxGeometry(9.45, 0.58, 5.25), underMat);
  apron.position.set(deskCenterX, -0.61, deskCenterZ);
  deskGroup.add(apron);

  const apronTopMolding = new THREE.Mesh(new THREE.BoxGeometry(9.68, 0.08, 5.48), underTrimMat);
  apronTopMolding.position.set(deskCenterX, -0.355, deskCenterZ);
  deskGroup.add(apronTopMolding);

  const apronBottomBead = new THREE.Mesh(new THREE.BoxGeometry(9.58, 0.065, 5.38), underTrimMat);
  apronBottomBead.position.set(deskCenterX, -0.88, deskCenterZ);
  deskGroup.add(apronBottomBead);

  // Subtle recessed front drawer panels & brass pulls
  const drawerPullMat = new THREE.MeshStandardMaterial({
    color: '#b9904e',
    roughness: 0.35,
    metalness: 0.65,
  });
  for (const dx of [-2.25, 2.25]) {
    const drawerFace = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.36, 0.045), underTrimMat);
    drawerFace.position.set(deskCenterX + dx, -0.61, deskCenterZ + 2.635);
    deskGroup.add(drawerFace);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), drawerPullMat);
    knob.scale.set(1.15, 1.0, 0.75);
    knob.position.set(deskCenterX + dx, -0.61, deskCenterZ + 2.68);
    deskGroup.add(knob);
  }

  // Four tapered square oak legs with subtle top collars
  const legGeo = new THREE.CylinderGeometry(0.17, 0.11, 3.6, 4);
  legGeo.rotateY(Math.PI * 0.25);
  const legCollarGeo = new THREE.BoxGeometry(0.28, 0.075, 0.28);
  const legOffsets: Array<[number, number]> = [
    [-4.45, -2.35],
    [4.45, -2.35],
    [-4.45, 2.35],
    [4.45, 2.35],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, underMat);
    leg.position.set(deskCenterX + lx, -2.1, deskCenterZ + lz);
    deskGroup.add(leg);

    const collar = new THREE.Mesh(legCollarGeo, underTrimMat);
    collar.position.set(deskCenterX + lx, -0.92, deskCenterZ + lz);
    deskGroup.add(collar);
  }

  group.add(deskGroup);

  // =========================================================================
  // 2. COZY PLASTER WALLS & DETAILED SUNLIT WINDOW
  // =========================================================================
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#efe3cf',
    roughness: 0.94,
    metalness: 0.0,
  });

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), wallMat);
  backWall.position.set(0, 4.6, -3.55);
  backWall.receiveShadow = true;
  group.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), wallMat);
  leftWall.rotation.y = Math.PI * 0.5;
  leftWall.position.set(-5.6, 4.6, 1.5);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const frameMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#c79668',
    roughness: 0.74,
  });
  const sashMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#d4a678',
    roughness: 0.72,
  });
  const jambMat = new THREE.MeshStandardMaterial({
    color: '#b4845a',
    roughness: 0.82,
  });

  const windowGroup = new THREE.Group();
  windowGroup.position.set(2.45, 2.75, -3.48);

  // Animated Painterly Storybook Outdoor Window Diorama (4 Switchable Cozy Views!)
  // 0 = Sunlit Garden, 1 = Autumn Maple, 2 = Rainy Afternoon, 3 = Lantern Twilight
  const windowUniforms = {
    uTime: { value: 0 },
    uScene: { value: 0 },
  };
  const windowGlassMat = new THREE.ShaderMaterial({
    uniforms: windowUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uScene;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float softDisc(vec2 p, vec2 c, vec2 r) {
        vec2 d = (p - c) / max(r, vec2(0.001));
        return smoothstep(1.0, 0.15, length(d));
      }

      float cloud(vec2 uv, vec2 c, float s) {
        float a = softDisc(uv, c, vec2(0.16, 0.06) * s);
        float b = softDisc(uv, c + vec2(0.08, 0.025) * s, vec2(0.11, 0.055) * s);
        float d = softDisc(uv, c - vec2(0.09, 0.015) * s, vec2(0.10, 0.045) * s);
        return clamp(a + b * 0.8 + d * 0.75, 0.0, 1.0);
      }

      vec3 renderGarden(vec2 uv, float t) {
        vec3 sky = mix(vec3(1.0, 0.94, 0.80), vec3(0.75, 0.89, 0.96), smoothstep(0.08, 0.96, uv.y));
        // Warm morning sun glow
        float sun = smoothstep(0.42, 0.0, length(uv - vec2(0.28, 0.80)));
        sky += vec3(0.16, 0.13, 0.05) * sun;

        // Drifting watercolor clouds
        float c1 = cloud(uv, vec2(fract(0.22 + t * 0.007), 0.78), 1.05);
        float c2 = cloud(uv, vec2(fract(0.74 + t * 0.005), 0.68), 0.85);
        sky = mix(sky, vec3(1.0, 0.99, 0.95), clamp(c1 + c2, 0.0, 1.0) * 0.75);

        // Distant rolling pastel meadow hills
        float hFar = 0.34 + 0.07 * sin(uv.x * 4.2 + 0.6) + 0.03 * cos(uv.x * 9.0);
        vec3 col = mix(sky, vec3(0.68, 0.80, 0.66), smoothstep(hFar + 0.012, hFar - 0.008, uv.y));

        float hMid = 0.25 + 0.055 * sin(uv.x * 5.8 - 1.1) + 0.02 * sin(uv.x * 13.0);
        col = mix(col, vec3(0.50, 0.68, 0.45), smoothstep(hMid + 0.01, hMid - 0.008, uv.y));

        // Cozy terracotta cottage nestled on the sunny ridge
        float wallMask = step(0.56, uv.x) * step(uv.x, 0.72) * step(0.21, uv.y) * step(uv.y, 0.32);
        col = mix(col, vec3(0.95, 0.89, 0.78), wallMask);
        float roofY = 0.32 + (0.075 - abs(uv.x - 0.64) * 0.82);
        float roofMask = step(0.54, uv.x) * step(uv.x, 0.74) * step(0.315, uv.y) * step(uv.y, roofY);
        col = mix(col, vec3(0.76, 0.39, 0.27), roofMask);
        float winMask = step(0.61, uv.x) * step(uv.x, 0.67) * step(0.245, uv.y) * step(uv.y, 0.29);
        col = mix(col, vec3(0.98, 0.84, 0.52), winMask);

        // Foreground swaying sunlit garden foliage boughs
        float sway = sin(t * 0.9 + uv.y * 4.0) * 0.012;
        float leavesL = softDisc(uv + vec2(sway, 0.0), vec2(0.08, 0.16), vec2(0.24, 0.22))
                      + softDisc(uv + vec2(sway, 0.0), vec2(0.18, 0.06), vec2(0.22, 0.16));
        float leavesTop = softDisc(uv - vec2(sway, 0.0), vec2(0.92, 0.86), vec2(0.24, 0.20))
                        + softDisc(uv - vec2(sway, 0.0), vec2(0.76, 0.95), vec2(0.20, 0.14));
        float dapple = 0.84 + 0.16 * sin(uv.x * 26.0 + uv.y * 19.0);
        col = mix(col, vec3(0.36, 0.56, 0.34), clamp(leavesL * dapple, 0.0, 1.0) * 0.78);
        col = mix(col, vec3(0.46, 0.68, 0.38), clamp(leavesTop * dapple, 0.0, 1.0) * 0.65);

        // Tiny drifting blossoms / sunlit pollen motes
        float speck = smoothstep(0.012, 0.002, length(uv - vec2(fract(0.3 + t * 0.025), 0.45 + sin(t * 1.2) * 0.08)));
        col += vec3(1.0, 0.96, 0.78) * speck * 0.7;
        return col;
      }

      vec3 renderAutumn(vec2 uv, float t) {
        vec3 sky = mix(vec3(0.99, 0.82, 0.62), vec3(0.78, 0.82, 0.88), smoothstep(0.08, 0.95, uv.y));
        float sun = smoothstep(0.48, 0.0, length(uv - vec2(0.68, 0.52)));
        sky += vec3(0.20, 0.11, 0.03) * sun;

        float c1 = cloud(uv, vec2(fract(0.35 + t * 0.006), 0.76), 1.0);
        sky = mix(sky, vec3(1.0, 0.92, 0.82), c1 * 0.55);

        // Warm ochre & russet terraced hills
        float hFar = 0.33 + 0.06 * sin(uv.x * 3.8 + 1.2);
        vec3 col = mix(sky, vec3(0.74, 0.58, 0.48), smoothstep(hFar + 0.012, hFar - 0.008, uv.y));
        float hMid = 0.22 + 0.05 * cos(uv.x * 5.2 - 0.5);
        col = mix(col, vec3(0.62, 0.37, 0.25), smoothstep(hMid + 0.01, hMid - 0.008, uv.y));

        // Swaying crimson & amber Japanese maple boughs framing the window
        float sway = sin(t * 1.05 + uv.x * 5.0) * 0.015;
        float maple1 = softDisc(uv + vec2(sway, 0.0), vec2(0.14, 0.82), vec2(0.28, 0.24))
                     + softDisc(uv + vec2(sway, 0.0), vec2(0.34, 0.92), vec2(0.22, 0.16));
        float maple2 = softDisc(uv - vec2(sway, 0.0), vec2(0.88, 0.72), vec2(0.25, 0.24))
                     + softDisc(uv - vec2(sway, 0.0), vec2(0.82, 0.18), vec2(0.26, 0.20));
        float tex = 0.8 + 0.2 * sin(uv.x * 32.0 - uv.y * 24.0);
        col = mix(col, vec3(0.78, 0.27, 0.18), clamp(maple1 * tex, 0.0, 1.0) * 0.84);
        col = mix(col, vec3(0.88, 0.50, 0.19), clamp(maple2 * tex, 0.0, 1.0) * 0.78);

        // Gently falling golden & crimson autumn leaves
        for (int i = 0; i < 6; i++) {
          float fi = float(i);
          float lx = fract(fi * 0.19 + 0.1 + sin(t * 0.8 + fi * 2.1) * 0.06 + t * 0.012);
          float ly = fract(1.0 - (t * (0.045 + fi * 0.006) + fi * 0.23));
          float leaf = smoothstep(0.022, 0.006, length((uv - vec2(lx, ly)) * vec2(1.0, 1.5)));
          vec3 lCol = mod(fi, 2.0) < 0.5 ? vec3(0.86, 0.26, 0.16) : vec3(0.95, 0.66, 0.22);
          col = mix(col, lCol, leaf * 0.9);
        }
        return col;
      }

      vec3 renderRain(vec2 uv, float t) {
        vec3 sky = mix(vec3(0.72, 0.80, 0.82), vec3(0.50, 0.62, 0.69), smoothstep(0.05, 0.95, uv.y));
        // Layered misty pine ridges
        float m1 = 0.44 + 0.08 * sin(uv.x * 4.5 + 0.4) + 0.025 * sin(uv.x * 24.0);
        vec3 col = mix(sky, vec3(0.46, 0.58, 0.60), smoothstep(m1 + 0.018, m1 - 0.01, uv.y));
        float m2 = 0.29 + 0.06 * cos(uv.x * 5.2 - 1.3) + 0.02 * sin(uv.x * 32.0);
        col = mix(col, vec3(0.32, 0.45, 0.46), smoothstep(m2 + 0.014, m2 - 0.008, uv.y));

        // Cozy warm distant cabin window glowing through the mist
        float glow = smoothstep(0.12, 0.0, length(uv - vec2(0.32, 0.22)));
        col += vec3(0.42, 0.28, 0.10) * glow;
        float wDot = step(0.30, uv.x) * step(uv.x, 0.34) * step(0.205, uv.y) * step(uv.y, 0.245);
        col = mix(col, vec3(1.0, 0.86, 0.54), wDot);

        // Soft diagonal falling rain streaks
        vec2 rUv = vec2(uv.x * 28.0 + uv.y * 5.0, uv.y * 9.0 + t * 5.2);
        vec2 cell = floor(rUv);
        vec2 f = fract(rUv);
        float rnd = hash21(cell);
        float streak = smoothstep(0.11, 0.0, abs(f.x - rnd)) * smoothstep(0.0, 0.3, f.y) * smoothstep(1.0, 0.4, f.y);
        col += vec3(0.84, 0.92, 0.96) * streak * 0.26;

        // Soft slow raindrops gliding down the glass pane
        vec2 dUv = vec2(uv.x * 11.0, uv.y * 7.0 + t * 0.28);
        vec2 dCell = floor(dUv);
        vec2 df = fract(dUv) - vec2(hash21(dCell) * 0.6 + 0.2, 0.5);
        float drop = smoothstep(0.14, 0.04, length(df * vec2(1.3, 0.85)));
        col += vec3(0.18, 0.22, 0.24) * drop * step(0.42, hash21(dCell + 7.3));
        return col;
      }

      vec3 renderTwilight(vec2 uv, float t) {
        vec3 sky = mix(vec3(0.58, 0.36, 0.44), vec3(0.14, 0.18, 0.34), smoothstep(0.06, 0.92, uv.y));
        // Warm sunset horizon blush
        sky += vec3(0.26, 0.14, 0.06) * smoothstep(0.38, 0.0, uv.y);

        // Glowing crescent moon
        float moonOuter = smoothstep(0.075, 0.064, length(uv - vec2(0.76, 0.78)));
        float moonCut = smoothstep(0.068, 0.056, length(uv - vec2(0.795, 0.805)));
        float crescent = clamp(moonOuter - moonCut, 0.0, 1.0);
        float moonHalo = smoothstep(0.28, 0.0, length(uv - vec2(0.76, 0.78))) * 0.24;
        sky += vec3(1.0, 0.94, 0.75) * (crescent * 0.95 + moonHalo);

        // Twinkling tiny stars
        vec2 sUv = uv * vec2(18.0, 22.0);
        vec2 sc = floor(sUv);
        vec2 sf = fract(sUv) - 0.5;
        float sr = hash21(sc);
        float twinkle = 0.55 + 0.45 * sin(t * 2.4 + sr * 25.0);
        float star = step(0.90, sr) * step(0.45, uv.y) * smoothstep(0.14, 0.02, length(sf)) * twinkle;
        sky += vec3(1.0, 0.96, 0.84) * star;

        // Cozy hillside roofs silhouette
        float hill = 0.28 + 0.05 * sin(uv.x * 4.5 + 0.8);
        vec3 col = mix(sky, vec3(0.14, 0.14, 0.24), smoothstep(hill + 0.01, hill - 0.008, uv.y));

        // Warm lit cottage windows + swaying golden paper lanterns
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          vec2 wp = vec2(0.18 + fi * 0.21, 0.15 + mod(fi, 2.0) * 0.06);
          float wGlow = smoothstep(0.11, 0.0, length(uv - wp));
          col += vec3(0.46, 0.28, 0.08) * wGlow;
          float pane = smoothstep(0.026, 0.016, max(abs(uv.x - wp.x), abs(uv.y - wp.y)));
          col = mix(col, vec3(1.0, 0.85, 0.48), pane);
        }

        // Gentle warm paper lantern swaying near upper-left eaves
        vec2 lanPos = vec2(0.24 + sin(t * 1.1) * 0.015, 0.72);
        float lanGlow = smoothstep(0.18, 0.0, length(uv - lanPos));
        float lanBody = smoothstep(0.042, 0.028, length((uv - lanPos) * vec2(1.25, 0.9)));
        col += vec3(0.55, 0.28, 0.08) * lanGlow * 0.65;
        col = mix(col, vec3(1.0, 0.78, 0.40), lanBody);
        return col;
      }

      void main() {
        vec3 col;
        if (uScene < 0.5) {
          col = renderGarden(vUv, uTime);
        } else if (uScene < 1.5) {
          col = renderAutumn(vUv, uTime);
        } else if (uScene < 2.5) {
          col = renderRain(vUv, uTime);
        } else {
          col = renderTwilight(vUv, uTime);
        }

        // Subtle glass pane reflection sheen
        float sheen = smoothstep(0.06, 0.0, abs((vUv.x * 0.75 + vUv.y * 0.55) - 0.86)) * 0.07;
        col += vec3(1.0, 0.99, 0.95) * sheen;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.1), windowGlassMat);
  pane.position.z = -0.025;
  pane.userData.skipOutline = true;
  windowGroup.add(pane);

  // Recessed interior jamb reveal box (adds architectural depth around the glass)
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 3.16, 0.18), jambMat);
  jambL.position.set(-1.26, 0, 0.04);
  windowGroup.add(jambL);

  const jambR = jambL.clone();
  jambR.position.x = 1.26;
  windowGroup.add(jambR);

  const jambT = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.09, 0.18), jambMat);
  jambT.position.set(0, 1.54, 0.04);
  windowGroup.add(jambT);

  // Outer recessed window casing with layered inner trim molding & crown header
  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.26, 0.15), frameMat);
  frameLeft.position.set(-1.38, 0.01, 0.085);
  frameLeft.castShadow = true;
  frameLeft.receiveShadow = true;
  windowGroup.add(frameLeft);

  const frameRight = frameLeft.clone();
  frameRight.position.x = 1.38;
  windowGroup.add(frameRight);

  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.18, 0.15), frameMat);
  frameTop.position.set(0, 1.62, 0.085);
  frameTop.castShadow = true;
  windowGroup.add(frameTop);

  // Crown header lintel cap
  const lintelCap = new THREE.Mesh(new THREE.BoxGeometry(3.14, 0.09, 0.24), frameMat);
  lintelCap.position.set(0, 1.74, 0.115);
  lintelCap.castShadow = true;
  windowGroup.add(lintelCap);

  // Subtle stepped inner casing lip
  const casingBeadL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 3.14, 0.06), sashMat);
  casingBeadL.position.set(-1.29, 0.0, 0.155);
  windowGroup.add(casingBeadL);
  const casingBeadR = casingBeadL.clone();
  casingBeadR.position.x = 1.29;
  windowGroup.add(casingBeadR);
  const casingBeadT = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.055, 0.06), sashMat);
  casingBeadT.position.set(0, 1.54, 0.155);
  windowGroup.add(casingBeadT);

  // Interior windowsill lip with subtle rounded bullnose front edge + under-sill apron
  const sillShape = new THREE.Shape();
  sillShape.moveTo(0, -0.13);
  sillShape.lineTo(0.32, -0.13);
  sillShape.quadraticCurveTo(0.4, -0.13, 0.4, -0.065);
  sillShape.quadraticCurveTo(0.4, 0, 0.32, 0);
  sillShape.lineTo(0, 0);
  sillShape.closePath();

  const sillGeo = new THREE.ExtrudeGeometry(sillShape, {
    depth: 3.14,
    bevelEnabled: false,
    curveSegments: 8,
  });
  sillGeo.translate(0, 0, -3.14 * 0.5);
  sillGeo.rotateY(-Math.PI * 0.5);
  sillGeo.computeVertexNormals();

  const sill = new THREE.Mesh(sillGeo, frameMat);
  sill.position.set(0, -1.52, -0.02);
  sill.castShadow = true;
  sill.receiveShadow = true;
  windowGroup.add(sill);

  const sillApron = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.13, 0.12), jambMat);
  sillApron.position.set(0, -1.71, 0.07);
  sillApron.castShadow = true;
  windowGroup.add(sillApron);

  // Inner wooden sash frame + meeting rail + slender muntins + tiny brass sash latch
  const innerSashTop = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.075, 0.07), sashMat);
  innerSashTop.position.set(0, 1.46, 0.025);
  windowGroup.add(innerSashTop);

  const innerSashBot = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.08, 0.085), sashMat);
  innerSashBot.position.set(0, -1.48, 0.04);
  windowGroup.add(innerSashBot);

  const innerSashL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.98, 0.075), sashMat);
  innerSashL.position.set(-1.19, 0, 0.03);
  windowGroup.add(innerSashL);

  const innerSashR = innerSashL.clone();
  innerSashR.position.x = 1.19;
  windowGroup.add(innerSashR);

  // Central horizontal meeting rail & slender muntins
  const meetingRail = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.1, 0.105), sashMat);
  meetingRail.position.set(0, 0.16, 0.05);
  meetingRail.castShadow = true;
  windowGroup.add(meetingRail);

  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.94, 0.065), sashMat);
  mullionV.position.set(0, 0, 0.03);
  windowGroup.add(mullionV);

  const upperMuntinH = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.052, 0.06), sashMat);
  upperMuntinH.position.set(0, 0.84, 0.03);
  windowGroup.add(upperMuntinH);

  const lowerMuntinH = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.052, 0.06), sashMat);
  lowerMuntinH.position.set(0, -0.66, 0.03);
  windowGroup.add(lowerMuntinH);

  const sashLatch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.045), drawerPullMat);
  sashLatch.position.set(0, 0.18, 0.115);
  windowGroup.add(sashLatch);

  group.add(windowGroup);

  // =========================================================================
  // 3. SUNLIT DESK CAUSTIC PATCH (SINGULARITY-FREE, SKIP OUTLINE)
  // =========================================================================
  const deskCausticUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.78 },
    uColor: { value: new THREE.Color('#fff1c7') },
  };

  const deskCausticMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: deskCausticUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;

      float causticPattern(vec2 p, float t) {
        vec2 uv = p + vec2(2.3, 4.1);
        float v1 = sin(uv.x * 2.5 + t * 0.85 + cos(uv.y * 2.2 - t * 0.65));
        float v2 = sin(uv.y * 2.8 - t * 0.75 + cos(uv.x * 2.4 + t * 0.55));
        float r1 = 1.0 - abs(v1);
        float r2 = 1.0 - abs(v2);
        return pow(clamp(r1 * r2, 0.0, 1.0), 2.2);
      }

      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float radial = smoothstep(1.0, 0.25, length(centered));
        float caust = causticPattern(vUv * 4.5, uTime);
        float alpha = radial * (0.08 + caust * 0.65) * uIntensity * 0.55;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const deskCausticMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.85), deskCausticMat);
  deskCausticMesh.rotation.x = -Math.PI * 0.5;
  deskCausticMesh.rotation.z = -0.22;
  deskCausticMesh.position.set(-1.95, 0.004, 1.15);
  deskCausticMesh.userData.skipOutline = true;
  group.add(deskCausticMesh);

  // =========================================================================
  // 4. OPEN NATURALIST'S SKETCHBOOK (ARCHED PAGES + RIBBON) & CEDAR PENCIL
  // =========================================================================
  const bookGroup = new THREE.Group();
  bookGroup.position.set(-2.35, 0.0, 0.72);
  bookGroup.rotation.y = 0.36;

  const coverMat = new THREE.MeshStandardMaterial({
    map: createClothCoverTexture(),
    roughness: 0.88,
    metalness: 0.0,
  });

  // Left & right cloth hardcover boards
  const boardGeo = new THREE.BoxGeometry(0.585, 0.022, 0.87);
  const leftBoard = new THREE.Mesh(boardGeo, coverMat);
  leftBoard.position.set(-0.305, 0.011, 0);
  leftBoard.castShadow = true;
  leftBoard.receiveShadow = true;
  bookGroup.add(leftBoard);

  const rightBoard = new THREE.Mesh(boardGeo, coverMat);
  rightBoard.position.set(0.305, 0.011, 0);
  rightBoard.castShadow = true;
  rightBoard.receiveShadow = true;
  bookGroup.add(rightBoard);

  // Protruding rounded cloth spine joining the boards + tiny woven head/tail bands
  const spineGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.88, 12);
  spineGeo.rotateX(Math.PI * 0.5);
  const spineMesh = new THREE.Mesh(spineGeo, coverMat);
  spineMesh.scale.set(1.15, 0.52, 1.0);
  spineMesh.position.set(0, 0.013, 0);
  spineMesh.castShadow = true;
  bookGroup.add(spineMesh);

  const headbandMat = new THREE.MeshStandardMaterial({ color: '#c45a47', roughness: 0.85 });
  for (const sz of [-0.41, 0.41]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 10), headbandMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.set(0, 0.024, sz);
    bookGroup.add(band);
  }

  // Stacked page-edge thickness skirts matching the exact arched top page profile
  const pageEdgeMat = new THREE.MeshStandardMaterial({
    map: createPageEdgeTexture(),
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const spreadBaseY = 0.044;
  const pageSkirt = new THREE.Mesh(createArchedPageSkirtGeometry(1.12, 0.8, -0.022, 32), pageEdgeMat);
  pageSkirt.position.y = spreadBaseY;
  pageSkirt.castShadow = true;
  pageSkirt.receiveShadow = true;
  bookGroup.add(pageSkirt);

  // Gently arched left & right open pages with botanical illustration texture
  const pageTex = createSketchbookPageTexture();
  const pageMat = new THREE.MeshStandardMaterial({
    map: pageTex,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const archedPages = new THREE.Mesh(createArchedSpreadGeometry(1.12, 0.8, 32, 14), pageMat);
  archedPages.position.y = spreadBaseY;
  archedPages.castShadow = true;
  archedPages.receiveShadow = true;
  bookGroup.add(archedPages);

  // Dainty burgundy/terracotta woven ribbon bookmark draping from spine onto desk
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, spreadBaseY + 0.004, -0.39),
    new THREE.Vector3(0.003, spreadBaseY + 0.004, -0.05),
    new THREE.Vector3(0.014, spreadBaseY + 0.005, 0.34),
    new THREE.Vector3(0.028, spreadBaseY - 0.004, 0.415),
    new THREE.Vector3(0.048, 0.016, 0.465),
    new THREE.Vector3(0.088, 0.0045, 0.535),
    new THREE.Vector3(0.165, 0.0035, 0.625),
  ]);
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: '#9e3b35',
    roughness: 0.82,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const ribbonBookmark = new THREE.Mesh(createRibbonBookmarkGeometry(ribbonCurve, 0.036, 30), ribbonMat);
  ribbonBookmark.castShadow = true;
  ribbonBookmark.receiveShadow = true;
  bookGroup.add(ribbonBookmark);

  // Upgraded hexagonal cedar pencil with brass ferrule, pink eraser, shaved wood cone & graphite tip
  const pencilGroup = new THREE.Group();
  pencilGroup.position.set(0.76, 0.021, 0.14);
  pencilGroup.rotation.y = 0.22;

  const pencilBarrelMat = new THREE.MeshStandardMaterial({
    color: '#d49a4c',
    roughness: 0.52,
    metalness: 0.04,
    flatShading: true,
  });
  const pencilBody = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.58, 6), pencilBarrelMat);
  pencilBody.rotation.x = Math.PI * 0.5;
  pencilBody.castShadow = true;
  pencilGroup.add(pencilBody);

  // Metallic brass ferrule band + twin crimp rings
  const ferruleMat = new THREE.MeshStandardMaterial({
    color: '#cba254',
    roughness: 0.28,
    metalness: 0.78,
  });
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0222, 0.0222, 0.072, 16), ferruleMat);
  ferrule.rotation.x = Math.PI * 0.5;
  ferrule.position.z = -0.324;
  ferrule.castShadow = true;
  pencilGroup.add(ferrule);

  const crimpGeo = new THREE.TorusGeometry(0.0226, 0.0022, 6, 16);
  for (const cz of [-0.304, -0.344]) {
    const crimp = new THREE.Mesh(crimpGeo, ferruleMat);
    crimp.position.z = cz;
    pencilGroup.add(crimp);
  }

  // Soft pink rubber eraser end
  const eraserMat = new THREE.MeshStandardMaterial({ color: '#e2a09c', roughness: 0.88 });
  const eraserBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.038, 14), eraserMat);
  eraserBody.rotation.x = Math.PI * 0.5;
  eraserBody.position.z = -0.376;
  eraserBody.castShadow = true;
  pencilGroup.add(eraserBody);

  const eraserCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.0195, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    eraserMat
  );
  eraserCap.rotation.x = -Math.PI * 0.5;
  eraserCap.position.z = -0.394;
  pencilGroup.add(eraserCap);

  // Sharpened natural wood cone & dark graphite tip
  const pencilWoodCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.0206, 0.088, 12),
    new THREE.MeshStandardMaterial({ color: '#ecd4af', roughness: 0.78 })
  );
  pencilWoodCone.rotation.x = Math.PI * 0.5;
  pencilWoodCone.position.z = 0.334;
  pencilWoodCone.castShadow = true;
  pencilGroup.add(pencilWoodCone);

  const pencilLead = new THREE.Mesh(
    new THREE.ConeGeometry(0.0065, 0.032, 10),
    new THREE.MeshStandardMaterial({ color: '#2b2421', roughness: 0.42, metalness: 0.24 })
  );
  pencilLead.rotation.x = Math.PI * 0.5;
  pencilLead.position.z = 0.394;
  pencilGroup.add(pencilLead);

  bookGroup.add(pencilGroup);
  group.add(bookGroup);

  // =========================================================================
  // 5. HOLLOW STONEWARE TEA MUG ON WARM CORK COASTER
  // =========================================================================
  const mugGroup = new THREE.Group();
  mugGroup.position.set(-2.35, 0.0, -0.68);

  // Thin round warm cork coaster
  const coasterPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.302, 0.0),
    new THREE.Vector2(0.308, 0.006),
    new THREE.Vector2(0.308, 0.017),
    new THREE.Vector2(0.298, 0.023),
    new THREE.Vector2(0.001, 0.023),
  ];
  const coasterMat = new THREE.MeshStandardMaterial({
    map: createCorkTexture(),
    roughness: 0.92,
    metalness: 0.0,
  });
  const coaster = new THREE.Mesh(new THREE.LatheGeometry(coasterPts, 32), coasterMat);
  coaster.castShadow = true;
  coaster.receiveShadow = true;
  mugGroup.add(coaster);

  // True hollow lathe stoneware ceramic mug resting atop coaster
  const coasterTopY = 0.023;
  const mugProfile = [
    new THREE.Vector2(0.001, 0.005),
    new THREE.Vector2(0.184, 0.005),
    new THREE.Vector2(0.19, 0.0),
    new THREE.Vector2(0.208, 0.0),
    new THREE.Vector2(0.218, 0.022),
    new THREE.Vector2(0.236, 0.11),
    new THREE.Vector2(0.244, 0.24),
    new THREE.Vector2(0.241, 0.37),
    new THREE.Vector2(0.236, 0.452),
    // Thick rounded stoneware rim crest
    new THREE.Vector2(0.233, 0.472),
    new THREE.Vector2(0.221, 0.484),
    new THREE.Vector2(0.208, 0.476),
    new THREE.Vector2(0.203, 0.452),
    // Recessed hollow interior wall down to inner mug floor
    new THREE.Vector2(0.204, 0.25),
    new THREE.Vector2(0.194, 0.088),
    new THREE.Vector2(0.168, 0.056),
    new THREE.Vector2(0.001, 0.052),
  ];
  const mugGeo = new THREE.LatheGeometry(mugProfile, 32);
  // Remap V cleanly by height so the toasted clay foot band sits neatly at the mug's lower exterior
  const mugPos = mugGeo.attributes.position;
  const mugUv = mugGeo.attributes.uv;
  for (let i = 0; i < mugPos.count; i++) {
    const yNorm = THREE.MathUtils.clamp(mugPos.getY(i) / 0.484, 0, 1);
    mugUv.setY(i, yNorm);
  }
  mugUv.needsUpdate = true;

  const mugMat = new THREE.MeshStandardMaterial({
    map: createStonewareTexture(),
    roughness: 0.36,
    metalness: 0.02,
  });
  const mugBody = new THREE.Mesh(mugGeo, mugMat);
  mugBody.position.y = coasterTopY;
  mugBody.castShadow = true;
  mugBody.receiveShadow = true;
  mugGroup.add(mugBody);

  // Glossy warm steeped-tea liquid surface inside with slight meniscus rise
  const teaLevelY = coasterTopY + 0.386;
  // Decreasing radius along profile yields +Y upward normals in LatheGeometry
  const teaProfile = [
    new THREE.Vector2(0.204, 0.011),
    new THREE.Vector2(0.196, 0.0035),
    new THREE.Vector2(0.18, 0.0006),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.001, 0.0),
  ];
  const teaMat = new THREE.MeshPhysicalMaterial({
    color: '#5c3116',
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const tea = new THREE.Mesh(new THREE.LatheGeometry(teaProfile, 28), teaMat);
  tea.position.y = teaLevelY;
  tea.receiveShadow = true;
  mugGroup.add(tea);

  // Subtle warm luminous meniscus highlight rim where tea meets the stoneware wall
  const meniscusRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.199, 0.0035, 6, 32),
    new THREE.MeshBasicMaterial({
      color: '#e8bd84',
      transparent: true,
      opacity: 0.36,
    })
  );
  meniscusRing.rotation.x = Math.PI * 0.5;
  meniscusRing.position.y = teaLevelY + 0.009;
  meniscusRing.userData.skipOutline = true;
  mugGroup.add(meniscusRing);

  // Organically curved ergonomic potter's strap handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.215, coasterTopY + 0.39, 0),
    new THREE.Vector3(-0.315, coasterTopY + 0.405, 0),
    new THREE.Vector3(-0.372, coasterTopY + 0.325, 0),
    new THREE.Vector3(-0.352, coasterTopY + 0.205, 0),
    new THREE.Vector3(-0.282, coasterTopY + 0.135, 0),
    new THREE.Vector3(-0.21, coasterTopY + 0.125, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 26, 0.027, 10, false);
  handleGeo.scale(1.0, 1.0, 0.72); // Gently flattened ergonomic ceramic strap
  const handle = new THREE.Mesh(handleGeo, mugMat);
  handle.castShadow = true;
  handle.receiveShadow = true;
  mugGroup.add(handle);

  group.add(mugGroup);

  // =========================================================================
  // 6. POTTED DESK PLANT (HOLLOW TERRACOTTA POT + SAUCER + HEART LEAVES)
  // =========================================================================
  const potGroup = new THREE.Group();
  potGroup.position.set(-3.15, 0.0, -1.65);

  const potMat = new THREE.MeshStandardMaterial({
    map: createTerracottaTexture(),
    roughness: 0.84,
    metalness: 0.0,
  });

  // Subtle sculpted drainage saucer beneath the pot
  const saucerPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.268, 0.0),
    new THREE.Vector2(0.285, 0.012),
    new THREE.Vector2(0.322, 0.056),
    new THREE.Vector2(0.314, 0.066),
    new THREE.Vector2(0.298, 0.058),
    new THREE.Vector2(0.268, 0.022),
    new THREE.Vector2(0.001, 0.02),
  ];
  const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 28), potMat);
  saucer.castShadow = true;
  saucer.receiveShadow = true;
  potGroup.add(saucer);

  // Hollow rimmed terracotta pot resting inside saucer
  const potBaseY = 0.02;
  const potPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.222, 0.0),
    new THREE.Vector2(0.232, 0.02),
    new THREE.Vector2(0.298, 0.378),
    // Classic stepped terracotta collar rim
    new THREE.Vector2(0.332, 0.386),
    new THREE.Vector2(0.34, 0.474),
    new THREE.Vector2(0.328, 0.49),
    new THREE.Vector2(0.296, 0.49),
    new THREE.Vector2(0.286, 0.472),
    // Recessed hollow interior wall
    new THREE.Vector2(0.278, 0.35),
    new THREE.Vector2(0.001, 0.34),
  ];
  const potMesh = new THREE.Mesh(new THREE.LatheGeometry(potPts, 28), potMat);
  potMesh.position.y = potBaseY;
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;
  potGroup.add(potMesh);

  // Textured dark potting soil mound + organic soil crumbs
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3b281b', roughness: 0.96 });
  const soilGeo = new THREE.SphereGeometry(0.29, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45);
  soilGeo.scale(1.0, 0.22, 1.0);
  const soil = new THREE.Mesh(soilGeo, soilMat);
  soil.position.y = potBaseY + 0.39;
  soil.receiveShadow = true;
  potGroup.add(soil);

  const crumbRand = seededRand(1447);
  const crumbGeo = new THREE.DodecahedronGeometry(0.018, 0);
  const perliteMat = new THREE.MeshStandardMaterial({ color: '#c8beaa', roughness: 0.92 });
  for (let i = 0; i < 14; i++) {
    const a = crumbRand() * Math.PI * 2;
    const r = 0.05 + crumbRand() * 0.2;
    const crumb = new THREE.Mesh(crumbGeo, i % 5 === 0 ? perliteMat : soilMat);
    const s = 0.55 + crumbRand() * 0.85;
    crumb.scale.set(s, s * 0.65, s * 0.9);
    crumb.position.set(Math.cos(a) * r, potBaseY + 0.435 + (1 - r / 0.28) * 0.018, Math.sin(a) * r);
    crumb.rotation.set(crumbRand() * 2, crumbRand() * 2, crumbRand() * 2);
    potGroup.add(crumb);
  }

  // 10 graceful curving slender stems topped with sculpted heart-shaped peperomia/pothos leaves
  const stemMat = new THREE.MeshStandardMaterial({ color: '#4c783f', roughness: 0.68 });
  const leafMaterials = [
    new THREE.MeshStandardMaterial({
      map: createHeartLeafTexture('#4d7d41', 'rgba(176, 212, 134, 0.55)'),
      roughness: 0.46,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    new THREE.MeshStandardMaterial({
      map: createHeartLeafTexture('#5c8e4d', 'rgba(192, 224, 148, 0.55)'),
      roughness: 0.48,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    new THREE.MeshStandardMaterial({
      map: createHeartLeafTexture('#679855', 'rgba(202, 232, 158, 0.52)'),
      roughness: 0.44,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  ];
  const baseLeafGeo = createHeartLeafGeometry(0.26, 0.12);

  const plantSpecs = [
    { ang: 0.15, reach: 0.34, height: 0.72, scale: 1.05, pitch: 0.42 },
    { ang: 0.82, reach: 0.28, height: 0.94, scale: 0.96, pitch: 0.28 },
    { ang: 1.48, reach: 0.38, height: 0.64, scale: 1.08, pitch: 0.54 },
    { ang: 2.12, reach: 0.22, height: 1.04, scale: 0.92, pitch: 0.22 },
    { ang: 2.75, reach: 0.36, height: 0.76, scale: 1.04, pitch: 0.46 },
    { ang: 3.42, reach: 0.31, height: 0.88, scale: 0.98, pitch: 0.34 },
    { ang: 4.08, reach: 0.39, height: 0.62, scale: 1.1, pitch: 0.58 },
    { ang: 4.76, reach: 0.25, height: 0.98, scale: 0.94, pitch: 0.25 },
    { ang: 5.44, reach: 0.35, height: 0.78, scale: 1.02, pitch: 0.44 },
    { ang: 5.95, reach: 0.14, height: 0.86, scale: 0.82, pitch: 0.18 },
  ];

  const soilOriginY = potBaseY + 0.43;
  for (let i = 0; i < plantSpecs.length; i++) {
    const spec = plantSpecs[i];
    const cx = Math.cos(spec.ang);
    const cz = Math.sin(spec.ang);
    const rootR = 0.03 + (i % 3) * 0.022;

    const p0 = new THREE.Vector3(cx * rootR, soilOriginY, cz * rootR);
    const p1 = new THREE.Vector3(
      cx * (rootR + spec.reach * 0.32),
      soilOriginY + (spec.height - soilOriginY) * 0.58,
      cz * (rootR + spec.reach * 0.32)
    );
    const p2 = new THREE.Vector3(
      cx * (rootR + spec.reach * 0.78),
      spec.height + 0.03,
      cz * (rootR + spec.reach * 0.78)
    );
    const p3 = new THREE.Vector3(cx * (rootR + spec.reach), spec.height - 0.015, cz * (rootR + spec.reach));

    const stemCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    const stemMesh = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 14, 0.0105, 6, false), stemMat);
    stemMesh.castShadow = true;
    potGroup.add(stemMesh);

    const leafPivot = new THREE.Group();
    leafPivot.position.copy(p3);
    // Point local +Z radially outward along spec.ang
    leafPivot.rotation.y = Math.atan2(cx, cz);
    leafPivot.rotation.x = spec.pitch;
    leafPivot.rotation.z = ((i % 3) - 1) * 0.14;

    const leaf = new THREE.Mesh(baseLeafGeo, leafMaterials[i % leafMaterials.length]);
    leaf.scale.setScalar(spec.scale);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    leafPivot.add(leaf);
    potGroup.add(leafPivot);
  }

  group.add(potGroup);

  // =========================================================================
  // 7. ATELIER BRASS ARCH DESK LAMP (STEPPED BASE + TOGGLE + DOMED SHADE)
  // =========================================================================
  const lampGroup = new THREE.Group();
  lampGroup.position.set(2.25, 0.0, -1.55);
  lampGroup.rotation.y = -0.62;

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#be9554',
    roughness: 0.32,
    metalness: 0.68,
  });
  const darkBrassMat = new THREE.MeshStandardMaterial({
    color: '#8f6c38',
    roughness: 0.42,
    metalness: 0.62,
  });
  const shadeOuterMat = new THREE.MeshStandardMaterial({
    color: '#466152',
    roughness: 0.34,
    metalness: 0.16,
  });
  const shadeInnerMat = new THREE.MeshStandardMaterial({
    color: '#fbf0d7',
    emissive: new THREE.Color('#3a2b16'),
    emissiveIntensity: 0.08,
    roughness: 0.36,
    metalness: 0.04,
  });

  // Protective dark felt base pad
  const feltPad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.304, 0.306, 0.009, 28),
    new THREE.MeshStandardMaterial({ color: '#2b241f', roughness: 0.96 })
  );
  feltPad.position.y = 0.0045;
  lampGroup.add(feltPad);

  // Detailed stepped weighted brass base
  const baseProfile = [
    new THREE.Vector2(0.001, 0.009),
    new THREE.Vector2(0.312, 0.009),
    new THREE.Vector2(0.316, 0.018),
    new THREE.Vector2(0.308, 0.048),
    new THREE.Vector2(0.292, 0.056),
    new THREE.Vector2(0.252, 0.062),
    new THREE.Vector2(0.244, 0.088),
    new THREE.Vector2(0.224, 0.104),
    new THREE.Vector2(0.142, 0.124),
    new THREE.Vector2(0.072, 0.132),
    new THREE.Vector2(0.056, 0.148),
    new THREE.Vector2(0.046, 0.168),
    new THREE.Vector2(0.001, 0.168),
  ];
  const lampBase = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 28), brassMat);
  lampBase.castShadow = true;
  lampBase.receiveShadow = true;
  lampGroup.add(lampBase);

  // Cute tiny brass toggle switch mounted on the stepped base shoulder
  const toggleGroup = new THREE.Group();
  toggleGroup.position.set(-0.155, 0.104, 0.145);
  toggleGroup.rotation.y = -0.68;

  const toggleNut = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.013, 6), darkBrassMat);
  toggleNut.position.y = 0.006;
  toggleGroup.add(toggleNut);

  const toggleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.016, 10), brassMat);
  toggleCollar.position.y = 0.018;
  toggleGroup.add(toggleCollar);

  const toggleLeverPivot = new THREE.Group();
  toggleLeverPivot.position.y = 0.024;
  toggleLeverPivot.rotation.z = 0.36;
  const toggleBat = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.005, 0.042, 8), brassMat);
  toggleBat.position.y = 0.021;
  toggleLeverPivot.add(toggleBat);
  const toggleTip = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 8), brassMat);
  toggleTip.position.y = 0.042;
  toggleLeverPivot.add(toggleTip);
  toggleGroup.add(toggleLeverPivot);
  lampGroup.add(toggleGroup);

  // Graceful arched brass stem with mid-arch brass joint collar & thumbscrew
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.155, 0),
    new THREE.Vector3(0.05, 1.36, -0.08),
    new THREE.Vector3(-0.17, 2.36, 0.27),
    new THREE.Vector3(-0.62, 2.68, 0.72),
  ]);
  const lampStem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 30, 0.026, 12, false), brassMat);
  lampStem.castShadow = true;
  lampGroup.add(lampStem);

  // Brass joint collar positioned & aligned along the upper arch
  const jointT = 0.64;
  const jointPos = stemCurve.getPoint(jointT);
  const jointTan = stemCurve.getTangent(jointT).normalize();
  const jointGroup = new THREE.Group();
  jointGroup.position.copy(jointPos);
  jointGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), jointTan);

  const jointSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.105, 14), darkBrassMat);
  jointGroup.add(jointSleeve);
  for (const jy of [-0.052, 0.052]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.006, 6, 14), brassMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = jy;
    jointGroup.add(ring);
  }
  const thumbScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.024, 12), brassMat);
  thumbScrew.rotation.z = Math.PI * 0.5;
  thumbScrew.position.set(0.044, 0, 0);
  jointGroup.add(thumbScrew);
  lampGroup.add(jointGroup);

  // Coaxial shade head assembly aimed gently toward the aquarium
  const shadePivot = new THREE.Group();
  shadePivot.position.set(-0.63, 2.67, 0.73);
  const aimDir = new THREE.Vector3(-0.19, -0.35, 0.19).normalize();
  shadePivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), aimDir);

  // Brass socket cap & finial atop the dome
  const socketCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.072, 0.09, 18), brassMat);
  socketCap.position.y = 0.015;
  socketCap.castShadow = true;
  shadePivot.add(socketCap);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), brassMat);
  finial.position.y = 0.068;
  shadePivot.add(finial);

  // Outer enameled sage-green domed lamp shade (bottom -> top yields outward normals)
  const shadeOuterPts = [
    new THREE.Vector2(0.352, -0.335),
    new THREE.Vector2(0.34, -0.282),
    new THREE.Vector2(0.296, -0.18),
    new THREE.Vector2(0.222, -0.088),
    new THREE.Vector2(0.136, -0.028),
    new THREE.Vector2(0.066, -0.008),
  ];
  const shadeOuter = new THREE.Mesh(new THREE.LatheGeometry(shadeOuterPts, 32), shadeOuterMat);
  shadeOuter.castShadow = true;
  shadeOuter.receiveShadow = true;
  shadePivot.add(shadeOuter);

  // Pale warm reflective inner enamel lining (top -> bottom yields inward normals)
  const shadeInnerPts = [
    new THREE.Vector2(0.06, -0.016),
    new THREE.Vector2(0.128, -0.035),
    new THREE.Vector2(0.214, -0.094),
    new THREE.Vector2(0.287, -0.184),
    new THREE.Vector2(0.331, -0.284),
    new THREE.Vector2(0.343, -0.334),
  ];
  const shadeInner = new THREE.Mesh(new THREE.LatheGeometry(shadeInnerPts, 32), shadeInnerMat);
  shadePivot.add(shadeInner);

  // Rolled brass shade lip connecting outer & inner shells
  const shadeLip = new THREE.Mesh(new THREE.TorusGeometry(0.3475, 0.0085, 8, 32), brassMat);
  shadeLip.rotation.x = Math.PI * 0.5;
  shadeLip.position.y = -0.335;
  shadePivot.add(shadeLip);

  // Frosted vintage pear-shaped glowing bulb + brass screw base inside the dome
  const bulbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.052, 12), darkBrassMat);
  bulbBase.position.y = -0.075;
  shadePivot.add(bulbBase);

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: new THREE.Color('#ffca72'),
    emissiveIntensity: 0.15,
    roughness: 0.28,
  });
  const bulbPts = [
    new THREE.Vector2(0.001, -0.255),
    new THREE.Vector2(0.044, -0.248),
    new THREE.Vector2(0.078, -0.22),
    new THREE.Vector2(0.088, -0.178),
    new THREE.Vector2(0.068, -0.132),
    new THREE.Vector2(0.038, -0.096),
    new THREE.Vector2(0.032, -0.085),
  ];
  const bulb = new THREE.Mesh(new THREE.LatheGeometry(bulbPts, 18), lampBulbMat);
  shadePivot.add(bulb);

  const lampLight = new THREE.PointLight('#ffcf86', 0.0, 9.0, 1.4);
  lampLight.position.set(0, -0.34, 0);
  shadePivot.add(lampLight);

  lampGroup.add(shadePivot);
  group.add(lampGroup);

  // =========================================================================
  // 8. COZY SUNLIT STUDIO ROOM DETAILS (WAINSCOTING, CURTAINS, BOOKSHELF,
  //    BOTANICAL FRAMED PRINTS, WINDOWSILL SUCCULENT, FIELD GUIDES & FOOD JAR)
  // =========================================================================
  const wainscotMat = new THREE.MeshStandardMaterial({
    color: '#dfd0b8',
    roughness: 0.88,
  });
  const trimWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#c4966a',
    roughness: 0.72,
  });

  // Warm hardwood studio floor beneath the desk
  const floorMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#b4875e',
    roughness: 0.82,
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), floorMat);
  floorMesh.rotation.x = -Math.PI * 0.5;
  floorMesh.position.set(0, -3.88, 1.0);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Back wall & left wall wooden wainscoting + chair rail + baseboard
  const backWainscot = new THREE.Mesh(new THREE.BoxGeometry(24, 4.9, 0.04), wainscotMat);
  backWainscot.position.set(0, -1.45, -3.53);
  backWainscot.receiveShadow = true;
  group.add(backWainscot);

  const backChairRail = new THREE.Mesh(new THREE.BoxGeometry(24, 0.11, 0.09), trimWoodMat);
  backChairRail.position.set(0, 1.02, -3.50);
  backChairRail.receiveShadow = true;
  group.add(backChairRail);

  const leftWainscot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 4.9, 18), wainscotMat);
  leftWainscot.position.set(-5.58, -1.45, 1.5);
  leftWainscot.receiveShadow = true;
  group.add(leftWainscot);

  const leftChairRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 18), trimWoodMat);
  leftChairRail.position.set(-5.55, 1.02, 1.5);
  leftChairRail.receiveShadow = true;
  group.add(leftChairRail);

  // Soft pleated linen curtains framing the sunlit window (zero clipping with casing/sill!)
  const curtainMat = new THREE.MeshStandardMaterial({
    color: '#f4ebd9',
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 3.85, 12), darkBrassMat);
  curtainRod.rotation.z = Math.PI * 0.5;
  curtainRod.position.set(2.45, 4.62, -3.28);
  group.add(curtainRod);
  for (const fx of [0.5, 4.4]) {
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), brassMat);
    fin.position.set(fx, 4.62, -3.28);
    group.add(fin);
  }
  const buildCurtainPanel = (centerX: number) => {
    const g = new THREE.Group();
    g.position.set(centerX, 2.86, -3.26);
    const geo = new THREE.PlaneGeometry(0.62, 3.48, 12, 10);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pleat = Math.sin(px * 26.0) * 0.045;
      const drape = Math.sin(((py + 1.74) / 3.48) * Math.PI) * 0.02;
      pos.setZ(i, pleat + drape);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, curtainMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return g;
  };
  group.add(buildCurtainPanel(0.84));
  group.add(buildCurtainPanel(4.06));

  // Cozy Windowsill Succulent Pot & Amber Apothecary Bottle (left sill — right sill stays clear for Marmalade!)
  const sillPot = new THREE.Group();
  sillPot.position.set(1.48, 1.23, -3.26);
  const miniPotMat = new THREE.MeshStandardMaterial({ color: '#e6d8c3', roughness: 0.52 });
  const miniPot = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.085, 0.16, 16), miniPotMat);
  miniPot.position.y = 0.08;
  miniPot.castShadow = true;
  sillPot.add(miniPot);
  const succMat = new THREE.MeshStandardMaterial({ color: '#7ea46d', roughness: 0.62 });
  for (let i = 0; i < 10; i++) {
    const ring = i < 4 ? 0 : 1;
    const ang = (i / (ring === 0 ? 4 : 6)) * Math.PI * 2 + ring * 0.5;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(ring === 0 ? 0.045 : 0.056, 8, 6), succMat);
    petal.scale.set(0.72, 0.45, 1.38);
    petal.position.set(Math.cos(ang) * (ring === 0 ? 0.032 : 0.068), 0.175 + (1 - ring) * 0.025, Math.sin(ang) * (ring === 0 ? 0.032 : 0.068));
    petal.rotation.set(ring === 0 ? -0.45 : -0.25, Math.atan2(Math.cos(ang), Math.sin(ang)), 0);
    sillPot.add(petal);
  }
  group.add(sillPot);

  const bottleMat = new THREE.MeshPhysicalMaterial({
    color: '#c97e36',
    roughness: 0.16,
    transparent: true,
    opacity: 0.78,
  });
  const amberBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.055, 0.18, 14), bottleMat);
  amberBottle.position.set(1.80, 1.32, -3.28);
  amberBottle.userData.skipOutline = true;
  group.add(amberBottle);
  const bottleNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.065, 12), bottleMat);
  bottleNeck.position.set(1.80, 1.44, -3.28);
  bottleNeck.userData.skipOutline = true;
  group.add(bottleNeck);

  // Floating Oak Wall Bookshelf (Back Wall, Left of Window — x in [-3.55, -0.75], y = 2.55)
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-2.15, 2.55, -3.28);
  const shelfBoard = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.095, 0.52), trimWoodMat);
  shelfBoard.castShadow = true;
  shelfBoard.receiveShadow = true;
  shelfGroup.add(shelfBoard);
  for (const bx of [-1.05, 1.05]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.42), darkBrassMat);
    bracket.position.set(bx, -0.18, -0.04);
    shelfGroup.add(bracket);
  }

  // Row of warm linen-bound books on the floating shelf
  const bookSpecs = [
    { x: -0.72, w: 0.11, h: 0.56, d: 0.36, col: '#5c7559', tilt: 0 },
    { x: -0.60, w: 0.10, h: 0.62, d: 0.38, col: '#b85c42', tilt: 0 },
    { x: -0.49, w: 0.09, h: 0.52, d: 0.35, col: '#d8a65a', tilt: 0 },
    { x: -0.38, w: 0.11, h: 0.58, d: 0.37, col: '#4a6275', tilt: 0 },
    { x: -0.26, w: 0.09, h: 0.48, d: 0.34, col: '#e3d5bc', tilt: 0 },
    { x: -0.11, w: 0.10, h: 0.54, d: 0.36, col: '#8d5142', tilt: -0.22 },
  ];
  for (const bk of bookSpecs) {
    const bMat = new THREE.MeshStandardMaterial({ color: bk.col, roughness: 0.85 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bk.w, bk.h, bk.d), bMat);
    mesh.position.set(bk.x, 0.048 + bk.h * 0.5, -0.02);
    mesh.rotation.z = bk.tilt;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shelfGroup.add(mesh);
  }

  // Trailing Ivy Ceramic Planter on the left end of the bookshelf
  const ivyPot = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.11, 0.22, 16), potMat);
  ivyPot.position.set(-1.12, 0.155, 0.02);
  ivyPot.castShadow = true;
  shelfGroup.add(ivyPot);
  const ivyLeafMat = new THREE.MeshStandardMaterial({ color: '#538246', roughness: 0.58, side: THREE.DoubleSide });
  const ivyLeafGeo = createHeartLeafGeometry(0.11, 0.052);
  for (let v = 0; v < 3; v++) {
    const vCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.12 + (v - 1) * 0.05, 0.26, 0.06),
      new THREE.Vector3(-1.18 + (v - 1) * 0.09, 0.14, 0.24),
      new THREE.Vector3(-1.14 + (v - 1) * 0.12, -0.22 - v * 0.12, 0.28),
      new THREE.Vector3(-1.08 + (v - 1) * 0.14, -0.58 - v * 0.16, 0.25),
    ]);
    const vine = new THREE.Mesh(new THREE.TubeGeometry(vCurve, 12, 0.006, 5, false), stemMat);
    vine.userData.skipOutline = true;
    shelfGroup.add(vine);
    for (let k = 1; k <= 6; k++) {
      const pt = vCurve.getPointAt(k / 6.3);
      const lf = new THREE.Mesh(ivyLeafGeo, ivyLeafMat);
      lf.position.copy(pt);
      lf.rotation.set(0.65, (k % 2 === 0 ? 1 : -1) * 0.75 + v * 0.3, 0.2);
      shelfGroup.add(lf);
    }
  }

  // Little Glass Cloche / Botanical Specimen Jar on the right side of the shelf
  const clocheBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.04, 16), trimWoodMat);
  clocheBase.position.set(0.76, 0.068, 0.0);
  shelfGroup.add(clocheBase);
  const clocheMoss = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), succMat);
  clocheMoss.scale.set(1.1, 0.65, 1.0);
  clocheMoss.position.set(0.76, 0.11, 0.0);
  shelfGroup.add(clocheMoss);
  const clocheGlass = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.135, 0.18, 8, 16),
    new THREE.MeshPhysicalMaterial({ color: '#eef7f4', roughness: 0.08, transparent: true, opacity: 0.28, depthWrite: false })
  );
  clocheGlass.position.set(0.76, 0.21, 0.0);
  clocheGlass.userData.skipOutline = true;
  shelfGroup.add(clocheGlass);
  group.add(shelfGroup);

  // Framed Botanical Watercolor Prints on the Back Wall & Left Wall
  function createFramedArtTexture(seed: number, accent: string, leafCol: string): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(256, 320);
    const rand = seededRand(seed);
    ctx.fillStyle = '#f8f1e1';
    ctx.fillRect(0, 0, 256, 320);
    // Soft watercolor wash backdrop
    const wash = ctx.createRadialGradient(128, 150, 12, 128, 150, 110);
    wash.addColorStop(0, accent);
    wash.addColorStop(1, 'rgba(248, 241, 225, 0)');
    ctx.fillStyle = wash;
    ctx.fillRect(16, 16, 224, 288);
    // Botanical pressed sprig illustration
    ctx.strokeStyle = '#4a4035';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(128, 268);
    ctx.quadraticCurveTo(118, 175, 134, 66);
    ctx.stroke();
    ctx.fillStyle = leafCol;
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const y = 235 - t * 145;
      const side = i % 2 === 0 ? 1 : -1;
      ctx.save();
      ctx.translate(128 + side * 6, y);
      ctx.rotate(side * (0.55 - t * 0.2));
      ctx.beginPath();
      ctx.ellipse(side * 24, 0, 26 * (1 - t * 0.3), 11 * (1 - t * 0.2), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Delicate caption lines
    ctx.fillStyle = 'rgba(74, 64, 53, 0.35)';
    ctx.fillRect(82, 284, 92, 3);
    ctx.fillRect(98, 294, 60, 2.5);
    for (let i = 0; i < 250; i++) {
      ctx.fillStyle = 'rgba(130, 108, 82, 0.06)';
      ctx.fillRect(rand() * 256, rand() * 320, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildFramedPrint(w: number, h: number, seed: number, accent: string, leafCol: string) {
    const fg = new THREE.Group();
    const border = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.05), trimWoodMat);
    border.castShadow = true;
    fg.add(border);
    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: createFramedArtTexture(seed, accent, leafCol), roughness: 0.9 })
    );
    canvas.position.z = 0.028;
    fg.add(canvas);
    return fg;
  }

  const backPrint = buildFramedPrint(0.82, 1.04, 5101, 'rgba(218, 178, 128, 0.26)', '#5e8450');
  backPrint.position.set(-1.75, 3.82, -3.50);
  group.add(backPrint);

  const leftPrint1 = buildFramedPrint(0.76, 0.96, 5207, 'rgba(176, 206, 176, 0.28)', '#4c7554');
  leftPrint1.position.set(-5.53, 2.85, -0.55);
  leftPrint1.rotation.y = Math.PI * 0.5;
  group.add(leftPrint1);

  const leftPrint2 = buildFramedPrint(0.68, 0.86, 5311, 'rgba(226, 166, 138, 0.28)', '#a85a46');
  leftPrint2.position.set(-5.53, 2.75, 0.55);
  leftPrint2.rotation.y = Math.PI * 0.5;
  group.add(leftPrint2);

  // Stacked Aquarium Field Guides (back-right corner of desk, well clear of lamp & cat cushion!)
  const deskBooks = new THREE.Group();
  deskBooks.position.set(3.55, 0.0, -1.62);
  deskBooks.rotation.y = -0.28;
  const db1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.12, 0.56),
    new THREE.MeshStandardMaterial({ color: '#4c6557', roughness: 0.86 })
  );
  db1.position.y = 0.06;
  db1.castShadow = true;
  db1.receiveShadow = true;
  deskBooks.add(db1);
  const db2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.10, 0.48),
    new THREE.MeshStandardMaterial({ color: '#c47b54', roughness: 0.86 })
  );
  db2.position.set(-0.02, 0.17, 0.01);
  db2.rotation.y = 0.18;
  db2.castShadow = true;
  db2.receiveShadow = true;
  deskBooks.add(db2);
  group.add(deskBooks);

  // Corked Glass Fish-Food Jar (next to lamp, clear of tank & cat cushion!)
  const jarGroup = new THREE.Group();
  jarGroup.position.set(1.62, 0.0, -1.72);
  const jarGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#f5faf8',
    roughness: 0.12,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const jarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.098, 0.20, 16), jarGlassMat);
  jarBody.position.y = 0.10;
  jarBody.userData.skipOutline = true;
  jarGroup.add(jarBody);
  const foodFill = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.084, 0.11, 14),
    new THREE.MeshStandardMaterial({ color: '#c48647', roughness: 0.92 })
  );
  foodFill.position.y = 0.06;
  jarGroup.add(foodFill);
  const jarCork = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.06, 14), coasterMat);
  jarCork.position.y = 0.215;
  jarCork.castShadow = true;
  jarGroup.add(jarCork);
  group.add(jarGroup);

  const SCENE_INDEX: Record<WindowSceneId, number> = {
    garden: 0,
    autumn: 1,
    rain: 2,
    twilight: 3,
  };

  return {
    group,
    deskCausticUniforms,
    lampLight,
    lampBulbMat,
    setWindowScene(sceneId: WindowSceneId) {
      windowUniforms.uScene.value = SCENE_INDEX[sceneId];
    },
    update(time: number) {
      windowUniforms.uTime.value = time;
    },
  };
}
