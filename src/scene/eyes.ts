import * as THREE from 'three';

// The visible aperture varies with the orbital ridge, the dark mask and the
// size of the lens. Keep the pupils of the bony fish close to circular.
type Orbit = [width:number, height:number, pupil:number, pitch:number, brow:number, point:number, dome:number, tint?:string];
const profiles: Record<string, Orbit> = {};
function sockets(ids:string, profile:Orbit) {
  for(const id of ids.split(' ')) profiles[id]=profile;
}
sockets('corydoras panda',[1.04,.84,.671,.09,.13,.18,.49,'#998469']);
sockets('shark',[1.06,.77,.49,-.14,.26,.3,.41,'#df6f29']);
sockets('gourami betta',[1.08,.94,.716,-.07,.14,.11,.43,'#99764c']);
sockets('danio cloud zebra',[1,.93,.59,.08,.1,.13,.51,'#e6dcc1']);
sockets('rasbora cherryBarb rummy',[.98,1,.62,0,.03,0,.58]);
sockets('harlequin neon galaxy',[1,1.01,.7,.01,.04,.02,.53,'#80acb1']);
sockets('skirt tiger',[1.07,.92,.57,-.08,.24,.18,.49]);
sockets('guppy platy swordtail',[.99,.95,.64,.07,.13,.1,.62]);
sockets('killifish hatchet',[1.04,.86,.68,.15,.07,.12,.68,'#cfe478']);
sockets('angel discus',[1,1,.48,.01,.02,.04,.44,'#cd4321']);
sockets('ram krib peacock',[1.04,.89,.52,-.16,.16,.19,.49,'#c6512e']);
sockets('threadfin boesemani',[1.04,.97,.53,.04,.06,.12,.53,'#81bcb2']);
sockets('clown',[.98,.99,.71,0,.03,0,.54,'#b17b40']);
sockets('cardinal',[1.04,1.03,.79,0,.05,0,.65,'#98a9b0']);
sockets('mandarin',[.99,1.03,.58,0,.02,.01,.78,'#c07431']);
sockets('dart gramma',[1.01,.9,.61,.12,.14,.16,.64,'#c99a61']);
sockets('wrasse',[1.14,.86,.56,-.14,.15,.27,.55,'#ed794b']);
sockets('lemon regal',[1.03,.84,.69,-.16,.19,.21,.48,'#723d29']);
sockets('copper flame',[.93,.96,.76,-.08,.14,.06,.48,'#ffa237']);
sockets('anthias chromis',[1,.95,.56,.08,.08,.12,.54,'#78afbc']);

export function eyeProfile(id:string): Orbit {
  return profiles[id] ?? [1,1,.61,0,0,0,.5];
}

export function orbitSize(id:string,radius:number){
  return radius*(id==='cardinal'||id==='hatchet'?.00084:id==='mandarin'?.00071:.000769);
}

export function fishEyes(id:string, body:THREE.Mesh, center:number[], nose:number, iris:string) {
  const [along,up,orbit]=center;
  const [w,h,pupil,tilt,brow,point,dome,tint]=eyeProfile(id);
  const radius=orbitSize(id,orbit);
  const pos:number[]=[],colors:number[]=[],faces:number[]=[],coords:number[]=[];
  const ray=new THREE.Raycaster(),v=new THREE.Vector3(),dir=new THREE.Vector3(-1,0,0);
  const segments=48, layers=[0,.135,.28,.42,.56,.7,.81,.89,.94,.98,1.015,1.059];
  const base=new THREE.Color(tint??iris);
  const edge=new THREE.Color('#241e1b');
  const masked=['tiger','angel','cardinal','gramma','ram'].includes(id);
  // Project only one half. A single centre vertex avoids the pinched
  // normals of a polar fan built from many disconnected central vertices.
  function vertex(t:number,a:number){
    const u=Math.cos(a),b=Math.sin(a);
    const k=Math.min(t,1);
    const x=u*t*(1+k*(w-1));
    const y=b*t*(1+k*(h*(1-.67*point*u*u-.68*brow*Math.max(0,b))-1))+tilt*u*t*k;
    v.set(.1,up*.001+y*radius,(nose-along)*.001+x*radius);
    ray.set(v,dir);
    const cheek=ray.intersectObject(body,false)[0]?.point.x ?? .0001;
    const cap=dome*.71*(1.-.83*t*t)-.075*t**10;
    pos.push(cheek+radius*cap,v.y,v.z);
    const c=base.clone();
    if(id==='mandarin')c.lerp(new THREE.Color('#428f92'),THREE.MathUtils.smoothstep(t,.76,.94));
    if(id==='wrasse')c.lerp(new THREE.Color('#dfcfa6'),.78*Math.exp(-90*(Math.abs(y)-.231)**2));
    if(id==='ram'&&b<-.35)c.lerp(new THREE.Color('#68aead'),.46);
    if(masked)c.lerp(edge,.66*Math.max(0,Math.abs(b))**4);
    // The pupil stays circular within oblique and hooded apertures.
    const round=THREE.MathUtils.smoothstep(t,.62,1);
    coords.push(THREE.MathUtils.lerp(x-.021,u*t,round),THREE.MathUtils.lerp(y+.014,b*t,round),pupil,1);
    colors.push(c.r,c.g,c.b);
  }
  vertex(0,0);
  for(let j=1;j<layers.length;j++){
    const start=pos.length/3;
    for(let i=0;i<segments;i++) {
      vertex(layers[j],i*Math.PI*2/segments);
      const l=start+i,r=start+(i+1)%segments;
      if(j===1)faces.push(l,0,r);
      else faces.push(l,l-segments,r,r,l-segments,r-segments);
    }
  }
  const n=pos.length/3,count=faces.length;
  for(let i=0;i<n*3;i+=3)pos.push(-pos[i],pos[i+1],pos[i+2]);
  for(let i=0;i<count;i+=3)faces.push(n+faces[i],n+faces[i+2],n+faces[i+1]);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors.concat(colors),3));
  g.setAttribute('aperture',new THREE.Float32BufferAttribute(coords.concat(coords),4));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}
