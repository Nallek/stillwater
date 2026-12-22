import * as THREE from 'three';
import { Colony, Formation } from '../game/reef';
import { CURRENT_TANK_TIER } from './constants';
import { WaterRig, enhanceUnderwaterMaterial } from './water';

const V=THREE.Vector3, C=THREE.Color;
type Point=THREE.Vector3;
type Paint=THREE.Color;
const tau=2*Math.PI;
const polar=(a:number,r:number,y:number)=>new V(r*Math.cos(a),y,r*Math.sin(a));
const up=new V(0,1,0);
const path=(p:Point,q:Point)=>(t:number)=>p.clone().lerp(q,t);

// Build directly into material buckets. The first UV is the bend weight
// for soft tissue and the second is its phase, constant around each ring.
class Surface {
  p:number[]=[];rgb:number[]=[];uv:number[]=[];indices:number[]=[];
  sweep(n:number,m:number,at:(t:number,a:number)=>Point,dye:(t:number,a:number)=>Paint,
    flex=0,phase=0) {
    for(let i=0;i<=n;i++) {
      const t=i/n, first=this.p.length/3;
      for(let j=0;j<m;j++){
        const a=j*tau/m,v=at(t,a),c=dye(t,a);
        this.p.push(v.x,v.y,v.z);
        this.rgb.push(c.r,c.g,c.b);
        this.uv.push(flex*t*t,phase);
        const k=first+j,l=first+(j+1)%m;
        if(i<n)this.indices.push(k,k+m,l,l,k+m,l+m);
      }
    }
  }
  tube(curve:(t:number)=>Point,width:(t:number)=>number,dye:(t:number,a:number)=>Paint,
    n=6,m=7,flex=0,phase=0) {
    let origin=new V(), normal=new V(1,0,0), side=new V();
    this.sweep(n,m,(t,a)=>{
      if(a===0){
        origin=curve(t);
        const axis=curve(Math.min(1,t+.01)).sub(curve(Math.max(0,t-.01))).normalize();
        if(Math.abs(axis.dot(normal))>.995)normal.set(0,0,1);
        side.crossVectors(normal,axis).normalize();
        normal.crossVectors(axis,side);
      }
      const r=width(t);
      return origin.clone().addScaledVector(normal,r*Math.cos(a)).addScaledVector(side,r*Math.sin(a));
    },dye,flex,phase);
  }
  oval(o:Point,x:number,y:number,z:number,c:Paint,n=6,m=11,rough=0){
    this.sweep(n,m,(t,a)=>{
      const b=(t-.5)*Math.PI;
      const r=Math.cos(b)*(1+rough*(Math.sin(5*a+3*t)+.6*Math.cos(3*a-12*t)+.42*Math.sin(7*a-17*t)));
      return new V(o.x+x*r*Math.cos(a),o.y+y*Math.sin(b),o.z+z*r*Math.sin(a));
    },(t,a)=>c.clone().multiplyScalar(.46+t*.62+rough*Math.sin(12*a+35*t)*1.7));
  }
  addTo(root:THREE.Group,mat:THREE.Material){
    if(!this.p.length)return;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    geo.setIndex(this.indices);geo.computeVertexNormals();
    if(this.uv.some((v,i)=>i%2===0 && v>0)){
      // Reserve the travel of each tip at maximum surge. Both the ghost
      // and the settled piece use this box before their world rotation.
      const box=new THREE.Box3(), p=new V(), delta=new V();
      for(let i=0;i<this.p.length/3;i++){
        const reach=this.uv[2*i]*.105*1.9;
        delta.set(.93*reach,0,.71*reach);
        p.fromArray(this.p,i*3);
        box.expandByPoint(p.add(delta));
        box.expandByPoint(p.addScaledVector(delta,-2));
      }
      geo.boundingBox=box;
    }
    const mesh=new THREE.Mesh(geo,mat);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
  }
}

export function reefModels(water:WaterRig){
  function make(tissue:boolean,soft=false){
    const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:tissue?.43:.93});
    mat.userData.fluorescent=tissue;
    enhanceUnderwaterMaterial(mat,water.causticUniforms,tissue?.66:.92,soft?.105:0);
    return mat;
  }
  const rockMat=make(false), coralMat=make(true), softMat=make(true,true);
  return (id:Colony|Formation)=>{
    const stone=new Surface(), hard=new Surface(), soft=new Surface();
    const model=new THREE.Group();
    const walls:{a:Point,b:Point,radius:number}[]=[],perches:Point[]=[];
    const wall=(a:Point,b:Point,radius:number)=>walls.push({a,b,radius});
    let seed=1873+id.length*101;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const pink=new C('#cf5494'), ivory=new C('#fff3d0'), violet=new C('#764581');
    const gold=new C('#ffad09'), plum=new C('#602164'), green=new C('#56f495');
    const blue=new C('#3e54e5'), mint=new C('#9afdf7'), red=new C('#ff4338');
    // The feet sink slightly into the contoured sand. Coralline patches
    // are part of the same stone mesh, including the individual ledges.
    function rock(o:Point,r:number,h:number,d:number,patches=8){
      const phase=rand()*tau, large=patches>2;
      const ash=new C('#46435a'), chalk=new C('#bc9c8a'), crust=new C('#bf4786');
      // A folded limestone silhouette. Paint the encrusting algae into the
      // surface so they follow the stone all the way around an overhang.
      stone.sweep(large?12:5,large?23:11,(t,a)=>{
        const b=(t-.5)*Math.PI;
        const noise=.131*Math.sin(a*4+phase-3*t)+.083*Math.cos(6*a+17*t)+.063*Math.cos(11*a-29*t+phase);
        const radius=Math.pow(Math.cos(b),.58)*(1+noise+.103*Math.cos(15*t+phase));
        return new V(o.x+r*radius*Math.cos(a),o.y+h*(Math.sin(b)+.11*noise),o.z+d*radius*Math.sin(a));
      },(t,a)=>{
        const p=Math.sin(a*5+phase+11*t)+Math.sin(7*a-20*t)+.54*Math.cos(a*14-5*t);
        const color=ash.clone().lerp(chalk,.18+.49*t+.086*p).lerp(crust,THREE.MathUtils.smoothstep(p,.35,1.4));
        return color.multiplyScalar((.33+.83*t)*(.97+.27*Math.sin(7*a+28*t+phase)+.18*Math.sin(a*11-15*t)));
      });
    }
    // Small colonies of fluted tube sponges grow out of the shaded
    // ledges. The throat folds back into the lip in one continuous mesh.
    function sponges(origin:Point,azimuth:number,scale:number){
      const apricot=new C('#ffb043'),rust=new C('#be293e'),wine=new C('#521139');
      for(let i=0;i<7;i++){
        const a=azimuth+2.4*i,h=scale*(.11+.21*rand());
        const p=origin.clone().add(polar(a,.072*scale*rand(),0));
        const radius=scale*(.019+.022*rand());
        hard.sweep(8,9,(t,b)=>{
          const u=t<=.75?t/.75:1-(t-.75)*1.48;
          const r=radius*(.56+.44*u+.076*Math.cos(4*b+u*7))*(t>.75?.61:1);
          return p.clone().add(polar(a,.067*scale*u,h*u)).add(polar(b,r,.091*r*Math.cos(4*b)));
        },t=>t>.75?wine:rust.clone().lerp(apricot,(t/.75)**4));
      }
    }
    const tall=CURRENT_TANK_TIER===3?1.24:CURRENT_TANK_TIER===2?1:.72;
    const base=id==='fan'||id==='staghorn'?.46*tall:id==='plate'?.32:id==='magnifica'?.37:id==='torch'?.22:.14;
    if(id!=='arch'&&id!=='rock'&&id!=='conch'){
      rock(new V(0,base*.39,0),.29,base*.61+.035,.261);
      for(let i=0;i<5;i++){
        const r=.072+.053*rand();
        rock(polar(i*2.4,.212,r*.31),r*1.18,r*.75,r,2);
      }
      wall(new V(),new V(0,Math.max(.04,base-.15),0),.272);
    }
    if(id==='magnifica'||id==='bubbletip'||id==='torch'){
      const torch=id==='torch',rose=id==='bubbletip';
      const colony=(o:Point,r:number,h:number,count:number)=>{
        hard.oval(o,r,.114,r,torch?new C('#496350'):rose?new C('#116564'):violet,9,28,.04);
        for(let i=0;i<count;i++){
          const a=i*2.39996,f=.17+.81*Math.sqrt(i/count);
          const root=o.clone().add(polar(a,r*f*.92,.09*Math.sqrt(1-f*f)));
          const height=h*(.78+.28*rand())*(1-.34*f*f);
          const reach=f*r*(.62+.23*rand()),phase=rand()*tau;
          const curve=(t:number)=>root.clone().add(polar(a,reach*t**1.6,height*t))
            .add(polar(phase,.033*Math.sin(7*t+phase)*t,.024*Math.cos(a*5+t*4)*t));
          const color=torch?gold.clone().lerp(red,rand()*.47):rose?pink.clone().lerp(red,rand()):green.clone().lerp(gold,.18+rand()*.51);
          const bottom=rose?new C('#218b88'):torch?plum:new C('#297548');
          const w=(torch?.012:rose?.021:.015)*(.83+rand()*.33);
          soft.tube(t=>curve(1-(1-t)**1.43),t=>w*(1-.26*t+(rose?.93*Math.exp(-(((t-.70)/.123)**2)):.52*t**7))*
            Math.sqrt(Math.min(1,(1-t)*14)), (t,a)=>bottom.clone().lerp(color,Math.min(1,t*1.83))
              .lerp(rose?ivory:mint,t**11).multiplyScalar(.66+.54*t+.09*Math.cos(3*a)),
            rose?13:10,6,torch?.41:.31,phase);
        }
      };
      if(torch){
        for(let j=0;j<5;j++){
          const tip=polar(j*2.4,j?.189:0,base+.32+.14*Math.sin(2+j*2.1));
          hard.tube(path(new V(0,.12,0),tip),t=>.06+.024*t**4,()=>new C('#717953'));
          colony(tip,.104,.28,32);
        }
      }else{
        const disc=new V(0,base+.115,0);
        hard.tube(path(new V(0,base-.15,0),disc),t=>.13+.054*t*t,
          (t,a)=>violet.clone().lerp(pink,.33*t+.1*Math.cos(a*24)),7,40);
        colony(disc,.224,rose?.33:.44,rose?90:122);
        hard.oval(disc.clone().addScaledVector(up,.117),.038,.014,.027,plum);
      }
      wall(new V(0,base,0),new V(0,base+(torch?.5:rose?.27:.37),0),.38);
    }else if(id==='staghorn'){
      // Antler growth with rounded forks, side shoots and pale axial tips.
      const length=1.04*tall;
      function arm(p:Point,q:Point,w:number,depth:number,a:number){
        const pathAt=(t:number)=>p.clone().lerp(q,t).add(polar(a,.035*Math.sin(t*5)*Math.sin(t*Math.PI),0));
        hard.tube(pathAt,t=>w*(1-.47*t)*Math.min(1,(1-t)*11),
          (t,b)=>violet.clone().lerp(blue,Math.min(1,.27+t+.29*(2-depth)))
            .lerp(mint,t**5*.98).multiplyScalar(.84+.23*Math.cos(5*b+24*t)),depth?10:6,depth?7:5);
        if(!depth)return;
        for(let k=0;k<(depth===2?5:3);k++){
          const at=pathAt(.23+.145*k+(depth===1?.13:0));
          const phi=k*2.4+a;
          const tip=at.clone().add(polar(phi,.068+rand()*.086,length*(.09+rand()*.16)*depth*.77));
          const radius=Math.hypot(tip.x,tip.z);
          if(radius>.39){tip.x*=.39/radius;tip.z*=.39/radius;}
          arm(at,tip,w*.56,depth-1,phi);
        }
      }
      for(let j=0;j<7;j++){
        const a=j*2.4;
        arm(polar(a,.046,base-.17),polar(a,j?.235+rand()*.106:0,base+length*(j?.32+rand()*.44:1)),.059,2,a);
      }
      wall(new V(0,base,0),new V(0,base+length*.79,0),.36);
    }else if(id==='fan'){
      // Grow a warped sheet of staggered forks. Branches periodically fuse
      // to their neighbours, leaving irregular windows between the ribs.
      const ochre=new C('#ffbe91'),orchid=new C('#f063bb');
      const nodes:Point[][]=[];
      const count=23;
      for(let j=0;j<count;j++){
        const u=j*2/(count-1)-1;
        const top=Math.round(22-7.5*u*u+1.47*Math.sin(7*u)+1.25*Math.cos(13*u)+rand()*1.65);
        const column:Point[]=[];
        for(let i=0;i<=top;i++){
          const t=i/23;
          const x=(u+.027*Math.sin(j*4+t*13)+.034*Math.sin(9*t-3*u))*(.027+.37*Math.sin(t*1.86));
          column.push(new V(x,base+t*tall*1.23+.059*Math.sin(8*u+t*6)+.033*(rand()-.5),
            .094*Math.sin(x*7+t*2)+.041*Math.sin(x*16-5*t)));
        }
        nodes.push(column);
      }
      for(const [j,column] of nodes.entries()){
        const last=column.length-1;
        const p=(t:number)=>{
          const f=t*last,i=Math.min(last-1,Math.floor(f));
          return column[i].clone().lerp(column[i+1],f-i);
        };
        const w=j%4===0?.019:.0095;
        hard.tube(p,t=>w*(1-.72*t)*Math.min(1,(1-t)*26),
          t=>violet.clone().lerp(orchid,.16+.81*t).lerp(ochre,t**12*.66),last+1,5);
        if(!j)continue;
        const neighbor=nodes[j-1];
        for(let i=3;i<last;i++){
          if(rand()<.36)continue;
          const k=i+(rand()<.55?1:-1);
          if(!neighbor[k])continue;
          const color=pink.clone().lerp(orchid,i/last);
          hard.tube(path(column[i],neighbor[k]),()=>.0055,()=>color,1,4);
        }
      }
      hard.tube(path(new V(0,base-.17,0),new V(0,base+.28,.057)),t=>.061*(1-.72*t),()=>violet,8,8);
      for(const x of [-.25,0,.25])wall(new V(x*.64,base,0),new V(x,base+1.02*tall,0),.19);
    }else if(id==='plate'){
      const coralRed=new C('#ce1930'), lip=new C('#ffbf8d');
      rock(new V(0,base+.077,0),.167,.274,.138);
      const height=.707*tall;
      hard.tube(t=>new V(.031*Math.sin(9*t),base-.04+t*(height+.078),.018*Math.cos(8*t)),
        t=>.146-.077*t,(t,a)=>coralRed.clone().lerp(plum,.34+.13*Math.sin(12*a+6*t)),14,22);
      for(let j=0;j<9;j++){
        const size=.269-.008*j, yaw=j*2.4, h=base+.03+j*height/8;
        const o=polar(yaw,.097,h);
        hard.sweep(13,56,(t,a)=>{
          const r=size*t*(1+.069*Math.sin(6*a+j)+.047*Math.sin(3*a-j)+.024*Math.sin(15*a));
          return o.clone().add(polar(a,r,t*(.029*Math.sin(3*a+j)+.032*Math.cos(a-yaw)+.085*t+.006*Math.cos(17*a))));
        },(t,a)=>coralRed.clone().lerp(red,.43*t+.2).lerp(gold,.31*t*t).lerp(lip,t**21)
          .multiplyScalar(.59+.58*t+.21*Math.sin(27*a+t*9)));
      }
      wall(new V(0,base,0),new V(0,base+.72*tall,0),.362);
    }else if(id==='brain'){
      const o=new V(0,.16,0);
      hard.sweep(50,104,(t,a)=>{
        const b=(t-.3)*2.24;
        const folds=5*Math.sin(a*3)*Math.cos(b*1.2)+b*36+1.6*Math.sin(8*a+8*b);
        const r=(.351+.018*Math.sin(folds))*Math.cos(b);
        return o.clone().add(polar(a,r,.257*Math.sin(b)+.013*Math.sin(folds)));
      },(t,a)=>{
        const b=(t-.3)*2.24, w=Math.sin(5*Math.sin(a*3)*Math.cos(b*1.2)+b*36+1.6*Math.sin(8*a+8*b));
        return new C('#144369').lerp(green,Math.max(0,w)).lerp(gold,Math.max(0,-w)**6);
      });
      wall(new V(-.074,.17,0),new V(.074,.17,0),.28);
    }else if(id==='buttons'){
      for(let j=0;j<32;j++){
        const a=j*2.4,r=.319*Math.sqrt(j/32),o=polar(a,r,.267-r*.38+.056*rand());
        const hue=j%3?gold:green;
        hard.tube(path(new V(o.x*.91,.045,o.z*.91),o),t=>.024+.022*t**4,t=>plum.clone().lerp(pink,t),5,9);
        hard.sweep(6,32,(t,a)=>o.clone().add(polar(a,.061*t+.005*t**7*Math.cos(16*a),.011*t+.010*Math.cos(16*a)*t**7)),
          (t,a)=>t<.19?plum:t<.7?hue.clone().multiplyScalar(.8+.35*Math.cos(12*a)):t<.9?plum:green);
      }
      wall(new V(-.106,.076,0),new V(.106,.076,0),.238);
    }else if(id==='clam'){
      // Paired shell valves share the same scalloped rim as the mantle.
      for(const s of [-1,1]){
        const wave=(a:number)=>-Math.cos(14*a);
        stone.sweep(16,84,(t,a)=>{
          const fluting=wave(a);
          const width=.041+.152*t+.027*t*fluting+.012*Math.sin(22*t);
          return new V(.362*Math.cos(a)*(.51+.49*t),.066+.269*t+.047*fluting*t*t,
            s*(.009+width*Math.abs(Math.sin(a))*(Math.sin(a)>0?1:.77)));
        },(t,a)=>ivory.clone().lerp(new C('#6c4057'),.22-.14*wave(a)+.111*Math.sin(22*t))
          .multiplyScalar(.4+.6*t));
      }
      hard.sweep(23,84,(t,a)=>new V(.375*t*Math.cos(a),.321-.046*Math.cos(14*a)*t**3+.04*t,
        .242*t*Math.sin(a)*(.91-.09*Math.cos(14*a))),
        (t,a)=>blue.clone().lerp(mint,rand()**8).lerp(plum,.49+.4*Math.cos(58*t+6*Math.sin(a*9))).lerp(green,t**15));
      for(const x of [-.133,.143]){
        hard.oval(new V(x,.353,0),.063,.02,.035,green);
        hard.oval(new V(x,.368,0),.054,.014,.026,plum);
      }
      wall(new V(-.16,.17,0),new V(.16,.17,0),.219);
    }else if(id==='conch'){
      const spine=(t:number)=>new V(.291-.566*t,.117+t*.046,0).add(polar(t*22,.003,.065*(1-t)*Math.sin(24*t)));
      stone.tube(spine,t=>.169*(1-t)**.72,(t,a)=>ivory.clone().lerp(new C('#cf623d'),
        .29+.22*Math.cos(23*a+81*t)+.14*Math.sin(24*t)),45,31);
      for(let i=0;i<12;i++){
        const t=i/18+.05, o=spine(t), v=new V(0,Math.cos(i*2.4),Math.sin(i*2.4));
        stone.tube(path(o,o.clone().addScaledVector(v,.227*(1-t))),u=>.055*(1-u),u=>ivory.clone().lerp(pink,.25*u),4,7);
      }
      stone.oval(new V(.113,.104,.118),.232,.104,.064,ivory);
      stone.oval(new V(.139,.11,.151),.177,.066,.05,new C('#ee8265'));
      wall(new V(-.13,.093,0),new V(.214,.093,0),.15);
    }else if(id==='rock'){
      for(let i=0;i<5;i++){
        const p=polar(i*2.4,i?.19:0,i?.09+.14*rand():.25);
        rock(p,i?.16:.244,i?.22:.326,i?.155:.22);
      }
      perches.push(new V(0,.58,0));
      wall(new V(0,.036,0),new V(0,.298,0),.315);
    }else if(id==='arch'){
      const arch=(t:number)=>new V(.596*Math.cos(t*Math.PI),.894*Math.sin(t*Math.PI),.036*Math.sin(t*9));
      for(let j=0;j<=12;j++){
        const p=arch(j/12);
        rock(p,.161+.033*rand(),.178+.022*rand(),.199+.047*rand(),10);
        if(j<12)wall(p,arch((j+1)/12),.224);
      }
      perches.push(new V(0,1.094,0));
    }
    if(id==='fan'||id==='staghorn'||id==='plate'||id==='rock'||id==='magnifica'){
      const side=id==='plate'||id==='staghorn'?-1:1;
      const ledge=id==='rock'?.26:base*.64;
      const angle=side>0?.94:2.19;
      const p=polar(angle,.203,ledge*.66);
      rock(p,.116,.086+ledge*.45,.123,2);
      sponges(p,angle,.93);
      for(let i=0;i<3;i++){
        const a=angle+side*(1.65+i*.57);
        const o=polar(a,.222,ledge*(.73+i*.18));
        const radius=.109+.036*rand();
        hard.sweep(5,23,(t,b)=>o.clone().add(polar(b,radius*t*(1+.08*Math.cos(7*b+i)),
          t*(.032*Math.sin(3*b+i)+.02*Math.cos(b-a)+.05*t))),
        (t,b)=>plum.clone().lerp(pink,.73*t).lerp(ivory,t**10*.8).multiplyScalar(.93+.14*Math.cos(11*b)));
      }
    }
    if(id==='arch'){
      sponges(new V(-.54,.31,.12),.6,.79);
      sponges(new V(.58,.09,.12),2,.77);
    }
    stone.addTo(model,rockMat);hard.addTo(model,coralMat);soft.addTo(model,softMat);
    return {model,walls,perches};
  };
}
