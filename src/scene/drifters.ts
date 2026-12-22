import * as THREE from 'three';
import { Skin, V, C, P, path, polar, segment, mix, tau, randStream, wave } from './critterMesh';
import type { CritterId } from '../game/critters';

export function seahorse(pygmy:boolean){
  const root=new THREE.Group(), body=new Skin(), fin=new Skin('gel');
  const rand=randStream(11);
  const pale=pygmy?'#ffe4cb':'#ffe88b', mid=pygmy?'#ee85a7':'#ffac21';
  const shade=pygmy?'#b32661':'#ae4712', ink=pygmy?'#771542':'#743023';
  const enamel=(t:number,a:number)=>mix(mid,pale,.35+.28*Math.cos(5*a+22*t));
  // The nape, breast and tapered tail share one swept centreline. Carry
  // the cross sections all the way around a logarithmic curl at the tip.
  const curve=path([0,.235,.043],[0,.22,-.023],[0,.166,-.063],[0,.101,-.048],
    [0,.029,-.026],[0,-.049,-.008],[0,-.108,-.009],[0,-.159,-.03],[0,-.204,-.041]);
  const at=(t:number)=>{
    if(t<.59)return curve(t/.59);
    const u=(t-.59)/.41, angle=Math.PI+u*8.6,r=.099-.09*u;
    return new V(0,-.204+Math.sin(angle)*r,.058+Math.cos(angle)*r);
  };
  const side=(t:number)=>{
    const d=at(Math.min(1,t+.001)).sub(at(Math.max(0,t-.001))).normalize();
    return new V(0,d.z,-d.y);
  };
  const outline=[.04,.054,.047,.045,.056,.073,.077,.062,.041,.028,.024,.02,.016,.012,.008,.005,0];
  function plate(t:number,a:number) {
    const j=Math.min(15,Math.floor(t*16));
    const belly=Math.exp(-(((t-.39)/.14)**2));
    const w=THREE.MathUtils.lerp(outline[j],outline[j+1],t*16-j);
    const r=w*(1+.047*Math.cos(8*a)+.05*Math.cos(66*Math.PI*t));
    const p=at(t).addScaledVector(side(t),Math.cos(a)*r*(1+.19*belly));
    p.x=r*Math.sin(a)*(.8+.16*belly);
    return p;
  }
  body.surface(132,24,plate,(t,a)=>{
    const light=Math.cos(a);
    const band=.49+.45*Math.cos(66*Math.PI*t);
    const ridge=Math.cos(8*a);
    const c=mix(shade,mid,.41+.28*light+.24*band+.19*ridge);
    if(t>.53 && Math.cos(t*97)>.38)c.lerp(new C(ink),.48);
    return c.lerp(new C(pale),Math.max(0,.43*light+.38*band*ridge));
  });
  for(let j=2;j<29;j++)for(let k=0;k<8;k++){
    if(k===0||rand()<(pygmy?.42:.13))continue;
    const t=j/33,a=k*tau/8, o=plate(t,a);
    const r=(pygmy?.014:.005)*(1-.92*t)*(.78+rand()*.72);
    if(pygmy)body.oval(o,r,r*1.1,r,(u)=>mix(shade,mid,u*.68),5,7);
    else {
      const tip=o.clone().lerp(at(t),-.23).add(new V(0,-r*.97,0));
      body.tube(segment(o,tip),q=>r*(1-q),q=>mix(mid,pale,q),2,5);
    }
  }
  for(let j=0;j<80;j++){
    const t=.11+rand()*.41, o=plate(t,rand()*tau),r=.001+rand()*.0028;
    body.oval(o,r,r,r,j%3?pale:ink,3,5);
  }
  const muzzle=pygmy?.148:.202;
  body.oval(new V(0,.225,.035),.059,.062,.077,
    (t,a)=>mix(shade,enamel(t,a),.84+.14*Math.cos(31*t-5*a)),20,36);
  body.oval(new V(0,.206,.067),.051,.041,.059,(t)=>mix(pale,mid,t),15,24);
  body.tube(path([0,.22,.063],[0,.208,.105],[0,.194,(muzzle+.104)/2],[0,.182,muzzle]),
    (t,a)=>(.018+.026*(1-t)**4+.004*t**9)*(1+.045*Math.cos(5*a)),enamel,14,14);
  body.oval(new V(0,.181,muzzle),.022,.02,.009,shade);
  body.oval(new V(0,.182,muzzle+.006),.019,.004,.006,ink,5);
  for(let j=0;j<9;j++){
    const a=j*2.4,p=polar(a,.023,.26);
    const q=p.clone().add(polar(a,.017,.035+.025*rand()));
    q.z-=.017;
    body.tube(segment(p,q),t=>.016*(1-.98*t),t=>mix(shade,pale,t),5,7);
    if(pygmy)body.oval(q,.012,.013,.012,shade);
  }
  for(const sign of [-1,1]){
    const eye=new Skin('gloss');
    const pupil=pygmy?.015:.013;
    eye.oval(new V(),.023,.026,.027,(t,a)=>mix(shade,mid,.11+.11*Math.cos(11*a+t*6)),14,24);
    eye.oval(new V(sign*.01,0,0),.017,.022,.022,(t,a)=>mix(pygmy?'#d77837':'#197982',
      pygmy?'#ffe892':'#a4eed4',.45+.24*Math.cos(18*t+4*a)+.18*Math.sin(15*a)),18,28);
    eye.oval(new V(sign*.018,0,.003),.012,pupil,pupil,(t,a)=>{
      const shine=Math.exp(-((t-.65)**2*380+(Math.cos(a)-sign*.89)**2*156));
      return mix('#121021','#fffcea',shine*(Math.sin(a)>.05?1:.23));
    },20,32);
    const lens=eye.mesh(sign>0?'leftEye':'rightEye');
    lens.position.set(sign*.043,.241,.077);
    root.add(lens);
    for(let i=0;i<6;i++){
      const a=i*1.19;
      const point=new V(sign*.05,.217+.032*Math.sin(a),.047+.028*Math.cos(a));
      const r=pygmy?.01:.004;
      body.oval(point,r,r,r,pygmy?shade:pale,5,7);
    }
  }
  fin.move=(p,t)=>wave(new V(.014*t,0,0),p.y*88);
  fin.opacity=(t,a)=>.45+.29*Math.cos(15*a);
  fin.surface(7,44,(t,a)=>new V(.002*t*Math.cos(a),.008+(.033+.037*t)*Math.sin(a),
    -.084-t*(.063+.018*Math.cos(a)+.004*Math.cos(15*a))), (t,a)=>mix(mid,pale,.42+.4*Math.cos(15*a)+t*.21));
  root.add(body.mesh(),fin.mesh('flutter'));
  return root;
}

export function jelly(id:CritterId){
  const moon=id==='luna',black=id==='nettle';
  const root=new THREE.Group(), bell=new Skin('gel'), veil=new Skin('gel'), lace=new Skin();
  const rand=randStream(152);
  const main=moon?'#70a7fa':black?'#411545':'#118db6';
  const lip=moon?'#c0fffc':black?'#f6824c':'#76eeec';
  const ice=moon?'#fffaff':black?'#ffd799':'#e6ffff';
  const r=moon?.238:black?.181:.191, h=moon?.132:black?.172:.201;
  const skirt=(t:number,a:number)=>{
    const b=t*1.8, scallop=Math.cos(16*a);
    const w=r*Math.sin(b)*(1+.019*Math.cos(8*a)+.021*t**5*scallop);
    return polar(a,w,h*(Math.cos(b)+.027*t*t*Math.cos(a*8))+.008*t**6*scallop);
  };
  // A radial contraction lifts the skirt, then rolls into the arms with
  // increasing phase lag. A single pair of morph weights drives all layers.
  const stroke=(p:P)=>{
    const f=Math.min(1,Math.hypot(p.x,p.z)/r);
    return wave(new V(-p.x*.135*f,.027-.044*f*f,-p.z*.135*f),-.7*f);
  };
  bell.move=lace.move=stroke;
  bell.opacity=(t,a)=>(black?.72:moon?.29:.54)+.18*t**7+.084*Math.cos(16*a)*t;
  bell.surface(24,80,skirt,(t,a)=>mix(main,lip,.21+.15*Math.cos(16*a)*t+.57*t**13+.2*(1-t)**7));
  // Fine radial canals fork below the apex, then join the scalloped rim.
  for(let i=0;i<16;i++){
    const a=tau*i/16;
    const rib=(t:number)=>skirt(.12+.88*t,a+.067*Math.sin(t*6.2));
    bell.tube(rib,t=>.0013+.0006*t,lip,14,4);
    if(i%2===0)bell.tube(t=>skirt(.6+.4*t,a+.19*t-.036),.0012,ice,6,4);
  }
  lace.tube(t=>skirt(.997,t*tau),.0039,lip,112,5);
  if(moon){
    for(let i=0;i<4;i++){
      const a=(i+.5)*tau/4;
      lace.tube(t=>{
        const b=.56+5.16*t;
        const p=polar(a,.061-.038*Math.cos(b)).add(polar(a+Math.PI/2,.039*Math.sin(b)));
        p.y=h*Math.sqrt(1-p.lengthSq()/(r*r))-.025;
        return p;
      },t=>.006+.006*Math.sin(Math.PI*t),t=>mix('#c596ff',ice,.35+.53*Math.sin(t*3.14)),20,8);
    }
  }else if(!black){
    for(let i=0;i<95;i++){
      const p=skirt(.88*Math.sqrt((i+.2)/95),2.4*i),s=.002+rand()*.006;
      lace.oval(p,s,s,s,ice,4,7);
    }
  }
  const strands=moon?64:black?20:8;
  for(let i=0;i<strands;i++){
    const a=i*tau/strands,phase=rand()*tau;
    const origin=skirt(.99,a);
    const length=(moon?.064:black?.66:.105)*(.59+.41*rand());
    veil.move=(p,t)=>{
      const follow=stroke(origin);
      const bend=wave(new V(length*.124*t,.022*t,.029*t),phase*.31-5*t);
      return [follow[0].add(bend[0]),follow[1].add(bend[1])];
    };
    veil.opacity=()=>moon?.72:.85;
    veil.tube(t=>origin.clone().add(polar(a,-.028*t+.014*Math.sin(11*t+phase)*t,-t*length))
      .add(new V(.13*t*t*length,0,0)),t=>(moon?.0022:.0037)*(1-.84*t),moon?ice:lip,black?23:6,4);
  }
  for(let i=0;i<4;i++){
    const a=i*tau/4+.6, length=moon?.185:black?.54:.288;
    const rootPoint=polar(a,r*.17,.063);
    const arm=(t:number)=>rootPoint.clone().add(polar(a,(.083+.025*Math.sin(8*t+i))*t,-t*length))
      .add(polar(a+1.57,.024*Math.sin(11*t+i)*t,0));
    veil.move=(p,t)=>wave(new V(.046*t,.025,.031*t),-4.3*t+i*.4);
    veil.opacity=()=>.84;
    veil.surface(black?52:28,12,(t,b)=>{
      const w=(moon?.026:.039)*(.58+.55*Math.sin(4*t))*(1+.34*Math.sin(47*t+3*b)+.15*Math.cos(9*t));
      return arm(t).add(polar(b,w*(1+.26*Math.sin(4*b+6*t)),.012*Math.cos(4*b+t*21)*t));
    },(t,b)=>mix(black?'#f35734':moon?'#bca6ff':'#2eb9cb',ice,.51+.36*Math.cos(4*b+47*t)));
    if(!black&&!moon){
      for(let j=0;j<3;j++){
        const k=a+j*2.1;
        const q=arm(.87).add(polar(k,.025,-.047-.072*rand()));
        veil.move=()=>wave(new V(.046,.025,.031),-4.3+i*.4);
        veil.tube(segment(arm(.87),q),.006,lip,4,6);
        veil.oval(q,.016,.032,.017,ice,7,10);
      }
    }
  }
  const dome=bell.mesh('pulse'), arms=veil.mesh('pulse');
  dome.renderOrder=2;
  arms.renderOrder=1;
  root.add(arms,dome,lace.mesh('pulse'));
  return root;
}
