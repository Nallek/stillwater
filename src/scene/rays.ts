import * as THREE from 'three';
import { Skin, V, P, wave, mix, path } from './critterMesh';
import { abs, max, sin, cos, PI, exp, loft, fade, finish, lens } from './pigment';

export function ray(id:'eagle'|'southern'|'ribbonRay'){
  const eagle=id==='eagle',blue=id==='ribbonRay';
  const root=new THREE.Group(),wing=new Skin(),trim=new Skin(),eyes=new Skin('gloss');
  const sand=blue?'#ac8747':eagle?'#293033':'#716655',ivory='#dbd4bc',ink='#231f19';
  // Span, leading edge, trailing edge, depth. The gill basket thickens
  // the medial disk while the outer pectorals taper into a flexible lip.
  const section=loft(eagle?[
    [0,.42,-.314,.12],[.105,.397,-.307,.107],[.19,.21,-.291,.074],
    [.35,.199,-.244,.048],[.69,.076,-.164,.031],[.91,-.072,-.152,.016],[1,-.18,-.18,0]
  ]:blue?[
    [0,.414,-.334,.095],[.21,.393,-.318,.083],[.49,.346,-.283,.046],
    [.81,.219,-.215,.03],[.966,.073,-.105,.013],[1,-.022,-.022,0]
  ]:[
    [0,.417,-.373,.116],[.18,.342,-.339,.091],[.55,.225,-.228,.038],
    [.84,.091,-.129,.024],[.975,-.003,-.067,.012],[1,-.038,-.038,0]
  ]);
  const span=eagle?.83:blue?.414:.575;
  const disc=(u:number,a:number)=>{
    const k=abs(u),[front,rear,h]=section(k);
    return new V(span*u,h*sin(a)*(sin(a)<0?.6:1)+.018*k**3-.018*k+.011*k*sin(2*a),rear+(front-rear)*(.5+.5*cos(a)));
  };
  wing.move=trim.move=eyes.move=(p:P)=>{
    const k=abs(p.x)/span;
    if(p.z<-.383||p.z<-.335&&k<.11){
      const f=fade(-.33,eagle?-1.47:blue?-.89:-1.16,p.z);
      return wave(new V(.121*f,.053*f,0),6*p.z);
    }
    const lift=(eagle?.291:blue?.074:.096)*k**1.73;
    return wave(new V(0,lift,0),p.z*(eagle?4.8:12.5)-k*1.92);
  };
  wing.surface(96,64,(t,a)=>disc(2*t-1,a),(t,a)=>mix(ivory,sand,fade(-.04,.15,sin(a))*(1-.38*fade(.968,1,abs(2*t-1)))));
  const tail=eagle?-1.47:blue?-.89:-1.16;
  const spine=(t:number)=>new V(.095*t*t*sin(4.8*t),.019+.052*t*t-.035*sin(3*t),-.202+(tail+.202)*t);
  trim.tube(spine,t=>(.042*(1-t)**(blue?1.5:3.5)+(blue?.012:.0045))*(1-t**20),
    (t,a)=>blue&&abs(cos(a))>.69?'#3da7de':t<.16?sand:ink,53,14);
  if(eagle)trim.surface(13,12,(t,a)=>new V(.014*(1-t)*cos(a),.02+.092*t,-.294-.039*t+.073*(1-t)*sin(a)),sand);
  else trim.tube(path([0,.035,-.34],[0,.039,-.443],[0,.054,-.534]),t=>.008*(1-t),'#473729',10,6);
  if(!blue)for(let i=0;i<17;i++){
    const p=disc(0,1.04+i*.078);
    trim.tube(t=>p.clone().add(new V(0,.011*t,-.021*t)),t=>.008*(1-t),'#95836c',4,6);
  }
  for(const s of [-1,1]){
    const x=blue?.066:eagle?.096:.075;
    const o=disc(s*x/span,1.026);
    o.y-=.009;
    trim.oval(o,.039,.051,.079,sand,14,24);
    const dir=new V(s*.76,.76,.31).normalize();
    const at=o.clone().addScaledVector(dir,.047);
    lens(eyes,at,dir,blue?.022:.019,blue?'#e3a128':'#ab9764',.48,.764);
    if(s>0)root.userData.focus=at.toArray();
    // Raised spiracle behind each eye.
    const hole=o.clone().add(new V(s*.009,.026,-.065));
    trim.oval(hole,.028,.013,.045,ink,8,16);
    trim.tube(t=>hole.clone().add(new V(.028*cos(t*PI*2),.006,.044*sin(t*PI*2))),.005,sand,19,6);
    for(let j=0;j<5;j++)trim.tube(t=>{
      const u=(.082+.049*t-j*.004)*s/span;
      return disc(u,-1.14-.114*j-.069*sin(PI*t));
    },t=>.0045*sin(PI*t)**.6,'#6f5c50',10,5);
    trim.tube(t=>disc(s*(.021+.032*t)/span,-.815-.092*t),t=>.008*sin(PI*t)**.4,'#665143');
  }
  trim.tube(t=>disc((.5-t)*.113/span,-.974+.049*sin(t*PI)),t=>.007*sin(PI*t)**.42,'#412f29',19,7);
  finish(root,wing,id,'wings');finish(root,trim,'','wings');finish(root,eyes,'','wings');
  return root;
}
