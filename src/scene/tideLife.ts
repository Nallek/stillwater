import * as THREE from 'three';
import { CritterId, critters } from '../game/critters';
import { EcosystemState } from '../game/ecosystem';
import { AquascapeRig } from './aquascape';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt } from './constants';
import { seahorse, jelly } from './drifters';
import { star, crab, bunny } from './shorelife';
import { mantis, cuttlefish } from './exotics';

type Point=THREE.Vector3;
type Food={pos:Point,active:boolean,mesh:THREE.Mesh};
const V=THREE.Vector3;
const {sin,cos,abs,max,min}=Math;
const clamp=THREE.MathUtils.clamp;
const assets=new Map<CritterId,THREE.Group>();

function sculpt(id:CritterId) {
  switch(id){
    case 'pacific': case 'pygmy': return seahorse(id==='pygmy');
    case 'luna': case 'lagoonJelly': case 'nettle': return jelly(id);
    case 'batStar': case 'blueStar': return star(id==='blueStar');
    case 'sally': case 'boxer': return crab(id==='boxer');
    case 'bunny': return bunny();
    case 'mantis': return mantis();
    case 'cuttle': return cuttlefish();
  }
}

export function studyAngles(id:CritterId): [number,number] {
  switch(critters[id].gait){
    case 'scuttle': return [.46,-.29];
    case 'hitch': return [.04,-1.39];
    case 'creep': return id==='bunny'?[.34,-.98]:[1.28,-.56];
    case 'hover': return id==='mantis'?[.25,-.72]:[.27,-1.13];
    case 'drift': return [id==='luna'?.72:.17,0];
  }
}

function pulseRate(id:CritterId){
  return id==='nettle' ? 2.45 : id==='luna' ? 3.15 : 3.71;
}

function pose(id:CritterId,parts:THREE.Mesh[],t:number,moving:number,stride:number){
  for(const m of parts){
    const side=m.name.startsWith('left')?1:-1;
    const q=t*(1.7+side*.37)+side*2.53;
    switch(m.name){
      case 'leftEye': case 'rightEye':
        m.rotation.y=.51*Math.tanh(2.1*sin(q));
        m.rotation.x=.29*cos(q*1.19);
        m.rotation.z=side*.23+.32*sin(.7*q);
        continue;
      case 'leftClaw': case 'rightClaw':
        m.rotation.x=(id==='boxer'?.32:.15)*sin(q*1.93);
        m.rotation.y=.13*cos(q*1.27);
        continue;
    }
    const rate=m.name==='flutter'?29:m.name==='creep'?1.22:m.name==='ruffle'?11:
      m.name==='steps'?10:m.name==='reach'?2.2:pulseRate(id);
    const angle=(m.name==='steps'?stride:t)*rate;
    const amp=m.name==='steps'?moving:1;
    const w=m.morphTargetInfluences;
    if(w){w[0]=amp*sin(angle);w[1]=amp*cos(angle);}
  }
}

export function makeCritter(id:CritterId,index:number){
  let template=assets.get(id);
  if(!template){template=sculpt(id);assets.set(id,template);}
  // Clones share vertex buffers and materials, and each owns its pose weights.
  const root=template.clone();
  const parts=root.children.filter((m):m is THREE.Mesh=>m instanceof THREE.Mesh && !!m.name);
  const info=critters[id],gait=info.gait;
  const floor=gait==='creep'||gait==='scuttle',jelly=gait==='drift',horse=gait==='hitch';
  const phase=2.4*index+.19;
  const radius=horse?.231:id==='nettle'?.36:jelly?.281:gait==='hover'?.396:gait==='scuttle'?.333:.245;
  const above=horse?.353:gait==='creep'&&id!=='bunny'?.074:.275;
  const below=id==='nettle'?.795:jelly?id==='luna'?.208:.38:horse?.32:floor?0:.23;
  const pos=new V(),vel=new V(),goal=new V(),last=new V();
  return {root,parts,speciesId:id,pos,vel,goal,last,radius,above,below,phase,floor,clock:phase,
    timer:0,feeding:0,steps:0,yaw:horse?-1.25:gait==='hover'?-.92:0,initialized:false,glass:false,
    animate:(t:number,moving=1,stride=t)=>pose(id,parts,t+phase,moving,stride+phase)};
}

type Mover=ReturnType<typeof makeCritter> & {
  activity:string, satiety:number, happiness:number, baseScale:number, id:string,
};

// Use the same world-space extents that placement reserves for moving polyps.
// Walkers stay on the substrate and slide sideways rather than climbing a box.
function fits(c:Mover,p:Point,bed:AquascapeRig,r:number){
  if(c.glass){
    if(abs(p.x)+r>INNER_HALF_W-.025 || p.y<r+.08+sandHeightAt(p.x,p.z)||p.y+r>WATER_Y-.08)return false;
    for(const {box} of bed.placedBoxes){
      if(box.max.z<p.z-.082||box.max.y<p.y-r)continue;
      if(p.x+r>box.min.x && p.x-r<box.max.x)return false;
    }
    return true;
  }
  if(abs(p.x)+r>INNER_HALF_W-.025 || abs(p.z)+r>INNER_HALF_D-.025)return false;
  const scale=c.root.scale.x, low=p.y-c.below*scale,high=p.y+c.above*scale;
  if(!c.floor&&(low<sandHeightAt(p.x,p.z)+.056||high>WATER_Y-.075))return false;
  for(const {box} of bed.placedBoxes){
    if(low>box.max.y || high<box.min.y)continue;
    const dx=max(0,box.min.x-p.x,p.x-box.max.x), dz=max(0,box.min.z-p.z,p.z-box.max.z);
    if(dx*dx+dz*dz<r*r)return false;
  }
  return true;
}

function space(c:Mover,p:Point,all:Mover[],r:number){
  for(const other of all){
    if(other===c||!other.initialized)continue;
    if(other.pos.distanceToSquared(p)<(r+other.radius*other.root.scale.x)**2)return false;
  }
  return true;
}
const candidate=new V();
function settle(c:Mover,all:Mover[],bed:AquascapeRig,r:number){
  // A rebuild can leave a crab under a newly placed rock. Search nearby
  // clear sand first. New arrivals start in different parts of the tank.
  let best=Infinity;
  for(let j=0;j<185;j++){
    const u=.5+.5*sin(j*4.83+c.phase);
    const x=(INNER_HALF_W-r-.035)*Math.sin(j*2.4+c.phase);
    const z=(INNER_HALF_D-r-.035)*cos(j*4.72+c.phase);
    const y=c.floor?sandHeightAt(x,z):(WATER_Y-.46)*(.45+.55*u);
    candidate.set(x,y,z);
    if(!fits(c,candidate,bed,r))continue;
    const score=candidate.distanceToSquared(c.pos)+(space(c,candidate,all,r)?0:64);
    if(score<best){best=score;c.last.copy(candidate);}
  }
  if(best<Infinity)c.pos.copy(c.last);
  c.initialized=true;
}

export function placeCritter(c:Mover,all:Mover[],bed:AquascapeRig,near?:Point){
  // Only one star climbs the viewing pane. The others show their upper
  // surfaces on the sand. Avoid obscuring the centre of the aquarium.
  if(c.speciesId==='blueStar' && all.some(x=>x.speciesId==='blueStar') && !all.some(x=>x.glass)){
    c.glass=true;
    c.pos.set(-INNER_HALF_W*.67,WATER_Y*.45,INNER_HALF_D-.016);
    if(fits(c,c.pos,bed,c.radius*c.root.scale.x)){
      c.root.position.copy(c.pos);
      c.root.rotation.set(-Math.PI*.5,.25,0,'XYZ');
      c.initialized=true;
      return;
    }
    c.glass=false;
  }
  c.pos.set(INNER_HALF_W*.73*sin(c.phase),WATER_Y*(.63+.16*cos(c.phase*2)),
    INNER_HALF_D*(c.floor?.46+.35*cos(c.phase*1.55):.29*cos(c.phase)));
  if(near)c.pos.copy(near);
  settle(c,all,bed,c.radius*c.root.scale.x);
  c.root.position.copy(c.pos);
  c.root.rotation.y=c.yaw;
}

const steer=new V(),delta=new V();
export function updateTide(all:Mover[],bed:AquascapeRig,foods:Food[],eco:EcosystemState,dt:number) {
  for(let i=0;i<all.length;i++){
    const c=all[i],{pos:p,vel:v,root,goal,phase,speciesId:id}=c;
    const info=critters[id],gait=info.gait,drift=gait==='drift',horse=gait==='hitch',crab=gait==='scuttle';
    const scale=root.scale.x,r=scale*c.radius;
    c.clock+=dt;
    const t=c.clock;
    if(!fits(c,p,bed,r)){
      c.glass=false;
      settle(c,all,bed,r);
    }
    let meal:Food|undefined,dist=1.7;
    for(const f of foods){
      if(!f.active||c.satiety>=94)continue;
      const d=f.pos.distanceToSquared(p);
      if(d<dist && (!c.floor || c.glass || f.pos.y<p.y+.23)){dist=d;meal=f;}
    }
    const eating=!!meal && dist<(r+.064)**2;
    if(meal && eating){
      meal.active=meal.mesh.visible=false;
      c.satiety=min(100,c.satiety+31);
      c.feeding=.93;
    }
    const current=eco.current;
    const content=abs(info.flow-current)<.48, favourite=eco.counts[info.favorite]>0;
    c.satiety=max(0,c.satiety-dt*(c.floor?.125:.18));
    c.happiness+=dt*.19*((47+eco.oxygen*.16+eco.clarity*.09+(favourite?12:0)+(content?10:1)
      +(c.satiety>36?6:-9)-max(0,eco.salinity-35.6)*12)-c.happiness);
    c.timer-=dt;
    if(c.glass){
      const x=INNER_HALF_W*(-.63+.22*sin(t*.058));
      const y=WATER_Y*(.48+.212*sin(t*.044+phase));
      candidate.set(x,y,p.z);
      if(fits(c,candidate,bed,r))p.lerp(candidate,min(1,dt*.19));
      root.position.copy(p);
      root.rotation.set(-Math.PI*.5,t*.035,0,'XYZ');
      c.animate(t);
      c.feeding=max(0,c.feeding-dt);
      c.activity=c.feeding>0?'Taking a morsel':'Climbing the glass on two rows of tube feet';
      continue;
    }
    const sweep=.19*t+phase, dash=crab?max(0,sin(t*1.58))**.65:1;
    const pulse=drift ? sin((t+phase)*pulseRate(id)) : 0;
    if(drift){
      // A slow elliptic current around the long axis carries the animals
      // even between bell contractions.
      const angle=(t-phase)*(.12+.013*(i%3))*(.63+.34*current)+phase;
      goal.set((INNER_HALF_W-r-.18)*(.73+.18*cos(phase))*cos(angle),
        WATER_Y*(.65+.188*sin(angle))+.059*pulse,
        (INNER_HALF_D-r)*.66*sin(angle*.7+phase));
    }else if(horse){
      let index=0,count=0,rank=0;
      for(let j=0;j<i;j++)if(critters[all[j].speciesId].gait==='hitch')rank++;
      for(const b of bed.placedBoxes)if(b.id==='fan')count++;
      let found=false;
      for(const b of bed.placedBoxes){
        if(b.id!=='fan'||index++!==rank%count)continue;
        const b0=b.bounds;
        const lane=Math.floor(rank/count)%3;
        goal.set((b0.min.x+b0.max.x)*.5+.17*sin(sweep)+(lane===1?-.32:lane===2?.33:0),
          b0.max.y-.12+.145*cos(sweep)-lane*.39,b0.max.z+r+.11+.078*sin(.55*t));
        found=true;break;
      }
      if(!found)goal.set(.63*INNER_HALF_W*sin(sweep),.54*WATER_Y+.28*sin(.48*t),.5*cos(sweep));
      goal.y=clamp(goal.y,.78,WATER_Y-c.above*scale-.112);
    }else if(c.timer<0||goal.distanceToSquared(p)<.008){
      c.timer=4+3*Math.random();
      goal.set((INNER_HALF_W-r)*(.77*sin(sweep)+.2*cos(t)),
        c.floor?p.y:sandHeightAt(p.x,p.z)+.46+.28*(1+sin(t)),
        (INNER_HALF_D-r)*(.64+.33*cos(sweep*1.81)));
    }
    const speed=drift?.36+.07*pulse:horse?.21:crab?.32*dash:
      c.floor?id==='bunny'?.081:.042:.245;
    steer.copy(meal?.pos??goal).sub(p);
    if(c.floor)steer.y=0;
    if(steer.lengthSq()>.001)steer.normalize().multiplyScalar(meal?.32:speed*min(1,goal.distanceTo(p)*3));
    // Keep individual silhouettes separate and leave a clear lane for the
    // next swimmer even when several are circling the same fan.
    for(const other of all){
      if(c===other)continue;
      delta.subVectors(p,other.pos);
      if(c.floor && abs(delta.y)>.23)continue;
      if(c.floor)delta.y=0;
      if(horse&&critters[other.speciesId].gait==='hitch')delta.y*=.62;
      const separation=r+other.radius*other.root.scale.x+.09, d=delta.length();
      if(d<separation)steer.addScaledVector(delta,2.5*(separation-d)/max(.001,d));
    }
    v.lerp(steer,1-Math.exp(-dt*(crab?9:3)));
    c.last.copy(p);
    p.x+=v.x*dt;
    if(!fits(c,p,bed,r)){p.x=c.last.x;v.x=0;c.timer=0;}
    p.z+=v.z*dt;
    if(!fits(c,p,bed,r)){p.z=c.last.z;v.z=0;c.timer=0;}
    if(c.floor)p.y=sandHeightAt(p.x,p.z)+(crab?.009:.004);
    else {
      p.y+=v.y*dt;
      if(!fits(c,p,bed,r)){p.y=c.last.y;v.y=0;}
    }
    let heading=c.yaw;
    if(horse)heading=1.24*Math.tanh(sin(t*.36+phase)*3);
    else if(drift)heading=.28*sin(sweep);
    else if(v.x*v.x+v.z*v.z>.0001){
      heading=Math.atan2(v.x,v.z);
      if(crab)heading-=Math.sign(v.x)*Math.PI*.5;
    }
    c.yaw+=Math.atan2(sin(heading-c.yaw),cos(heading-c.yaw))*min(1,dt*(crab?3:1.95));
    root.position.copy(p);
    root.rotation.set(0,c.yaw,0,'YXZ');
    if(c.floor){
      const dx=(sandHeightAt(p.x+.06,p.z)-sandHeightAt(p.x-.06,p.z))/.12;
      const dz=(sandHeightAt(p.x,p.z+.06)-sandHeightAt(p.x,p.z-.06))/.12;
      root.rotation.x=-Math.atan(dx*sin(c.yaw)+dz*cos(c.yaw));
      root.rotation.z=Math.atan(dx*cos(c.yaw)-dz*sin(c.yaw));
    }else{
      root.rotation.x=drift?.23*cos(t*.68)+v.z*.42:horse?.08*sin(t*1.7):.11*sin(t*2);
      root.rotation.z=drift?-.24*sin(t*.42)-v.x*.55:.067*cos(t*1.56);
    }
    const moving=clamp(p.distanceTo(c.last)/max(dt,.001)*4,0,1);
    c.steps+=dt*moving;
    c.animate(t,crab?moving:1,c.steps);
    c.feeding=max(0,c.feeding-dt);
    c.activity=c.feeding>0?'Taking a morsel':meal?'Following a sinking morsel':
      horse&&!favourite?'Looking for a sea fan':crab&&moving<.13?'Watching from the sand':info.activity;
  }
}
