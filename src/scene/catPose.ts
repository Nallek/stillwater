import * as THREE from 'three';
import { sculptRest } from './catRest';

const V = THREE.Vector3, Q = THREE.Quaternion;
const { clamp, smoothstep, lerp } = THREE.MathUtils;

// Author the rig directly against the coat in bind space, in millimetres.
// +Z points noseward. The imported animation's joint axes alternate along
// the spine and its hind ankles are several centimetres outside the feet.
const v = (x: number, y: number, z: number) => new V(x, y, z);
const spine = [-135, -90, -45, 0, 45, 90, 135].map(z => v(0, 198, z));
const neck = [v(0, 232, 184), v(0, 259, 210), v(0, 289, 242)];
const tail = [
  v(0, 229, -181), v(0, 230, -215), v(0, 220, -250), v(0, 190, -275),
  v(0, 161, -305), v(0, 138, -334), v(0, 119, -362), v(0, 108, -391), v(0, 104, -410),
];
function leg(side: number, front: boolean) {
  return front
    ? [v(34 * side, 185, 155), v(34 * side, 115, 131), v(29 * side, 32, 139), v(28 * side, 13, 150)]
    : [v(35 * side, 190, -137), v(37 * side, 119, -99), v(26 * side, 77, -179), v(24 * side, 13, -161)];
}
const limbs = [leg(1, true), leg(-1, true), leg(1, false), leg(-1, false)];
const torso = [...spine, ...neck];
const HEAD = torso.length - 1, TAIL = torso.length, LEGS = TAIL + tail.length;
const bind = [...torso, ...tail, ...limbs.flat()];

function weighCoat(geometry: THREE.BufferGeometry) {
  const pos = geometry.attributes.position;
  const ids = new THREE.Uint16BufferAttribute(new Uint16Array(pos.count * 4), 4);
  const mix = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 4), 4);
  const point = new V(), weights = new Float32Array(bind.length);
  const order = bind.map((_, i) => i);
  const smooth = (x: number, a: number, b: number) => smoothstep(x, a, b);
  for (let i = 0; i < pos.count; i++) {
    point.fromBufferAttribute(pos, i).multiplyScalar(1000);
    const { x, y, z } = point;
    weights.fill(0);
    const head = smooth(z + .56 * (y - 240), 205, 243) * smooth(y, 202, 241);
    // Keep the hocks separate from the tail even where they overlap in profile.
    const plume = (1 - smooth(z, -221, -179)) * smooth(y, 97, 168);
    const tailWeight = z < -222 ? 1 : plume;
    const front = z > 0;
    const limb = (front ? 0 : 2) + (x > 0 ? 0 : 1);
    const limbWeight = (1 - head - tailWeight) * (1 - smooth(y, 124, 204))
      * (1 - smooth(y, 100, 153) * (1 - smooth(Math.abs(x), 12, 41)))
      * (front ? smooth(z, 55, 106) : smooth(-z, 45, 101));
    const trunk = Math.max(0, 1 - head - tailWeight - limbWeight);

    if (trunk > 0) {
      const along = clamp((z + 135) / 45, 0, 6) + clamp((z - 135 + (y - 203) * .49) / 49, 0, 3);
      for (let k = 0; k <= HEAD; k++) {
        const distance = Math.abs(k - along);
        weights[k] += trunk * (distance < 1 ? (4 - 6 * distance ** 2 + 3 * distance ** 3) / 6 :
          distance < 2 ? (2 - distance) ** 3 / 6 : 0);
      }
    }
    weights[HEAD] += head;
    if (tailWeight > 0) {
      for (let k = 0; k < tail.length - 1; k++) {
        if (z >= tail[k + 1].z || k === tail.length - 2) {
          const t = clamp((z - tail[k].z) / (tail[k + 1].z - tail[k].z), 0, 1);
          weights[TAIL + k] = tailWeight * (1 - t);
          weights[TAIL + k + 1] = tailWeight * t;
          break;
        }
      }
    }
    if (limbWeight > 0) {
      const base = LEGS + 4 * limb;
      // The raised feline heel sits well above the toe pads. Blend along
      // the angled shin and keep the front of each hind paw on the pad.
      const elbow = front ? smooth(y, 91, 145) : smooth(y + .22 * (z + 119), 91, 148);
      const wrist = front ? smooth(y, 22, 49) : smooth(y, 54, 99);
      const toes = front ? smooth(y, 8, 23) : smooth(y + .045 * (z + 161), 7, 43);
      weights[base] = limbWeight * elbow;
      weights[base + 1] = limbWeight * (wrist - elbow);
      weights[base + 2] = limbWeight * (toes - wrist);
      weights[base + 3] = limbWeight * (1 - toes);
    }
    order.sort((a, b) => weights[b] - weights[a] || a - b);
    const [a, b, c, d] = order;
    const sum = weights[a] + weights[b] + weights[c] + weights[d];
    ids.setXYZW(i, a, b, c, d);
    mix.setXYZW(i, weights[a] / sum, weights[b] / sum, weights[c] / sum, weights[d] / sum);
  }
  geometry.setAttribute('skinIndex', ids);
  geometry.setAttribute('skinWeight', mix);
}

export interface Posture {
  sit: number; lie: number; curl: number; roll: number;
  stride: number; phase: number; turn: number;
  forward: number; lateral: number; push: number;
  crouch: number; flight: number; jumpPitch: number;
  yaw: number; pitch: number; purr: number;
  wall?: number; edge?: number;
  ground?: (x: number, z: number) => number;
}

// One shared palette of model-space transforms. Independent targets for
// the four feet let the spine breathe without moving the pads on the floor.
export function rigPotato(source: THREE.Group, coat: THREE.Texture) {
  source.updateMatrixWorld(true);
  const group = new THREE.Group();
  const joints = bind.map((p, i) => {
    const joint = new THREE.Bone();
    joint.name = 'Potato_' + i;
    joint.position.copy(p).multiplyScalar(.001);
    group.add(joint);
    return joint;
  });
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(joints);
  const body = source.getObjectByName('Ginger002_1') as THREE.SkinnedMesh;
  const eyes = source.getObjectByName('Ginger002') as THREE.SkinnedMesh;
  const hair = source.getObjectByName('hair') as THREE.Mesh;
  const whiskers = hair.geometry.applyMatrix4(hair.matrixWorld);
  whiskers.translate(0, -.289, -.242);
  hair.position.setScalar(0);
  hair.rotation.set(0, 0, 0);
  hair.scale.setScalar(1);
  hair.material = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, color: 0xffefd5, roughness: .7, transparent: true, opacity: .78, depthWrite: false,
  });
  hair.userData.skipOutline = true;
  joints[HEAD].add(hair);
  // The coat is wound inside out in this asset. Reverse its triangles and
  // normals once so the outer fur occludes the eyes and far-side legs.
  const index = body.geometry.index!;
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 2));
    index.setX(i + 2, first);
  }
  for (const normals of [body.geometry.attributes.normal, ...(body.geometry.morphAttributes.normal ?? [])]) {
    for (let i = 0; i < normals.count; i++)
      normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
  }
  weighCoat(body.geometry);
  joints[HEAD].scale.setScalar(1.075);
  const eyeIndex = eyes.geometry.attributes.skinIndex;
  const eyeWeight = eyes.geometry.attributes.skinWeight;
  for (let i = 0; i < eyeIndex.count; i++) {
    eyeIndex.setXYZW(i, HEAD, 0, 0, 0);
    eyeWeight.setXYZW(i, 1, 0, 0, 0);
  }
  for (const mesh of [body, eyes]) {
    const mat = new THREE.MeshStandardMaterial({ map: coat, roughness: mesh === body ? .86 : .16 });
    mesh.material = mat;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
  }

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const at = (i: number, p: THREE.Vector3, q: THREE.Quaternion) => {
    joints[i].position.copy(p).multiplyScalar(.001);
    joints[i].quaternion.copy(q);
  };
  const direction = new V(), tangent = new V(), step = new V(), axis = new V();
  const arc = new Q(), swing = new Q(), half = new Q();
  const spinePos = new V(), previous = new Q(), rotation = new Q();
  const shoulder = new V(), rump = new V(), head = new V();
  const rear = new Q(), chest = new Q(), tilt = new Q();
  const bend = new V(), foot = new V(), wrist = new V(), joint = new V();
  const frame = new Q(), palm = new Q(), inverse = new Q(), hipTilt = new Q();
  const base = new V(), tip = new V(), tailQ = new Q();

  let rest: Record<string, number> | undefined;
  let breathPhase = 0, lastTime = 0;
  function pose(p: Posture, time: number) {
    const { phase, stride, crouch, flight, purr } = p;
    // Ease the endpoints without changing the controller's timing on a reversal.
    // The haunches settle before the chest. Reverse the same contact
    // sequence on rising, with a short forward rock over the front pads.
    const seat = smoothstep(p.sit, .29, .965);
    const lie = smoothstep(p.lie, .115, .96);
    const sit = seat * (1 - lie);
    const curl = smoothstep(p.curl, 0, 1);
    const roll = smoothstep(p.roll, 0, 1);
    const rollHip = smoothstep(p.roll, .11, 1);
    const leanIn = smoothstep(p.sit, 0, .30) * (1 - smoothstep(p.sit, .34, .84));
    const brace = Math.sin(p.lie * Math.PI);
    const hindStep = (p.sit - .065) / .64;
    const balance = Math.sin(Math.PI * 2 * smoothstep(hindStep, 0, 1));
    const braceShift = Math.sin(Math.PI * 2 * smoothstep(p.lie, 0, .72));
    const rock = Math.sin(Math.PI * roll);
    const blinkTime = (time + .24 * Math.sin(.9 * time)) % 5.74;
    const blink = Math.max(curl,
      smoothstep(blinkTime, 0, .085) * (1 - smoothstep(blinkTime, .12, .30)),
      .74 * purr);
    for (const mesh of [eyes, body]) {
      const morphs = mesh.morphTargetInfluences!;
      morphs[0] = blink;
      morphs[1] = .8 * p.yaw;
      morphs[2] = curl * .41 + .72 * Math.exp(-(((time % 7.1) - 4.11) ** 2) / .016);
    }
    breathPhase += Math.min(.05, Math.max(0, time - lastTime)) * (1.87 - lie * .41);
    lastTime = time;
    const breath = Math.sin(breathPhase) + purr * .16 * Math.sin(time * 28);
    const sway = Math.sin(phase * 2 * Math.PI) * stride;
    const bob = -Math.cos(phase * 4 * Math.PI) * stride;
    const rollAngle = 2.41 * roll;
    const flat = lie - curl - roll;
    if (rest) {
      const shapes = body.morphTargetInfluences!;
      const loaded = smoothstep(seat, .48, .89);
      shapes[rest.sit] = loaded * (1 - lie);
      shapes[rest.perch] = flat;
      shapes[rest.nap] = curl;
      shapes[rest.fold] = smoothstep(seat, 0, .38) * (1 - loaded);
    }
    const stand = 1 - seat;
    const push = p.push * smoothstep(p.sit, .42, .81);
    const settle = Math.sin(Math.PI * smoothstep(p.sit, .74, 1)) * (1 - p.push);
    const ribHeight = 195 - 132 * seat + 21 * lie - 10 * curl - 71 * crouch
      - 8 * leanIn + 3 * bob + 6 * roll + 10 * rock - 5 * flat + 7 * stand - 4 * settle;
    const rootZ = -135 + 43 * seat - 7 * lie + 6 * curl - 37 * roll + 7 * flat
      + 18 * leanIn - 6 * brace + 12 * push;
    const spineBend = -1.55 * curl;
    tilt.setFromEuler(euler.set(0, 0, rollAngle));
    hipTilt.setFromEuler(euler.set(0, 0, 2.41 * rollHip));
    rump.set(6 * sway - 9 * balance + 14 * curl - 17 * rock, ribHeight, rootZ);
    spinePos.copy(rump);

    // Smoothly integrate the tangent of the back from sacrum to chest.
    for (let i = 0; i < spine.length; i++) {
      const u = i / (spine.length - 1);
      const lean = .026 * stand + .041 * push + sit * (-.753 + .408 * u) + .037 * leanIn + .025 * brace - .023 * flat
        - .010 * breath * u + p.jumpPitch * (1 - 2 * u);
      const yaw = spineBend * (1 - 1.93 * u) + .052 * sway * (1 - 2 * u) - .045 * u * braceShift;
      rotation.setFromEuler(euler.set(lean, yaw, .038 * sway * (1 - 2 * u)))
        .premultiply(half.copy(hipTilt).slerp(tilt, u));
      if (i > 0) {
        half.copy(previous).slerp(rotation, .5);
        spinePos.add(step.set(0, 0, 45).applyQuaternion(half));
      } else rear.copy(rotation);
      // The rib cage spreads slightly as her weight settles onto the mat.
      joints[i].scale.set(1 + .11 * curl + .07 * sit + breath * .007, 1 - .13 * curl, 1);
      at(i, spinePos, rotation);
      // Soften the abdominal line into the cushion between two supporting
      // pairs of legs, easing the load onto the side as she rolls over.
      const contact = Math.sin(Math.PI * u) ** 2;
      joints[i].position.y -= .001 * contact * (14 * lie - 12 * roll + 4 * rock);
      previous.copy(rotation);
    }
    chest.copy(rotation);
    shoulder.copy(spinePos);
    const yawn = .07 * roll;
    const yaw = 1.77 * curl;
    const nod = .54 * curl + .49 * (lie - curl) - .39 * sit + .25 * crouch + yawn
      + .15 * leanIn + .12 * brace + .16 * push;
    for (let i = 0; i < neck.length; i++) {
      const k = spine.length + i;
      rotation.setFromEuler(euler.set(nod + .23 * p.pitch, yaw + i * .50 * curl + .38 * p.yaw, 0)).premultiply(tilt);
      step.subVectors(bind[k], bind[k - 1]).applyQuaternion(rotation);
      spinePos.addScaledVector(step, 1 - .12 * sit - .22 * curl - .19 * roll);
      if (i === 2) {
        rotation.setFromEuler(euler.set(
          p.pitch + .42 * curl + .16 * roll + .015 * breath - .14 * purr
          + .104 * leanIn + .12 * brace - .054 * Math.sin(Math.PI * seat) + .12 * push + .043 * settle,
          p.yaw + 2.33 * curl - .61 * roll,
          .1 * purr + .05 * Math.sin(time * .73) * (1 - lie) - .34 * curl - .96 * roll
        )).premultiply(tilt);
        spinePos.y -= 12 * roll;
        head.copy(spinePos);
      }
      at(k, spinePos, rotation);
    }

    // Foot height follows the desk and the raised edge of the cushion.
    for (let n = 0; n < 4; n++) {
      const front = n < 2, side = n % 2 === 0 ? 1 : -1;
      const start = LEGS + 4 * n;
      const pts = limbs[n];
      const pivot = front ? shoulder : rump;
      const heading = front ? chest : rear;
      const origin = front ? spine[6] : spine[0];
      frame.setFromEuler(euler.set(0, (front ? 2.32 : -1.23) * curl, 0)).premultiply(front ? tilt : hipTilt);
      joint.subVectors(pts[0], origin).applyQuaternion(heading).add(pivot);

      // Four footfalls per cycle. The grounded half moves backward by the
      // distance travelled. The recovery arc lifts, passes and reaches.
      const t = (phase + (front ? 0 : .23) + (side < 0 ? .5 : 0)) % 1;
      const pass = clamp((t - .61) / .39, 0, 1);
      const swingLift = Math.sin(Math.PI * pass) ** 2;
      const reach = (.5 - t / .61 + smoothstep(pass, 0, 1) / .61) * stride;
      // Sweep an arc around the body in a pivot, rather than walking
      // forward while the whole cat rotates under her feet.
      const steer = reach * .396 * p.turn;
      const advance = reach * 105 * p.forward;
      const lift = swingLift * stride * (front ? 28 : 25) * (1 - .35 * Math.abs(p.turn));
      // Re-seat the hind feet one at a time under the pelvis. The wrists
      // stay planted while sitting, then reach separately to lie down.
      const startStep = side > 0 ? 0 : .5;
      const place = smoothstep(front ? p.lie / .72 : hindStep, startStep, startStep + .5);
      const arcLift = Math.sin(Math.PI * place) * (front ? 17 : 21);
      const onBack = front ? roll : rollHip;
      const spread = front ? 31 + 5 * place - 13 * curl - 8 * roll
        : 28 + 10 * place - (13 - 5 * side) * curl + 6 * rollHip;
      const padZ = front ? 150 + 104 * place - 18 * roll : -161 + 135 * place - 13 * rollHip;
      const toeY = 14 + lift + arcLift + flight * (front ? 50 : 63);
      const rollPaw = front ? 32 + side * 9 + purr * 12 * Math.sin(time * 7 + side) : 42 + side * 10;
      // Targets at rest live in mat space, independent of the breathing spine.
      // Blend into body space for the lateral curl and belly-up stretch.
      const padX = side * spread;
      const stepX = padX * Math.cos(steer) + padZ * Math.sin(steer) + reach * 84 * p.lateral;
      const dz = padZ * Math.cos(steer) - padX * Math.sin(steer);
      foot.set(side * Math.max(9, side * stepX), toeY, dz + advance + flight * (front ? 103 : -102));
      inverse.copy(frame).invert();
      if (curl || onBack) {
        // Keep each ankle clear of its hip on the way over. A fully closed
        // leg would leave no stable direction for the knee to bend into.
        const localZ = front ? 58 - (7 + side * 15) * roll
          : 66 - (12 - 4 * side) * curl - (84 + side * 13) * rollHip;
        step.set(padX, toeY - ribHeight - rollPaw * onBack, localZ);
        if (front && curl) {
          // The two sides of a curled ribcage follow different arcs.
          // Bring each wrist just ahead of its own rotating shoulder.
          tangent.subVectors(joint, pivot).applyQuaternion(inverse);
          step.x = tangent.x + side * 4;
          step.z = tangent.z + 56;
        }
        step.applyQuaternion(frame).add(pivot);
        foot.lerp(step, smoothstep(curl + onBack, 0, .34));
      }
      const support = (p.ground?.(foot.x, foot.z) ?? 0) * (1 - smoothstep(onBack, 0, .49));
      foot.y = Math.max(foot.y, 14) + support;
      // Fold each heel back on its own step before the pelvis comes down.
      const flex = front ? -.87 * lie + 1.76 * roll
        : -.7 * place - .335 * seat - .035 * flat + 1.115 * rollHip + .24 * reach * p.forward;
      palm.setFromEuler(euler.set(flex + .42 * flight, steer, 0)).premultiply(frame);
      wrist.subVectors(pts[2], pts[3]).applyQuaternion(palm).add(foot);
      wrist.y = Math.max(wrist.y, 21 + support);

      // Solve the knee in a sagittal plane attached to the pelvis. Project
      // each link onto that plane after allowing for the lateral knee track.
      // The signed perpendicular stays continuous when the hock passes the hip.
      direction.subVectors(wrist, joint).applyQuaternion(inverse);
      const dx = direction.x;
      const track = .53 * dx + side * (front ? 3 + 6 * lie : 1 + 16 * seat - 4 * rollHip);
      const upper = Math.sqrt(Math.max(1, pts[0].distanceToSquared(pts[1]) - track * track));
      const lower = Math.sqrt(Math.max(1, pts[1].distanceToSquared(pts[2]) - (dx - track) ** 2));
      const length = Math.max(.001, Math.hypot(direction.y, direction.z));
      direction.set(0, direction.y / length, direction.z / length);
      const limit = upper + lower;
      const slack = 13;
      const soft = length < limit - slack ? length :
        limit - slack * Math.exp((limit - slack - length) / slack);
      const d = clamp(soft, Math.abs(upper - lower) + 2, limit - .4);
      const along = (upper * upper - lower * lower + d * d) / (2 * d);
      axis.set(0, direction.z, -direction.y);
      const offset = Math.sqrt(Math.max(0, upper * upper - along * along));
      bend.copy(direction).multiplyScalar(along + (length - d) * .5)
        .addScaledVector(axis, front ? -offset : offset);
      bend.x = track;
      bend.applyQuaternion(frame).add(joint);
      bend.y = Math.max(bend.y, (front ? 22 : 28) + support);
      for (let i = 0; i < 2; i++) {
        const a = i ? bend : joint, b = i ? wrist : bend;
        tangent.subVectors(pts[i + 1], pts[i]).normalize().applyQuaternion(frame);
        direction.subVectors(b, a).normalize();
        swing.setFromUnitVectors(tangent, direction).multiply(frame);
        at(start + i, a, swing);
      }
      at(start + 2, wrist, palm);
      palm.setFromEuler(euler.set(.58 * onBack + .34 * flight + .32 * swingLift * stride, steer, 0)).premultiply(frame);
      at(start + 3, foot, palm);
    }

    // Follow through from the pelvis to the tip. Only a small ripple
    // reaches the tip during a nap, with a larger sweep while walking.
    base.subVectors(tail[0], spine[0]).applyQuaternion(rear).add(rump);
    base.y = Math.max(29, base.y);
    const wrap = smoothstep(p.sit, .19, 1);
    for (let i = 0; i < tail.length; i++) {
      const u = i / (tail.length - 1);
      const flick = Math.sin(1.47 * time - u * 2.5) * (.35 - .28 * lie + .14 * purr);
      const a = -wrap * (1.21 + 2.38 * u) - curl * (.59 + .82 * u) + flick * u;
      const lift = Math.max(p.wall ?? 0, p.edge ?? 0);
      const h = lerp(lerp(-.72 + .46 * u + .96 * stride + .3 * Math.sin(time * .91 - u) * u,
        1.62 - .12 * u, lift), -(1.26 - .91 * sit - .46 * roll) * Math.exp(-2 * u), wrap);
      const end = Math.min(i + 1, tail.length - 1);
      const begin = end - 1;
      tangent.subVectors(tail[end], tail[begin]);
      direction.set(-Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
      tip.copy(base).addScaledVector(direction, tangent.length());
      tip.y = Math.max(23, tip.y);
      // Decompose yaw and elevation. A shortest-vector rotation would
      // flip the fur when the tip curls past the direction of the snout.
      const elevation = Math.atan2(tip.y - base.y, Math.hypot(tip.x - base.x, tip.z - base.z));
      arc.setFromEuler(euler.set(elevation - Math.atan2(tangent.y, -tangent.z), a, 0));
      if (i > 0) arc.slerp(tailQ, .36);
      at(TAIL + i, base, arc);
      tailQ.copy(arc);
      base.copy(tip);
    }
  }
  rest = sculptRest(body, name => {
    pose({
      sit: name === 'fold' ? .59 : 1, lie: name === 'sit' || name === 'fold' ? 0 : 1,
      curl: name === 'nap' ? 1 : 0, roll: 0,
      stride: 0, phase: 0, turn: 0, forward: 0, lateral: 0, push: 0,
      crouch: 0, flight: 0, jumpPitch: 0, yaw: 0, pitch: 0, purr: 0,
    }, 0);
    group.updateMatrixWorld(true);
  });
  const pads = limbs.map((_, i) => joints[LEGS + i * 4 + 3].position);
  return { group, pose, head, pads, pelvis: joints[0].position, chest: joints[6].position };
}
