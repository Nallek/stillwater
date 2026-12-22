import * as THREE from 'three';
import { Skin, V, path, polar, segment, mix, tau, randStream, wave } from './critterMesh';

export function cuttlefish(){
  const root=new THREE.Group(), skin=new Skin(), iris=new Skin('gloss'),frill=new Skin();
  const ink='#341531', gold='#ffcb1b', ivory='#fff1cd',pink='#fc2066';
  const mantle=(t:number,a:number)=>{
    const w=Math.sin(Math.PI*t)**.51;
    const lobes=1+.039*Math.cos(8*a+9*t)+.043*Math.sin(26*t+2*a);
    return new V(.119*w*Math.cos(a)*lobes,.025+.104*w*Math.sin(a)*lobes,.097-.377*t);
  };
  skin.surface(33,52,mantle,(t,a)=>{
    const u=Math.sin(t*30+.79*Math.sin(4*a)+.35*Math.cos(9*a-t*18));
    return u<.22?ink:u<.61?pink:u<.9?gold:ivory;
  });
  skin.oval(new V(0,.015,.111),.108,.074,.088,(t,a)=>mix(ink,'#923d50',.49+.45*Math.cos(16*t+a*5)),14,30);
  for(let j=0;j<17;j++){
    const t=.14+.73*(j/17),o=mantle(t,1.57+.6*Math.sin(j*2.4));
    o.y-=.014;
    skin.tube(segment(o,o.clone().add(new V(.011,.031,-.029))),u=>.02*(1-u)**1.6,u=>mix(ink,gold,u),6,7);
  }
  for(const s of [-1,1]){
    // Two valleys and a raised centre cut out the distinctive W pupil.
    const eye=new V(s*.097,.039,.129);
    skin.oval(eye,.041,.049,.058,ink,10,18);
    iris.oval(eye.clone().add(new V(s*.014,0,0)),.034,.04,.051,
      (t,a)=>mix('#bb5710',ivory,.51+.26*Math.cos(23*a-11*t)+.22*Math.sin(28*t-3*a)),24,40);
    iris.tube(t=>{
      const u=(2*t-1)*.91;
      const y=.008*Math.cos(tau*u)+.014*u*u-.005;
      return new V(s*(.113+.034*Math.sqrt(Math.max(.01,1-u*u-y*y/.0016))),.039+y,.129+.051*u);
    },t=>.007*Math.min(1,8*t,8*(1-t)),'#110d21',32,9);
    skin.tube(path([s*.094,.056,.163],[s*.111,.084,.119],[s*.091,.069,.073]),
      t=>.012*Math.sin(t*Math.PI)**.48,(t)=>mix(gold,ivory,t),10,8);
    frill.move=p=>wave(new V(0,.014,0),p.z*65);
    frill.surface(42,8,(t,a)=>{
      const w=Math.sin(Math.PI*t)**.5;
      return new V(s*(.118+.033*Math.cos(a))*w,.018+.008*Math.sin(a)*w+.006*Math.sin(t*29),
        .092-.374*t);
    },(t,a)=>Math.cos(a)>.6?gold:mix(pink,ivory,.58+.36*Math.cos(59*t)));
    for(let i=0;i<4;i++){
      const x=(.019+i*.019)*s;
      const curve=path([x,.023,.136],[x*1.3,.013-i*.018,.208],[x*1.7,.065-i*.043,.259],
        [x*1.6+.016*s,.094-i*.061,.308-i*.01],[x*2,.134-i*.089,.278-i*.009]);
      skin.move=(p,t)=>wave(new V(.027*t,.025*t,0),-t*3+i*.72+s);
      skin.tube(curve,(t,a)=>.023*(1-t**2)*(1+.07*Math.sin(a*4)),(t,a)=>
        t>.5?mix(pink,'#ff91ae',t**5):Math.cos(3*a)>.1?ivory:ink,16,10);
      skin.move=undefined;
    }
  }
  root.add(skin.mesh('reach'),frill.mesh('ruffle'),iris.mesh());
  return root;
}

export function mantis(){
  const root=new THREE.Group(), skin=new Skin(),rand=randStream(338);
  const ink='#151331', navy='#24339b',teal='#0aa892',lime='#90d039',red='#ff4716',gold='#ffbc25';
  const back=path([0,.036,.135],[0,.017,.063],[0,-.036,-.036],[0,-.044,-.152],[0,-.027,-.207]);
  for(let j=0;j<10;j++){
    const o=back(.1*j), r=.07-.0024*j;
    skin.oval(o,r,r*.91,.066,(t,a)=>t<.27?red:Math.sin(a)>.56?navy:
      mix(teal,lime,.44+.51*Math.sin(t*20)),9,19);
    if(j>6)continue;
    for(const s of [-1,1]){
      const q=o.clone().add(new V(s*.058,-.061,-.01)),p=q.clone().add(new V(s*.014,-.023,.023));
      skin.tube(segment(o,q),.008,gold,3,5);
      skin.tube(segment(q,p),t=>.007*(1-t),red,4,6);
    }
  }
  for(let j=-2;j<=2;j++){
    const p=back(1),tip=p.clone().add(new V(.058*j,-.009,-.089+.024*Math.abs(j)));
    skin.tube(segment(p,tip),t=>.024*Math.sin(Math.PI*t)**.45,t=>t<.65?teal:t<.91?navy:red,10,8);
  }
  skin.oval(new V(0,.045,.112),.082,.076,.102,(t,a)=>mix(navy,lime,.51+.19*Math.sin(4*a+9*t))
    .lerp(new THREE.Color(teal),.38+.36*Math.cos(6*a+17*t)),24,36);
  for(let j=0;j<6;j++){
    const o=back(.1*j+.19);
    const r=.065-.0025*j;
    skin.tube(t=>o.clone().add(new V(r*Math.cos(Math.PI*t),.92*r*Math.sin(Math.PI*t),-.024)),
      .004,j%2?navy:teal,16,6);
  }
  for(const s of [-1,1]){
    const eye=new Skin('gloss'),q=new V(s*.061,.14,.164);
    skin.tube(segment(new V(s*.033,.065,.117),q),t=>.016+.004*t,t=>mix(lime,teal,t));
    const fan=new V(.072*s,.055,.18);
    skin.tube(segment(fan,fan.clone().add(new V(.056*s,.013,.037))),
      t=>.021*Math.sin(t*Math.PI)**.5,t=>t>.79?navy:t>.52?gold:teal,12,9);
    for(let k=0;k<4;k++){
      const x=s*(.011+k*.006);
      skin.tube(path([x,.067,.188],[x,.043,.223],[.6*x,.016,.201]),t=>.007*(1-.75*t),k%2?red:gold,8,6);
    }
    eye.oval(new V(),.048,.028,.03,(t,a)=>{
      const spot=Math.hypot((t-.5)*3,(a-1.57)*1.2);
      if(spot<.28)return ink;
      if(Math.abs(t-.5)<.05)return t<.5?navy:ink;
      const stripe=.52+.32*Math.cos(22*t+a)+.17*Math.sin(32*a+18*t);
      return mix('#1b3188','#b0f4df',stripe);
    },26,42);
    const stalk=eye.mesh(s>0?'leftEye':'rightEye');stalk.position.copy(q);root.add(stalk);
    const arm=new Skin();
    arm.tube(path([s*.06,.019,.077],[s*.096,-.025,.122],[s*.084,.023,.188]),.019,t=>mix(navy,teal,t));
    arm.tube(path([s*.084,.023,.188],[s*.08,-.042,.206],[s*.069,-.066,.157]),
      t=>.017+.014*t,t=>mix(red,ink,t*t));
    arm.oval(new V(s*.069,-.065,.15),.031,.032,.035,red);
    const hand=arm.mesh(s>0?'leftClaw':'rightClaw');
    hand.geometry.translate(-s*.06,-.019,-.077);hand.position.set(s*.06,.019,.077);root.add(hand);
    for(let j=0;j<5;j++){
      const tip=new V(s*(.058+.035*j),.119-.029*j,.34-.024*j);
      skin.tube(segment(new V(s*.023,.049,.163),tip),t=>.005*(1-.94*t),j%2?red:gold,6,6);
    }
    for(let j=0;j<17;j++){
      const o=new V(s*.074,.026+.058*rand(),.079+rand()*.053);
      skin.oval(o,.005,.006,.006,j%3?ink:gold,4,6);
    }
  }
  root.add(skin.mesh());
  return root;
}
