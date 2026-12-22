// Run with node check-models.cjs from the project root.
// Exercises the real geometry builders. Canvas painting is checked separately in WebGL.
const assert = require('node:assert/strict')
const path = require('path')
const fs = require('fs')
const ts = require(path.resolve('node_modules/typescript'))
require.extensions['.ts'] = (mod,file) => {
 const src = fs.readFileSync(file,'utf8')
 mod._compile(ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,file)
}
let context = new Proxy({},{get:(o,k)=>o[k]||(()=>context)})
global.document={createElement:()=>({getContext:()=>context})}
const from=f=>require(path.resolve('src/scene/'+f+'.ts'))
const c=from('constants')
const water=from('water').createWaterSystem()
const sand=from('aquascape').createAquascape(water)
const decor=from('decor').createDecorSystem(sand,water)
from('exhibit').showExhibit(decor,{addCreature(){}})
for(let [i,{id,box:b,surfaceOnly:s}] of sand.placedBoxes.entries()){
 const overlaps=sand.placedBoxes.filter(({box, surfaceOnly},j)=>i!==j&&box.intersectsBox(b)).map(v=>v.id)
 assert.equal(overlaps.length,0,`Sample tank overlap at ${id} with ${overlaps.join(', ')}`)
 assert.ok(b.min.x >= -c.INNER_HALF_W && b.max.x <= c.INNER_HALF_W && b.min.z >= -c.INNER_HALF_D && b.max.z <= c.INNER_HALF_D)
}

const T=require(path.resolve("node_modules/three"))
function validate(root) {
 let triangles=0
 root.updateMatrixWorld(true)
 root.traverse(m=>{
   if (!m.matrixWorld.elements.every(Number.isFinite))throw Error('invalid transform')
   if(!m.isMesh||!m.material.visible) return
   const g=m.geometry
   for(let a in g.attributes)if(!g.attributes[a].array.every(Number.isFinite))throw Error("invalid "+a)
   triangles+=(g.index||g.attributes.position).count/3
 })
 return triangles
}
// Resizing must rebuild the glass, sand and water without changing the
// renderer-facing object handles or leaving geometry in GPU memory.
const tank = from('tank').createTankGlass()
const gravel = sand.group.children.find(m => m.isInstancedMesh)
const skirtGroup = sand.group.children.find(m => m.isGroup)
const line = water.group.children.find(m => m !== water.surfaceMesh)
const atlas = water.causticUniforms.uLightAtlas.value
const edgeLines = tank.edgeLines
assert.ok(gravel && skirtGroup && line)
function close(actual, expected) { assert.ok(Math.abs(actual - expected) < 1e-5, `${actual} vs ${expected}`) }
function checkTier(t) {
  const retired = new Set()
  function monitor(o) {
    if (!o.geometry || o.isInstancedMesh || o.isPoints) return
    const g = o.geometry
    retired.add(g)
    g.addEventListener('dispose', () => retired.delete(g))
  }
  for (const root of [tank.group, water.group, sand.group]) root.traverse(monitor)
  water.triggerRipple(0, 0)
 c.setTankDimensionsForTier(t)
 water.rebuildForTier()
 sand.rebuildForTier()
  tank.setTier(t)
  sand.update()
  assert.equal(retired.size, 0, 'orphaned geometry')
  assert.ok(water.surfaceMesh.material.uniforms.uRipples.value.every(r => r.w === 0))
  for (const root of [tank.group, water.group, sand.group]) assert.ok(validate(root) > 0)
  assert.equal(tank.edgeLines, edgeLines)
  assert.equal(water.causticUniforms.uLightAtlas.value, atlas)
  assert.equal(water.causticUniforms.uWaterY.value, c.WATER_Y)
  for (const mesh of [line, water.surfaceMesh, sand.sandMesh]) {
    const b = new T.Box3().setFromObject(mesh, true)
    close(b.max.x, c.INNER_HALF_W)
    close(b.min.z, -c.INNER_HALF_D)
    if (mesh !== sand.sandMesh) close(b.max.y, c.WATER_Y)
  }
  assert.equal(skirtGroup.children.length, 4)
  for (const side of skirtGroup.children) {
    const p = side.geometry.attributes.position
    for (let i = 1; i < p.count; i += 2)close(p.getY(i), c.sandHeightAt(p.getX(i), p.getZ(i)))
  }
  assert.equal(sand.group.children.find(m => m.isInstancedMesh), gravel)
  assert.ok(gravel.count > 0 && gravel.count <= gravel.instanceMatrix.count)
  assert.ok(gravel.instanceMatrix.array.every(Number.isFinite))
  for (let i = 0; i < gravel.count; i++) {
    const matrix = new T.Matrix4()
    gravel.getMatrixAt(i, matrix)
    const [x, , z] = new T.Vector3().setFromMatrixPosition(matrix).toArray()
    const r = matrix.getMaxScaleOnAxis()
    assert.ok(Math.abs(x) + r <= c.INNER_HALF_W + 1e-6 && Math.abs(z) + r <= c.INNER_HALF_D + 1e-6)
  }
  for (const m of Object.values(c.MOODS)) {
    water.setMood(m.waterTint, m.waterDeep, m.beamColor, m.causticColor, m.sunPos)
    tank.setLighting(m.beamColor, m.lampOn)
    assert.ok(Number.isFinite(water.causticUniforms.uSunSlope.value.length()))
  }
  console.log('checked tier', t, 'with', gravel.count, 'gravel instances')
}
let checks = 0;
for (let t of [1, 2, 3]) {
  decor.clearAndRebuild([])
  checkTier(t)
 for(const id of ['mossCushion','vallisneria','javaFern','anubias','ludwigia','frogbit','driftwood','lavaRock','riverStone','quartzPebbles','amphora','terracottaHide','almondLeaf']){
   decor.clearAndRebuild([])
   const ghost=decor.createGhostPreview(id)
   assert.ok(!sand.placedBoxes.length && !sand.plantPickables.length && !sand.placedPickables.length &&
     !sand.shrimpPerches.length && !sand.stonePerches.length && !sand.plantPearlPoints.length &&
     Object.values(sand.colliders).every(list=>!list.length), 'preview changed tank for '+id)
   const a=.57*t
   ghost.position.y=id==='frogbit'?c.WATER_Y+.008:c.sandHeightAt(0,0)
   ghost.rotation.y=a
   validate(ghost)
   const box=new T.Box3().setFromObject(ghost.userData.bodyObj)
   decor.placeItemAt(id,0,0,a,false,0)
   const real=sand.placedBoxes[0].box
   const diffs=[box.min.x-real.min.x,box.min.z-real.min.z,real.max.x-box.max.x,real.max.z-box.max.z]
   if(Math.max(...diffs)-Math.min(...diffs)>0.0001||Math.min(...diffs)<0||Math.abs(real.max.y-box.max.y)>.0001||Math.abs(real.min.y-box.min.y)>.0001)
      throw Error(`Tier ${t} placement preview differs for ${id}`)
   from('mergeUtils').disposeSubtreeGeometries(ghost)
   validate(decor.group)
   checks++;
 }
}
console.log('checked',checks,'rotated placements')
const animals=from('creatures').createCreatures(sand,water)
for (let id of ['shrimp','blueShrimp','snail','danio','gourami','corydoras','rasbora']){
 animals.addCreature(id)
 const obj=animals.group.children.at(-1)
 obj.position.set(0,0,0);obj.rotation.set(0,0,0);obj.scale.setScalar(1)
 const tris=validate(obj)
 let bounds=new T.Box3()
 obj.traverse(m=>{ if(m.isMesh&&m.material.visible)bounds.expandByObject(m,true)})
 console.log(id,tris,'tris',bounds.min.y.toFixed(4),bounds.max.y.toFixed(4))
}
const records=animals.exportCreatures()
animals.clearPreview()
if (animals.exportCreatures().length)throw Error('failed to clear preview')
for (const rec of records) animals.addCreature(rec.speciesId,rec)
assert.deepEqual(animals.exportCreatures().map(a=>a.speciesId),records.map(a=>a.speciesId))
assert.equal(records.length,7)
console.log('restored',records.length,'animals')
