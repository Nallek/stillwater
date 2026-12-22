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
  const last = new T.Vector3()
  let time = 0
  for (const tier of [1, 2, 3]) {
    cat.setTier(tier)
    const halfWidth = TANK_TIERS[tier].width / 2
    const halfDepth = TANK_TIERS[tier].depth / 2
    const pause = (name, seconds, settle = true) => {
      cat.setPose(name)
      let inside = 0, under = 0, outside = 0, lowest = Infinity
      let step = 0
      const count = Math.round(fps * seconds)
      for (let frame = 0; frame < count; frame++) {
        time += 1 / fps
        last.copy(root.position)
        cat.update(time, 1 / fps, fish)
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
    pause('sleeping', 4)
    pause('rolled', 4)
    pause('standing', 3)
    pause('strolling', 11)
    pause('windowsill', 15)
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
    console.log('Potato passed 14 pose and transition checks in tier', tier, 'at', fps, 'FPS')
  }
}
check().catch(err => { console.error(err); process.exitCode = 1 })
