import * as THREE from 'three';
import { Skin, V, P, mix, tau } from './critterMesh';

export const { sin, cos, PI, max, min, abs, sqrt, pow, exp } = Math;
export const unit=(v:number)=>max(0,min(1,v));
export const fade=(lo:number,hi:number,v:number)=>lo<hi?THREE.MathUtils.smoothstep(v,lo,hi):1-THREE.MathUtils.smoothstep(v,hi,lo);
export const power=(x:number,p:number)=>Math.sign(x)*abs(x)**p;

// Monotone cross-section interpolation with unequal spacing. Preserve sharp
// landmarks (the caudal notch and fin roots) without overshooting the tips.
export function loft(rows:number[][]) {
  const slope=(i:number,k:number)=>(rows[i+1][k]-rows[i][k])/(rows[i+1][0]-rows[i][0]);
  function tangent(i:number,k:number){
    if(i===0)return slope(0,k);
    if(i===rows.length-1)return slope(i-1,k);
    const a=slope(i-1,k),b=slope(i,k);
    return a*b<=0?0:2*a*b/(a+b);
  }
  return (v:number)=>{
    let i=0;
    while(i<rows.length-2 && v>rows[i+1][0])i++;
    const r=rows[i],q=rows[i+1],d=q[0]-r[0],x=unit((v-r[0])/d);
    return r.slice(1).map((a,j)=>{
      const k=j+1;
      return a+(q[k]-a)*x*x*(3-2*x)+x*(1-x)*d*((1-x)*tangent(i,k)-x*tangent(i+1,k));
    });
  };
}

const wet=new Map<string,THREE.MeshStandardMaterial>();
export const seaTime={value:0};
const pigment:Record<string,string>={
  whale:`
    // Rows of spots, crossed by narrower ghost bars. Project in two planes
    // to wrap from the median ridges down over the sides of the animal.
    vec2 q=vec2(p.z*.87,length(vec2(p.x,p.y-.17))*1.1);
    vec2 grid=q*17.8;
    grid.y+=.45*sin(p.z*5.)+.23*sin(14.*p.z)+.14*n;
    grid.x+=.24*sin(grid.y*.83)+.13*n;
    vec2 cell=floor(grid);
    float speck=grain(cell);
    float d=length(fract(grid)-.5+.23*(vec2(grain(cell+1.7),speck)-.5));
    float pigment=(1.-smoothstep(.104,.215,d+.106*speck))*.89;
    pigment+=.121*pow(.5+.5*cos(3.14159*grid.x),36.)+.055*pow(.5+.5*cos(6.28*grid.y),30.);
    c=mix(c,vec3(.81,.93,.89),clamp(pigment,0.,1.)*smoothstep(-.082,.005,p.y)*(.74+.21*n));`,
  eagle:`
    vec2 g=p.xz*19.+.35*n;
    float d=freckle(g);
    c=mix(c,vec3(.84,.81,.67),(1.-smoothstep(.09,.18,d))*.96*step(.001,p.y)*smoothstep(-.4,-.18,p.z));`,
  ribbonRay:`
    vec2 g=p.xz*9.4+.04*n;
    float d=freckle(g)+.07*grain(floor(g));
    float w=step(.001,p.y)*smoothstep(-.48,-.33,p.z);
    c=mix(c,vec3(.008,.06,.12),w*(1.-smoothstep(.22,.26,d)));
    c=mix(c,vec3(.015,.31,.64)+vec3(.08,.29,.37)*(1.-smoothstep(.03,.18,d)),w*(1.-smoothstep(.171,.201,d)));`,
  southern:`c*=.8+.36*mottle(p*18.)+.17*n;`,
  greenMoray:`c*=.61+.39*n+.34*mottle(p*25.)+.11*mottle(p*8.);`,
  zebraMoray:`
    float f=p.z*18.6+.31*n+.2*sin(16.*p.z+12.*p.y)+.42*p.y;
    float bar=abs(fract(f)-.5);
    c=mix(c,vec3(.78,.64,.45),(1.-smoothstep(.075,.137,bar+.043*n))*smoothstep(-.91,-.82,-p.z));`,
  giantPacific:`
    float basePigment=mottle(p*16.)*.6+.24*n+.29*mottle(p*34.);
    c*=.61+.7*mottle(p*48.)+.35*n;
    c=mix(c,vec3(.82,.47,.24),.68*smoothstep(.58,.87,basePigment));
    c*=1.-.46*smoothstep(.58,.71,mottle(p*8.+n*.35));`,
  blueRing:`
    vec3 cellPos=p*7.1+.037*n;
    vec3 cellID=floor(cellPos);
    vec3 seed=vec3(grain(cellID.xy+cellID.z),grain(cellID.xz-1.4),grain(cellID.yz+4.));
    float d=length(fract(cellPos)-.5+.24*(seed-.5));
    float r=abs(d-.29);
    c=mix(c,vec3(.031,.014,.009),.94*(1.-smoothstep(.094,.123,r)));
    c=mix(c,vec3(.003,.19,.83)+vec3(.025,.34,.14)*(1.-smoothstep(0.,.049,r)),1.-smoothstep(.041,.062,r));`
};

function material(id:string){
  const cached=wet.get(id);
  if(cached)return cached;
  const oct=id==='giantPacific'||id==='blueRing';
  const mat=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,
    roughness:oct?.48:id.endsWith('Moray')?.36:.52});
  mat.customProgramCacheKey=()=> 'sw-skin-'+id;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uSurfaceTime=seaTime;
    shader.vertexShader='varying vec3 restP; varying vec3 worldP;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nrestP=position;')
      .replace('#include <project_vertex>','#include <project_vertex>\nworldP=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader=`
      varying vec3 restP;
      varying vec3 worldP;
      uniform float uSurfaceTime;
      float grain(vec2 x){
        vec3 h=fract(x.xyx*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float mottle(vec3 x){
        vec2 q=x.xy+.43*x.z+vec2(sin(x.z*.85),cos(x.z*.77));
        vec2 i=floor(q),f=fract(q);
        f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
      }
      float freckle(vec2 g){
        vec2 i=floor(g);
        vec2 j=vec2(grain(i),grain(i+8.82));
        return length(fract(g)-.5+.39*(j-.5));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=restP;
      vec3 c=diffuseColor.rgb;
      float n=mottle(p*58.);
      float fine=mottle(p*233.);
      ${pigment[id]??''}
      diffuseColor.rgb=c*(.85+.14*n+.155*fine);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      // Microrelief stays in rest space throughout a stroke.
      vec3 gx=dFdx(-vViewPosition),gy=dFdy(-vViewPosition);
      vec3 a=cross(gy,normal),b=cross(normal,gx);
      float det=dot(gx,a);
      float h=(fine*.27+n)*${oct?'.0011':'.00027'};
      vec3 grad=dFdx(h)*a+dFdy(h)*b;
      normal=normalize(normal-sign(det)*grad/max(abs(det),1.e-9));
    `).replace('#include <opaque_fragment>',`
      vec2 uv=worldP.xz+worldP.y*vec2(.41,.29);
      float caustic=sin(uv.x*16.+3.*sin(uv.y*6.+.75*uSurfaceTime)+uSurfaceTime)
        +sin(uv.y*13.+sin(uv.x*7.-.86*uSurfaceTime)*3.);
      float edge=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),3.);
      outgoingLight+=vec3(.42,.74,.91)*(.067*edge+.24*c*pow(1.-abs(.5*caustic),7.));
      #include <opaque_fragment>
    `);
  };
  wet.set(id,mat);
  return mat;
}

// Bend the normal field along with the silhouette. Generate these deltas once
// for each shared species geometry, never per animal or per frame.
export function finish(root:THREE.Group,skin:Skin,id:string,name='swim'){
  const mesh=skin.mesh(name),g=mesh.geometry;
  if(id)mesh.material=material(id);
  if(g.morphAttributes.position){
    const temp=new THREE.BufferGeometry();
    temp.setIndex(g.index);
    g.morphAttributes.normal=g.morphAttributes.position.map(w=>{
      const p=(g.attributes.position as THREE.BufferAttribute).clone();
      for(let i=0;i<p.array.length;i++)p.array[i]+=w.array[i];
      temp.setAttribute('position',p);
      temp.computeVertexNormals();
      const delta=(temp.attributes.normal as THREE.BufferAttribute).clone();
      for(let i=0;i<delta.array.length;i++)delta.array[i]-=g.attributes.normal.array[i];
      return delta;
    });
    temp.dispose();
  }
  root.add(mesh);
}

// A recessed cornea, limbal ring, striated iris and dark pupil with a small
// reflection. The pupil can narrow independently on its vertical axis.
export function lens(eye:Skin,o:P,axis:P,r:number,iris:string,slit=1){
  const u=new V().crossVectors(new V(0,1,0),axis).normalize(),v=new V().crossVectors(axis,u).normalize();
  const point=(a:number,k:number,h:number,flat=1)=>o.clone().addScaledVector(axis,r*h)
    .addScaledVector(u,r*k*cos(a)).addScaledVector(v,r*k*flat*sin(a));
  eye.surface(18,36,(t,a)=>point(a,1.08*t,.48-.58*t*t,.88-(1-slit)*.43*(1-t)),
    (t,a)=>t>.86?'#100f0d':mix('#302723',iris,(.37+.29*cos(29*a+6*t)+.28*sin(17*a-5*t))*(1-.3*t)));
  eye.surface(8,36,(t,a)=>point(a,.667*t,.517-.18*t*t,slit),'#04070b');
  eye.oval(point(tau*.31,.37,.478),.084*r,.081*r,.078*r,'#def9ff',5,8);
}

// Shallow overlapping scales on bony fish. Sample the same side elevation
// as the pigment map, fading the relief below one screen pixel per scale.
export function scales(mat:THREE.MeshStandardMaterial, cheek:number, fine:boolean){
  mat.customProgramCacheKey=()=> 'sw-scales-v1';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uGillEnd={value:cheek};
    shader.uniforms.uRows={value:fine?44:32};
    shader.vertexShader='varying vec3 vFlank;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFlank=position;');
    shader.fragmentShader='varying vec3 vFlank; uniform float uGillEnd; uniform float uRows;\n'+
      shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 flank=vec2(-vFlank.z,vFlank.y+.0015*sin(34.*vFlank.z))*uRows*vec2(3.79,4.63);
      float detail=(1.-smoothstep(.31,1.15,length(fwidth(flank))))*smoothstep(uGillEnd,uGillEnd+.021,-vFlank.z);
      float row=floor(flank.y);
      flank.x+=.5*mod(row,2.);
      vec2 tile=fract(flank)-.5;
      float plate=tile.x+.77*tile.y*tile.y;
      float ridge=smoothstep(-.35,.26,plate)*(1.-smoothstep(.27,.42,plate));
      float salt=fract(52.982*fract(dot(floor(flank),vec2(.06711056,.00583715))));
      float shine=ridge*(.45+.55*salt);
      vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
      vec3 va=cross(dv,normal),vb=cross(normal,du);
      float area=dot(du,va);
      normal=normalize(normal-.00043*detail*sign(area)*(dFdx(shine)*va+dFdy(shine)*vb)/max(abs(area),1.e-12));
      roughnessFactor=clamp(roughnessFactor+.1*detail*(.45-shine),.13,.65);
      diffuseColor.rgb*=1.+detail*(.19*shine-.079);
      `).replace('#include <opaque_fragment>',`
      float profile=1.-abs(dot(normal,normalize(vViewPosition)));
      vec3 pearl=mix(vec3(.112,.18,.16),vec3(.076,.17,.29),profile);
      outgoingLight+=pearl*detail*(.52*shine*shine+profile*profile*.41);
      #include <opaque_fragment>
    `);
  };
  return mat;
}
