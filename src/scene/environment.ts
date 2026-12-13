import * as THREE from 'three';
import { createSketchbookPageTexture, createWoodTexture } from './textures';

export interface EnvironmentRig {
  group: THREE.Group;
  deskCausticUniforms: {
    uTime: { value: number };
    uIntensity: { value: number };
    uColor: { value: THREE.Color };
  };
  lampLight: THREE.PointLight;
  lampBulbMat: THREE.MeshStandardMaterial;
}

export function createEnvironment(): EnvironmentRig {
  const group = new THREE.Group();
  const woodTex = createWoodTexture();

  const deskMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.72,
    metalness: 0.02,
  });

  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.34, 6.2), deskMat);
  deskTop.position.set(-0.35, -0.17, -0.2);
  deskTop.receiveShadow = true;
  deskTop.castShadow = true;
  group.add(deskTop);

  const deskLip = new THREE.Mesh(new THREE.BoxGeometry(10.56, 0.08, 6.26), deskMat);
  deskLip.position.set(-0.35, -0.04, -0.2);
  deskLip.receiveShadow = true;
  group.add(deskLip);

  const underMat = new THREE.MeshStandardMaterial({
    color: '#6e492b',
    roughness: 0.85,
  });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.65, 5.4), underMat);
  apron.position.set(-0.35, -0.66, -0.2);
  group.add(apron);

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
    roughness: 0.78,
  });

  const windowGroup = new THREE.Group();
  windowGroup.position.set(2.45, 2.75, -3.48);

  const paneMat = new THREE.MeshBasicMaterial({ color: '#fff8e8' });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.1), paneMat);
  windowGroup.add(pane);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, 0.36), frameMat);
  sill.position.set(0, -1.6, 0.14);
  sill.castShadow = true;
  sill.receiveShadow = true;
  windowGroup.add(sill);

  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.25, 0.18), frameMat);
  frameLeft.position.set(-1.35, 0, 0.06);
  windowGroup.add(frameLeft);

  const frameRight = frameLeft.clone();
  frameRight.position.x = 1.35;
  windowGroup.add(frameRight);

  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.16, 0.18), frameMat);
  frameTop.position.set(0, 1.56, 0.06);
  windowGroup.add(frameTop);

  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.1, 0.1), frameMat);
  mullionV.position.set(0, 0, 0.05);
  windowGroup.add(mullionV);

  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, 0.1), frameMat);
  mullionH.position.set(0, 0.18, 0.05);
  windowGroup.add(mullionH);
  group.add(windowGroup);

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
        vec2 i = p;
        float c = 0.0;
        for (int n = 0; n < 3; n++) {
          float fn = float(n + 1);
          i = p + vec2(
            cos(t * 0.65 * fn - i.x * 1.4) + sin(t * 0.45 + i.y * 1.6),
            sin(t * 0.55 * fn - i.y * 1.5) + cos(t * 0.5 + i.x * 1.3)
          );
          c += 1.0 / length(vec2(p.x / (sin(i.x + t * 0.4) * 0.9 + 1.25), p.y / (cos(i.y + t * 0.35) * 0.9 + 1.25)));
        }
        c /= 3.0;
        return pow(clamp(c * 0.28, 0.0, 1.0), 3.2);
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

  const bookGroup = new THREE.Group();
  bookGroup.position.set(-2.35, 0.025, 0.72);
  bookGroup.rotation.y = 0.36;

  const coverMat = new THREE.MeshStandardMaterial({ color: '#586954', roughness: 0.88 });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.032, 0.86), coverMat);
  cover.castShadow = true;
  cover.receiveShadow = true;
  bookGroup.add(cover);

  const pageTex = createSketchbookPageTexture();
  const pageMat = new THREE.MeshStandardMaterial({ map: pageTex, roughness: 0.92 });
  const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.044, 0.8), pageMat);
  pageBlock.position.y = 0.024;
  pageBlock.castShadow = true;
  pageBlock.receiveShadow = true;
  bookGroup.add(pageBlock);

  const pencilGroup = new THREE.Group();
  pencilGroup.position.set(0.76, 0.024, 0.14);
  pencilGroup.rotation.y = 0.22;
  const pencilBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6),
    new THREE.MeshStandardMaterial({ color: '#d6a45c', roughness: 0.7 })
  );
  pencilBody.rotation.x = Math.PI * 0.5;
  pencilBody.castShadow = true;
  pencilGroup.add(pencilBody);

  const pencilTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.022, 0.09, 6),
    new THREE.MeshStandardMaterial({ color: '#ead2ad', roughness: 0.78 })
  );
  pencilTip.rotation.x = Math.PI * 0.5;
  pencilTip.position.z = 0.405;
  pencilGroup.add(pencilTip);

  const pencilLead = new THREE.Mesh(
    new THREE.ConeGeometry(0.008, 0.032, 6),
    new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.6 })
  );
  pencilLead.rotation.x = Math.PI * 0.5;
  pencilLead.position.z = 0.445;
  pencilGroup.add(pencilLead);
  bookGroup.add(pencilGroup);

  group.add(bookGroup);

  const mugGroup = new THREE.Group();
  mugGroup.position.set(-2.35, 0.0, -0.68);
  const mugMat = new THREE.MeshStandardMaterial({
    color: '#efe5d1',
    roughness: 0.48,
    metalness: 0.02,
  });
  const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.48, 22), mugMat);
  mugBody.position.y = 0.24;
  mugBody.castShadow = true;
  mugBody.receiveShadow = true;
  mugGroup.add(mugBody);

  const mugRim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.022, 10, 24), mugMat);
  mugRim.rotation.x = Math.PI * 0.5;
  mugRim.position.y = 0.475;
  mugGroup.add(mugRim);

  const tea = new THREE.Mesh(
    new THREE.CircleGeometry(0.21, 20),
    new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.22 })
  );
  tea.rotation.x = -Math.PI * 0.5;
  tea.position.y = 0.42;
  mugGroup.add(tea);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.028, 10, 18, Math.PI * 1.1), mugMat);
  handle.position.set(-0.24, 0.25, 0);
  handle.rotation.z = Math.PI * 0.5;
  handle.castShadow = true;
  mugGroup.add(handle);
  group.add(mugGroup);

  const potGroup = new THREE.Group();
  potGroup.position.set(-3.15, 0.0, -1.65);

  const potMat = new THREE.MeshStandardMaterial({ color: '#c4724e', roughness: 0.8 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.23, 0.48, 20), potMat);
  pot.position.y = 0.24;
  pot.castShadow = true;
  pot.receiveShadow = true;
  potGroup.add(pot);

  const potLip = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.34, 0.09, 20), potMat);
  potLip.position.y = 0.46;
  potLip.castShadow = true;
  potGroup.add(potLip);

  const soil = new THREE.Mesh(
    new THREE.CircleGeometry(0.29, 16),
    new THREE.MeshStandardMaterial({ color: '#473324', roughness: 0.95 })
  );
  soil.rotation.x = -Math.PI * 0.5;
  soil.position.y = 0.47;
  potGroup.add(soil);

  const leafMat = new THREE.MeshStandardMaterial({
    color: '#5a8a4b',
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.3;
    const tilt = 0.35 + (i % 3) * 0.22;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), leafMat);
    leaf.scale.set(0.7, 1.55, 0.16);
    leaf.position.set(Math.cos(ang) * 0.18, 0.66 + (i % 2) * 0.08, Math.sin(ang) * 0.18);
    leaf.rotation.set(Math.sin(ang) * tilt, -ang, -Math.cos(ang) * tilt);
    leaf.castShadow = true;
    potGroup.add(leaf);
  }
  group.add(potGroup);

  const lampGroup = new THREE.Group();
  lampGroup.position.set(2.25, 0.0, -1.55);
  lampGroup.rotation.y = -0.62;

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#b58d52',
    roughness: 0.38,
    metalness: 0.58,
  });
  const shadeMat = new THREE.MeshStandardMaterial({
    color: '#4c6556',
    roughness: 0.6,
    metalness: 0.12,
  });

  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.09, 20), brassMat);
  lampBase.position.y = 0.045;
  lampBase.castShadow = true;
  lampGroup.add(lampBase);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0),
    new THREE.Vector3(0.05, 1.35, -0.08),
    new THREE.Vector3(-0.18, 2.35, 0.28),
    new THREE.Vector3(-0.62, 2.68, 0.72),
  ]);
  const lampStem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 24, 0.028, 10, false), brassMat);
  lampStem.castShadow = true;
  lampGroup.add(lampStem);

  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.34, 20, 1, true), shadeMat);
  shade.position.set(-0.74, 2.52, 0.84);
  shade.rotation.z = 0.38;
  shade.rotation.x = 0.25;
  shade.castShadow = true;
  lampGroup.add(shade);

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: new THREE.Color('#ffca72'),
    emissiveIntensity: 0.15,
    roughness: 0.3,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), lampBulbMat);
  bulb.position.set(-0.78, 2.42, 0.88);
  lampGroup.add(bulb);

  const lampLight = new THREE.PointLight('#ffcf86', 0.0, 9.0, 1.4);
  lampLight.position.set(-0.82, 2.32, 0.92);
  lampGroup.add(lampLight);

  group.add(lampGroup);

  return {
    group,
    deskCausticUniforms,
    lampLight,
    lampBulbMat,
  };
}
