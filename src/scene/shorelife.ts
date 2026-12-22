import * as THREE from 'three';
import { Skin, V, C, path, polar, segment, mix, tau, randStream, wave } from './critterMesh';

export function star(blue:boolean){
  const skin=new Skin(),root=new THREE.Group(),rand=randStream(421);
  const base=blue?'#1951dc':'#ed4c1b',gold=blue?'#65deff':'#ffb52d';
  const shade=blue?'#151e70':'#a42752',cream=blue?'#a5e6ff':'#fff0a9';
  // Continuous web between all five arms with slightly asymmetric tips.
  const tip=(a:number)=>Math.pow(.5+.5*Math.cos(5*a+.164*Math.sin(3*a)),blue?3.4:2);
  const outline=(t:number,a:number)=>{
    const u=tip(a), f=blue?.058:.106;
    const r=t*(f+((blue?.232:.211)-f)*u)*(.99+.053*Math.sin(3*a-2));
    const height=(blue?.046:.062)*(1-.44*t)*Math.sqrt(1-t**10);
    return polar(a,r,.009+height*(1+t*(-.16+.16*Math.cos(5*a)))+.002*t*Math.cos(23*t+4*a));
  };
  skin.move=(p)=>wave(new V(.004*p.z,.009*Math.max(0,Math.hypot(p.x,p.z)*5-.42),-.007*p.x),p.x*18+p.z*4);
  skin.surface(15,120,outline,(t,a)=>mix(shade,base,.82+.18*t*Math.cos(9*a+14*t))
    .lerp(new C(gold),.1+.26*t*tip(a)+.17*t*Math.cos(a*10+5*t)**4));
  skin.surface(3,120,(t,a)=>outline(1-t,a).setY(.008-.004*t), (t,a)=>mix(base,cream,.17+.12*Math.cos(a*10)+.22*t));
  skin.oval(new V(0,.003,0),.019,.006,.019,blue?'#50678a':'#dd8939',5,10);
  skin.oval(new V(.008,blue?.054:.067,-.009),.011,.004,.009,cream,5,9);
  for(let i=0;i<5;i++){
    const a=i*tau/5-.0328*Math.sin(i*tau*3/5);
    for(const side of [-1,0,1])for(let k=1;k<13;k++){
      const t=.09+.065*k;
      const o=outline(t,a+side*(blue?.084:.14));
      const s=.0018+.0028*rand();
      skin.oval(o,s,s*.76,s,k%3?gold:cream,3,5);
    }
    // Twin rows of tube feet and an ambulacral groove are visible on
    // the underside when a star is travelling up the front pane.
    const end=outline(.988,a);
    skin.tube(t=>polar(a,.015+.17*t,.006),.005,blue?'#23448c':'#a4472e',8,5);
    for(const s of [-1,1])for(let j=0;j<13;j++){
      const foot=polar(a,.026+.013*j,.002).add(polar(a+1.571,s*(.012-.00044*j)));
      skin.oval(foot,.004,.007,.004,cream,4,6);
    }
    skin.oval(end,.005,.004,.005,blue?'#0a234d':'#541433',4,7);
  }
  for(let i=0;i<78;i++){
    const o=outline(Math.sqrt(rand())*.94,rand()*tau);
    skin.oval(o,.0028,.0027,.0028,i%2?gold:cream,3,5);
  }
  root.add(skin.mesh('creep'));
  return root;
}

export function crab(boxer:boolean){
  const root=new THREE.Group(),shell=new Skin(), eyes=new Skin('gloss'),rand=randStream(108);
  const ink=boxer?'#3c2132':'#78183e', scarlet=boxer?'#ef8a76':'#f03610';
  const amber=boxer?'#ffcb98':'#ffac13', aqua=boxer?'#fff0c9':'#40cdde';
  const coat=(t:number,a:number)=>{
    if(boxer){
      const d=Math.sin(17*t+1.1*Math.cos(6*a))*Math.cos(5*a+t*3);
      return Math.abs(d)<.17?ink:d>0?amber:scarlet;
    }
    return mix(scarlet,amber,.49+.46*Math.cos(53*t+3*Math.sin(4*a)+2*Math.sin(7*a)));
  };
  shell.surface(26,44,(t,a)=>{
    const b=(t-.5)*Math.PI,w=Math.cos(b)**.68;
    return new V(.122*Math.cos(a)*w*(1+.08*Math.sin(a)),.093+.046*Math.sin(b),
      .093*Math.sin(a)*w*(1+.042*Math.cos(12*a)));
  },(t,a)=>t<.31?aqua:coat(t,a));
  shell.oval(new V(0,.077,.07),.081,.029,.034,aqua,6,16);
  for(let j=0;j<54;j++){
    const o=polar(j*2.4,.079*Math.sqrt(rand()));
    o.y=.14-.019*(o.length()/.079)**2;
    shell.oval(o,.004,.002,.003,j%3?amber:ink,3,6);
  }
  for(const s of [-1,1]){
    for(let j=0;j<4;j++){
      const z=.065-j*.041;
      const joint=new V(.079*s,.082,z);
      const knee=new V((.173-.01*Math.abs(j-1))*s,.113+rand()*.03,z*1.74-.035);
      const ankle=new V((.211+rand()*.021)*s,.047,z*2.36-.039);
      const foot=new V((.204+rand()*.017)*s,.004,z*2.61-.034);
      const joints=[joint,knee,ankle,foot];
      const phase=s*(j%2===1?1:-1);
      shell.move=(p)=>wave(new V(.023*phase*Math.min(1,Math.max(0,(Math.abs(p.x)-.08)*8)),
        (p.y<.06?.012:.003)*phase,0),p.y*19);
      for(let i=0;i<3;i++){
        const p=joints[i],q=joints[i+1];
        shell.tube(segment(p,q),t=>(.016-i*.003)*(1+.18*Math.sin(Math.PI*t))*(i===2?1-.89*t:1),
          t=>i===2?mix(scarlet,ink,t):t<.15||t>.83?ink:t<.35?aqua:t<.53?amber:scarlet,7,7);
        shell.oval(p,.015,.014,.014,i?amber:scarlet,5,7);
      }
    }
    shell.move=undefined;
    // Black compound eyes sit clear of the carapace on paired eyestalks.
    const socket=new V(.057*s,.105,.079),center=new V(.066*s,.139,.098);
    shell.tube(segment(socket,center),.012,t=>mix(amber,ink,t),5,8);
    eyes.oval(center,.016,.019,.014,'#1c122b',9,14);
    eyes.oval(center.clone().add(new V(-.004,.007,.012)),.004,.004,.003,'#ffffff');
    shell.tube(path([s*.022,.09,.079],[s*.015,.129,.121],[s*.035,.15,.162]),t=>.0035*(1-t),amber,7,5);
    const arm=new Skin(),p=new V(s*.086,.068,.056),q=new V(s*.153,.068,.096);
    const palm=new V(s*.118,.124,.158);
    arm.tube(segment(p,q),.022,scarlet);
    arm.tube(segment(q,palm),t=>.021+.009*t,t=>mix(scarlet,amber,t));
    arm.oval(palm,.033,.024,.043,scarlet,7,11);
    for(const side of [-1,1]){
      const tip=path([palm.x,.125,.174],[s*.098,.135+side*.021,.208],[s*.077,.142+side*.007,.224]);
      arm.tube(tip,t=>.016*(1-.94*t),t=>mix(scarlet,'#fff0c0',t*t),9,7);
    }
    if(boxer){
      const pom=new V(s*.106,.171,.207);
      arm.oval(pom,.035,.024,.034,'#e35a94');
      for(let i=0;i<32;i++){
        const a=i*2.4,f=Math.sqrt(i/32);
        const top=pom.clone().add(polar(a,.078*f,.068-.034*f+.021*rand()));
        arm.tube(segment(pom,top),t=>.006*(1+.46*t**6),t=>mix('#ec4a89','#ffdcc5',t),5,6);
        arm.oval(top,.007,.008,.007,'#fff0e2',4,6);
      }
    }
    const hand=arm.mesh(s>0?'leftClaw':'rightClaw');
    hand.geometry.translate(-p.x,-p.y,-p.z);
    hand.position.copy(p);
    root.add(hand);
  }
  root.add(shell.mesh('steps'),eyes.mesh());
  return root;
}

export function bunny(){
  const skin=new Skin(),root=new THREE.Group(),rand=randStream(23);
  const ink='#271d30', toast='#aa7860',milk='#fff8da';
  const back=(t:number,a:number)=>new V(Math.sin(a)*.098*Math.sin(Math.PI*t)**.51,
    .019+.124*Math.cos(a)*Math.sin(Math.PI*t)**.62,.177-.36*t);
  skin.move=(p)=>wave(new V(.007,0,.004),p.z*25);
  skin.surface(23,28,(t,a)=>{
    const p=back(t,a);p.y=Math.max(.004,p.y);return p;
  },(t,a)=>mix('#ceaf92',milk,.34+.64*Math.cos(a)));
  for(let j=0;j<520;j++){
    const t=.035+.925*rand(),a=rand()*3.04-1.52,p=back(t,a),spotted=j%9===0;
    const end=p.clone().add(new V(.007*Math.sin(a),.006*Math.cos(a),.002-.006*t));
    skin.tube(segment(p,end),u=>(spotted?.004:.003)*(1-u*.53),spotted?ink:milk,2,4);
  }
  for(const s of [-1,1]){
    skin.tube(path([.031*s,.093,.102],[.036*s,.16,.113],[.06*s,.235,.087]),
      t=>.012*(1+.37*Math.sin(55*t)+.39*t)*Math.min(1,(1-t)*12),t=>t<.36?toast:ink,26,10);
  }
  for(let j=0;j<9;j++){
    const a=j*2.4,b=new V(0,.072,-.11);
    skin.tube(segment(b,b.clone().add(polar(a,.053,.064+rand()*.035))),
      t=>.011*(1+.26*Math.sin(t*39))*Math.min(1,(1-t)*7),t=>mix(toast,ink,t*t),14,7);
  }
  root.add(skin.mesh('creep'));
  return root;
}
