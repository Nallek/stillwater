import * as THREE from 'three';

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
    : [v(35 * side, 190, -137), v(34 * side, 119, -106), v(26 * side, 54, -178), v(24 * side, 13, -161)];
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
      const elbow = smooth(y, front ? 91 : 86, front ? 145 : 152);
      const wrist = smooth(y, front ? 22 : 32, front ? 49 : 73);
      const toes = smooth(y, 8, 23);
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
  const frame = new Q(), palm = new Q();
  const base = new V(), tip = new V(), tailQ = new Q();

  let breathPhase = 0, lastTime = 0;
  function pose(p: Posture, time: number) {
    const { phase, stride, crouch, flight, purr } = p;
    // Ease the endpoints without changing the controller's timing on a reversal.
    const sit = smoothstep(p.sit, 0, 1), lie = smoothstep(p.lie, 0, 1);
    const curl = smoothstep(p.curl, 0, 1), roll = smoothstep(p.roll, 0, 1);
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
    const low = lie + crouch * .64;
    const rollAngle = 2.41 * roll;
    const ribHeight = 195 - 10 * curl - 111 * low - 142 * sit + 3 * bob + 6 * roll + 14 * Math.sin(Math.PI * roll);
    const rootZ = -135 + 42 * sit + 21 * lie + 21 * curl - 22 * roll;
    const spineBend = -1.55 * curl;
    tilt.setFromEuler(euler.set(0, 0, rollAngle));
    rump.set(6 * sway + 14 * curl, ribHeight, rootZ);
    spinePos.copy(rump);

    // Smoothly integrate the tangent of the back from sacrum to chest.
    for (let i = 0; i < spine.length; i++) {
      const u = i / (spine.length - 1);
      const lean = sit * (-1.15 + .99 * u) - .010 * breath * u + p.jumpPitch * (1 - 2 * u);
      const yaw = spineBend * (1 - 1.93 * u) + .052 * sway * (1 - 2 * u);
      rotation.setFromEuler(euler.set(lean, yaw, .038 * sway * (1 - 2 * u))).premultiply(tilt);
      if (i > 0) {
        half.copy(previous).slerp(rotation, .5);
        spinePos.add(step.set(0, 0, 45).applyQuaternion(half));
      } else rear.copy(rotation);
      // The rib cage spreads slightly as her weight settles onto the mat.
      joints[i].scale.set(1 + .11 * curl + .07 * sit + breath * .007, 1 - .13 * curl, 1);
      at(i, spinePos, rotation);
      previous.copy(rotation);
    }
    chest.copy(rotation);
    shoulder.copy(spinePos);
    const yawn = .07 * roll;
    const yaw = 1.77 * curl;
    const nod = .87 * curl + .49 * (lie - curl) - .29 * sit + .25 * crouch + yawn;
    for (let i = 0; i < neck.length; i++) {
      const k = spine.length + i;
      rotation.setFromEuler(euler.set(nod + .23 * p.pitch, yaw + i * .50 * curl + .38 * p.yaw, 0)).premultiply(tilt);
      step.subVectors(bind[k], bind[k - 1]).applyQuaternion(rotation);
      spinePos.addScaledVector(step, 1 - .12 * sit - .22 * curl - .19 * roll);
      if (i === 2) {
        rotation.setFromEuler(euler.set(
          p.pitch + .4 * curl + .16 * roll + .015 * breath - .14 * purr,
          p.yaw + 3.29 * curl - .61 * roll,
          .1 * purr + .05 * Math.sin(time * .73) * (1 - lie) - .34 * curl - .96 * roll
        )).premultiply(tilt);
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
      frame.setFromEuler(euler.set(0, (front ? 2.32 : -.86) * curl, 0)).premultiply(tilt);
      joint.subVectors(pts[0], origin).applyQuaternion(heading).add(pivot);

      // Four footfalls per cycle. The grounded half moves backward by the
      // distance travelled. The recovery arc lifts, passes and reaches.
      const t = (phase + (front ? .22 : 0) + (side < 0 ? .5 : 0)) % 1;
      const pass = clamp((t - .61) / .39, 0, 1);
      const swingLift = Math.sin(Math.PI * pass) ** 2;
      const reach = (.5 - t / .61 + smoothstep(pass, 0, 1) / .61) * stride;
      const advance = reach * (105 - side * p.turn * 25);
      const lift = swingLift * stride * (front ? 32 : 27);
      const folded = front ? lie * 121 - (85 + side * 15) * roll - 39 * curl : lie * 76 + 88 * sit - (69 + side * 22) * roll;
      const toeZ = (front ? 15 : -26) + folded + advance + flight * (front ? 103 : -102);
      const toeY = 14 + lift - (front ? 32 + side * 9 + purr * 12 * Math.sin(time * 7 + side) : 18 + side * 17) * roll + flight * (front ? 50 : 63);
      const spread = (front ? 30 : 28) + (front ? 2 : 38) * sit + (front ? 6 : 38) * lie + (front ? -8 : -18) * roll;
      const tucked = spread - (front ? 13 : 32) * curl;
      foot.set(side * tucked, toeY - ribHeight, toeZ).applyQuaternion(frame).add(pivot);
      if (roll === 0) foot.y = toeY;
      if (p.ground && roll === 0) foot.y += p.ground(foot.x, foot.z);
      const flex = front ? -.62 * lie + 1.51 * roll : -.76 * lie - .93 * sit + 1.04 * roll;
      palm.setFromEuler(euler.set(flex + .42 * flight, 0, 0)).premultiply(frame);
      wrist.subVectors(pts[2], pts[3]).applyQuaternion(palm).add(foot);
      // Analytic two-link IK. The elbow points back and the stifle forward.
      const upper = pts[0].distanceTo(pts[1]), lower = pts[1].distanceTo(pts[2]);
      direction.subVectors(wrist, joint);
      const distance = Math.max(.01, direction.length());
      direction.multiplyScalar(1 / distance);
      const d = clamp(distance, Math.abs(upper - lower) + .5, upper + lower - .5);
      const along = (upper * upper - lower * lower + d * d) / (2 * d);
      axis.set(side * (front ? .16 * lie : .48 * lie + .46 * sit), 0, front ? -1 : 1).applyQuaternion(frame);
      axis.addScaledVector(direction, -axis.dot(direction)).normalize();
      bend.copy(joint).addScaledVector(direction, along * distance / d)
        .addScaledVector(axis, Math.sqrt(Math.max(0, upper * upper - along * along)));
      if (!front) {
        // Fold the shins flat beside the belly, then draw the knees up.
        // This is a pole correction for the nearly closed IK triangle.
        const tuck = Math.min(1, sit + lie) * (1 - smoothstep(roll, 0, .42));
        const support = p.ground?.(foot.x, foot.z) ?? 0;
        step.set(side * (59 - 19 * curl), 51 - ribHeight, 73 - 16 * curl).applyQuaternion(frame).add(pivot);
        step.y += support;
        bend.lerp(step, tuck);
        wrist.y = lerp(wrist.y, 30 + support, tuck);
        if (roll > 0) {
          step.set(side * 45, -107, 47).applyQuaternion(frame).add(pivot);
          bend.lerp(step, roll * .64);
        }
      }
      if (front && lie > 0 && roll < .7) {
        // Rest on the forearm as the chest meets the floor.
        bend.y = Math.max(bend.y, (23 + 3 * curl) * lie * (1 - smoothstep(roll, 0, .7)));
      }
      if (roll > 0 && roll < 1) {
        foot.y = Math.max(foot.y, 16);
        bend.y = Math.max(bend.y, 23);
        wrist.y = Math.max(wrist.y, 19);
      }
      for (let i = 0; i < 2; i++) {
        const a = i ? bend : joint, b = i ? wrist : bend;
        tangent.subVectors(pts[i + 1], pts[i]).normalize().applyQuaternion(frame);
        direction.subVectors(b, a).normalize();
        swing.setFromUnitVectors(tangent, direction).multiply(frame);
        at(start + i, a, swing);
      }
      at(start + 2, wrist, palm);
      palm.setFromEuler(euler.set(.58 * roll + .34 * flight + .32 * swingLift * stride, 0, 0)).premultiply(frame);
      at(start + 3, foot, palm);
    }

    // Follow through from the pelvis to the tip. Only a small ripple
    // reaches the tip during a nap, with a larger sweep while walking.
    base.subVectors(tail[0], spine[0]).applyQuaternion(rear).add(rump);
    base.y = Math.max(29, base.y);
    const wrap = Math.min(1, sit + lie);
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
  const pads = limbs.map((_, i) => joints[LEGS + i * 4 + 3].position);
  return { group, pose, head, pads };
}
