import * as THREE from 'three';

// The visible aperture varies with the orbital ridge, the dark mask and the
// size of the lens. Keep the pupils of the bony fish close to circular.
type Orbit = [width:number, height:number, pupil:number, pitch:number, brow:number, point:number, dome:number, tint?:string];
const profiles: Record<string, Orbit> = {};
function sockets(ids:string, profile:Orbit) {
  for(const id of ids.split(' ')) profiles[id]=profile;
}
sockets('corydoras panda',[1.04,.84,.61,.16,.16,.27,.58,'#cca773']);
sockets('shark',[1.06,.77,.49,-.14,.26,.3,.41,'#df6f29']);
sockets('gourami betta',[1.08,.94,.66,-.11,.17,.13,.45]);
sockets('danio cloud zebra',[1,.93,.59,.08,.1,.13,.51,'#e6dcc1']);
sockets('rasbora cherryBarb rummy',[.98,1,.62,0,.03,0,.58]);
sockets('harlequin neon galaxy',[1,1.01,.7,.01,.04,.02,.53,'#85dbfb']);
sockets('skirt tiger',[1.07,.92,.57,-.08,.24,.18,.49]);
sockets('guppy platy swordtail',[.99,.95,.64,.07,.13,.1,.62]);
sockets('killifish hatchet',[1.04,.86,.68,.15,.07,.12,.68,'#cfe478']);
sockets('angel discus',[1,1,.48,.01,.02,.04,.44,'#ee5423']);
sockets('ram krib peacock',[1.04,.89,.52,-.16,.16,.19,.49,'#ff6b2c']);
sockets('threadfin boesemani',[1.04,.97,.53,.04,.06,.12,.53,'#7bf5e7']);
sockets('clown',[.98,.99,.71,0,.03,0,.54,'#ff9529']);
sockets('cardinal',[1.04,1.03,.79,0,.05,0,.65,'#c7e1fe']);
sockets('mandarin',[.99,1.03,.51,0,.02,.01,.94,'#fc7e25']);
sockets('dart gramma',[1.01,.9,.61,.12,.14,.16,.64,'#ffe080']);
sockets('wrasse',[1.14,.86,.56,-.14,.15,.27,.55,'#ed794b']);
sockets('lemon regal',[1.03,.84,.69,-.16,.19,.21,.48,'#723d29']);
sockets('copper flame',[.93,.96,.76,-.08,.14,.06,.48,'#ffa237']);
sockets('anthias chromis',[1,.95,.56,.08,.08,.12,.54,'#68daff']);

export function eyeProfile(id:string): Orbit {
  return profiles[id] ?? [1,1,.61,0,0,0,.55];
}

export function fishEyes(id:string, body:THREE.Mesh, center:number[], nose:number, iris:string) {
  const [along,up,orbit]=center;
  const [w,h,pupil,tilt,brow,point,dome,tint]=eyeProfile(id);
  const radius=orbit*.00084;
  const p:number[]=[], colors:number[]=[], faces:number[]=[];
  const V=THREE.Vector3, C=THREE.Color, ray=new THREE.Raycaster();
  const outer=new C(tint??iris), gold=new C('#fff09e'), turquoise=new C('#62eeda');
  const segments=48, ebony=new C('#070a13'), glaze=new C('#778fa2');
  const layers=[0,.38,.76,.985,1,1.06,1.22,1.55,1.8,1.93,1.97,2.09];
  const alongHead=(x:number,y:number)=>new V(.1,up*.001+y*radius,(nose-along)*.001+x*radius);
  const project=(x:number,y:number)=>{
    ray.set(alongHead(x,y),new V(-1,0,0));
    const hit=ray.intersectObject(body,false)[0];
    return hit?.point.x ?? .0001;
  };
  const add=(v:THREE.Vector3,c:THREE.Color)=>{
    p.push(v.x,v.y,v.z);colors.push(c.r,c.g,c.b);
  };
  function connect(k:number,l:number,stride:number) {
    faces.push(k,k-stride,l,l,k-stride,l-stride);
  }
  // Ray-fit once, mirror the completed cornea with reversed winding.
  for(const [j,r] of layers.entries()) for(let i=0;i<segments;i++) {
    const a=i*Math.PI*2/segments, u=Math.cos(a),v=Math.sin(a);
    const x0=(pupil*u+.036)*Math.min(r,1),y0=(pupil*v-.034)*Math.min(r,1);
    const k=Math.max(0,r-1);
    const x=THREE.MathUtils.lerp(x0,u*w,k);
    const y=THREE.MathUtils.lerp(y0,v*h*(1-point*u*u-brow*Math.max(0,v)) + tilt*u,k);
    const bulge=.00052+radius*dome*(1-(x*x+y*y)*.82);
    const pos=alongHead(x,y);
    pos.x=project(x,y)+Math.max(.00014,bulge)*(j===11?.46:1);
    const shade=.88-.41*v+.22*Math.sin(15*a)+.12*Math.sin(7*a+j);
    let c=outer.clone().multiplyScalar(shade);
    if(j<4) c=ebony.clone().lerp(glaze,Math.max(0,y)*.42);
    else if(j===4) c.lerp(gold,.5);
    else if(j>=10) c.set('#261722');
    else if(j===9) c.multiplyScalar(.48);
    else if(id==='wrasse' && Math.abs(v)<.48) c.set('#fff5d8');
    else if(id==='mandarin' && j===8) c.copy(turquoise);
    else if(id==='regal' && j>=7) c.set('#4371e8');
    else if(id==='ram' && v<-.4) c.lerp(turquoise,.74);
    else if(v>.47) c.lerp(new C('#261725'),brow*2);
    add(pos,c);
    if(j)connect(j*segments+i,j*segments+(i+1)%segments,segments);
  }
  // Two convex pinlights sit on the lens, never on the cheek underneath.
  const flare=Math.max(.068,pupil*.155-.04*point);
  const lights=[[pupil*.36,.21+brow*.24,flare]];
  if(brow<.19)lights.push([-.23-tilt,-pupil*.42,.047]);
  for(const [x,y,r] of lights){
    const origin=alongHead(x,y);
    origin.x=project(x,y)+.00067+radius*dome*(1-.82*(x*x+y*y));
    const start=p.length/3;
    for(let j=0;j<2;j++)for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      const dz=Math.cos(a)*r*j*(1+point*1.85),dy=Math.sin(a)*r*j*(.82-brow);
      add(origin.clone().add(new V(radius*(.08-.025*j-.42*dz-.26*dy),dy*radius,dz*radius)),
        new C(y>0?'#ffffff':'#81cced').multiplyScalar(y>0?2.4:.93));
      if(j)connect(start+16+i,start+16+(i+1)%16,16);
    }
  }
  const n=p.length/3, count=faces.length;
  for(let i=0;i<n*3;i+=3){
    p.push(-p[i],p[i+1],p[i+2]); colors.push(colors[i],colors[i+1],colors[i+2]);
  }
  for(let i=0;i<count;i+=3)faces.push(n+faces[i],n+faces[i+2],n+faces[i+1]);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}
