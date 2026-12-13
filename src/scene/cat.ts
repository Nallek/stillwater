import * as THREE from 'three';

export type CatActivity = 'watching' | 'napping' | 'windowsill';

export interface CatRig {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  getActivity: () => CatActivity;
  pet: () => { message: string; activity: CatActivity };
  cycleSpot: () => { message: string; activity: CatActivity };
  update: (time: number, dt: number, fishTarget: THREE.Vector3 | null) => void;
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

/**
 * Hand-painted warm marmalade-orange tabby fur texture with subtle cinnamon stripes,
 * creamy undercoat warmth, and soft painterly fur brushwork.
 */
function createTabbyFurTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(4219);

  // Warm ginger marmalade base gradient
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#dc7b30');
  bg.addColorStop(0.45, '#e89342');
  bg.addColorStop(0.82, '#efa95c');
  bg.addColorStop(1, '#f7dfb8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm organic coat patches
  for (let i = 0; i < 48; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 24 + rand() * 64;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(204, 96, 30, 0.24)' : 'rgba(255, 224, 174, 0.22)');
    g.addColorStop(1, 'rgba(232, 147, 66, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Classic curved cinnamon-orange tabby mackerel stripes
  ctx.lineCap = 'round';
  for (let s = 0; s < 11; s++) {
    const sx = (s / 11) * 512 + 18;
    ctx.strokeStyle = 'rgba(156, 66, 20, 0.44)';
    ctx.lineWidth = 14 + (s % 3) * 4;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.bezierCurveTo(sx + 18, 130, sx - 16, 280, sx + 10, 440);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(182, 82, 26, 0.28)';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.bezierCurveTo(sx + 18, 130, sx - 16, 280, sx + 10, 440);
    ctx.stroke();
  }

  // Fine painterly directional fur wisps
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 6 + rand() * 12;
    ctx.strokeStyle =
      rand() > 0.5 ? 'rgba(255, 232, 188, 0.16)' : 'rgba(140, 56, 16, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 4, y + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Woven cozy desk cushion / cat mat texture with warm cream & terracotta braided rings.
 */
function createWovenMatTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(6113);

  ctx.fillStyle = '#efe2ca';
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;
  const ringColors = ['#e8d8bc', '#d99a6c', '#efe2ca', '#c97d56', '#e4d3b6', '#8a9c7a', '#efe2ca', '#d8a674'];
  for (let r = 248; r >= 12; r -= 16) {
    const idx = Math.floor(r / 16) % ringColors.length;
    ctx.strokeStyle = ringColors[idx];
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Braided stitch notches around each concentric ring
    const stitches = Math.max(12, Math.floor((r * Math.PI * 2) / 14));
    ctx.strokeStyle = 'rgba(116, 78, 48, 0.22)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < stitches; k++) {
      const a = (k / stitches) * Math.PI * 2 + (idx % 2) * 0.15;
      const r0 = r - 6;
      const r1 = r + 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a + 0.04) * r1, cy + Math.sin(a + 0.04) * r1);
      ctx.stroke();
    }
  }

  // Soft textile grain flecks
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 250, 240, 0.18)' : 'rgba(120, 84, 52, 0.12)';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates Marmalade, a cozy orange tabby cat who visits the desk cushion beside the
 * aquarium to watch the fish swim, curls up to nap next to the warm glass, or perches
 * on the sunlit windowsill to gaze outside. Zero clipping against desk, tank, or lamp!
 */
export function createCozyCat(): CatRig {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];

  // 1. Cozy braided round cat cushion placed cleanly beside the right glass of the tank
  //    Tank spans x in [-1.2, 1.2], Lamp is at (2.25, -1.55) -> (2.36, 0, 0.58) has huge clearance!
  const matCenter = new THREE.Vector3(2.36, 0.0, 0.58);
  const matMat = new THREE.MeshStandardMaterial({
    map: createWovenMatTexture(),
    roughness: 0.92,
    metalness: 0.0,
  });

  const cushionProfile = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.59, 0.014),
    new THREE.Vector2(0.58, 0.044),
    new THREE.Vector2(0.51, 0.068),
    new THREE.Vector2(0.36, 0.072),
    new THREE.Vector2(0.18, 0.058),
    new THREE.Vector2(0.002, 0.052),
  ];
  const cushionGeo = new THREE.LatheGeometry(cushionProfile, 32);
  // Planar top-down UVs so concentric braided rings map crisply
  const cPos = cushionGeo.attributes.position;
  const cUv = cushionGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    cUv.setXY(i, 0.5 + cPos.getX(i) / 1.22, 0.5 + cPos.getZ(i) / 1.22);
  }
  cUv.needsUpdate = true;

  const cushion = new THREE.Mesh(cushionGeo, matMat);
  cushion.position.copy(matCenter);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(cushion);

  // 2. Shared Orange Tabby Materials
  const tabbyTex = createTabbyFurTexture();
  const furMat = new THREE.MeshStandardMaterial({
    map: tabbyTex,
    color: '#ffffff',
    roughness: 0.84,
    metalness: 0.0,
  });
  const darkStripeMat = new THREE.MeshStandardMaterial({
    color: '#a84e1c',
    roughness: 0.86,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: '#fbf0dc',
    roughness: 0.88,
  });
  const innerEarMat = new THREE.MeshStandardMaterial({
    color: '#eba992',
    roughness: 0.82,
  });
  const noseMat = new THREE.MeshStandardMaterial({
    color: '#df8278',
    roughness: 0.45,
  });
  const eyeAmberMat = new THREE.MeshStandardMaterial({
    color: '#c9932c',
    emissive: new THREE.Color('#473008'),
    emissiveIntensity: 0.16,
    roughness: 0.18,
    metalness: 0.12,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: '#171210',
    roughness: 0.06,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const whiskerMat = new THREE.MeshBasicMaterial({
    color: '#fff9ef',
    transparent: true,
    opacity: 0.78,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#5a7e61', // Cozy sage collar matching the desk lamp shade!
    roughness: 0.72,
  });
  const bellMat = new THREE.MeshStandardMaterial({
    color: '#d9ae52',
    roughness: 0.28,
    metalness: 0.74,
  });

  // =========================================================================
  // 3. ARTICULATED SITTING POSE ("Watching the Fish" / "Windowsill Gazing")
  // =========================================================================
  const catRoot = new THREE.Group();
  catRoot.position.set(matCenter.x, 0.055, matCenter.z);
  group.add(catRoot);

  // Invisible click hitbox so player can pet Marmalade anytime!
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.34, 0.04);
  hitMesh.userData.cat = true;
  hitMesh.userData.skipOutline = true;
  catRoot.add(hitMesh);
  pickables.push(hitMesh);

  const sitGroup = new THREE.Group();
  catRoot.add(sitGroup);

  const sitBody = new THREE.Group();
  sitGroup.add(sitBody);

  // Plump pear-shaped sitting torso
  const torsoGeo = new THREE.SphereGeometry(0.24, 18, 14);
  torsoGeo.scale(0.88, 1.18, 0.96);
  const torso = new THREE.Mesh(torsoGeo, furMat);
  torso.position.set(0, 0.25, -0.02);
  torso.rotation.x = 0.16;
  torso.castShadow = true;
  torso.receiveShadow = true;
  sitBody.add(torso);

  // Cozy rounded haunches flanking the lower seat
  for (const side of [-1, 1]) {
    const haunchGeo = new THREE.SphereGeometry(0.145, 14, 10);
    haunchGeo.scale(0.78, 0.92, 1.18);
    const haunch = new THREE.Mesh(haunchGeo, furMat);
    haunch.position.set(side * 0.14, 0.14, -0.04);
    haunch.castShadow = true;
    haunch.receiveShadow = true;
    sitBody.add(haunch);
  }

  // Fluffy cream chest bib
  const bibGeo = new THREE.SphereGeometry(0.145, 14, 10);
  bibGeo.scale(0.86, 1.15, 0.62);
  const bib = new THREE.Mesh(bibGeo, creamMat);
  bib.position.set(0, 0.29, 0.155);
  bib.rotation.x = -0.18;
  sitBody.add(bib);

  // Cozy sage collar + tiny brass bell
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.017, 8, 20), collarMat);
  collar.rotation.x = Math.PI * 0.5 + 0.24;
  collar.position.set(0, 0.44, 0.085);
  sitBody.add(collar);

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), bellMat);
  bell.position.set(0, 0.405, 0.215);
  sitBody.add(bell);

  // Sitting front legs & adorable cream mitten paws resting flush on cushion
  for (const side of [-1, 1]) {
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.088, 0.34, 0.11),
      new THREE.Vector3(side * 0.084, 0.18, 0.175),
      new THREE.Vector3(side * 0.078, 0.045, 0.205),
    ]);
    const leg = new THREE.Mesh(new THREE.TubeGeometry(legCurve, 10, 0.046, 10, false), furMat);
    leg.castShadow = true;
    sitBody.add(leg);

    const pawGeo = new THREE.SphereGeometry(0.052, 12, 8);
    pawGeo.scale(0.95, 0.64, 1.22);
    const paw = new THREE.Mesh(pawGeo, creamMat);
    paw.position.set(side * 0.078, 0.032, 0.232);
    paw.castShadow = true;
    sitBody.add(paw);
  }

  // Articulated Head Helper (reused smoothly for both sitting & napping poses!)
  function buildCatHead(isSleeping: boolean) {
    const head = new THREE.Group();

    // Softly rounded feline cranium with gentle cheek fullness
    const skullGeo = new THREE.SphereGeometry(0.175, 18, 14);
    skullGeo.scale(1.06, 0.94, 0.96);
    const skull = new THREE.Mesh(skullGeo, furMat);
    skull.castShadow = true;
    skull.receiveShadow = true;
    head.add(skull);

    // Subtle classic tabby forehead "M" / crown stripes
    for (const sx of [-0.045, 0, 0.045]) {
      const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.055, 4, 6), darkStripeMat);
      stripe.position.set(sx, 0.125, 0.095 - Math.abs(sx) * 0.3);
      stripe.rotation.set(0.55, 0, sx * 2.5);
      stripe.userData.skipOutline = true;
      head.add(stripe);
    }

    // Plump cream whisker pads & soft chin
    for (const side of [-1, 1]) {
      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 8), creamMat);
      muzzle.scale.set(1.05, 0.82, 0.95);
      muzzle.position.set(side * 0.044, -0.048, 0.142);
      head.add(muzzle);
    }
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), creamMat);
    chin.scale.set(1.1, 0.72, 0.9);
    chin.position.set(0, -0.088, 0.125);
    head.add(chin);

    // Cute soft pink triangular nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), noseMat);
    nose.scale.set(1.18, 0.82, 0.8);
    nose.position.set(0, -0.018, 0.178);
    head.add(nose);

    // Ears with soft peach inner cup (articulated pivots for adorable twitches!)
    const earOuterGeo = new THREE.ConeGeometry(0.072, 0.155, 8);
    earOuterGeo.scale(1.0, 1.0, 0.62);
    const earInnerGeo = new THREE.ConeGeometry(0.044, 0.105, 6);
    earInnerGeo.scale(1.0, 1.0, 0.45);

    const earPivots: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.105, 0.118, 0.01);
      earPivot.rotation.set(0.14, side * 0.18, -side * 0.34);

      const outer = new THREE.Mesh(earOuterGeo, furMat);
      outer.position.y = 0.065;
      outer.castShadow = true;
      earPivot.add(outer);

      const inner = new THREE.Mesh(earInnerGeo, innerEarMat);
      inner.position.set(0, 0.058, 0.02);
      inner.userData.skipOutline = true;
      earPivot.add(inner);

      head.add(earPivot);
      earPivots.push(earPivot);
    }

    // Expressive eyes (bright amber with blinking lids OR peaceful closed curved sleeping arcs!)
    const eyeOpenGroup = new THREE.Group();
    const eyeClosedGroup = new THREE.Group();
    head.add(eyeOpenGroup);
    head.add(eyeClosedGroup);

    const eyeGeo = new THREE.SphereGeometry(0.036, 12, 10);
    eyeGeo.scale(1.0, 1.04, 0.68);
    const pupilGeo = new THREE.SphereGeometry(0.024, 10, 8);
    pupilGeo.scale(0.76, 1.02, 0.68);
    const dotGeo = new THREE.SphereGeometry(0.0085, 6, 6);

    for (const side of [-1, 1]) {
      const iris = new THREE.Mesh(eyeGeo, eyeAmberMat);
      iris.position.set(side * 0.076, 0.024, 0.144);
      iris.rotation.y = side * 0.24;
      eyeOpenGroup.add(iris);

      const pup = new THREE.Mesh(pupilGeo, pupilMat);
      pup.position.set(side * 0.081, 0.024, 0.161);
      pup.rotation.y = side * 0.24;
      eyeOpenGroup.add(pup);

      const glint = new THREE.Mesh(dotGeo, catchlightMat);
      glint.position.set(side * 0.072 + 0.009, 0.036, 0.172);
      glint.userData.skipOutline = true;
      eyeOpenGroup.add(glint);

      // Peaceful smiling closed eye curve (U-arc) for blinking & napping!
      const lidCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.044, 0.022, 0.162),
        new THREE.Vector3(side * 0.078, 0.008, 0.168),
        new THREE.Vector3(side * 0.112, 0.026, 0.152),
      ]);
      const lid = new THREE.Mesh(new THREE.TubeGeometry(lidCurve, 8, 0.007, 5, false), darkStripeMat);
      lid.userData.skipOutline = true;
      eyeClosedGroup.add(lid);
    }

    eyeOpenGroup.visible = !isSleeping;
    eyeClosedGroup.visible = isSleeping;

    // Fine white whiskers on both cheeks (skipOutline = true so they stay crisp & delicate!)
    for (const side of [-1, 1]) {
      for (let w = -1; w <= 1; w++) {
        const wCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.078, -0.044 + w * 0.015, 0.152),
          new THREE.Vector3(side * 0.165, -0.042 + w * 0.026, 0.145),
          new THREE.Vector3(side * 0.235, -0.052 + w * 0.038, 0.122),
        ]);
        const whisk = new THREE.Mesh(new THREE.TubeGeometry(wCurve, 6, 0.0022, 3, false), whiskerMat);
        whisk.userData.skipOutline = true;
        head.add(whisk);
      }
    }

    return { head, earL: earPivots[0], earR: earPivots[1], eyeOpenGroup, eyeClosedGroup };
  }

  const sitHeadRig = buildCatHead(false);
  sitHeadRig.head.position.set(0, 0.56, 0.105);
  sitBody.add(sitHeadRig.head);

  // Articulated curled tabby tail for sitting pose (swishes gracefully behind/beside!)
  const sitTailPivot = new THREE.Group();
  sitTailPivot.position.set(0, 0.085, -0.21);
  sitBody.add(sitTailPivot);

  const sitTailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.14, 0.025, -0.14),
    new THREE.Vector3(0.28, 0.095, -0.04),
    new THREE.Vector3(0.27, 0.185, 0.11),
  ]);
  const sitTailMesh = new THREE.Mesh(new THREE.TubeGeometry(sitTailCurve, 18, 0.036, 9, false), furMat);
  sitTailMesh.castShadow = true;
  sitTailPivot.add(sitTailMesh);
  const sitTailTip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), creamMat);
  sitTailTip.position.set(0.27, 0.185, 0.11);
  sitTailPivot.add(sitTailTip);

  // =========================================================================
  // 4. COZY CURLED NAPPING POSE ("Sleeping Next to the Warm Tank")
  // =========================================================================
  const napGroup = new THREE.Group();
  napGroup.visible = false;
  catRoot.add(napGroup);

  const napBreathGroup = new THREE.Group();
  napGroup.add(napBreathGroup);

  // Curled warm marmalade donut body nestled softly into the woven cushion
  const curlCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.12, 0.16),
    new THREE.Vector3(-0.22, 0.145, 0.02),
    new THREE.Vector3(-0.14, 0.155, -0.17),
    new THREE.Vector3(0.10, 0.148, -0.18),
    new THREE.Vector3(0.22, 0.132, -0.02),
    new THREE.Vector3(0.15, 0.11, 0.14),
  ]);
  const napBodyGeo = new THREE.TubeGeometry(curlCurve, 24, 0.135, 12, false);
  napBodyGeo.scale(1.0, 0.84, 1.0);
  const napBody = new THREE.Mesh(napBodyGeo, furMat);
  napBody.castShadow = true;
  napBody.receiveShadow = true;
  napBreathGroup.add(napBody);

  // Soft center fill pillow so the curled cat body is 100% cozy & solid
  const napCore = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), furMat);
  napCore.scale.set(1.18, 0.68, 1.05);
  napCore.position.set(0.0, 0.115, -0.04);
  napCore.castShadow = true;
  napCore.receiveShadow = true;
  napBreathGroup.add(napCore);

  // Tucked cream paw peeking softly under the chin
  const napPaw = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), creamMat);
  napPaw.scale.set(1.25, 0.56, 1.0);
  napPaw.position.set(-0.04, 0.042, 0.25);
  napGroup.add(napPaw);

  // Peaceful sleeping head tucked snugly on top of the paws
  const napHeadRig = buildCatHead(true);
  napHeadRig.head.position.set(0.04, 0.158, 0.185);
  napHeadRig.head.rotation.set(0.26, -0.42, 0.24);
  napBreathGroup.add(napHeadRig.head);

  // Curled tail tucked snugly around the flank
  const napTailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.17, 0.075, 0.12),
    new THREE.Vector3(0.29, 0.055, 0.18),
    new THREE.Vector3(0.20, 0.048, 0.29),
    new THREE.Vector3(0.06, 0.05, 0.30),
  ]);
  const napTail = new THREE.Mesh(new THREE.TubeGeometry(napTailCurve, 14, 0.036, 8, false), furMat);
  napTail.castShadow = true;
  napGroup.add(napTail);
  const napTailTip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), creamMat);
  napTailTip.position.set(0.06, 0.05, 0.30);
  napGroup.add(napTailTip);

  // =========================================================================
  // 5. FLOATING PURR SPARKLES & SLEEPY MOTES
  // =========================================================================
  const purrMotes: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];
  const sparkleGeo = new THREE.OctahedronGeometry(0.026, 0);
  const purrMat = new THREE.MeshBasicMaterial({ color: '#ff9678', transparent: true, opacity: 0.9 });
  const zzzMat = new THREE.MeshBasicMaterial({ color: '#fff3d2', transparent: true, opacity: 0.72 });

  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(sparkleGeo, i < 6 ? purrMat : zzzMat);
    m.visible = false;
    m.userData.skipOutline = true;
    group.add(m);
    purrMotes.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
  }

  function spawnPurrBurst() {
    for (let i = 0; i < 6; i++) {
      const pm = purrMotes[i];
      pm.life = 1.0;
      pm.mesh.visible = true;
      pm.mesh.position.set(
        catRoot.position.x + (Math.random() - 0.5) * 0.36,
        catRoot.position.y + 0.56 + Math.random() * 0.16,
        catRoot.position.z + (Math.random() - 0.5) * 0.24
      );
      pm.vel.set((Math.random() - 0.5) * 0.16, 0.32 + Math.random() * 0.18, (Math.random() - 0.5) * 0.12);
    }
  }

  // =========================================================================
  // 6. STATE MACHINE: Watching Fish <-> Napping Next to Tank <-> Windowsill
  // =========================================================================
  let activity: CatActivity = 'watching';
  let stateTimer = 34;
  let blinkTimer = 3.2;
  let blinkDur = 0;
  let purrTimer = 0;
  let zzzTimer = 1.2;

  const DESK_WATCH_POS = new THREE.Vector3(matCenter.x, 0.052, matCenter.z);
  const DESK_WATCH_YAW = -Math.PI * 0.62; // Facing left-forward right into the aquarium glass!
  const DESK_NAP_YAW = -Math.PI * 0.45;
  // Sunlit windowsill right side (well clear of succulent pot at x=1.48 and curtain at x=3.94)
  const SILL_POS = new THREE.Vector3(2.74, 1.235, -3.28);
  const SILL_YAW = Math.PI * 0.88; // Facing out the sunlit window, turning head subtly!

  function applyPoseForActivity(next: CatActivity) {
    activity = next;
    if (next === 'watching') {
      sitGroup.visible = true;
      napGroup.visible = false;
      catRoot.position.copy(DESK_WATCH_POS);
      catRoot.rotation.set(0, DESK_WATCH_YAW, 0);
      hitMesh.position.set(0, 0.36, 0.04);
      stateTimer = 32 + Math.random() * 18;
    } else if (next === 'napping') {
      sitGroup.visible = false;
      napGroup.visible = true;
      catRoot.position.copy(DESK_WATCH_POS);
      catRoot.rotation.set(0, DESK_NAP_YAW, 0);
      hitMesh.position.set(0, 0.2, 0.02);
      stateTimer = 36 + Math.random() * 20;
    } else {
      sitGroup.visible = true;
      napGroup.visible = false;
      catRoot.position.copy(SILL_POS);
      catRoot.rotation.set(0, SILL_YAW, 0);
      hitMesh.position.set(0, 0.36, 0.04);
      stateTimer = 26 + Math.random() * 16;
    }
  }

  applyPoseForActivity('watching');

  const _localFish = new THREE.Vector3();
  const _invMat = new THREE.Matrix4();

  return {
    group,
    pickables,
    getActivity() {
      return activity;
    },
    pet() {
      purrTimer = 2.6;
      spawnPurrBurst();
      if (activity === 'windowsill') {
        applyPoseForActivity('watching');
        return { message: 'Marmalade hops down to the cushion to watch the fish!', activity };
      }
      if (activity === 'napping') {
        return { message: 'Marmalade purrs softly in her sleep beside the warm glass', activity };
      }
      return { message: 'Marmalade blinks slowly and purrs while watching your fish!', activity };
    },
    cycleSpot() {
      const order: CatActivity[] = ['watching', 'napping', 'windowsill'];
      const next = order[(order.indexOf(activity) + 1) % order.length];
      applyPoseForActivity(next);
      spawnPurrBurst();
      const labels: Record<CatActivity, string> = {
        watching: 'Marmalade sits beside the tank to watch the fish',
        napping: 'Marmalade curls up for a cozy nap beside the glass',
        windowsill: 'Marmalade hops onto the sunlit windowsill to gaze outside',
      };
      return { message: labels[next], activity: next };
    },
    update(time: number, dt: number, fishTarget: THREE.Vector3 | null) {
      const clampedDt = Math.min(dt, 0.05);

      // Autonomous cozy life cycle
      stateTimer -= clampedDt;
      if (stateTimer <= 0) {
        if (activity === 'watching') {
          applyPoseForActivity(Math.random() < 0.68 ? 'napping' : 'windowsill');
        } else if (activity === 'napping') {
          applyPoseForActivity('watching');
        } else {
          applyPoseForActivity('watching');
        }
      }

      if (purrTimer > 0) purrTimer = Math.max(0, purrTimer - clampedDt);

      // Gentle breathing & idle animation
      if (activity === 'napping') {
        const breath = 1.0 + Math.sin(time * 1.45) * 0.028;
        napBreathGroup.scale.set(1.0 + (breath - 1) * 0.45, breath, 1.0 + (breath - 1) * 0.45);
        napHeadRig.earL.rotation.z = 0.34 + Math.sin(time * 0.7) * 0.04;
        napHeadRig.earR.rotation.z = -0.34 - Math.cos(time * 0.8) * 0.04;

        // Occasional tiny dreamy rising mote while napping
        zzzTimer -= clampedDt;
        if (zzzTimer <= 0) {
          zzzTimer = 2.6 + Math.random() * 1.6;
          for (let i = 6; i < purrMotes.length; i++) {
            const zm = purrMotes[i];
            if (zm.life <= 0) {
              zm.life = 1.0;
              zm.mesh.visible = true;
              zm.mesh.position.set(
                catRoot.position.x + 0.04,
                catRoot.position.y + 0.34,
                catRoot.position.z + 0.16
              );
              zm.vel.set(0.05, 0.16, 0.02);
              break;
            }
          }
        }
      } else {
        // Sitting: soft breathing, slow blinks, ear twitches, tail swish, and REAL fish tracking!
        const breath = 1.0 + Math.sin(time * 1.9) * 0.015;
        sitBody.scale.set(1.0, breath, 1.0);

        // Slow affectionate blinks (or happy squint while being petted!)
        blinkTimer -= clampedDt;
        if (blinkTimer <= 0) {
          blinkDur = 0.24;
          blinkTimer = 3.6 + Math.random() * 4.2;
        }
        if (blinkDur > 0) blinkDur -= clampedDt;
        const eyesClosed = blinkDur > 0 || purrTimer > 1.2;
        sitHeadRig.eyeOpenGroup.visible = !eyesClosed;
        sitHeadRig.eyeClosedGroup.visible = eyesClosed;

        // Smooth head tracking toward a passing fish inside the tank (or gentle outdoor gaze on sill)
        let targetYaw = Math.sin(time * 0.45) * 0.22;
        let targetPitch = -0.06 + Math.sin(time * 0.32) * 0.08;
        if (activity === 'watching' && fishTarget) {
          catRoot.updateMatrixWorld(true);
          _invMat.copy(catRoot.matrixWorld).invert();
          _localFish.copy(fishTarget).applyMatrix4(_invMat);
          const dx = _localFish.x;
          const dy = _localFish.y - 0.56;
          const dz = Math.max(0.25, _localFish.z);
          targetYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.62, 0.62);
          targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.35, 0.28);
        } else if (activity === 'windowsill') {
          targetYaw = Math.sin(time * 0.38) * 0.42;
          targetPitch = -0.14 + Math.cos(time * 0.29) * 0.1;
        }

        const purrTilt = purrTimer > 0 ? Math.sin(time * 5.2) * 0.16 : Math.sin(time * 0.7) * 0.04;
        sitHeadRig.head.rotation.y = THREE.MathUtils.lerp(sitHeadRig.head.rotation.y, targetYaw, clampedDt * 3.2);
        sitHeadRig.head.rotation.x = THREE.MathUtils.lerp(sitHeadRig.head.rotation.x, targetPitch, clampedDt * 3.2);
        sitHeadRig.head.rotation.z = THREE.MathUtils.lerp(sitHeadRig.head.rotation.z, purrTilt, clampedDt * 4.5);

        // Curious ear twitches
        const twitch = Math.pow(Math.max(0, Math.sin(time * 1.15)), 14) * 0.18;
        sitHeadRig.earL.rotation.z = 0.34 + twitch;
        sitHeadRig.earR.rotation.z = -0.34 - Math.pow(Math.max(0, Math.cos(time * 0.92)), 16) * 0.16;

        // Expressive swishing tabby tail (slightly livelier when watching fish!)
        const tailSpeed = activity === 'watching' ? 1.55 : 0.95;
        const tailAmp = activity === 'watching' ? 0.24 : 0.14;
        sitTailPivot.rotation.y = Math.sin(time * tailSpeed) * tailAmp;
        sitTailPivot.rotation.x = Math.cos(time * tailSpeed * 0.7) * 0.06;
      }

      // Update floating purr sparkles & sleepy motes
      for (const pm of purrMotes) {
        if (pm.life <= 0) continue;
        pm.life -= clampedDt * 0.65;
        if (pm.life <= 0) {
          pm.mesh.visible = false;
          continue;
        }
        pm.mesh.position.addScaledVector(pm.vel, clampedDt);
        pm.mesh.position.x += Math.sin(time * 4.0 + pm.life * 6.0) * 0.002;
        pm.mesh.rotation.y += clampedDt * 3.0;
        const sc = Math.sin(pm.life * Math.PI) * 1.15;
        pm.mesh.scale.setScalar(Math.max(0.01, sc));
      }
    },
  };
}
