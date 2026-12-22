import * as THREE from 'three';

const { smoothstep, lerp } = THREE.MathUtils;
const V = THREE.Vector3;
type Vec = THREE.Vector3;
const poses = ['sit', 'perch', 'nap', 'fold'] as const;
type Rest = typeof poses[number];

// Sculpt in the settled pose, in mm. Keep the toes on the paw bones.
// The thigh folds over the shin, then spreads out sideways under load.
// Use the open leg's coordinates to keep the two sides of the fold distinct
// even where linear skinning has collapsed them onto the same point.
function settle(b: Vec, p: Vec, pose: Rest) {
  const { x, y, z } = b;
  // At mid-step the legs are still moving independently. Round only
  // the bend, without adding any pressure from the resting surface.
  if (pose === 'fold') return smoothstep(-z, 40, 98) * (1 - smoothstep(-z, 191, 208))
    * smoothstep(y, 37, 73) * (1 - smoothstep(y, 155, 194));
  const hind = smoothstep(-z, 19, 71) * (1 - smoothstep(-z, 174, 211))
    * smoothstep(y, 70, 116) * (1 - smoothstep(y, 197, 258));
  if (hind) {
    const side = Math.sign(x);
    // A rounded muscle mass, canted forward over the pad. The fur fans
    // out around the outside of the knee and rolls inward at the heel.
    const u = (Math.abs(x) - 34) / 33;
    const v = (y - 191 + .3 * (z + 108)) / 59;
    const w = (z + 107 - .24 * (y - 173)) / 54;
    const r = Math.max(.5, Math.hypot(u, v, w));
    // Let the underside of the pelvis settle between both heels. The
    // central seam follows the midline as the two outer thighs spread.
    const center = 1 - smoothstep(Math.abs(x), 4, 30);
    const seat = center * smoothstep(y, 122, 166) * (1 - smoothstep(y, 173, 211));
    const width = lerp(side * (34 + (u > 0 ? 54 : 38) * u / r), x, center);
    const height = 56 + (v > 0 ? 69 : 64) * v / r - 34 * seat;
    const depth = -75 + (w > 0 ? 77 : 86) * w / r - 14 * seat;
    const goal = new V(width, Math.max(.5, height), depth);
    if (pose === 'nap') {
      // Follow the turn of the pelvis around the inside of the curl.
      const a = -1.41 + .005 * (depth + 92);
      goal.set(14 + Math.cos(a) * width + Math.sin(a) * (depth + 93),
        goal.y, -93 - Math.sin(a) * width + Math.cos(a) * (depth + 93));
    }
    p.lerp(goal, hind);
    p.y -= 5 * smoothstep(y, 64, 81) * (1 - smoothstep(y, 92, 158));
  }
  // Let the underside and the chest settle between the folded legs.
  if (pose !== 'sit') {
    const belly = (1 - smoothstep(Math.abs(z), 72, 142)) * smoothstep(y, 110, 138);
    const elbow = smoothstep(z, 74, 129) * (1 - smoothstep(z, 170, 213)) * smoothstep(y, 33, 93);
    p.y -= (1 - smoothstep(p.y, 13, 97)) * (belly * 14 + elbow * 14);
    // The carpus lies almost horizontal. Keep the pad rounded where it
    // meets the forearm instead of pinching the wrist into a raised arch.
    const forearm = smoothstep(z, 87, 111) * (1 - smoothstep(z, 154, 181))
      * smoothstep(y, 14, 26) * (1 - smoothstep(y, 89, 134));
    p.y = lerp(p.y, 15 + .86 * (z - 139) + .085 * (y - 37), forearm);
    p.y -= 6 * smoothstep(z, 87, 115) * smoothstep(y, 10, 21) * (1 - smoothstep(y, 24, 36));
  }
  p.y = Math.max(.5, p.y);
  return Math.max(hind, smoothstep(y, 25, 81) * (1 - smoothstep(y, 198, 260)));
}

// Bake position + normal corrections once on load. The normal pass,
// shadows and raycasts use the same geometry as the visible coat.
export function sculptRest(body: THREE.SkinnedMesh, capture: (pose: Rest) => void) {
  const g = body.geometry;
  const { position, normal, skinIndex, skinWeight } = g.attributes;
  const indices = g.index!.array;
  const binds = Array.from({ length: position.count }, (_, i) =>
    new V().fromBufferAttribute(position, i).multiplyScalar(1000));

  // Treat texture seams as one point for fairing and normal accumulation.
  const map = new Map<string, number>();
  const weld = binds.map((v, i) => {
    const key = v.toArray().join(',');
    if (!map.has(key)) map.set(key, i);
    return map.get(key)!;
  });
  const ring = binds.map(() => new Set<number>());
  for (let i = 0; i < indices.length; i += 3) {
    const a = weld[indices[i]], b = weld[indices[i + 1]], c = weld[indices[i + 2]];
    ring[a].add(b).add(c);
    ring[b].add(a).add(c);
    ring[c].add(a).add(b);
  }
  const palette = body.skeleton.bones.map(() => new THREE.Matrix3());
  const skin = new THREE.Matrix3(), transform = new THREE.Matrix4();
  const sum = new V(), a = new V(), b = new V(), delta = new V();
  const shapes = poses.map(name => {
    capture(name);
    const base = binds.map((_, i) => body.getVertexPosition(i, new V()).multiplyScalar(1000));
    let points = base.map(p => p.clone());
    const smoothing = binds.map((v, i) => {
      if (v.z < -207 || v.z > 213 || v.y < 10 || v.y > 260) return 0;
      return settle(v, points[i], name);
    });
    for (let pass = 0; pass < 4; pass++) {
      points = points.map((p, i) => {
        if (!smoothing[i]) return p;
        const adjacent = ring[weld[i]];
        sum.setScalar(0);
        for (const j of adjacent) sum.add(points[j]);
        return p.clone().lerp(sum.divideScalar(adjacent.size), .44 * smoothing[i]);
      });
    }
    // Soft contact patch after fairing, so the loaded surfaces don't
    // round back up off the sill. Leave each toe and tail tip independent.
    if (name !== 'fold') points.forEach((p, i) => {
      const { y, z } = binds[i];
      const loaded = z < -42 ? smoothstep(y, 68, 119) :
        name === 'sit' ? 0 : smoothstep(y, 21, 48);
      p.y -= Math.min(5, Math.max(0, p.y - .3)) * loaded * smoothing[i] * (1 - smoothstep(p.y, 8, 35));
    });
    const normals = binds.map(() => new V());
    for (let i = 0; i < indices.length; i += 3) {
      const u = indices[i], v = indices[i + 1], w = indices[i + 2];
      a.subVectors(points[v], points[u]).cross(b.subVectors(points[w], points[u]));
      normals[weld[u]].add(a);
      normals[weld[v]].add(a);
      normals[weld[w]].add(a);
    }
    // Three applies relative morphs before skinning. Pull the sculpt back
    // through each vertex's blended joint frame into bind space.
    const offsets = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
    const directions = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
    offsets.name = directions.name = name;
    palette.forEach((m, i) => m.setFromMatrix4(transform.multiplyMatrices(
      body.skeleton.bones[i].matrixWorld, body.skeleton.boneInverses[i])));
    for (let i = 0; i < points.length; i++) {
      delta.subVectors(points[i], base[i]);
      if (!delta.lengthSq()) continue;
      skin.elements.fill(0);
      for (let k = 0; k < 4; k++) {
        const joint = palette[skinIndex.getComponent(i, k)];
        const weight = skinWeight.getComponent(i, k);
        for (let j = 0; j < 9; j++) skin.elements[j] += weight * joint.elements[j];
      }
      skin.invert();
      delta.applyMatrix3(skin).clampLength(0, 86).multiplyScalar(.001);
      offsets.setXYZ(i, delta.x, delta.y, delta.z);
      a.copy(normals[weld[i]]).applyMatrix3(skin).normalize().sub(b.fromBufferAttribute(normal, i));
      a.multiplyScalar(smoothing[i]);
      directions.setXYZ(i, a.x, a.y, a.z);
    }
    return { offsets, directions };
  });
  for (const { offsets, directions } of shapes) {
    g.morphAttributes.position!.push(offsets);
    g.morphAttributes.normal!.push(directions);
  }
  body.updateMorphTargets();
  return body.morphTargetDictionary!;
}
