import * as THREE from 'three';
import { WindowSceneId } from './environment';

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

function createTerracottaTileTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(3119);
  ctx.fillStyle = '#c86c43';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 10;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw + (r % 2) * (cw * 0.5) - cw * 0.5;
      const y = r * rh;
      const shade = rand();
      ctx.fillStyle =
        shade < 0.33 ? '#cf764b' : shade < 0.66 ? '#bc5d38' : '#d88856';
      ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      ctx.fillStyle = 'rgba(72, 32, 18, 0.28)';
      ctx.fillRect(x, y + rh - 3, cw, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.0);
  return tex;
}

function createPlasterStoneTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seededRand(3347);
  ctx.fillStyle = '#efe2c7';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 12 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(212, 190, 152, 0.28)' : 'rgba(255, 250, 236, 0.25)');
    g.addColorStop(1, 'rgba(239, 226, 199, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle lower stone quoins & masonry blocks
  for (let i = 0; i < 18; i++) {
    const bx = rand() * 230;
    const by = 165 + rand() * 82;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(182, 166, 138, 0.45)' : 'rgba(154, 140, 114, 0.36)';
    ctx.fillRect(bx, by, 18 + rand() * 22, 10 + rand() * 10);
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
  grad.addColorStop(0, '#96be66');
  grad.addColorStop(0.5, '#7da952');
  grad.addColorStop(1, '#689347');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 12 + rand() * 36;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(198, 220, 114, 0.28)' : 'rgba(72, 112, 54, 0.22)');
    g.addColorStop(1, 'rgba(125, 169, 82, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

/**
 * Full 3D Storybook World outside the open sunroom window (`z < -3.8`):
 * Replicates the Sunlit Garden painting in true 3D for real camera parallax,
 * swaying apple-blossom branches, flagstone path, mossy dry-stone wall & gate,
 * wildflower beds, cream-and-terracotta cottage with puffing chimney smoke,
 * twin cypresses, blooming orchard trees, rolling hills, drifting 3D clouds,
 * and live seasonal/weather transformations (Garden, Autumn, Rain, Twilight)!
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
  // Flip cylinder inward so FrontSide faces the window
  skyGeo.scale(-1, 1, 1);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(2.45, 7.2, -3.5);
  skyDome.userData.skipOutline = true;
  group.add(skyDome);

  // =========================================================================
  // 2. SOFT 3D DRIFTING WATERCOLOR CLOUDS + TWILIGHT CRESCENT MOON
  // =========================================================================
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#fff8ea',
    emissive: new THREE.Color('#f7e8cc'),
    emissiveIntensity: 0.32,
    roughness: 0.95,
    fog: false,
  });
  const clouds: Array<{ group: THREE.Group; baseX: number; speed: number }> = [];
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
      { ox: 0, oy: 0.15, oz: 0, rx: 1.5, ry: 0.85, rz: 0.85 },
      { ox: -1.1, oy: -0.1, oz: 0.2, rx: 1.05, ry: 0.62, rz: 0.7 },
      { ox: 1.15, oy: -0.05, oz: -0.15, rx: 1.15, ry: 0.68, rz: 0.72 },
      { ox: 0.4, oy: 0.45, oz: 0.1, rx: 0.9, ry: 0.68, rz: 0.65 },
    ];
    for (const p of puffs) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set(p.ox, p.oy, p.oz);
      m.scale.set(p.rx, p.ry, p.rz);
      m.userData.skipOutline = true;
      cg.add(m);
    }
    cg.scale.setScalar(cs.sc);
    group.add(cg);
    clouds.push({ group: cg, baseX: cs.x, speed: cs.sp });
  }

  // Twilight 3D Crescent Moon (visible only in Twilight scene)
  const moonGroup = new THREE.Group();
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
  // 3. SHARED SEASONALLY TINTED OUTDOOR MATERIALS (TRANSFORM ACROSS 4 MOODS!)
  // =========================================================================
  const meadowTex = createMeadowTexture();
  const meadowMat = new THREE.MeshStandardMaterial({
    map: meadowTex,
    color: '#ffffff',
    roughness: 0.92,
  });
  const hillMidMat = new THREE.MeshStandardMaterial({
    color: '#88b566',
    roughness: 0.94,
  });
  const hillFarMat = new THREE.MeshStandardMaterial({
    color: '#9dbda2',
    roughness: 0.96,
  });
  const blossomMat = new THREE.MeshStandardMaterial({
    color: '#f8dce2',
    emissive: new THREE.Color('#663e45'),
    emissiveIntensity: 0.08,
    roughness: 0.78,
  });
  const blossomAccentMat = new THREE.MeshStandardMaterial({
    color: '#f2b8c6',
    roughness: 0.8,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#6b9d4c',
    roughness: 0.88,
  });
  const cypressMat = new THREE.MeshStandardMaterial({
    color: '#486e3e',
    roughness: 0.9,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#78543a',
    roughness: 0.92,
  });
  const stoneWallMat = new THREE.MeshStandardMaterial({
    color: '#bfb7a4',
    roughness: 0.92,
  });
  const stoneWarmMat = new THREE.MeshStandardMaterial({
    color: '#cfc4ad',
    roughness: 0.9,
  });
  const woodGateMat = new THREE.MeshStandardMaterial({
    color: '#a87d52',
    roughness: 0.85,
  });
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
    color: '#e6eff0',
    emissive: new THREE.Color('#ffca72'),
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });

  // =========================================================================
  // 4. SCULPTED ROLLING MEADOW GROUND + 3 LAYERED DISTANT HILLS
  // =========================================================================
  function meadowY(x: number, z: number): number {
    // Rises smoothly from y ~ 0.95 right outside the window up to y ~ 3.2 behind the cottage!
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
    const gz = gPos.getZ(i) - 14.5;
    gPos.setXYZ(i, gx, meadowY(gx, gz), gz);
  }
  groundGeo.computeVertexNormals();
  const groundMesh = new THREE.Mesh(groundGeo, meadowMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Mid-distance & Far Layered Rolling Storybook Hills
  const buildHillRange = (
    zCenter: number,
    baseY: number,
    amp: number,
    width: number,
    mat: THREE.Material,
    seedOff: number
  ) => {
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
    const m = new THREE.Mesh(hGeo, mat);
    group.add(m);
  };

  buildHillRange(-21.5, 2.2, 1.35, 40, hillMidMat, 0.7);
  buildHillRange(-29.5, 3.1, 1.95, 52, hillFarMat, 2.4);

  // =========================================================================
  // 5. WINDING FLAGSTONE PATH, MOSSY DRY-STONE WALL, PICKET GATE & WILDFLOWERS
  // =========================================================================
  const pathPoints: Array<[number, number]> = [
    [2.85, -4.6],
    [2.72, -5.3],
    [2.62, -6.1],
    [2.56, -6.9],
    [2.52, -7.7],
    [2.38, -8.5],
    [2.16, -9.3],
    [1.92, -10.1],
  ];
  const flagGeo = new THREE.CylinderGeometry(0.28, 0.31, 0.06, 7);
  for (let i = 0; i < pathPoints.length; i++) {
    const [px, pz] = pathPoints[i];
    for (let sub = 0; sub < 2; sub++) {
      const fx = px + (sub === 0 ? -0.14 : 0.16) + (rand() - 0.5) * 0.1;
      const fz = pz + (sub === 0 ? -0.1 : 0.12);
      const st = new THREE.Mesh(flagGeo, sub === 0 ? stoneWarmMat : stoneWallMat);
      st.scale.set(0.75 + rand() * 0.45, 1, 0.65 + rand() * 0.4);
      st.position.set(fx, meadowY(fx, fz) + 0.025, fz);
      st.rotation.y = rand() * Math.PI;
      group.add(st);
    }
  }

  // Mossy Dry-Stone Garden Wall curving cleanly across z ~ -7.6 with an opening for the Wooden Gate!
  const wallStoneGeo = new THREE.DodecahedronGeometry(0.24, 1);
  for (let s = -18; s <= 18; s++) {
    const wx = 2.52 + s * 0.34;
    // Leave clean opening around x in [2.12, 2.94] for the charming wooden picket gate!
    if (wx > 2.08 && wx < 2.96) continue;
    const wz = -7.65 - Math.abs(s) * 0.06 - Math.sin(s * 0.25) * 0.22;
    const wy = meadowY(wx, wz);
    for (let row = 0; row < 3; row++) {
      const stone = new THREE.Mesh(wallStoneGeo, (s + row) % 2 === 0 ? stoneWallMat : stoneWarmMat);
      stone.scale.set(1.15, 0.68, 0.85);
      stone.position.set(
        wx + (row % 2) * 0.12,
        wy + 0.12 + row * 0.21,
        wz + (rand() - 0.5) * 0.06
      );
      stone.rotation.set((rand() - 0.5) * 0.2, rand() * 1.5, (rand() - 0.5) * 0.15);
      group.add(stone);
    }
    // Soft moss cap dots on top of wall
    if (s % 2 === 0) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), foliageMat);
      cap.scale.set(1.4, 0.42, 0.95);
      cap.position.set(wx, wy + 0.66, wz);
      group.add(cap);
    }
  }

  // Stone Gate Pillars + Wooden Picket Gate right at x = 2.52, z = -7.65!
  const gateGroup = new THREE.Group();
  const gateY = meadowY(2.52, -7.65);
  gateGroup.position.set(2.52, gateY, -7.65);
  for (const sx of [-0.46, 0.46]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.24), stoneWarmMat);
    pillar.position.set(sx, 0.42, 0);
    gateGroup.add(pillar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.08, 0.30), stoneWallMat);
    cap.position.set(sx, 0.87, 0);
    gateGroup.add(cap);
  }
  // Wooden pickets & cross-rails
  for (let p = -3; p <= 3; p++) {
    const picket = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.72, 0.03), woodGateMat);
    picket.position.set(p * 0.11, 0.39, 0);
    gateGroup.add(picket);
  }
  for (const ry of [0.22, 0.56]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.055, 0.045), woodGateMat);
    rail.position.set(0, ry, -0.02);
    gateGroup.add(rail);
  }
  group.add(gateGroup);

  // Foreground Garden Wildflowers (Pink Foxgloves, Purple Lavender, White Daisies, Golden Buttercups)
  const flowerMats = [
    new THREE.MeshStandardMaterial({ color: '#d87898', roughness: 0.8 }), // Foxglove rose-pink
    new THREE.MeshStandardMaterial({ color: '#8e74b8', roughness: 0.82 }), // Lavender purple
    new THREE.MeshStandardMaterial({ color: '#fff8ea', roughness: 0.78 }), // Daisy white
    new THREE.MeshStandardMaterial({ color: '#f2c85b', roughness: 0.78 }), // Buttercup gold
  ];
  const flowerTufts: Array<{ obj: THREE.Object3D; phase: number }> = [];
  const flowerBeds: Array<[number, number, number]> = [
    [1.4, -6.5, 0],
    [1.8, -6.9, 1],
    [1.1, -5.8, 2],
    [2.1, -6.2, 3],
    [3.2, -6.8, 1],
    [3.6, -6.2, 2],
    [3.9, -5.5, 3],
    [1.6, -7.2, 0],
    [3.35, -7.2, 0],
    [2.0, -5.4, 2],
    [3.05, -5.3, 3],
    [0.6, -6.9, 1],
  ];
  const bushGeo = new THREE.DodecahedronGeometry(0.28, 1);
  const spireGeo = new THREE.ConeGeometry(0.07, 0.42, 6);
  const bloomGeo = new THREE.SphereGeometry(0.055, 6, 5);
  for (let i = 0; i < flowerBeds.length; i++) {
    const [fx, fz, colIdx] = flowerBeds[i];
    const fy = meadowY(fx, fz);
    const tuft = new THREE.Group();
    tuft.position.set(fx, fy, fz);
    const bush = new THREE.Mesh(bushGeo, foliageMat);
    bush.scale.set(1.15, 0.65, 1.05);
    bush.position.y = 0.14;
    tuft.add(bush);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + i;
      const isSpire = colIdx <= 1;
      const fl = new THREE.Mesh(isSpire ? spireGeo : bloomGeo, flowerMats[colIdx]);
      fl.position.set(Math.cos(a) * 0.16, isSpire ? 0.38 + (k % 2) * 0.1 : 0.28 + (k % 2) * 0.06, Math.sin(a) * 0.16);
      tuft.add(fl);
    }
    group.add(tuft);
    flowerTufts.push({ obj: tuft, phase: i * 1.1 });
  }

  // =========================================================================
  // 6. THE CHARMING STORYBOOK CREAM-AND-TERRACOTTA COTTAGE + PUFFING CHIMNEY!
  // =========================================================================
  const cottage = new THREE.Group();
  const cotX = 1.48;
  const cotZ = -11.4;
  const cotY = meadowY(cotX, cotZ) - 0.18;
  cottage.position.set(cotX, cotY, cotZ);
  cottage.rotation.y = 0.24;

  // Main two-story cream plaster house body
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.65, 1.65), cottageWallMat);
  mainBody.position.set(0, 0.825, 0);
  cottage.add(mainBody);

  // Gable triangular walls (left & right ends)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.84, 0);
  gableShape.lineTo(0.84, 0);
  gableShape.lineTo(0, 1.05);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 2.32, bevelEnabled: false });
  gableGeo.translate(0, 0, -1.16);
  gableGeo.rotateY(Math.PI * 0.5);
  const gable = new THREE.Mesh(gableGeo, cottageWallMat);
  gable.position.set(0, 1.65, 0);
  cottage.add(gable);

  // Steep pitched terracotta tiled roof slopes + ridge beam
  const roofSlopeGeo = new THREE.BoxGeometry(2.58, 0.12, 1.48);
  const roofFront = new THREE.Mesh(roofSlopeGeo, cottageRoofMat);
  roofFront.position.set(0, 2.12, 0.52);
  roofFront.rotation.x = 0.84;
  cottage.add(roofFront);

  const roofBack = new THREE.Mesh(roofSlopeGeo, cottageRoofMat);
  roofBack.position.set(0, 2.12, -0.52);
  roofBack.rotation.x = -0.84;
  cottage.add(roofBack);

  const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.62, 8), cottageRoofMat);
  ridgeCap.rotation.z = Math.PI * 0.5;
  ridgeCap.position.set(0, 2.68, 0);
  cottage.add(ridgeCap);

  // Two cute cottage roof dormer windows!
  for (const dx of [-0.52, 0.52]) {
    const dorm = new THREE.Group();
    dorm.position.set(dx, 1.88, 0.72);
    const dBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.46), cottageWallMat);
    dorm.add(dBox);
    const dRoof = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.30, 4), cottageRoofMat);
    dRoof.rotation.y = Math.PI * 0.25;
    dRoof.position.y = 0.35;
    dorm.add(dRoof);
    const dPane = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.26), cottageWindowMat);
    dPane.position.set(0, 0.0, 0.235);
    dorm.add(dPane);
    cottage.add(dorm);
  }

  // Cozy left side stone/plaster annex with sloped terracotta roof
  const annex = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.32), cottageWallMat);
  annex.position.set(-1.62, 0.525, 0.06);
  cottage.add(annex);
  const annexRoof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 1.54), cottageRoofMat);
  annexRoof.position.set(-1.64, 1.18, 0.06);
  annexRoof.rotation.z = 0.28;
  cottage.add(annexRoof);

  // Wooden front door, charming awning, shutters & glowing cottage windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.82, 0.08), woodGateMat);
  door.position.set(0.05, 0.41, 0.83);
  cottage.add(door);
  const doorAwning = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.32), cottageRoofMat);
  doorAwning.position.set(0.05, 0.92, 0.96);
  doorAwning.rotation.x = 0.35;
  cottage.add(doorAwning);

  const winCoords: Array<[number, number, number]> = [
    [-0.64, 0.86, 0.835],
    [0.72, 0.86, 0.835],
    [-1.56, 0.58, 0.73],
  ];
  for (const [wx, wy, wz] of winCoords) {
    const wFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.06), woodGateMat);
    wFrame.position.set(wx, wy, wz);
    cottage.add(wFrame);
    const wGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.36), cottageWindowMat);
    wGlass.position.set(wx, wy, wz + 0.036);
    cottage.add(wGlass);
  }

  // Climbing green cottage ivy clinging up the warm plaster facade
  for (let v = 0; v < 9; v++) {
    const iv = new THREE.Mesh(new THREE.SphereGeometry(0.14 + (v % 2) * 0.05, 7, 6), foliageMat);
    iv.scale.set(1.2, 1.0, 0.45);
    iv.position.set(-0.98 + Math.sin(v * 0.8) * 0.18, 0.25 + v * 0.18, 0.85);
    cottage.add(iv);
  }

  // Stone Chimney on the roof ridge
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.88, 0.36), stoneWarmMat);
  chimney.position.set(0.38, 2.74, -0.06);
  cottage.add(chimney);
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.44), stoneWallMat);
  chimneyCap.position.set(0.38, 3.19, -0.06);
  cottage.add(chimneyCap);

  group.add(cottage);

  // Rising 3D translucent chimney smoke wisps!
  const chimneyWorld = new THREE.Vector3(0.38, 3.28, -0.06);
  cottage.updateMatrixWorld(true);
  chimneyWorld.applyMatrix4(cottage.matrixWorld);
  const smokeMat = new THREE.MeshBasicMaterial({
    color: '#fffaf0',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const smokePuffs: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  for (let i = 0; i < 7; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), smokeMat);
    sp.userData.skipOutline = true;
    group.add(sp);
    smokePuffs.push({ mesh: sp, phase: i / 7 });
  }

  // =========================================================================
  // 7. TWIN TUSCAN CYPRESSES, BLOOMING ORCHARD TREES & PASTURE FENCE
  // =========================================================================
  function buildCypress(x: number, z: number, height: number) {
    const cg = new THREE.Group();
    cg.position.set(x, meadowY(x, z) - 0.1, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, height * 0.25, 7), trunkMat);
    trunk.position.y = height * 0.12;
    cg.add(trunk);
    for (let k = 0; k < 5; k++) {
      const t = k / 4;
      const r = THREE.MathUtils.lerp(0.46, 0.14, Math.pow(t, 1.15));
      const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), cypressMat);
      seg.scale.set(1.0, 1.85, 1.0);
      seg.position.set(Math.sin(k * 1.4) * 0.04, height * (0.28 + t * 0.62), Math.cos(k * 1.2) * 0.04);
      cg.add(seg);
    }
    group.add(cg);
    return cg;
  }

  const swayTrees: Array<{ obj: THREE.Object3D; phase: number; amp: number }> = [];
  swayTrees.push({ obj: buildCypress(-0.05, -13.2, 4.1), phase: 0.2, amp: 0.015 });
  swayTrees.push({ obj: buildCypress(-0.78, -13.8, 3.4), phase: 1.5, amp: 0.016 });
  swayTrees.push({ obj: buildCypress(4.2, -16.8, 3.2), phase: 2.7, amp: 0.014 });

  // Blooming Pink Cherry/Apple Orchard Trees (shift seamlessly to Crimson/Amber in Autumn!)
  function buildBlossomTree(x: number, z: number, scale: number, isLushGreen = false) {
    const tg = new THREE.Group();
    tg.position.set(x, meadowY(x, z) - 0.08, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.14 * scale, 1.35 * scale, 8), trunkMat);
    trunk.position.y = 0.65 * scale;
    tg.add(trunk);

    const canopy = new THREE.Group();
    canopy.position.y = 1.45 * scale;
    const matMain = isLushGreen ? foliageMat : blossomMat;
    const matSub = isLushGreen ? cypressMat : blossomAccentMat;
    const blobs = [
      [0, 0.2, 0, 0.72],
      [-0.52, -0.05, 0.22, 0.56],
      [0.54, 0.02, -0.15, 0.58],
      [0.12, 0.45, -0.25, 0.52],
      [-0.18, 0.12, 0.48, 0.48],
    ];
    blobs.forEach(([bx, by, bz, br], bi) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(br * scale, 1), bi % 2 === 0 ? matMain : matSub);
      m.position.set(bx * scale, by * scale, bz * scale);
      canopy.add(m);
    });
    tg.add(canopy);
    group.add(tg);
    return canopy;
  }

  swayTrees.push({ obj: buildBlossomTree(-0.35, -9.8, 1.12, false), phase: 0.4, amp: 0.025 });
  swayTrees.push({ obj: buildBlossomTree(3.65, -12.4, 1.02, false), phase: 1.9, amp: 0.024 });
  swayTrees.push({ obj: buildBlossomTree(5.6, -10.8, 1.08, false), phase: 3.2, amp: 0.025 });
  swayTrees.push({ obj: buildBlossomTree(2.85, -13.8, 1.25, true), phase: 2.3, amp: 0.02 });
  swayTrees.push({ obj: buildBlossomTree(-3.2, -12.6, 1.35, true), phase: 0.9, amp: 0.02 });
  swayTrees.push({ obj: buildBlossomTree(7.4, -14.2, 1.3, true), phase: 4.1, amp: 0.02 });

  // Wooden Post-and-Rail Pasture Fence winding up the sunny right meadow
  for (let i = 0; i < 6; i++) {
    const x0 = 3.55 + i * 0.72;
    const z0 = -11.6 - i * 0.42;
    const y0 = meadowY(x0, z0);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), woodGateMat);
    post.position.set(x0, y0 + 0.3, z0);
    group.add(post);
    if (i < 5) {
      const x1 = 3.55 + (i + 1) * 0.72;
      const z1 = -11.6 - (i + 1) * 0.42;
      const y1 = meadowY(x1, z1);
      const len = Math.hypot(x1 - x0, z1 - z0);
      for (const ry of [0.24, 0.46]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.04), woodGateMat);
        rail.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + ry, (z0 + z1) * 0.5);
        rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
        group.add(rail);
      }
    }
  }

  // =========================================================================
  // 8. FOREGROUND SWAYING APPLE-BLOSSOM BOUGHS RIGHT OUTSIDE THE WINDOW!
  //    (Gives breathtaking instant 3D parallax as you orbit the camera!)
  // =========================================================================
  function buildForegroundBough(anchorX: number, anchorY: number, anchorZ: number, dirX: number) {
    const bg = new THREE.Group();
    bg.position.set(anchorX, anchorY, anchorZ);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(dirX * 0.65, -0.18, -0.12),
      new THREE.Vector3(dirX * 1.32, -0.42, -0.22),
      new THREE.Vector3(dirX * 1.78, -0.36, -0.16),
    ]);
    const branch = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.032, 6, false), trunkMat);
    bg.add(branch);

    for (let k = 1; k <= 10; k++) {
      const t = k / 10.5;
      const pt = curve.getPointAt(t);
      const isFlower = k % 2 === 0;
      const orb = new THREE.Mesh(
        new THREE.DodecahedronGeometry(isFlower ? 0.095 : 0.08, 0),
        isFlower ? (k % 4 === 0 ? blossomMat : blossomAccentMat) : foliageMat
      );
      orb.scale.set(1.2, 0.72, 1.0);
      orb.position.set(
        pt.x + (rand() - 0.5) * 0.16,
        pt.y + (rand() - 0.5) * 0.14,
        pt.z + (rand() - 0.5) * 0.12
      );
      bg.add(orb);
    }
    group.add(bg);
    return bg;
  }

  swayTrees.push({ obj: buildForegroundBough(0.55, 4.45, -4.45, 1), phase: 0.3, amp: 0.032 });
  swayTrees.push({ obj: buildForegroundBough(4.45, 3.85, -4.75, -1), phase: 2.1, amp: 0.03 });

  // =========================================================================
  // 9. TWILIGHT WARM HANGING PAPER LANTERNS OUTSIDE THE EAVE
  // =========================================================================
  const lanternsGroup = new THREE.Group();
  lanternsGroup.visible = false;
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffcf76',
    emissive: new THREE.Color('#ff9d38'),
    emissiveIntensity: 1.5,
    roughness: 0.4,
  });
  const lanterns: Array<{ pivot: THREE.Group; phase: number }> = [];
  const lanternPositions: Array<[number, number, number, number]> = [
    [1.68, 3.88, -4.55, 0.22],
    [2.32, 4.02, -4.65, 0.17],
    [3.12, 3.82, -4.58, 0.24],
  ];
  for (let i = 0; i < lanternPositions.length; i++) {
    const [lx, ly, lz, lr] = lanternPositions[i];
    const pivot = new THREE.Group();
    pivot.position.set(lx, ly + 0.5, lz);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), trunkMat);
    cord.position.y = -0.25;
    cord.userData.skipOutline = true;
    pivot.add(cord);
    const body = new THREE.Mesh(new THREE.SphereGeometry(lr, 10, 8), lanternMat);
    body.scale.set(0.85, 1.18, 0.85);
    body.position.y = -0.52;
    pivot.add(body);
    lanternsGroup.add(pivot);
    lanterns.push({ pivot, phase: i * 1.9 });
  }
  group.add(lanternsGroup);

  // =========================================================================
  // 10. 3D DRIFTING PETALS / FALLING AUTUMN LEAVES / FALLING 3D RAIN STREAKS
  // =========================================================================
  const particleCount = 34;
  const leafGeo = new THREE.PlaneGeometry(0.08, 0.05);
  const rainGeo = new THREE.BoxGeometry(0.012, 0.36, 0.012);
  const petalMat = new THREE.MeshBasicMaterial({ color: '#fce3e8', side: THREE.DoubleSide });
  const rainMat = new THREE.MeshBasicMaterial({ color: '#d8ebf2', transparent: true, opacity: 0.45 });

  const weatherItems: Array<{ mesh: THREE.Mesh; x: number; y: number; z: number; sp: number; ph: number }> = [];
  for (let i = 0; i < particleCount; i++) {
    const m = new THREE.Mesh(leafGeo, petalMat);
    m.userData.skipOutline = true;
    const wx = 0.4 + rand() * 4.4;
    const wy = 1.0 + rand() * 3.8;
    const wz = -4.2 - rand() * 4.8;
    m.position.set(wx, wy, wz);
    group.add(m);
    weatherItems.push({ mesh: m, x: wx, y: wy, z: wz, sp: 0.32 + rand() * 0.25, ph: rand() * Math.PI * 2 });
  }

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
      blossomMat.color.set('#f8dce2');
      blossomAccentMat.color.set('#f2b8c6');
      foliageMat.color.set('#6b9d4c');
      cypressMat.color.set('#486e3e');
      cottageWindowMat.emissiveIntensity = 0.22;
      petalMat.color.set('#fce3e8');
      for (const w of weatherItems) {
        w.mesh.geometry = leafGeo;
        w.mesh.material = petalMat;
        w.mesh.visible = true;
      }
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
      blossomMat.color.set('#d9522e');
      blossomAccentMat.color.set('#ea8a2e');
      foliageMat.color.set('#c67432');
      cypressMat.color.set('#6e5534');
      cottageWindowMat.emissiveIntensity = 0.55;
      petalMat.color.set('#e45b2a');
      for (const w of weatherItems) {
        w.mesh.geometry = leafGeo;
        w.mesh.material = petalMat;
        w.mesh.visible = true;
      }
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
      blossomMat.color.set('#7e9c78');
      blossomAccentMat.color.set('#658665');
      foliageMat.color.set('#4c724d');
      cypressMat.color.set('#314f3b');
      cottageWindowMat.emissiveIntensity = 1.45;
      for (const w of weatherItems) {
        w.mesh.geometry = rainGeo;
        w.mesh.material = rainMat;
        w.mesh.visible = true;
      }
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
      blossomMat.color.set('#6c5c76');
      blossomAccentMat.color.set('#5a4b68');
      foliageMat.color.set('#364c46');
      cypressMat.color.set('#223334');
      cottageWindowMat.emissiveIntensity = 1.95;
      for (const w of weatherItems) {
        w.mesh.visible = false;
      }
    }
  }

  applyScene('garden');

  return {
    group,
    setScene: applyScene,
    update(time: number, dt: number) {
      const cdt = Math.min(dt, 0.05);
      skyUniforms.uTime.value = time;

      // Drift clouds slowly across the sunlit sky
      for (const c of clouds) {
        c.group.position.x += c.speed * cdt;
        if (c.group.position.x > 16.5) c.group.position.x = -12.5;
      }

      // Gentle breeze sway on foreground boughs, orchard trees & wildflowers
      for (const st of swayTrees) {
        st.obj.rotation.z = Math.sin(time * 1.1 + st.phase) * st.amp;
        st.obj.rotation.x = Math.cos(time * 0.85 + st.phase) * (st.amp * 0.65);
      }
      for (const ft of flowerTufts) {
        ft.obj.rotation.z = Math.sin(time * 1.6 + ft.phase) * 0.04;
      }

      // Rising soft cottage chimney smoke wisps
      for (const sp of smokePuffs) {
        const life = (time * 0.22 + sp.phase) % 1.0;
        sp.mesh.position.set(
          chimneyWorld.x + life * 0.85 + Math.sin(time * 1.2 + sp.phase * 6) * 0.12,
          chimneyWorld.y + life * 1.9,
          chimneyWorld.z - life * 0.25
        );
        const sc = 0.45 + life * 1.65;
        sp.mesh.scale.setScalar(sc);
      }

      // Gently swaying twilight paper lanterns
      if (lanternsGroup.visible) {
        for (const l of lanterns) {
          l.pivot.rotation.z = Math.sin(time * 1.25 + l.phase) * 0.08;
        }
      }

      // 3D falling petals / autumn leaves / diagonal rain streaks outside the window
      const isRain = currentScene === 'rain';
      for (const w of weatherItems) {
        if (!w.mesh.visible) continue;
        if (isRain) {
          w.y -= cdt * 5.8;
          w.x -= cdt * 0.9;
          if (w.y < 0.8) {
            w.y = 4.9;
            w.x = 0.6 + ((w.ph * 1.7) % 4.2);
          }
          w.mesh.position.set(w.x, w.y, w.z);
          w.mesh.rotation.set(0, 0, -0.15);
        } else {
          w.y -= cdt * w.sp;
          w.x += Math.sin(time * 1.4 + w.ph) * cdt * 0.35 + cdt * 0.12;
          if (w.y < 0.9 || w.x > 5.2) {
            w.y = 4.6 + (w.ph % 0.6);
            w.x = 0.4 + ((w.ph * 2.1) % 3.8);
          }
          w.mesh.position.set(w.x, w.y, w.z);
          w.mesh.rotation.set(time * 1.5 + w.ph, time * 1.1, Math.sin(time + w.ph));
        }
      }
    },
  };
}
