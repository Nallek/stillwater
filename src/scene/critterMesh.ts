import * as THREE from 'three';
import { cornea } from './cornea';

export const V=THREE.Vector3, C=THREE.Color, tau=2*Math.PI;
export type P=THREE.Vector3;
export type Dye=string | THREE.Color;
type Paint=Dye|((t:number,a:number)=>Dye);
type Curve=(t:number)=>P;
export const polar=(a:number,r:number,y=0)=>new V(r*Math.sin(a),y,r*Math.cos(a));
export const path=(...v:number[][])=>{
  const curve=new THREE.CatmullRomCurve3(v.map(p=>new V(...p)));
  return (t:number)=>curve.getPoint(t);
};
export const segment=(p:P,q:P)=>(t:number)=>p.clone().lerp(q,t);
export const mix=(a:Dye,b:Dye,f:number)=>new C(a).lerp(new C(b),THREE.MathUtils.clamp(f,0,1));
export const randStream=(seed:number)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);

const shell=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.56});
const gloss=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.16});
const gel=new THREE.MeshPhongMaterial({
  transparent:true, depthWrite:false, vertexColors:true, shininess:62, specular:'#9cc9ef',
  side:THREE.DoubleSide, forceSinglePass:true,
});
// The double wall of a transparent bell catches more light at a grazing angle.
gel.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float edge=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.);
    outgoingLight+=diffuseColor.rgb*(.31+.7*edge);
    diffuseColor.a=min(1.,diffuseColor.a+edge*.31);
    #include <opaque_fragment>
  `);
};

// Build indexed rings into a single material bucket. Two relative shape keys
// carry sine and cosine components of a travelling wave on the GPU.
export class Skin {
  private pos:number[]=[];
  private optics:number[]=[];
  lensCoords?: (t:number,a:number)=>[number,number,number,number];
  private rgb:number[]=[];
  private triangles:number[]=[];
  private waves:[number[],number[]]=[[],[]];
  move?: (p:P,t:number,a:number)=>[P,P];
  opacity?: (t:number,a:number)=>number;
  constructor(private finish:'shell'|'gloss'|'gel'='shell') {}
  surface(n:number,m:number,at:(t:number,a:number)=>P,paint:Paint) {
    for(let i=0;i<=n;i++){
      const t=i/n, start=this.pos.length/3;
      for(let j=0;j<m;j++){
        const a=tau*j/m, p=at(t,a);
        if(this.lensCoords){
          while(this.optics.length<this.pos.length/3*4)this.optics.push(0,0,0,0);
          this.optics.push(...this.lensCoords(t,a));
        }
        this.pos.push(p.x,p.y,p.z);
        const c=new C(typeof paint==='function'?paint(t,a):paint);
        this.rgb.push(c.r,c.g,c.b);
        if(this.finish==='gel')this.rgb.push(this.opacity?.(t,a)??.53);
        if(this.move){
          const d=this.move(p,t,a);
          for(let k=0;k<2;k++){
            const w=this.waves[k];
            while(w.length<this.pos.length-3)w.push(0);
            w.push(d[k].x,d[k].y,d[k].z);
          }
        }else if(this.waves[0].length)for(const w of this.waves)w.push(0,0,0);
        const l=start+j,r=start+(j+1)%m;
        if(i<n)this.triangles.push(l,l+m,r, r,l+m,r+m);
      }
    }
  }
  oval(o:P,x:number,y:number,z:number,dye:Paint,n=7,m=12){
    this.surface(n,m,(t,a)=>{
      const b=(t-.5)*Math.PI;
      return new V(o.x+x*Math.cos(b)*Math.cos(a),o.y+y*Math.sin(b),o.z+z*Math.cos(b)*Math.sin(a));
    },dye);
  }
  tube(spine:Curve,radius:number|((t:number,a:number)=>number),color:Paint,n=8,m=7){
    let o=new V();
    const right=new V(1,0,0),front=new V();
    this.surface(n,m,(t,a)=>{
      if(a===0){
        o=spine(t);
        const axis=spine(Math.min(t+.001,1)).sub(spine(Math.max(0,t-.001))).normalize();
        if(Math.abs(axis.dot(right))>.999)right.set(0,0,1);
        front.crossVectors(right,axis).normalize();
        right.crossVectors(axis,front).normalize();
      }
      const r=typeof radius==='number'?radius:radius(t,a);
      return o.clone().addScaledVector(right,r*Math.cos(a)).addScaledVector(front,r*Math.sin(a));
    },color);
  }
  mesh(name=''){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,this.finish==='gel'?4:3));
    g.setIndex(this.triangles);
    g.computeVertexNormals();
    if(this.waves[0].length){
      g.morphTargetsRelative=true;
      g.morphAttributes.position=this.waves.map(w=>new THREE.Float32BufferAttribute(w,3));
    }
    if(this.optics.length){
      while(this.optics.length<this.pos.length/3*4)this.optics.push(0,0,0,0);
      g.setAttribute('aperture',new THREE.Float32BufferAttribute(this.optics,4));
    }
    const mesh=new THREE.Mesh(g,this.optics.length?cornea:this.finish==='shell'?shell:this.finish==='gel'?gel:gloss);
    mesh.name=name;
    mesh.castShadow=this.finish==='shell';
    if(this.finish==='gloss')mesh.userData.skipOutline=true;
    return mesh;
  }
}
export function wave(delta:P,phase:number):[P,P] {
  return [delta.clone().multiplyScalar(Math.cos(phase)),delta.multiplyScalar(Math.sin(phase))];
}
