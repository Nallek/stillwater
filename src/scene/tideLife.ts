import * as THREE from 'three';
import { gardenEel, anchor, attend, isResident } from './burrows';
import { shark } from './sharks';
import { ray } from './rays';
import { moray } from './moray';
import { octopus, articulate } from './octopus';
import { activeHabitat } from '../game/habitats';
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
    case 'gardenEel': return gardenEel();
    case 'whale': case 'hammerhead': case 'blacktip': return shark(id);
    case 'southern': case 'eagle': case 'ribbonRay': return ray(id);
    case 'greenMoray': case 'zebraMoray': return moray(id==='zebraMoray');
    case 'giantPacific': case 'blueRing': return octopus(id==='blueRing');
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
    case 'shark': return [id==='hammerhead'?.39:.16,-1.26];
    case 'ray': return [1.01,-.67];
    case 'octopus': return [.42,-.68];
    case 'burrow': return [.12,-1.06];
    case 'moray': return [.08,-1.17];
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
    if(m.name==='burrow'&&m.morphTargetInfluences){
      m.morphTargetInfluences[0]=.34*sin(t*1.2);
      m.morphTargetInfluences[1]=0;
      continue;
    }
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
    const rate=m.name==='swim'?(id==='whale'?1.86:id==='greenMoray'||id==='zebraMoray'?2.61:3.64):
      m.name==='gape'?2.08:m.name==='mantle'?2.87:m.name==='wings'?(id==='eagle'?2.15:3.13):
      m.name==='flutter'?29:m.name==='creep'?1.22:m.name==='ruffle'?11:
      m.name==='steps'?10:m.name==='reach'?2.2:pulseRate(id);
    const angle=(m.name==='steps'?stride:t)*rate;
    const amp=m.name==='steps'||m.name==='wings'||m.name==='swim'?moving:1;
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
  const floor=gait==='creep'||gait==='scuttle'||gait==='octopus',jelly=gait==='drift',horse=gait==='hitch';
  const rig=gait==='octopus'?articulate(root,id==='blueRing'):undefined;
  const phase=2.4*index+.19;
  const radius=gait==='burrow'?.21:gait==='shark'||gait==='moray'?1.071:gait==='octopus'?1.015:gait==='ray'?
    id==='eagle'?1.51:id==='ribbonRay'?.93:1.21:horse?.231:id==='nettle'?.36:jelly?.281:gait==='hover'?.396:gait==='scuttle'?.333:.245;
  const above=gait==='shark'?.42:gait==='moray'?.37:gait==='octopus'?.76:gait==='ray'?.37:horse?.353:gait==='creep'&&id!=='bunny'?.074:.275;
  const below=id==='mantis'?.135:id==='cuttle'?.164:gait==='shark'||gait==='ray'?.36:gait==='moray'?.28:id==='nettle'?.795:jelly?id==='luna'?.208:.38:horse?.32:floor?0:.23;
  const pos=new V(),vel=new V(),goal=new V(),last=new V();
  return {root,parts,speciesId:id,pos,vel,goal,last,radius,above,below,phase,floor,clock:phase,
    home:new V(),head:new V(),exposure:.82,alarm:0,
    lane:0,orbit:0,stroke:phase,effort:1,rest:0,timer:0,feeding:0,steps:0,yaw:horse?-1.25:gait==='hover'?-.92:0,initialized:false,glass:false,
    dispose:rig?.dispose,
    animate:(t:number,moving=1,stride=t,ground=false,feeding=0)=>{
      pose(id,parts,t+phase,moving,stride+phase);
      rig?.animate(t+phase,ground,feeding);
    }};
}

type Mover=ReturnType<typeof makeCritter> & {
  hitMesh:THREE.Mesh, activity:string, satiety:number, happiness:number, baseScale:number, id:string,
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

// Swim at nearly constant linear speed on the long sides of the tank.
// Leave room for the entire turning animal, including its tail at full stroke.
function circuit(c:Mover,bed:AquascapeRig,dt:number,flow:number,all:Mover[]) {
  const id=c.speciesId,kind=critters[id].gait;
  const shark=kind==='shark',whale=id==='whale',eagle=id==='eagle';
  if(!(shark||kind==='ray')||!activeHabitat?.ocean)return false;
  const s=c.root.scale.x, r=c.radius*s, t=c.clock, a=c.orbit;
  const main=activeHabitat.id;
  const rx=INNER_HALF_W-r-.24, rz=INNER_HALF_D-r-.16;
  const side=(id==='blacktip'||id==='southern')?1:-1;
  const bottom=kind==='ray'&&!eagle;
  const sift=bottom?THREE.MathUtils.smoothstep(sin(.337*t+c.phase),-.48,.61):0;
  const surge=.5+.5*sin(.642*t+sin(.35*t));
  const feeding=whale?THREE.MathUtils.smoothstep(sin(t*.184),.18,.85):0;
  const speed=(whale?.96-.31*feeding:shark?.95+.17*surge:eagle?.69+.19*surge:.513-.468*sift)*(.84+.12*flow);
  c.effort=bottom?1-.802*sift:eagle?.51+.47*surge:whale?.86-.27*feeding:.84+.139*surge;
  c.stroke+=dt*(.32+.68*c.effort);
  c.rest=bottom?sift:whale?feeding:surge;
  const dx=rx*cos(a), dz=-rz*sin(a);
  c.orbit+=side*dt*speed/Math.max(.7,Math.hypot(dx,dz));
  const level=whale?.634+.109*feeding:id==='hammerhead'?.709:id==='blacktip'?.478:
    eagle?(main==='shoals'?.61:.292):id==='southern'?.259:.183;
  const x=rx*sin(a),z=rz*cos(a);
  const p=c.pos;
  const bank=(shark?.154:eagle?.272:.12*(1-sift))*side*sin(a);
  // Look ahead on both sides of each obstacle. Ease up before a coral
  // enters the swept body radius and settle back down after the tail clears.
  let y=level*WATER_Y+(.064*WATER_Y)*sin(1.87*a+c.phase*.38);
  const drop=(c.below+abs(bank)*.34)*s+.065;
  const floor=sandHeightAt(x,z)+(bottom?s*(.164-.047*sift)+.035:drop+.14);
  y=max(THREE.MathUtils.lerp(y,floor,sift),floor);
  // Leave room for a moray's den and keep the buried tail under cover.
  for(const neighbour of all){
    if(!neighbour.initialized||critters[neighbour.speciesId].gait!=='moray')continue;
    const d=Math.hypot(neighbour.home.x-x,neighbour.home.z-z);
    const over=neighbour.home.y+neighbour.root.scale.x*1.23+drop;
    y+=max(0,over-y)*(1-THREE.MathUtils.smoothstep(d-r,2.02,3.28));
  }
  for(const {box:b} of bed.placedBoxes){
    const lift=b.max.y+drop-y;
    if(lift<=0)continue;
    const w=max(0,b.min.x-x,x-b.max.x),d=max(0,b.min.z-z,z-b.max.z);
    const offset=Math.sqrt(w*w+d*d)-r;
    y+=lift*(1-THREE.MathUtils.smoothstep(offset,0,1.43));
  }
  y=min(WATER_Y-.16-(c.above+.08)*s,y);
  if(bottom&&y-floor>.16)c.rest=0;
  const pitch=dt?clamp(-Math.atan2(y-p.y,dt*speed),-.14,.14):0;
  c.root.rotation.set(THREE.MathUtils.lerp(c.root.rotation.x,pitch,min(1,dt*3)),Math.atan2(side*dx,side*dz),bank,'YXZ');
  p.set(x,y,z);
  c.root.position.copy(p);
  c.initialized=true;
  return true;
}

export function placeCritter(c:Mover,all:Mover[],bed:AquascapeRig,near?:Point){
  while(all.some(o=>o.speciesId===c.speciesId&&o.lane===c.lane))c.lane++;
  const id=c.speciesId;
  if(activeHabitat?.sea&&isResident(id)){
    anchor(c,all,bed);
    if(c.initialized)attend(c,all,[],0,1,false);
    return;
  }
  const base=id==='whale'?.13:id==='hammerhead'?.52:id==='blacktip'?-1.05:id==='eagle'?-.44:
    id==='southern'?.62:id==='greenMoray'?.21:id==='zebraMoray'?1.04:-.14;
  c.orbit=base+c.lane*(id==='hammerhead'?1.27:id==='eagle'?1.41:id==='blacktip'||id==='ribbonRay'?2.094:Math.PI);
  if(circuit(c,bed,0,1,all))return;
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
  if(critters[id].gait==='octopus')c.pos.set(id==='giantPacific'?0:c.lane===0?-2.67:2.67,.32,INNER_HALF_D*.55);
  if(near)c.pos.copy(near);
  settle(c,all,bed,c.radius*c.root.scale.x);
  c.root.position.copy(c.pos);
  c.root.rotation.y=c.yaw;
}

const steer=new V(),delta=new V();
export function updateTide(all:Mover[],bed:AquascapeRig,foods:Food[],eco:EcosystemState,dt:number,swimmers:{pos:Point,vel:Point}[]=[]) {
  for(let i=0;i<all.length;i++){
    const c=all[i],{pos:p,vel:v,root,goal,phase,speciesId:id}=c;
    const info=critters[id],gait=info.gait,drift=gait==='drift',horse=gait==='hitch',crab=gait==='scuttle';
    const scale=root.scale.x,r=scale*c.radius;
    c.clock+=dt;
    const t=c.clock;
    const cruising=circuit(c,bed,dt,eco.current,all);
    const settled=isResident(id)&&!!activeHabitat?.sea;
    if(settled){
      if(c.initialized||c.timer<=0){
        anchor(c,all,bed);
        if(!c.initialized)c.timer=1;
      }
      if(!c.initialized){c.timer-=dt;continue;}
    }
    if(!settled&&!cruising&&!fits(c,p,bed,r)){
      c.glass=false;
      settle(c,all,bed,r);
    }
    let meal:Food|undefined,dist=1.7;
    for(const f of foods){
      if(!f.active||c.satiety>=94)continue;
      const d=f.pos.distanceToSquared(p);
      if(d<dist && (!c.floor || c.glass || f.pos.y<p.y+.23)){dist=d;meal=f;}
    }
    const eating=!!meal && dist<(settled?.19:r+.064)**2 && (gait!=='burrow'||c.exposure>.44);
    if(meal && eating){
      meal.active=meal.mesh.visible=false;
      c.satiety=min(100,c.satiety+31);
      c.feeding=.93;
    }
    const oct=gait==='octopus';
    const current=eco.current;
    const content=abs(info.flow-current)<.48, favourite=eco.counts[info.favorite]>0;
    c.satiety=max(0,c.satiety-dt*(c.floor?.125:.18));
    c.happiness+=dt*.19*((47+eco.oxygen*.16+eco.clarity*.09+(favourite?12:0)+(content?10:1)
      +(c.satiety>36?6:-9)-max(0,eco.salinity-35.6)*12)-c.happiness);
    c.timer-=dt;
    if(settled){
      attend(c,all,swimmers,dt,current,!!meal);
      c.feeding=max(0,c.feeding-dt);
      continue;
    }
    if(cruising){
      c.animate(c.stroke,c.effort);
      c.feeding=max(0,c.feeding-dt);
      c.activity=c.feeding>0?'Taking a morsel':
        id==='whale'?(c.rest>.51?'Rising to filter plankton':'Cruising on a long, shallow arc'):
        id==='eagle'&&c.rest<.24?'Coasting with wings outstretched':
        id==='hammerhead'&&c.lane?'Following the lead hammerhead':
        id==='southern'&&c.rest>.58?'Searching the sand with the disc':
        id==='ribbonRay'&&c.rest>.58?'Settling on a patch of sand':info.activity;
      continue;
    }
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
    const rest=THREE.MathUtils.smoothstep(sin(t*(oct?.364:id==='mantis'?.772:.64)+phase),-.24,.81);
    const pulse=drift ? sin((t+phase)*pulseRate(id)) : 0;
    if(drift){
      // A slow elliptic current around the long axis carries the animals
      // even between bell contractions.
      const angle=(t-phase)*(.12+.013*(i%3))*(.63+.34*current)+phase;
      goal.set((INNER_HALF_W-r-.18)*(.73+.18*cos(phase))*cos(angle),
        WATER_Y*((id==='lagoonJelly'&&!eco.actinic?.735:id==='nettle'?.61:.64)+.127*sin(angle))+.059*pulse,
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
        goal.set((b0.min.x+b0.max.x)*.5+(id==='pygmy'?.046:.104)*sin(sweep)+(lane===1?-.32:lane===2?.33:0),
          b0.max.y-.12+.066*cos(sweep)-lane*.39,b0.max.z+r+.045+.031*sin(.55*t));
        found=true;break;
      }
      if(!found)goal.set(.63*INNER_HALF_W*sin(sweep),.54*WATER_Y+.28*sin(.48*t),.5*cos(sweep));
      goal.y=clamp(goal.y,.78,WATER_Y-c.above*scale-.112);
    }else if(c.timer<0||goal.distanceToSquared(p)<.008){
      // Short excursions, with a return to a crevice, food patch or rock.
      // The target is on the clear side of the live placement box.
      const shelter=bed.placedBoxes.find(b=>b.id===info.favorite) ??
        bed.placedBoxes.find(b=>b.id==='rock'||b.id==='arch');
      if(shelter&&(id==='mantis'||oct||sin(t*.37+phase)>.05)){
        const b=shelter.box;
        c.timer=3.7+2.3*(1+sin(t*.31));
        goal.set(clamp((b.min.x+b.max.x)*.5+sin(t*.73)*(id==='mantis'?.24:.63),
            -INNER_HALF_W+r+.05,INNER_HALF_W-r-.05),
          p.y,min(INNER_HALF_D-r-.047,b.max.z+r+.111+.21*max(0,sin(phase+t))));
      }else{
        c.timer=4+3*Math.random();
        goal.set((INNER_HALF_W-r)*(.77*sin(sweep)+.2*cos(t)),
          c.floor?p.y:sandHeightAt(p.x,p.z)+.46+.28*(1+sin(t)),
          (INNER_HALF_D-r)*(.52+.421*cos(sweep*1.81)));
      }
    }
    if(gait==='hover'){
      const low=sandHeightAt(p.x,p.z)+c.below*scale+.073;
      goal.y=low+(id==='mantis'?.056:.143)*(1-rest);
      if(id==='cuttle')goal.y+=.027*abs(sin(t*4.8));
    }
    const crawl=(.026+.126*(.5+.5*cos(1.62*(t+phase)))**1.5)*min(1,scale+.24);
    const speed=oct?crawl*(1-.77*rest):drift?.259+.104*pulse:horse?id==='pygmy'?.132:.204:
      crab?(id==='boxer'?.172:.402)*dash:c.floor?(id==='bunny'?.059:.027)*(1-.71*rest):
      id==='mantis'?.38*(1-.96*rest):.162*(.64+.33*cos(t*4.8));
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
    if(oct)steer.clampLength(0,.165);
    v.lerp(steer,1-Math.exp(-dt*(crab?9:3)));
    c.last.copy(p);
    p.x+=v.x*dt;
    if(!fits(c,p,bed,r)){p.x=c.last.x;v.x=0;c.timer=0;}
    p.z+=v.z*dt;
    if(!fits(c,p,bed,r)){p.z=c.last.z;v.z=0;c.timer=0;}
    if(c.floor)p.y=sandHeightAt(p.x,p.z)+(oct?.003:crab?.009:.004);
    else {
      p.y+=v.y*dt;
      if(!fits(c,p,bed,r)){p.y=c.last.y;v.y=0;}
    }
    let heading=c.yaw;
    if(oct){
      // A crawling octopus pulls in any direction, keeping its eyes forward.
      heading=.41*sin(t*.56+phase)+.38*Math.atan2(v.x,.092+abs(v.z));
    }else if(horse)heading=(c.lane%2?1:-1)*(1.12+.17*sin(t*.73+phase));
    else if(drift)heading=.28*sin(sweep);
    else if(v.x*v.x+v.z*v.z>.0001){
      heading=Math.atan2(v.x,v.z);
      if(crab)heading-=Math.sign(v.x)*Math.PI*.5;
    }
    c.yaw+=Math.atan2(sin(heading-c.yaw),cos(heading-c.yaw))*min(1,dt*(crab?3:1.95));
    root.position.copy(p);
    root.rotation.set(0,c.yaw,0,'YXZ');
    if(c.floor&&!oct){
      const dx=(sandHeightAt(p.x+.06,p.z)-sandHeightAt(p.x-.06,p.z))/.12;
      const dz=(sandHeightAt(p.x,p.z+.06)-sandHeightAt(p.x,p.z-.06))/.12;
      root.rotation.x=-Math.atan(dx*sin(c.yaw)+dz*cos(c.yaw));
      root.rotation.z=Math.atan(dx*cos(c.yaw)-dz*sin(c.yaw));
    }else if(!oct){
      root.rotation.x=drift?.23*cos(t*.68)+v.z*.42:horse?.08*sin(t*1.7)-.13*min(1,c.feeding):
        id==='cuttle'?.043*sin(t*4.8):.056*sin(t*2);
      root.rotation.z=drift?-.24*sin(t*.42)-v.x*.55:.067*cos(t*1.56);
    }
    const moving=clamp(p.distanceTo(c.last)/max(dt,.001)*4,0,1);
    c.steps+=dt*moving;
    c.animate(t,crab?moving:1,c.steps,true,sin(Math.PI*clamp(c.feeding/.93,0,1)));
    c.feeding=max(0,c.feeding-dt);
    c.activity=c.feeding>0?'Taking a morsel':meal?'Following a sinking morsel':
      id==='mantis'&&rest>.7?'Scanning from the den entrance':
      id==='cuttle'&&p.y<sandHeightAt(p.x,p.z)+.32?'Walking over the sand on its arms':
      id==='lagoonJelly'&&!eco.actinic?'Pulsing toward the light':
      drift&&pulse<-.54?'Drifting between pulses':
      horse&&favourite&&p.distanceToSquared(goal)<.088?'Holding beside a fan and watching for prey':
      oct&&rest>.76?'Pausing to explore with its arm tips':
      oct&&crawl<.069?'Testing the sand with its suckers':oct?'Reaching and drawing itself forward':
      horse&&!favourite?'Looking for a sea fan':crab&&moving<.13?'Watching from the sand':info.activity;
  }
}
