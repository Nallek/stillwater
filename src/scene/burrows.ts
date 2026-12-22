import * as THREE from 'three';
import { Skin, V, P, mix, tau, randStream, path } from './critterMesh';
import { lens, finish, fade, sin, cos, PI } from './pigment';
import { INNER_HALF_D, INNER_HALF_W, sandHeightAt } from './constants';
import type { AquascapeRig } from './aquascape';

// The second shape key draws the body into the burrow. The head keeps its
// shape throughout the descent. The moving part below the sand is only 5 cm
// deep, even at full retreat, so it cannot show through the glass bottom.
export function gardenEel(){
  const animal=new THREE.Group(), skin=new Skin(),eye=new Skin('gloss'),rim=new Skin();
  const sand=randStream(92);
  const curve=path([0,-.046,0],[.012,.153,.004],[-.024,.346,-.022],
    [-.016,.548,-.021],[.007,.69,.028],[.006,.759,.121]);
  const bend=(p:P):[P,P]=>{
    const f=fade(-.01,.71,p.y), head=fade(.53,.692,p.y);
    return [new V(.071*f*f,-.029*f,.166*f*f),
      new V(-p.x*(1-head),-Math.min(.827,Math.max(0,p.y+.046)), -p.z*(1-head)-head*.103)];
  };
  // Keep the exposed head, gill plates, pupils and lip on identical curves.
  skin.move=eye.move=bend;
  const ink='#261f1d',ivory='#f1e6c8',back='#ada289';
  skin.tube(curve,t=>.024+.004*t+.009*fade(.83,.922,t)-.011*fade(.94,1,t),
    (t,a)=>mix(back,ivory,.61+.32*cos(a+.37)),62,22);
  skin.oval(new V(.006,.758,.121),.027,.024,.032,ivory,12,24);
  for(const s of [-1,1]){
    const n=new V(s,.062,.092).normalize(),o=new V(.006+.0295*s,.753,.102);
    skin.oval(o,.008,.021,.022,(t,a)=>mix('#6c5235','#d4bb89',.46+.28*cos(a*7+18*t)),14,28);
    lens(eye,o.clone().addScaledVector(n,.005),n,.0164,'#edbf33',1,.65,.96);
    if(s>0)animal.userData.focus=o.toArray();
    const cheek=new V(.007+s*.029,.703,.052);
    skin.oval(cheek,.004,.010,.014,ink,8,14);
    skin.tube(path([.007+s*.019,.699,.047],[.008+s*.036,.669,.03],[.009+s*.032,.642,.016]),
      t=>.006*sin(PI*t),'#af9166');
    skin.tube(t=>new V(.006+s*.023*sin(t*1.44),.759-.004*t,.153-.026*t*t),
      t=>.0019*(1-.52*t),ink,9,5);
    skin.oval(new V(.006+s*.012,.771,.142),.002,.002,.002,ink);
  }
  // Dark central mouth, a shallow displaced lip and loose grains.
  rim.surface(6,30,(t,a)=>{
    const r=.096*t*(1+.09*sin(5*a)+.05*cos(7*a));
    return new V(r*sin(a),.005+.013*sin(PI*t)-.018*t**4,r*cos(a));
  },(t,a)=>mix('#34221a','#ccac7d',fade(.24,.64,t)+.08*sin(7*a)));
  rim.oval(new V(0,-.031,0),.092,.03,.092,'#8f7951',7,23);
  for(let j=0;j<36;j++){
    const a=tau*sand(),d=.047+sand()*.045,s=.002+.006*sand();
    rim.oval(new V(d*cos(a),.012-.009*(d/.09)**3,d*sin(a)),s,s*.8,s*1.2,
      mix('#8e6e48','#ebd5ab',sand()),3,6);
  }
  finish(animal,skin,'gardenEel','burrow');
  finish(animal,eye,'','burrow');
  animal.add(rim.mesh('sandLip'));
  return animal;
}

// A continuous vaulted cavity, surrounded by fractured live rock. Only
// present in the aquarium. Each species shares one cached den mesh, kept
// separate from the moving jaw, body and fins.
const dens=new Map<boolean,THREE.Mesh>();
export function morayDen(zebra:boolean){
  const cached=dens.get(zebra);
  if(cached)return cached.clone();
  const rock=new Skin(),rnd=randStream(zebra?128:55);
  const dark='#2e2226',base=zebra?'#68595a':'#726159',lit='#b4997b';
  const outline=(a:number)=>1+.074*sin(5*a+.5)+.048*cos(9*a)+.043*sin(3*a);
  const lip=(a:number)=>.35+.071*sin(5*a+.41)+.036*sin(13*a);
  // Run from a sealed back through the shadowed inner wall, across the
  // front rim and along the outer roof. A clear channel contains the tail.
  rock.surface(56,66,(t,a)=>{
    const f=outline(a),g=fade(.35,.53,t),rear=fade(.55,1,t);
    const inside=fade(0,.082,t), back=1-fade(.83,1,t);
    const z=THREE.MathUtils.lerp(-1.65,lip(a),fade(0,.38,t))-.19*g-rear*1.821;
    const w=(.397+g*(.22+.08*sin(4*a+t*17)))*f*inside*back;
    const h=(.369+g*(.212+.05*cos(7*a-t*23)))*f*inside*back;
    return new V(w*cos(a),.282+.075*sin(a)*inside*back+h*sin(a)-.3*rear,z);
  },(t,a)=>mix(dark,mix(base,lit,.29+.26*sin(a)+.17*sin(12*a+t*19)),fade(.25,.44,t)));
  // Low scree seals the gap below the jaw. A shadowed inner ledge
  // prevents the cave reading as a hollow arch from the front glass.
  rock.oval(new V(0,.006,-.29),.456,.135,.651,'#35282a',12,24);
  for(const side of [-1,1]){
    for(let j=0;j<26;j++){
      const a=.31+rnd()*.48, r=.044+.127*rnd();
      rock.oval(new V(side*a,.01+rnd()*.085,.395-.69*rnd()),r*1.06,r*.83,r,
        mix('#48383a','#8c7561',rnd()),6,11);
    }
    rock.oval(new V(side*.531,.156,-.376),.248,.356,.81,base,9,16);
  }
  for(let j=0;j<74;j++){
    const a=rnd()*PI, z=.24-rnd()*1.66, f=outline(a),r=.069+rnd()*.17;
    const o=new V(cos(a)*.59*f,.224+.592*sin(a)*f+.088*z,z);
    const tint=rnd()<.17?'#80505a':rnd()<.2?'#665e42':base;
    rock.surface(7,12,(t,b)=>{
      const k=r*(1+.16*sin(4*b+t*5)+.09*cos(b*3-t*6))*sin(t*PI);
      return new V(o.x+k*cos(b),o.y+r*.73*cos(PI*t),o.z+k*sin(b)*1.16);
    },(t,b)=>mix(tint,lit,.15+.26*cos(PI*t)+.16*sin(7*b+j*t)));
  }
  const group=new THREE.Group();
  finish(group,rock,'limestone','den');
  const mesh=group.children[0] as THREE.Mesh;
  dens.set(zebra,mesh);
  return mesh.clone();
}

export type Anchor={
  speciesId:string, root:THREE.Group, pos:P, lane:number, phase:number,
  initialized:boolean, yaw:number, home:P, head:P, exposure:number, alarm:number,
};

// The entire retreat path is checked against the current rotated placement
// bounds. No furniture is added to the player's inventory or saved layout.
const footprint=new THREE.Box3(),neighbour=new THREE.Box3();
function bounds(c:Anchor,x:number,z:number,box=footprint){
  const eel=c.speciesId==='gardenEel',s=c.root.scale.x;
  const dx=sin(c.yaw), dz=cos(c.yaw);
  const halfW=eel?.141:.87, halfD=eel?.222:1.446;
  const w=s*(halfW*Math.abs(dz)+halfD*Math.abs(dx)),d=s*(halfD*Math.abs(dz)+halfW*Math.abs(dx));
  const cx=x+(eel?.11:-.36)*s*dx, cz=z+(eel?.11:-.36)*s*dz;
  box.min.set(cx-w,0,cz-d);
  box.max.set(cx+w,sandHeightAt(x,z)+s*(eel?.84:1.24),cz+d);
  return box;
}
const isGarden=(c:Anchor)=>c.speciesId==='gardenEel';
export const isResident=(id:string)=>id==='gardenEel'||id==='greenMoray'||id==='zebraMoray';
function clear(c:Anchor,all:Anchor[],bed:AquascapeRig,x:number,z:number){
  const b=bounds(c,x,z);
  if(b.min.x<.033-INNER_HALF_W||b.max.x>INNER_HALF_W-.033||
     b.min.z<.033-INNER_HALF_D||b.max.z>INNER_HALF_D-.033)return false;
  for(const other of bed.placedBoxes)if(b.intersectsBox(other.box))return false;
  for(const o of all){
    if(!o.initialized||o===c||!isResident(o.speciesId))continue;
    if(b.intersectsBox(bounds(o,o.home.x,o.home.z,neighbour)))return false;
  }
  return true;
}
export function anchor(c:Anchor,all:Anchor[],bed:AquascapeRig){
  const garden=isGarden(c);
  if(c.initialized&&clear(c,all,bed,c.home.x,c.home.z))return;
  if(!garden&&!c.root.getObjectByName('den'))c.root.add(morayDen(c.speciesId==='zebraMoray'));
  const side=c.speciesId==='greenMoray'?0:c.lane%2===0?-1:1;
  const band=c.lane%5;
  c.yaw=garden?-1.14+.38*cos(c.phase):side===0?-.17:-side*.034;
  const x0=garden?((band===0?0:Math.ceil(band/2)*(band%2?1:-1))*.232*INNER_HALF_W+.219*sin(c.phase*2.83)+.38*(Math.floor(c.lane/5)%2)):
    side*INNER_HALF_W*.644;
  const z0=garden?(.5-.267*Math.floor(c.lane/5))*INNER_HALF_D+.218*sin(c.phase*1.73):INNER_HALF_D*.452;
  for(let j=0;j<660;j++){
    if(!garden&&j===320)c.yaw=0;
    const f=j<240?.114*Math.sqrt(j):0;
    const x=!garden&&j===320?x0:j<240?x0+f*sin(2.4*j):INNER_HALF_W*sin(1.19*j);
    const z=!garden&&(j===320||j===321)?INNER_HALF_D-.04-1.086*c.root.scale.x:
      j<240?z0+f*cos(2.4*j):INNER_HALF_D*cos(2.72*j);
    if(!clear(c,all,bed,x,z))continue;
    c.home.set(x,sandHeightAt(x,z),z);
    c.root.position.copy(c.home);
    c.root.rotation.set(0,c.yaw,0);
    c.pos.copy(c.home);
    c.root.visible=c.initialized=true;
    return;
  }
  // A packed layout can temporarily have no open substrate. Never expose
  // the model through rock or glass. Retry when the layout changes.
  c.initialized=c.root.visible=false;
}

type Resident=Anchor & {clock:number,parts:THREE.Mesh[],hitMesh:THREE.Mesh,feeding:number,activity:string};
type Neighbour={pos:P,vel:P};
export function attend(c:Resident,all:Anchor[],swimmers:Neighbour[],dt:number,current:number,food:boolean){
  const t=c.clock,s=c.root.scale.x,meal=c.feeding>0;
  if(isGarden(c)){
    // A passing fish casts a local shadow. Only its immediate neighbours
    // recoil. Stagger both the alert interval and the slower re-emergence.
    c.alarm=Math.max(0,c.alarm-dt);
    for(const f of swimmers){
      const h=f.pos.y-c.home.y;
      if(h>1.23*s||h<.21*s||f.vel.lengthSq()<.018)continue;
      if((f.pos.x-c.home.x)**2+(f.pos.z-c.home.z)**2<.39*s*s)c.alarm=.92+.46*cos(c.phase);
    }
    for(const o of all){
      if(o===c||isResident(o.speciesId))continue;
      if(o.pos.distanceToSquared(c.home)<(.52+.38*o.root.scale.x)**2)c.alarm=1.22;
    }
    const shy=c.alarm>0;
    const bite=meal?sin(PI*Math.min(1,c.feeding/1.25))**2:Math.max(0,cos(2.03*t+sin(t)))**12;
    const target=shy?0:Math.min(1,.792+.086*sin(.64*t)+.068*cos(1.2*t)+.091*sin(c.phase*1.47)+.126*bite+(food?.093:0));
    c.exposure+=(target-c.exposure)*(1-Math.exp(-dt*(shy?10.3:1.42+.42*sin(c.phase))));
    const bend=(.39+.32*sin(1.57*t)+.225*cos(.84*t)+.4*(current-1)+.24*bite)*c.exposure;
    for(const m of c.parts)if(m.name==='burrow'&&m.morphTargetInfluences){
      m.morphTargetInfluences[0]=bend;
      m.morphTargetInfluences[1]=1-c.exposure;
      m.visible=c.exposure>.044;
    }
    c.head.set(.006+.071*bend,.75-.827*(1-c.exposure)-.029*bend,.104*c.exposure+.166*bend);
    c.head.y=Math.max(.006,c.head.y);
    c.hitMesh.scale.set(.49,Math.max(.14,c.head.y*2.6),.87);
    c.hitMesh.position.copy(c.head).multiplyScalar(.51);
    c.activity=shy?'Withdrawing into the sand':c.exposure<.53?'Peeking out of the burrow':
      bite>.43||food?'Picking plankton from the current':'Leaning into the current';
  }else{
    const zebra=c.speciesId==='zebraMoray';
    const lean=sin(t*(zebra?.44:.32)+.5*sin(t*.49));
    const peek=fade(-.91,.92,lean);
    c.alarm=Math.max(0,c.alarm-dt);
    const extend=c.alarm>0?0:food||meal?1:.08+.43*peek+.47*Math.max(0,sin(t*.23+c.phase))**7;
    c.exposure+=(extend-c.exposure)*(1-Math.exp(-dt*(meal?3.3:1.42)));
    const yaw=(.087+.104*c.exposure)*sin(t*.67+.28*sin(1.14*t));
    const z=-.536+.539*c.exposure;
    const y=.265+.027*cos(t*1.36)-.027*Number(zebra);
    for(const part of c.parts){
      part.position.set(0,y,z);
      part.rotation.y=yaw;
      const w=part.morphTargetInfluences;
      if(w){
        // Ventilation continues inside the den. The hidden tail barely stirs.
        const gape=part.name==='gape';
        w[0]=gape?sin(t*2.18+.19*sin(1.24*t)):.11*sin(t);
        w[1]=gape?0:.11*cos(t);
      }
    }
    c.head.set(.85*sin(yaw),y+.169,z+.85*cos(yaw));
    c.hitMesh.position.copy(c.head);
    c.hitMesh.scale.set(.145,.166,.235);
    c.activity=c.alarm>0?'Backing into the den':meal?'Taking a morsel at the den entrance':food||c.exposure>.62?
      'Extending from the crevice to investigate':c.exposure<.219?
      'Sheltering in a dark crevice':'Ventilating the gills at the den entrance';
  }
  c.pos.copy(c.head).applyQuaternion(c.root.quaternion).multiplyScalar(s).add(c.home);
}
