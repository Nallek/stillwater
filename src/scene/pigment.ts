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
  pacific:`
    float d=length((p.yz-vec2(.241,.077))*vec2(1.,.9));
    c*=.64+.43*mottle(p*106.)+.12*fine;
    c=mix(c,vec3(.254,.065,.019),.42*smoothstep(.53,.75,mottle(p*37.+n)));
    c+=vec3(.26,.182,.071)*smoothstep(.64,.79,mottle(p*174.+n*.26));
    c*=.39+.61*smoothstep(.019,.041,d);
  `,
  pygmy:`c*=.68+.54*mottle(p*103.)+.11*fine;`,
  cuttle:`
    c*=.53+.41*mottle(p*153.)+.32*mottle(p*44.);
    c=mix(c,vec3(.086,.027,.014),.51*smoothstep(.59,.76,mottle(p*58.+n)));
    c+=vec3(.15,.126,.098)*smoothstep(.71,.8,mottle(p*284.));
  `,
  gardenEel:`
    vec3 gp=p*vec3(63.,57.,63.);
    // True 3D dots avoid streaks along the facing edge of a curved neck.
    vec3 cell=floor(gp);
    vec2 seed=cell.xz+cell.y*17.39;
    vec3 jitter=vec3(grain(seed),grain(seed+5.4),grain(seed+3.1))-.5;
    float fleck=length(fract(gp)-.5+jitter*.43);
    c=mix(c,vec3(.024,.021,.022),.89*(1.-smoothstep(.173,.275,fleck))*(1.-smoothstep(.71,.754,p.y)));
    vec2 d=vec2((p.y-.56)/.033,(p.z+.019)/.024);
    vec2 spot=vec2((p.y-.236)/.026,(p.z+.006)/.02);
    c=mix(c,vec3(.014,.011,.012),1.-smoothstep(.78,1.,min(length(d),length(spot))));
    c*=.63+.45*smoothstep(.0,.31,p.y);
  `,
  limestone:`
    float pores=mottle(p*26.+n*.97);
    c*=.23+.77*smoothstep(.06,.52,max(p.z*.89,length(p.xy-vec2(0.,.29))-.27));
    c*=.81+.35*pores+.27*fine-.47*smoothstep(.57,.79,pores);
    c=mix(c,vec3(.237,.062,.092),.48*smoothstep(.57,.78,mottle(p*7.+3.*pores)));
  `,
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
      {
        ${pigment[id]??''}
      }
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

// A continuous cap with a rolled limbus. The buried edge seats into the
// raised socket. Rotate the tangent plane with the animal's actual head.
export function lens(eye:Skin,o:P,axis:P,r:number,iris:string,slit=1,pupil=.68,height=.91){
  const u=new V().crossVectors(new V(0,1,0),axis).normalize(),v=new V().crossVectors(axis,u).normalize();
  const k=(t:number)=>.0001+t*1.068;
  eye.lensCoords=(t,a)=>[k(t)*cos(a),k(t)*sin(a),pupil,slit];
  eye.surface(13,42,(t,a)=>{
    const w=k(t);
    return o.clone().addScaledVector(axis,r*(.46-.36*w*w-.16*w**8))
      .addScaledVector(u,r*w*cos(a)).addScaledVector(v,r*w*height*sin(a));
  },iris);
  eye.lensCoords=undefined;
}

// Shallow overlapping scales on bony fish. Sample the same side elevation
// as the pigment map, fading the relief below one screen pixel per scale.
export function scales(mat:THREE.MeshStandardMaterial, cheek:number, fine:boolean,socket:THREE.Vector4){
  mat.customProgramCacheKey=()=> 'sw-scales-v1';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uGillEnd={value:cheek};
    shader.uniforms.uSocket={value:socket};
    shader.uniforms.uRows={value:fine?44:32};
    shader.vertexShader='varying vec3 vFlank;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFlank=position;');
    shader.fragmentShader='varying vec3 vFlank; uniform vec4 uSocket; uniform float uGillEnd; uniform float uRows;\n'+
      shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 flank=vec2(-vFlank.z,vFlank.y+.0015*sin(34.*vFlank.z))*uRows*vec2(3.79,4.63);
      float detail=(1.-smoothstep(.31,1.15,length(fwidth(flank))))*smoothstep(uGillEnd,uGillEnd+.021,-vFlank.z);
      vec2 flankDx=dFdx(flank),flankDy=dFdy(flank);
      float row=floor(flank.y);
      flank.x+=.5*mod(row,2.);
      vec2 tile=fract(flank)-.5;
      float plate=tile.x+.77*tile.y*tile.y;
      float border=1.-smoothstep(.31,.5,abs(tile.y));
      float ridge=smoothstep(-.35,.26,plate)*(1.-smoothstep(.27,.42,plate))*border;
      float salt=fract(52.982*fract(dot(floor(flank),vec2(.06711056,.00583715))));
      float shine=ridge*(.45+.55*salt);
      // Differentiate the raised lip within one scale, never across a
      // change of row or the discontinuous per-scale colour variation.
      float grad=(1.-smoothstep(-.25,.21,plate))*.58-smoothstep(.27,.34,plate)*1.52;
      grad*=smoothstep(-.43,-.2,plate)*(1.-smoothstep(.35,.46,plate));
      vec2 slope=vec2(grad,grad*1.54*tile.y)*border;
      vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
      vec3 va=cross(dv,normal),vb=cross(normal,du);
      float area=dot(du,va);
      normal=normalize(normal-.00039*detail*sign(area)*(dot(slope,flankDx)*va+dot(slope,flankDy)*vb)/max(abs(area),1.e-12));
      roughnessFactor=clamp(roughnessFactor+.1*detail*(.45-shine),.13,.65);
      diffuseColor.rgb*=1.+detail*(.19*shine-.079);
      `).replace('#include <opaque_fragment>',`
      // Shade the bony orbit on the face itself. The upper edge receives
      // light and the underside casts a soft contact shadow onto the cheek.
      vec2 q=(vFlank.zy-uSocket.xy)/uSocket.zw;
      float d=length(q);
      float occlusion=1.-smoothstep(.88,1.62,d);
      float ridgeLight=exp(-46.*(d-1.265)*(d-1.265));
      float dust=fract(52.982*fract(dot(floor(vFlank.zy*2009.),vec2(.06711056,.00583715))));
      float pores=(dust-.5)*(1.-smoothstep(.22,1.3,length(fwidth(vFlank.zy*2009.))));
      outgoingLight*=1.-.74*occlusion+.17*pores;
      outgoingLight+=diffuseColor.rgb*ridgeLight*max(.0,.24*q.y+.064);
      float profile=1.-abs(dot(normal,normalize(vViewPosition)));
      vec3 pearl=mix(vec3(.112,.18,.16),vec3(.076,.17,.29),profile);
      outgoingLight+=pearl*detail*(.52*shine*shine+profile*profile*.41);
      #include <opaque_fragment>
    `);
  };
  return mat;
}
