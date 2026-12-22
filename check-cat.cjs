// Run with node check-cat.cjs. Exercise the production rig, including its
// real bind geometry, without a browser, image decoder, or aquarium save.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const T = require('three')
const { GLTFLoader } = require('three/examples/jsm/loaders/GLTFLoader.js')

require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(
  fs.readFileSync(file, 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }
).outputText, file)
const context = new Proxy({}, { get: (o, k) => o[k] || (() => context) })
global.document = { createElement: () => ({ getContext: () => context }) }
global.ProgressEvent = class { }

async function check() {
  const fps = Number(process.argv[2] ?? 30)
  assert([24, 30, 60].includes(fps), 'Choose a sample rate of 24, 30 or 60 FPS')
  const interval = Math.round(fps / 12)
  const data = fs.readFileSync('public/models/potato_cat.glb')
  const end = 20 + data.readUInt32LE(12)
  const json = JSON.parse(data.subarray(20, end))
  json.materials = json.materials.map(() => ({}))
  delete json.images
  delete json.textures
  json.buffers[0].uri = 'data:application/octet-stream;base64,' + data.subarray(end + 8).toString('base64')
  const asset = await new GLTFLoader().parseAsync(JSON.stringify(json), '')
  GLTFLoader.prototype.load = (_, ready) => ready(asset)
  T.TextureLoader.prototype.load = () => new T.Texture()
  const cat = require('./src/scene/cat.ts').createCozyCat()
  const { TANK_TIERS } = require('./src/scene/constants.ts')
  const mesh = cat.group.getObjectByName('Ginger002_1')
  const root = cat.pickables[0].parent
  const { position, skinWeight } = mesh.geometry.attributes
  const w = new T.Vector4()
  for (let i = 0; i < position.count; i++) {
    w.fromBufferAttribute(skinWeight, i)
    assert(Math.abs(w.x + w.y + w.z + w.w - 1) < 1e-5)
  }
  const point = new T.Vector3(), fish = new T.Vector3(0, 1.1, 0)
  // Correct pad coordinates alone can hide a floating rump or a protruding
  // hock. Measure the skinned coat on each side in model space, in mm.
  const checkFold = name => {
    const lateral = name === 'sleeping' ? 'z' : 'x'
    const bind = new T.Vector3()
    for (const side of [-1, 1]) {
      const seat = new T.Box3()
      let heel = -Infinity, thigh = -Infinity, wrist = Infinity, center = Infinity
      for (let i = 0; i < position.count; i++) {
        const { x, y, z } = bind.fromBufferAttribute(position, i).multiplyScalar(1000)
        if (y > 185 || x * side < 0) continue
        mesh.getVertexPosition(i, point).multiplyScalar(1000)
        if (Math.abs(x) < 6 && y > 130 && z < -110 && z > -170) center = Math.min(center, point.y)
        if (x * side > 15 && z > 95 && z < 165 && y > 33 && y < 75) wrist = Math.min(wrist, point.y)
        if (x * side < 8 || z >= -60 || z <= -188) continue
        const edge = side * point[lateral]
        if (y < 90) heel = Math.max(heel, edge)
        if (y > 96 && y < 175) {
          thigh = Math.max(thigh, edge)
          if (point.y < 7) seat.expandByPoint(point)
        }
      }
      const label = name + ' side ' + side
      assert(center < 7, label + ' underside is suspended above the heels')
      assert(seat.max.x - seat.min.x > 30 && seat.max.z - seat.min.z > 30,
        label + ' lost broad haunch contact')
      assert(heel < thigh - 9, label + ' heel sticks out past the folded thigh')
      if (name === 'windowsill') assert(wrist < 5, label + ' forearm raised above the sill')
    }
  }
  const last = new T.Vector3()
  let time = 0
  // Inspect the actual animated bones every frame. Sampling the coat only
  // at the end of a pose misses a transient knee inversion or sliding paw.
  const limbs = mesh.skeleton.bones.slice(-16)
  const lastRot = limbs.map(j => j.quaternion.clone())
  const pads = [3, 7, 11, 15].map(i => limbs[i].position)
  const seatedPaws = pads.slice(0, 2).map(p => p.clone())
  const tick = () => {
    cat.update(time += 1 / fps, 1 / fps, fish)
    for (let j = 0; j < 16; j++) {
      const bone = limbs[j]
      const rate = bone.quaternion.angleTo(lastRot[j]) * fps
      assert(rate < 28, 'joint ' + j + ' snapped at ' + time.toFixed(2) + ' s (' + rate.toFixed(2) + ' rad/s)')
      lastRot[j].copy(bone.quaternion)
      if (j < 8 || j % 4 === 3) continue
      const length = bone.position.distanceTo(limbs[j + 1].position)
      const ref = [.081, .091, .067][j % 4]
      assert(Math.abs(length - ref) < .009, 'hind link ' + j + ' changed length to ' + length + ' at ' + time.toFixed(2))
    }
  }
  const rest = (name, seconds, onFrame) => {
    cat.setPose(name)
    for (let i = 0; i < Math.round(fps * seconds); i++) {
      tick()
      onFrame?.()
    }
  }
  for (const tier of [1, 2, 3]) {
    cat.setTier(tier)
    cat.update(time, 0, fish)
    limbs.forEach((bone, j) => lastRot[j].copy(bone.quaternion))
    for (let k = 0; k < 2; k++)seatedPaws[k].copy(pads[k])
    const facing = root.rotation.y
    const stableFront = () => {
      for (let k = 0; k < 2; k++)assert(pads[k].distanceTo(seatedPaws[k]) < .0001, 'sliding front paw')
    }
    const stayLow = () => {
      assert(Math.abs(root.rotation.y - facing) < .001, 'turned in place while lying down')
      assert(mesh.skeleton.bones[0].position.y < .115, 'stood up between resting poses')
    }
    rest('standing', 1.5, stableFront)
    assert(mesh.skeleton.bones[0].position.y > .17)
    const raised = [false, false]
    rest('watching', 2, () => {
      stableFront()
      const up = pads.slice(2).map(p => p.y > .026)
      assert(!up.every(Boolean), 'both rear paws lost support')
      up.forEach((v, i) => raised[i] ||= v)
    })
    assert(raised.every(Boolean), 'both rear paws must take a step')
    rest('sleeping', 3, stayLow)
    rest('rolled', 3, stayLow)
    rest('watching', 3, stayLow)
    rest('standing', .48, stableFront)
    rest('watching', .26, stableFront)
    rest('standing', .51, stableFront)
    rest('watching', 1.9, stableFront)
    rest('rolled', 1.68, stayLow)
    rest('sleeping', .74, stayLow)
    rest('watching', 3, stayLow)
    const halfWidth = TANK_TIERS[tier].width / 2
    const halfDepth = TANK_TIERS[tier].depth / 2
    const pause = (name, seconds, settle = true) => {
      cat.setPose(name)
      let inside = 0, under = 0, outside = 0, lowest = Infinity
      let step = 0
      const count = Math.round(fps * seconds)
      for (let frame = 0; frame < count; frame++) {
        last.copy(root.position)
        tick()
        step = Math.max(step, last.distanceTo(root.position))
        if (frame % interval !== 0 && frame < count - 1) continue
        cat.group.updateMatrixWorld(true)
        const floor = root.position.y > 1.22 && root.position.z < -2.86 ? 1.23 : 0
        let min = Infinity
        for (let i = 0; i < position.count; i += frame === count - 1 ? 1 : 4) {
          mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
          assert(Number.isFinite(point.x + point.y + point.z))
          const penetration = Math.min(halfWidth + .04 - Math.abs(point.x), halfDepth + .04 - Math.abs(point.z))
          inside = Math.max(inside, penetration)
          min = Math.min(min, point.y - floor)
          under = Math.min(under, point.y)
          outside = Math.max(outside, -3.43 - point.z, point.y < .14 ? point.x - 5.56 : 0)
        }
        lowest = min
      }
      const label = 'tier ' + tier + ' ' + name
      assert(inside < .001, label + ' crossed tank surround by ' + inside)
      assert(under > -.012, label + ' sank through the desktop by ' + (-under))
      assert(outside < .005, label + ' crossed window or walked off desk by ' + outside)
      assert(step * fps < 9.8, label + ' teleported by ' + step)
      if (settle && name === 'windowsill') assert(Math.abs(lowest) < .012, label + ' lost contact with sill')
    }
    pause('watching', 3)
    checkFold('watching')
    pause('sleeping', 4)
    checkFold('sleeping')
    pause('rolled', 4)
    pause('standing', 3)
    pause('strolling', 11)
    pause('windowsill', 15)
    checkFold('windowsill')
    assert.equal(cat.getActivity(), 'windowsill')
    assert(Math.abs(root.position.y - 1.23) < .01)
    pause('watching', 15)
    assert(root.position.y < .09)
    // Interrupt a launch, a turn from a nap, and the trip back to the mat.
    pause('standing', 2)
    pause('windowsill', tier === 3 ? 6.35 : .84, false)
    pause('rolled', 14)
    pause('sleeping', 5)
    pause('windowsill', 14)
    pause('strolling', 1.1, false)
    pause('watching', 14)
    assert(root.position.y < .09)
    assert.equal(cat.isAutoMode(), false)
    cat.setAutoMode(true)
    assert.equal(cat.isAutoMode(), true)
    console.log('Potato passed coat, contact, joint, interruption and route checks in tier', tier, 'at', fps, 'FPS')
  }
}
check().catch(err => { console.error(err); process.exitCode = 1 })
