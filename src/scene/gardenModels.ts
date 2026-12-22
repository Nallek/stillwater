import * as THREE from 'three';
import { GardenPlant, GardenStone } from '../game/garden';
import { WaterRig, enhanceUnderwaterMaterial } from './water';
import { mergeGroupByMaterial } from './mergeUtils';
import { CURRENT_TANK_TIER, WATER_Y } from './constants';

const V = THREE.Vector3;
const tau = 2*Math.PI;
const up = new V(0,1,0);
const polar = (angle:number, r:number, y:number) => new V(r*Math.cos(angle),y,r*Math.sin(angle));
type Point = THREE.Vector3;
type Paint = THREE.Color;
type Sweep = (t:number,u:number)=>Point;

// Every blade, stem and rib of a plant goes into the same indexed surface.
// Colour is painted at the vertices so a whole meadow uses one material.
class Herb {
  p:number[]=[];
  rgb:number[]=[];
  faces:number[]=[];
  strip(rows:number, cols:number, at:Sweep, color:(t:number,u:number)=>Paint) {
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const t=j/rows, u=i/cols, p=at(t,u), c=color(t,u);
      const k=this.p.length/3, b=k+cols+1;
      this.p.push(p.x,p.y,p.z);
      this.rgb.push(c.r,c.g,c.b);
      if(i<cols && j<rows)this.faces.push(k,b,k+1,b,b+1,k+1);
    }
  }
  stem(path:(t:number)=>Point, radius:number, color:string, steps=8) {
    const c=new THREE.Color(color);
    this.strip(steps,5,(t,u)=>path(t).add(polar(u*tau,radius*(1-.48*t),0)),
      t=>c.clone().multiplyScalar(.54+t*.7));
  }
  mesh(mat:THREE.Material) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3));
    geo.setIndex(this.faces);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo,mat);
  }
}

function foliage(id:GardenPlant, mat:THREE.Material) {
  const group=new THREE.Group(), h=new Herb();
  const light=new THREE.Color('#ece981');
  let seed=65933;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const high=Math.min(WATER_Y-.78, CURRENT_TANK_TIER===3?2.2:1.56);
  if(id==='hairgrass'){
    for(let i=0;i<145;i++){
      const a=i*2.39996, b=rand()*tau, r=Math.sqrt(i/145)*.19;
      const root=polar(a,r,-.034);
      const len=(.18+.105*rand())*(1-r*1.9), w=.003+rand()*.003;
      const blade=new THREE.Color(i%4?'#61a62e':'#cbcc36');
      h.strip(5,1,(t,u)=>root.clone().add(polar(b,.065*t*t,len*t))
        .add(polar(b+1.57,(u-.5)*w*(1.05-t)*2,0)),
        t=>blade.clone().lerp(light,t*t*.65).multiplyScalar(.25+.86*t));
    }
  } else if (id==='fanwort') {
    for(let stalk=0;stalk<3;stalk++){
      const a=stalk*2.4, len=high*(1-stalk*.15);
      const path=(t:number)=>polar(a,stalk===0?0:.065+.059*t,-.045+len*t)
        .add(polar(1.8+a,.027*Math.sin(t*6),0));
      h.stem(path,.008,'#95a72b',18);
      const levels=Math.round(7+len*4);
      for(let j=0;j<levels;j++)for(const side of [0,Math.PI]){
        const t=.13+.855*j/(levels-1), yaw=side+a+j*1.58;
        const node=path(t), width=(.107+.024*Math.sin(t*3))*(1-.5*t**8);
        const tone=new THREE.Color('#30713b').lerp(new THREE.Color('#bbdc3b'),t*t);
        for(let k=-7;k<=7;k++){
          const b=yaw+k*.17, reach=width*(1-.12*(k/7)**2);
          h.strip(3,1,(v,u)=>node.clone().add(polar(b,reach*v,.076*v*v))
            .add(polar(b+1.57,(u-.5)*(.004+.007*Math.sin(Math.PI*v)),0)),
            v=>tone.clone().lerp(light,v*v*.29).multiplyScalar(.59+.45*v));
        }
      }
    }
  } else if(id==='tigerLotus') {
    for(let i=0;i<8;i++){
      const angle=i*2.39996, size=.1+.043*rand(), reach=.111+.04*Math.sin(i*11.3);
      const height=high*(.205+.615*i/7);
      const path=(t:number)=>polar(angle,reach*t+.034*Math.sin(t*Math.PI),-.03+height*t);
      h.stem(path,.006,'#923d38',12);
      const base=path(1), tilt=.3+rand()*.58;
      const leaf=new THREE.Color(i%3?'#bd392d':'#ce5335');
      const burgundy=new THREE.Color('#590f29');
      const spots=Array.from({length:24},()=>[rand(),rand(),.035+rand()*.073]);
      // The radial sweep stops on either side of the cleft, leaving it open.
      h.strip(12,44,(t,u)=>{
        const a=(u-.5)*5.93, ripple=1+.024*Math.cos(a*11)+.019*Math.sin(a*5);
        const x=size*t*ripple*Math.sin(a), z=size*t*(Math.cos(a)+.27)*ripple;
        return base.clone().add(polar(angle+1.57,x,.019*t*t+.006*Math.sin(8*a)*t))
          .add(polar(angle,z*Math.cos(tilt),z*Math.sin(tilt)));
      },(t,u)=>{
        const c=leaf.clone();
        if(spots.some(([x,y,r])=> (t-x)**2+((u-y)*4)**2<r*r)) c.lerp(burgundy,.93);
        if(Math.round(u*44)%4===2)c.lerp(light,.17);
        return c.multiplyScalar(.82+t*.57);
      });
    }
  } else {
    const lace=id==='lace';
    const n=lace?7:13;
    for(let i=0;i<n;i++){
      const a=i*2.39996, bend=1-i/n, reach=(lace?.12:.076)+.122*bend;
      const len=(lace?high*.9:.695)*(.43+.56*i/n+.09*rand());
      const width=(lace?.072:.058)*(.7+.6*rand());
      const base=new THREE.Color(lace?'#307548':i%2?'#984020':'#76652a');
      const path=(t:number)=>polar(a,reach*t**1.3,-.042+len*t*(1+.46*bend*(1-t)));
      const at=(t:number,u:number)=>{
        const f=.18+.82*t;
        const scallop=lace?1:1+.072*Math.sin(37*t+i)+.034*Math.cos(59*t-i);
        const w=width*(u*2-1)*(.038+Math.sin(Math.PI*t)**.7)*scallop;
        const fold=Math.abs(w)*(.21+.135*Math.cos(47*t+i));
        return path(f).add(polar(a+1.57+.45*t,w,fold))
          .add(polar(a,w*(.36*Math.sin(5*t+i))+.012*Math.sin(t*10),0));
      };
      h.stem(t=>path(t*.22),.006,'#7b7735',4);
      const color=(t:number,u:number)=>{
        const v=Math.abs(u-.5)*2, veins=.5+.5*Math.cos(51*t-6*v+i);
        return base.clone().lerp(light,.025+.17*t+.10*veins**4+.16*(1-v)**9)
          .multiplyScalar(.57+.47*t+.13*veins+.05*Math.cos(239*u+77*t));
      };
      if(lace){
        // Perforations are actual openings, including in shadows and the ink pass.
        for(let j=0;j<=6;j++)h.strip(23,1,(t,u)=>at(t,(j+.28*(u-.5))/6),color);
        for(let j=0;j<24;j++)h.strip(1,6,(t,u)=>at((j+.32*t)/24,u),color);
      } else h.strip(36,10,at,color);
      h.strip(26,1,(t,u)=>at(t,.475+u*.05).addScaledVector(up,.001),()=>light.clone().multiplyScalar(.55));
    }
  }
  const mesh=h.mesh(mat);
  mesh.castShadow=mesh.receiveShadow=true;
  if(id==='fanwort'||id==='hairgrass'||id==='lace')mesh.userData.skipOutline=true;
  group.add(mesh);
  return group;
}

export function gardenModels(water:WaterRig) {
  const green=new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.66});
  enhanceUnderwaterMaterial(green,water.causticUniforms,.84,.018);
  const stone=new THREE.MeshStandardMaterial({vertexColors:true, roughness:.83});
  enhanceUnderwaterMaterial(stone,water.causticUniforms,.76);
  const glow=new THREE.MeshStandardMaterial({color:'#ffac40',emissive:'#ff7e16',emissiveIntensity:1.02});

  function carve(id:GardenStone) {
    const model=new THREE.Group();
    const walls:{a:Point,b:Point,radius:number}[]=[];
    const perches:Point[]=[];
    const wall=(a:Point,b:Point,radius:number)=>walls.push({a,b,radius});
    function piece(g:THREE.BufferGeometry,p:Point,color:string) {
      const m=new THREE.Mesh(g,color==='lit'?glow:stone);
      m.position.copy(p);
      m.receiveShadow=m.castShadow=true;
      if(color!=='lit'){
        const pos=g.attributes.position, rgb:number[]=[];
        const c=new THREE.Color(color);
        for(let i=0;i<pos.count;i++){
          const v=.87+.11*Math.sin(pos.getX(i)*103+pos.getZ(i)*46+pos.getY(i)*284)+.1*Math.sin(i*348);
          rgb.push(c.r*v,c.g*v,c.b*v);
        }
        g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
      }
      model.add(m);
      return m;
    }
    const dark='#353847', ash='#787977', red='#ab4125', gold='#e2ab53';
    const block=(x:number,y:number,z:number,w:number,h:number,d:number,c:string)=>
      piece(new THREE.BoxGeometry(w,h,d),new V(x,y,z),c);
    if(id==='moonGate'){
      const r=.478, y=.506;
      const point=(a:number)=>new V(r*Math.cos(a),y+r*Math.sin(a),0);
      for(let i=0;i<28;i++){
        const a=tau*i/28;
        const m=piece(new THREE.TorusGeometry(r,.072,8,4,tau/28-.005),new V(0,y,0),[dark,'#596069','#656c70','#79796b'][i%4]);
        m.rotation.z=a;
        wall(point(a),point(a+tau/28),.075);
        if(i%2===0)for(const side of [-1,1]){
          const rosette=piece(new THREE.CylinderGeometry(.017,.018,.009,8),point(a).add(new V(0,0,side*.083)),gold);
          rosette.rotation.x=Math.PI/2;
        }
      }
      for(const side of [-1,1]){
        for(const [rad,gauge,depth,c] of [[r,.022,.068,red],[r-.046,.009,.055,gold],[r+.046,.009,.055,gold]] as const)
          piece(new THREE.TorusGeometry(rad,gauge,6,56),new V(0,y,side*depth),c);
        block(.31*side,.075,0,.21,.208,.24,dark);
        block(.31*side,.158,0,.23,.042,.26,ash);
        wall(new V(.31*side,0,0),new V(.31*side,.13,0),.122);
      }
      block(0,.034,0,.84,.091,.248,dark);
      wall(new V(-.385,.013,0),new V(.385,.013,0),.1);
      perches.push(new V(0,y+r+.073,0));
    } else if(id==='stoneLamp'){
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const foot=block(sx*.097,.073,sz*.093,.068,.213,.068,ash);
        foot.rotation.z=-sx*.28;
        wall(new V(sx*.123,0,sz*.093),new V(sx*.081,.17,sz*.093),.052);
      }
      block(0,.19,0,.33,.069,.33,dark);
      block(0,.235,0,.277,.032,.277,'#b0a891');
      block(0,.352,0,.192,.204,.192,'lit');
      for(const s of [-1,1])for(const i of [-1,0,1]){
        block(s*.105,.356,.101*i,.02,.214,i?.035:.012,dark);
        block(.101*i,.356,s*.105,i?.035:.012,.214,.02,dark);
      }
      for(const y of [.272,.407])block(0,y,0,.221,.013,.221,dark);
      for(const s of [-1,1]){
        for(const i of [-1,1]){
          block(.052*i,.338,.102*s,.006,.089,.011,gold).rotation.z=.61*i;
          block(.103*s,.338,.052*i,.011,.089,.006,gold).rotation.x=-.61*i;
        }
      }
      block(0,.244,0,.283,.011,.283,gold);
      block(0,.46,0,.31,.04,.31,ash);
      for(let j=0;j<6;j++){
        const w=.237-.034*j;
        const roof=new THREE.CylinderGeometry(w-.017,w,.035,8);
        const pos=roof.attributes.position;
        for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)+.034*Math.pow(Math.hypot(pos.getX(i),pos.getZ(i))/.24,3));
        roof.computeVertexNormals();
        piece(roof,new V(0,.478+j*.03,0),j===0?'#8e9477':j%2?dark:'#525952');
      }
      piece(new THREE.CylinderGeometry(.085,.093,.024,8),new V(0,.65,0),gold);
      piece(new THREE.SphereGeometry(.052,14,10),new V(0,.68,0),ash);
      piece(new THREE.ConeGeometry(.034,.077,10),new V(0,.745,0),dark);
      wall(new V(0,.16,0),new V(0,.49,0),.171);
      wall(new V(0,.5,0),new V(0,.719,0),.071);
      for(let i=0;i<8;i++)wall(polar(tau*i/8,.14,.495),polar(tau*i/8,.19,.51),.06);
      perches.push(new V(.142,.24,.105));
    } else {
      for(let i=0;i<7;i++){
        const x=(i%2)*.074+(Math.floor(i/2)-1.68)*.151;
        const z=i%2?.079:-.063, height=[.33,.26,.67,.44,.85,.39,.53][i];
        const col=new THREE.CylinderGeometry(.085,.087,height+.056,6,4);
        const p=col.attributes.position;
        const tilt=.21*Math.sin(i*7.77);
        for(let k=0;k<p.count;k++)p.setY(k,p.getY(k)+tilt*p.getX(k));
        col.computeVertexNormals();
        piece(col,new V(x,height*.5-.028,z),['#526074','#3f4051','#555465'][i%3]);
        piece(new THREE.CylinderGeometry(.082,.084,.016,6),new V(x,height,z),i%2?'#878887':'#79867b').rotation.z=tilt;
        for(let m=0;m<13;m++){
          const a=(m%6+.5)*tau/6;
          const lichen=piece(new THREE.IcosahedronGeometry(.006+.005*Math.sin(m*7+i),0),
            polar(a,.073,height-.019-.035*(1+Math.cos(m*2))).add(new V(x,0,z)),m%2?'#98a358':'#52654f');
          lichen.scale.y=.69;
        }
        wall(new V(x,0,z),new V(x,height-.056,z),.085);
        perches.push(new V(x,height+.008,z));
      }
    }
    mergeGroupByMaterial(model,{disposeSources:true});
    return {model,walls,perches};
  }
  return { herb:(id:GardenPlant)=>foliage(id,green), carve };
}
