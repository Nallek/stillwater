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
   for(const morph of g.morphAttributes.position??[]){
     assert.equal(morph.count,g.attributes.position.count)
     assert.ok(morph.array.every(Number.isFinite))
   }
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
 for(const {id} of require('./src/game/catalog.ts').CATALOG.filter(i => i.category !== 'fauna')){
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
   const restored=sand.placedBoxes[0].bounds
   close(restored.min.distanceTo(box.min),0)
   close(restored.max.distanceTo(box.max),0)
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
const { FAUNA_IDS } = require('./src/game/catalog.ts')
for (const id of FAUNA_IDS){
 animals.addCreature(id)
 const obj=animals.group.children.at(-1)
 obj.position.set(0,0,0);obj.rotation.set(0,0,0);obj.scale.setScalar(1)
 const tris=validate(obj)
 const eyes=obj.getObjectByName('fishEyes')
 if(eyes){
   const {position,aperture,normal}=eyes.geometry.attributes
   assert.equal(aperture.count,position.count,id+' aperture')
   const n=position.count/2
   for(let i=0;i<n;i++){
     close(position.getX(i),-position.getX(i+n))
     close(position.getY(i),position.getY(i+n))
     close(position.getZ(i),position.getZ(i+n))
     assert.ok(aperture.getZ(i)>.4&&aperture.getZ(i)<.85)
     assert.ok(normal.getX(i)>-.1,id+' inverted lens')
   }
 }
 let bounds=new T.Box3()
 obj.traverse(m=>{ if(m.isMesh&&m.material.visible)bounds.expandByObject(m,true)})
 console.log(id,tris,'tris',bounds.min.y.toFixed(4),bounds.max.y.toFixed(4))
}
const records=animals.exportCreatures()
animals.clearPreview()
if (animals.exportCreatures().length)throw Error('failed to clear preview')
for (const rec of records) animals.addCreature(rec.speciesId,rec)
assert.deepEqual(animals.exportCreatures().map(a=>a.speciesId),records.map(a=>a.speciesId))
assert.equal(records.length,FAUNA_IDS.length)
console.log('restored',records.length,'animals')

const { HABITATS, chooseHabitat, saveKey } = require('./src/game/habitats.ts')
const { getCatalogItem, getEffectiveMaxCount } = require('./src/game/catalog.ts')
const { FIELD_GUIDE } = require('./src/game/fieldGuide.ts')
const { createEcosystemEngine } = require('./src/game/ecosystem.ts')
assert.equal(saveKey(), 'stillwater_save_v1')
assert.equal(new Set([saveKey(),...HABITATS.map(saveKey)]).size,HABITATS.length+1)
assert.equal(new Set(FAUNA_IDS).size,FAUNA_IDS.length)

// Find enough free spots using the actual ghost size with a clearance margin.
// A fresh aquarium should never require removing a starter piece to earn a star.
function checkGoalRoom(h) {
  const [id, target] = h.goal
  const surfaceOnly = id === 'frogbit'
  const pad = getCatalogItem(id).category === 'plants' ? .085 : .055
  const ghost = decor.createGhostPreview(id)
  const box = new T.Box3().setFromObject(ghost.userData.bodyObj)
  const occupied = sand.placedBoxes.slice()
  let need = target - occupied.filter(b=>b.id===id).length
  assert.ok(need > 0, h.name + ' goal already finished')
  for(let z=.92; need && z>-.95; z-=.04) {
    for(let x=-c.INNER_HALF_W; need && x<c.INNER_HALF_W; x+=.04) {
      const y = surfaceOnly ? c.WATER_Y+.008 : c.sandHeightAt(x,z)
      const b = box.clone().translate(new T.Vector3(x,y,z))
      if(h.sea && b.max.y > c.WATER_Y-.015) continue
      if(b.min.x < -c.INNER_HALF_W+pad || b.max.x > c.INNER_HALF_W-pad ||
         b.min.z < -c.INNER_HALF_D+pad || b.max.z > c.INNER_HALF_D-pad) continue
      b.expandByVector(new T.Vector3(.03,0,.03))
      if (occupied.some(({box:q,surfaceOnly:s})=>s===surfaceOnly
        ? b.min.x<q.max.x && b.max.x>q.min.x && b.min.z<q.max.z && b.max.z>q.min.z
        : b.intersectsBox(q))) continue
      occupied.push({box:b,surfaceOnly})
      need--
    }
  }
  from('mergeUtils').disposeSubtreeGeometries(ghost)
  assert.equal(need,0,h.name + ' needs more planting room for ' + id)
}

// Exercise the animated geometry itself, not just the hit spheres. Every
// sucker must stay bound to its arm while the gallery model crawls and turns.
const { critterIds, isOcean, oceanStock } = require('./src/game/critters.ts')
const { makeCritter }=from('tideLife')
for(const id of ['blueRing','giantPacific']){
  const a=makeCritter(id,0),b=makeCritter(id,2)
  const arms=a.root.getObjectByName('arms'),cups=a.root.getObjectByName('suckers')
  assert.ok(arms.isSkinnedMesh && cups.skeleton===arms.skeleton)
  assert.equal(arms.skeleton.bones.length,8*29)
  assert.notEqual(arms.skeleton,b.root.getObjectByName('arms').skeleton)
  assert.equal(arms.geometry,b.root.getObjectByName('arms').geometry)
  for(const mesh of [arms,cups]) {
    const {skinWeight:w,skinIndex:key,position:p}=mesh.geometry.attributes
    assert.equal(w.count,p.count)
    for(let i=0;i<w.count;i++){
      close(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i),1)
      assert.equal(Math.floor(key.getX(i)/29),Math.floor(key.getY(i)/29))
    }
  }
  const tips=Array.from({length:8},()=>new T.Box3())
  const previous=Array.from({length:8},()=>new T.Vector3())
  let maxJump=0,low=1,high=0
  const p=new T.Vector3()
  for(let frame=0;frame<450;frame++){
    const t=frame/30
    a.animate(t)
    a.root.updateMatrixWorld(true)
    for(let j=0;j<8;j++){
      arms.getVertexPosition((j*73+72)*18,p)
      tips[j].expandByPoint(p)
      if(frame>0) maxJump=Math.max(maxJump,p.distanceTo(previous[j]))
      previous[j].copy(p)
      for(let k=0;k<72;k+=3){
        arms.getVertexPosition((j*73+k)*18,p)
        low=Math.min(low,p.y);high=Math.max(high,p.y)
        assert.ok(p.toArray().every(Number.isFinite))
        assert.ok(Math.hypot(p.x,p.z)<a.radius)
      }
    }
  }
  const excursion=Math.min(...tips.map(b=>b.getSize(p).length()))
  console.log(id,'minimum arm excursion',excursion.toFixed(3),'maximum jump',maxJump.toFixed(3),'range',low.toFixed(3),high.toFixed(3))
  assert.ok(excursion>.27 && maxJump<.13 && high>.15 && low>-.024)
  a.dispose();b.dispose()
}
const { isMarine, colonyIds } = require('./src/game/reef.ts')
const allItems = require('./src/game/catalog.ts').CATALOG
const {naturalHistory}=require('./src/game/naturalHistory.ts')
assert.deepEqual(new Set(Object.keys(naturalHistory)), new Set([...FAUNA_IDS,...colonyIds]))
for(const [id,note] of Object.entries(naturalHistory))assert.ok(note.length>42&&allItems.some(x=>x.id===id),id)
console.log('checked',Object.keys(naturalHistory).length,'animal behaviour notes')
const reefSeen = new Set()
const featured = new Set()
for(const h of HABITATS) {
  chooseHabitat(h.id)
  animals.clearPreview()
  decor.clearAndRebuild([])
  checkTier(h.tier)
  decor.clearAndRebuild(h.planting)
  assert.equal(sand.placedBoxes.length,h.planting.length)
  assert.ok(validate(decor.group)>0)
  for(const [i,{id,box:b,surfaceOnly}] of sand.placedBoxes.entries()) {
    const pad = getCatalogItem(id).category === 'plants' ? .085 : .055
    const label = h.name + ' ' + id
    assert.ok(b.min.x>=-c.INNER_HALF_W+pad && b.max.x<=c.INNER_HALF_W-pad &&
              b.min.z>=-c.INNER_HALF_D+pad && b.max.z<=c.INNER_HALF_D-pad, label + ' touches glass')
    if(!surfaceOnly) assert.ok(b.max.y<c.WATER_Y-.015,label + ' above water')
    const padded = b.clone().expandByVector(new T.Vector3(.015,0,.015))
    for (const other of sand.placedBoxes.slice(0,i)) {
      const q = other.box
      const overlap = surfaceOnly === other.surfaceOnly
        ? padded.min.x<q.max.x && padded.max.x>q.min.x && padded.min.z<q.max.z && padded.max.z>q.min.z
        : padded.intersectsBox(q)
      assert.ok(!overlap,label + ' intersects ' + other.id)
    }
  }
  checkGoalRoom(h)
  const sim = createEcosystemEngine()
  sim.setMoodLight(h.mood)
  sim.loadSaveData({hasStarted:true,tankTier:h.tier,oxygen:88,algae:23,nutrients:30,clarity:92,bioMaturity:75,vitality:85,harmony:82,plantHealth:96})
  for(const p of h.planting) {
    assert.equal(isMarine(p.id),!!h.sea,h.name+' mixed water types')
    if(h.sea)reefSeen.add(p.id)
    sim.recordPlacedItem({...p})
  }
  for(const item of allItems)if(isMarine(item.id)!==!!h.sea){
    assert.equal(sim.isUnlocked(item),false,item.name+' wrong habitat')
    assert.equal(sim.canAfford(item),false)
  }
  for(const item of allItems.filter(it=>isOcean(it.id))){
    assert.equal(sim.isUnlocked(item),!!h.ocean&&h.liters>=oceanStock[item.id][0],h.name+' admission '+item.id)
  }
  const ids = []
  for(const [id,n] of Object.entries(h.residents)) {
    assert.equal(isMarine(id),!!h.sea)
    assert.ok(FAUNA_IDS.includes(id))
    assert.ok(n <= getEffectiveMaxCount(getCatalogItem(id),h.tier),h.name+' cap for '+id)
    for(let i=0;i<n;i++) ids.push(animals.addCreature(id).id)
    featured.add(id)
  }
  if(h.ocean){
    const targets=animals.oceanSubjects()
    for(const id of ['gardenEel','greenMoray','zebraMoray']){
      if(!h.residents[id])continue
      const group=targets.filter(a=>a.speciesId===id)
      assert.equal(group.length,1,h.name+' missing tour subject '+id)
      const present=animals.group.children.filter(a=>a.visible&&a.getObjectByName(id==='gardenEel'?'sandLip':'den'))
      const total=id==='gardenEel'?h.residents[id]:(h.residents.greenMoray||0)+(h.residents.zebraMoray||0)
      assert.equal(present.length,total,h.name+' buried resident '+id)
      for(const obj of present)close(obj.position.y,c.sandHeightAt(obj.position.x,obj.position.z))
    }
  }
  animals.onTankTierChanged(h.tier)
  // Follow the actual head through a local disturbance. The point the
  // camera follows moves, but the tail and the lip of the burrow stay put.
  if(h.id==='meadow'||h.id==='arches'){
    const a=animals.oceanSubjects()[0]
    const garden=h.id==='meadow', home=a.home.clone(),start=a.pos.clone()
    const untouched=garden?animals.group.children.filter(x=>x.getObjectByName('sandLip')&&x.position.distanceTo(home)>2.1):[]
    animals.notifyWaterAeration(home.x,home.z)
    for(let i=0;i<13;i++)animals.update(i/30,1/30,sim.state)
    close(a.root.position.distanceTo(home),0)
    if(garden){
      assert.ok(a.pos.y<home.y+.065,'failed to retreat')
      assert.ok(untouched.length>=2,'colony needs space outside the ripple')
      assert.ok(untouched.some(x=>x.getObjectByName('burrow').visible),'distant eels also retreated')
    }else assert.ok(a.pos.distanceTo(start)>.077,'moray stayed out')
    for(let i=13;i<163;i++)animals.update(i/30,1/30,sim.state)
    close(a.root.position.distanceTo(home),0)
    if(garden){
      // Isolate recovery from incidental shadows of the random fish spawns.
      for(let i=0;i<92;i++)from('burrows').attend(a,[a],[],1/30,1.25,false)
      assert.ok(a.pos.y>home.y+.21,'failed to emerge')
      const mark=home.clone().add(new T.Vector3(0,.55,0))
      const {attend}=from('burrows')
      attend(a,[a],[{pos:mark,vel:new T.Vector3(.31,0,0)}],.05,1.25,false)
      assert.ok(a.alarm>0,'passing fish failed to startle the eel')
      const n=sand.placedBoxes.length
      sand.placedBoxes.push({box:new T.Box3().setFromCenterAndSize(home,new T.Vector3(.4,.9,.4))})
      from('burrows').anchor(a,[a],sand)
      assert.ok(a.root.visible&&a.home.distanceTo(home)>.38,'failed to relocate a covered burrow')
      sand.placedBoxes.length=n
    }
    console.log(h.name,'retreat, anchor and shelter checks passed')
  }
  sim.syncFaunaCounts(animals.getFaunaCounts())
  assert.ok(sim.state.bioload <= sim.state.capacity)
  assert.equal(sim.getNextUpgradeInfo(),null)
  assert.ok(sim.canAfford(getCatalogItem(h.goal[0])))
  animals.dropFood(0,0,3)
  for(let i=0;i<90;i++) animals.update(i/30,1/30,sim.state)
  for(const id of ids) {
    const p = new T.Vector3()
    assert.ok(animals.getCreaturePosition(id,p) && p.toArray().every(Number.isFinite))
    const card = animals.getCreatureSnapshot(id,sim.state)
    const guide = FIELD_GUIDE[card.speciesId]
    if(guide) {
      assert.equal(card.speciesName,guide.name)
      assert.equal(card.preferences[0].status,'thriving')
    }
  }
  if(h.sea){
    const live=ids.filter(id=>critterIds.includes(animals.getCreatureSnapshot(id,sim.state).speciesId))
    if(live.length){
      const first=live[0]
      const before=animals.getCreatureSnapshot(first,sim.state)
      assert.ok(animals.feedNearCreature(first))
      assert.ok(animals.getCreatureSnapshot(first,sim.state).satiety>=Math.min(100,before.satiety+26))
      assert.ok(animals.renameCreature(first,'Nori'))
      assert.ok(animals.exportCreatures().some(x=>x.name==='Nori'))
      const starts=new Map(live.map(id=>{
        const p=new T.Vector3()
        assert.ok(animals.getCreaturePosition(id,p))
        return [id,p]
      }))
      const p=new T.Vector3()
      for(let frame=0;frame<360;frame++){
        animals.update(3+frame/30,1/30,sim.state)
        for(const id of live){
          assert.ok(animals.getCreaturePosition(id,p))
          assert.ok(p.toArray().every(Number.isFinite))
          assert.ok(Math.abs(p.x)<c.INNER_HALF_W && Math.abs(p.z)<c.INNER_HALF_D)
          assert.ok(p.y>=c.sandHeightAt(p.x,p.z)-.002 && p.y<c.WATER_Y,h.name+' '+id+' out of water')
        }
      }
      assert.ok(live.some(id=>animals.getCreaturePosition(id,p)&&starts.get(id).distanceTo(p)>.06))
      if(h.id==='tide')assert.ok(live.some(id=>animals.getCreatureSnapshot(id,sim.state).activity.includes('glass')))
    }
  }
  sim.setAvgHappiness(82)
  for(let i=0;i<2000;i++) sim.update(.1)
  assert.equal(sim.state.imbalance,null,h.name+' '+sim.state.imbalance?.kind)
  assert.ok(sim.state.harmony>=80,h.name+' harmony')
  if(h.sea){
    assert.ok(sim.state.salinity>35 && sim.state.salinity<36.5)
    assert.ok(sim.state.oxygen>=70,h.name+' oxygen '+sim.state.oxygen)
    sim.state.current=.85
    sim.state.actinic=!sim.state.actinic
    sim.state.salinity=36.8
    sim.update(.1)
    assert.equal(sim.state.imbalance?.kind,'salinity')
  }
  sim.state.habitatComplete = true
  sim.state.ground = 'Jade river'
  const before = sand.sandMesh.geometry
  sand.setGround('#91cbac')
  assert.equal(sand.sandMesh.geometry,before)
  assert.equal(sand.sandMesh.material.color.getHexString(),'91cbac')
  const saved = JSON.parse(JSON.stringify(sim.toSaveData()))
  const reopened = createEcosystemEngine()
  reopened.loadSaveData(saved)
  for (const p of saved.placedItems) reopened.recordPlacedItem(p)
  reopened.syncFaunaCounts(animals.getFaunaCounts())
  assert.deepEqual(reopened.state.counts,sim.state.counts)
  assert.equal(reopened.state.habitatComplete,true)
  assert.equal(reopened.state.ground,'Jade river')
  if(h.sea) {
    assert.equal(reopened.state.current,.85)
    assert.equal(reopened.state.actinic,sim.state.actinic)
    assert.equal(reopened.state.salinity,sim.state.salinity)
    reopened.onActiveWaterChange()
    reopened.update(.1)
    assert.equal(reopened.state.imbalance,null)
    assert.ok(reopened.state.salinity<35.01)
  }
  console.log(h.name, ids.length,'residents',h.planting.length,'placements', Math.round(sim.state.harmony)+'% harmony')
}
for(const id of colonyIds)assert.ok(reefSeen.has(id),id+' missing from reefs')
for(const id of [...Object.keys(FIELD_GUIDE), ...critterIds]) assert.ok(featured.has(id),id+' missing from habitats')
chooseHabitat(null)
animals.clearPreview()
decor.clearAndRebuild([])
checkTier(1)
assert.ok(createEcosystemEngine().getNextUpgradeInfo())

// Collection rewards are shared across aquariums, durable and granted once.
const {subjects,grounds,readBook,recordSketch,BOOK_KEY}=require('./src/game/sketchbook.ts')
const {buildPlantSnapshot}=require('./src/game/plants.ts')
const {CATALOG}=require('./src/game/catalog.ts')
const bookStore=new Map()
const storage={getItem:key=>bookStore.get(key)??null,setItem:(key,v)=>bookStore.set(key,v)}
const sim=createEcosystemEngine()
assert.equal(new Set(CATALOG.map(i=>i.id)).size,CATALOG.length)
assert.equal(grounds.at(-1).needed,subjects.length)
assert.equal(grounds.find(g=>g.name==='Sunstone').needed,42)
assert.equal(subjects.filter(s=>isMarine(s.id)).length,22+critterIds.length)
assert.equal(grounds.find(g=>g.name==='Pearl').needed,64)
assert.equal(recordSketch(storage,sim.state,'ram','Test'),undefined)
sim.loadSaveData({hasStarted:true,dayCount:4.2})
assert.equal(recordSketch(storage,sim.state,'ram','Test'),undefined)
sim.state.counts.basalt=1
assert.equal(recordSketch(storage,sim.state,'basalt','Test'),undefined)
const startVitality=sim.state.vitality
for(const [i,item] of subjects.entries()){
  chooseHabitat(HABITATS[i%HABITATS.length].id)
  sim.state.counts[item.id]=1
  if(item.category==='plants'){
    const card=buildPlantSnapshot(item.id==='mossCushion'?'moss':item.id,sim.state,'morning')
    assert.ok(card.name && card.preferences.length && Number.isFinite(card.lushness))
  }
  const result=recordSketch(storage,sim.state,item.id,'Test')
  assert.equal(result.count,i+1)
  assert.equal(result.unlock,grounds.find(g=>g.needed===i+1)?.name)
  chooseHabitat(null)
  assert.equal(recordSketch(storage,sim.state,item.id,'Other name'),undefined)
  const saved=readBook(storage)[item.id]
  assert.equal(saved.day,4)
  assert.equal(saved.name,'Test')
  assert.equal(saved.tank,HABITATS[i%HABITATS.length].name)
}
assert.equal(sim.state.vitality,startVitality+subjects.length*20)
assert.equal(bookStore.size,1)
assert.equal(getEffectiveMaxCount(getCatalogItem('shark'),3),1)
assert.equal(getEffectiveMaxCount(getCatalogItem('betta'),3),1)
assert.equal(Object.keys(JSON.parse(storage.getItem(BOOK_KEY))).length,subjects.length)
console.log('checked',subjects.length,'sketches and',grounds.length,'substrate finishes')
