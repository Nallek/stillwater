import * as THREE from 'three';
import { Skin, V, P, wave, mix, path, randStream, polar, tau } from './critterMesh';
import { sandHeightAt } from './constants';
import { sin, cos, PI, max, min, fade, loft, finish, lens } from './pigment';

const joints=29;
const width=(t:number)=>.092*(1-t)**1.27+.007*(1-t**8);
const reach=[.934,.826,.809,.769,.786,.86,.893,.919];
const shoulder=(j:number)=>(j+.5)*tau/8;

// The bind geometry is straight. Two neighbouring frames deform each ring.
// A sucker shares its attachment's weights around the full rim.
function weights(){
  const indices:number[]=[],values:number[]=[];
  function add(j:number,t:number){
    const u=t*(joints-1),i=min(joints-2,Math.floor(u));
    const b=j*joints+i;
    indices.push(b,b+1,0,0);
    values.push(1-(u-i),u-i,0,0);
  }
  function web(j:number,r:number,f:number){
    const k=(j+1)%8, u=r*(joints-1)/reach[j],v=r*(joints-1)/reach[k];
    const a=Math.floor(u),b=Math.floor(v);
    indices.push(j*joints+a,j*joints+a+1,k*joints+b,k*joints+b+1);
    values.push((1-f)*(1-u+a),(1-f)*(u-a),f*(1-v+b),f*(v-b));
  }
  function attach(mesh:THREE.Mesh){
    mesh.geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
    mesh.geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(values,4));
  }
  return {add,web,attach};
}

export function octopus(ring:boolean){
  const root=new THREE.Group(), skin=new Skin(),eyes=new Skin('gloss'),folds=new Skin(),arms=new Skin(),cups=new Skin();
  const id=ring?'blueRing':'giantPacific',rand=randStream(627);
  const red=ring?'#b1761c':'#883323',gold=ring?'#edb940':'#cc6536',cream=ring?'#ecc279':'#e09363';
  // The mantle leans away from the eyes and contracts above the collar.
  const section=loft([[0,.013,.015,.021],[.074,.191,.172,.018],[.146,.175,.147,.048],
    [.224,.147,.133,.071],[.277,.131,.129,.043],[.376,.188,.215,-.041],
    [.507,.171,.192,-.109],[.586,.108,.127,-.145],[.614,0,0,-.163]]);
  const mantle=(t:number,a:number)=>{
    const y=.614*t,[w,h,z]=section(y),k=1+(ring?.009:.025)*(sin(11*a+22*t)+.5*sin(19*a-35*t));
    return new V(w*k*sin(a),y,z+h*k*cos(a));
  };
  skin.move=folds.move=(p:P)=>{
    const b=fade(.28,.56,p.y);
    return wave(new V(p.x*b*.116,-.024*b,(p.z+.1)*b*.129),p.y*1.87);
  };
  skin.surface(59,56,mantle,(t,a)=>mix(red,gold,.39+.12*sin(8*a+16*t)+.15*cos(28*t-5*a)));
  if(!ring)for(let j=0;j<224;j++){
    const t=.49+.475*rand(),a=tau*rand(),o=mantle(t,a);
    const r=.003+.017*rand()**2;
    const n=polar(a,.87,(t-.66)*3.8);
    skin.tube(f=>o.clone().addScaledVector(n,r*(1.66*f-.46)),f=>r*(1-f)**1.24,
      f=>mix(red,cream,f),5,6);
  }
  for(const s of [-1,1]){
    const brow=new V(s*.119,.245,.129);
    skin.oval(brow,.078,.081,.082,red,14,25);
    const n=new V(s*.805,.1,.58).normalize();
    const o=brow.clone().addScaledVector(n,.071);
    lens(eyes,o,n,.042,ring?'#cc932e':'#d69d57',.226,.798,.8);
    if(s>0)root.userData.focus=o.toArray();
    const across=new V(-n.z,0,n.x);
    folds.tube(t=>o.clone().addScaledVector(across,.049*cos(t*tau)).add(new V(0,.032*sin(t*tau)+.004*cos(2*t*tau),0)),
      t=>.009+.003*sin(t*tau)+.0018*cos(t*tau*7),
      (t,a)=>mix(red,cream,.23+.17*sin(t*tau)+.056*sin(49*t+a*2)),49,12);
    for(let j=-1;j<2;j++){
      const horn=brow.clone().addScaledVector(across,j*.033);
      skin.tube(t=>horn.clone().add(new V(s*.033*t,(ring?.078:.113-.026*j*j)*t,.017*t*t)),
        t=>.041*(1-t)**1.57,gold,11,9);
    }
  }
  const siphon=path([-.025,.192,-.018],[-.139,.177,-.022],[-.211,.167,.051]);
  folds.tube(siphon,t=>.047-.017*t,t=>mix(red,cream,t),14,16);
  eyes.oval(siphon(1),.019,.023,.015,'#361707');
  const arm=weights(),cup=weights();
  for(let j=0;j<8;j++){
    const a=shoulder(j),along=polar(a,1),side=polar(a+PI*.5,1),down=new V(0,-1,0);
    const center=(t:number)=>along.clone().multiplyScalar(t*reach[j]);
    arms.surface(72,18,(t,b)=>{
      arm.add(j,t);
      return center(t).addScaledVector(side,width(t)*sin(b)).addScaledVector(down,width(t)*cos(b)*.89);
    },(t,b)=>mix(mix(red,gold,.34+.24*sin(24*t+j)),cream,fade(.36,.68,cos(b))));
    for(let i=0;i<23;i++)for(const s of [-1,1]){
      const t=.204+.748*(1-(1-i/23)**1.59)+.006*s;
      const w=width(t),r=w*.313;
      const base=center(t).addScaledVector(side,s*w*.343).addScaledVector(down,w*.738);
      const axis=down.clone().addScaledVector(side,s*.29).normalize();
      const u=along,v=axis.clone().cross(u);
      cups.surface(6,8,(h,b)=>{
        cup.add(j,t);
        const k=Math.round(h*6),radius=r*[0,.78,.91,1,.76,.48,0][k];
        return base.clone().addScaledVector(axis,r*[-.31,.06,.46,.69,.81,.64,.24][k])
          .addScaledVector(u,radius*sin(b)).addScaledVector(v,radius*cos(b));
      },h=>h>.81?'#965043':h>.47?'#f5ce9f':cream);
    }
  }
  // Span the gap between a pair of arms with a membrane. Blend both
  // moving frames at each edge so it can fold up with a planted arm.
  for(let j=0;j<8;j++){
    const a=shoulder(j);
    arms.surface(14,22,(t,b)=>{
      const f=.5+.5*cos(b),r=.048+t*(.308-.094*sin(PI*f));
      arm.web(j,r,f);
      const p=polar(a,r).lerp(polar(a+tau/8,r),f);
      p.y=.018*(1-t)+sin(b)*(.031-.023*t);
      return p;
    },(t,b)=>mix(red,cream,.34-.24*sin(b)));
  }
  finish(root,skin,id,'mantle');finish(root,folds,'','mantle');finish(root,eyes,'');
  finish(root,arms,id,'arms');finish(root,cups,'','suckers');
  arm.attach(root.getObjectByName('arms') as THREE.Mesh);
  cup.attach(root.getObjectByName('suckers') as THREE.Mesh);
  return root;
}

// A muscular hydrostat can shorten, twist and curl in several planes at
// once. Integrate curvature along each arm, transporting its cross-section
// without any Euler flips through a complete loop of the tip.
export function articulate(root:THREE.Group,ring:boolean){
  const bones=Array.from({length:joints*8},()=>new THREE.Bone());
  const skeleton=new THREE.Skeleton(bones);
  const head=new THREE.Group();
  for(const part of root.children.slice()){
    if(part instanceof THREE.Mesh && (part.name==='arms'||part.name==='suckers')){
      const mesh=new THREE.SkinnedMesh(part.geometry,part.material);
      mesh.name=part.name;
      mesh.bind(skeleton,new THREE.Matrix4());
      mesh.boundingSphere=new THREE.Sphere(new V(),1.16);
      mesh.castShadow=true;
      root.remove(part);
      root.add(mesh);
    }else head.add(part);
  }
  root.add(head,...bones);
  const points=Array.from({length:joints},()=>new V());
  const anchors=bones.map(()=>new V());
  const locks=new Float32Array(bones.length);
  const tangent=new V(),lateral=new V(),up=new V(),base=new V(),pivot=new V(),axis=new V();
  const basis=new THREE.Matrix4(),spin=new THREE.Quaternion(),old=new V();
  let lastTime=-1;
  function animate(time:number,ground=false,feeding=0){
    const t=time*(ring?1.31:1);
    const yaw=root.rotation.y,cy=cos(yaw),sy=sin(yaw),size=root.scale.x;
    const origin=root.position;
    const lift=.5+.5*sin(t*1.62+.67*sin(.77*t));
    const lean=sin(t*.91+.36*cos(2.3*t));
    head.rotation.set(.153*cos(t*1.25)-.14*lift,.21*lean,.146*sin(1.23*t),'YXZ');
    head.position.set(.026*lean,.004+.033*lift+.007*sin(2.87*t),.03*sin(1.62*t));
    head.scale.set(1-.054*lift,.93+.095*lift,1-.045*lift);
    const continuity=ground && lastTime>=0 && time-lastTime<.23 && lastTime<=time;
    lastTime=time;
    for(let j=0;j<8;j++){
      const angle=shoulder(j),hand=j<4?1:-1,front=j===0||j===7;
      const phase=t*(1.52+.083*(j%3))+j*2.38+.46*sin(.71*t+j);
      const sweep=sin(phase), reachOut=fade(-.8,.73,sweep);
      const feel=fade(-.31,.94,sin(t*.89+j*1.98));
      const explore=front?.45+.55*feel:.16+.52*feel;
      const length=reach[j]*(.85+.137*reachOut-.046*feeding);
      const step=length/(joints-1);
      const turn=angle+.18*cos(phase*.49)+.055*lean;
      // Alternate support and exploration. The distal loop unwinds as
      // the leading arm reaches, then rolls back toward the sucker side.
      const coil=(.62+4.96*(1-reachOut))*(.81+.19*feel);
      const plane=.34+1.09*explore+.18*sin(t+j);
      const bendStart=.47+.26*reachOut;
      const probe=(front?.45:.23)*feel+.46*feeding*(front?1:.2);
      let x=head.position.x,z=head.position.z,arch=0;
      for(let i=0;i<joints;i++){
        const u=i/(joints-1),k=j*joints+i;
        const flex=fade(.12,.72,u);
        const fan=turn+.49*flex*sin(phase*1.26-6.7*u)+.13*hand*sin(PI*u);
        const bend=coil*fade(bendStart,1.055,u);
        const swing=hand*sin(bend)*cos(plane),forward=cos(bend);
        const pull=.31*sin(phase-4.3*u)+.23;
        const rise=explore*fade(-.21,.83,pull)*sin(PI*min(1,u*1.29))**2;
        if(i){
          x+=step*(sin(fan)*forward+cos(fan)*swing);
          z+=step*(cos(fan)*forward-sin(fan)*swing);
          arch+=step*sin(bend)*sin(plane);
        }
        const grip=1-fade(-.43,.19,cos(phase-1.5*u));
        const contact=grip*fade(.16,.38,u)*(1-fade(.64,.91,u))*(1-.7*feel);
        const point=points[i];
        let px=x,pz=z;
        if(ground){
          const lock=anchors[k];
          if(!continuity||contact<.01||locks[k]<.01){
            lock.set(origin.x+size*(x*cy+z*sy),0,origin.z+size*(z*cy-x*sy));
          }
          locks[k]=contact;
          const dx=(lock.x-origin.x)/size,dz=(lock.z-origin.z)/size;
          // Release an overstretched hold when a turn pulls the base away.
          const a=cy*dx-sy*dz-x,b=sy*dx+cy*dz-z;
          const pin=contact*(1-fade(.16,.39,Math.hypot(a,b)));
          px+=pin*a;pz+=pin*b;
        }
        const floor=ground?(sandHeightAt(origin.x+size*(px*cy+pz*sy),origin.z+size*(pz*cy-px*sy))-origin.y)/size:0;
        const pad=width(u)*1.07+.002;
        const socket=(.133+head.position.y)*(1-fade(0,.32,u));
        const undulation=.132*rise*(1-contact)+.095*probe*reachOut*flex+.014*(1+sin(phase-8*u))*flex*(1-contact);
        point.set(px,max(socket,floor+pad+max(0,arch)+undulation),pz);
      }
      lateral.set(cos(turn),0,-sin(turn));
      for(let i=0;i<joints;i++){
        const u=i/(joints-1),bone=bones[j*joints+i];
        tangent.subVectors(points[min(joints-1,i+1)],points[max(0,i-1)]).normalize();
        if(i)lateral.applyQuaternion(spin.setFromUnitVectors(old,tangent));
        old.copy(tangent);
        up.crossVectors(tangent,lateral).normalize();
        lateral.crossVectors(up,tangent).normalize();
        // Axial twist exposes the suckers as the curled portion lifts.
        axis.copy(lateral).applyAxisAngle(tangent,.95*u*sin(4.5*u-phase*.74));
        up.crossVectors(tangent,axis);
        basis.makeBasis(axis,up,tangent);
        bone.quaternion.setFromRotationMatrix(basis);
        bone.quaternion.multiply(spin.setFromAxisAngle(base.set(0,1,0),-angle));
        const muscle=1+.066*(1-reachOut)+.07*sin(phase*2-9*u);
        bone.scale.set(muscle,muscle,muscle);
        pivot.set(sin(angle),0,cos(angle)).multiplyScalar(u*reach[j]*muscle).applyQuaternion(bone.quaternion);
        bone.position.copy(points[i]).sub(pivot);
      }
    }
  }
  animate(0);
  return {animate,dispose:()=>skeleton.dispose()};
}
