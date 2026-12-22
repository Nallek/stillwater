import * as THREE from 'three';
import { Skin, V, P, mix, wave } from './critterMesh';
import { PI, sin, cos, max, min, power, fade, loft, lens, finish } from './pigment';

export function shark(id:'blacktip'|'hammerhead'|'whale'){
  const whale=id==='whale',hammer=id==='hammerhead';
  const root=new THREE.Group(),skin=new Skin(),eye=new Skin('gloss'),detail=new Skin();
  const back=whale?'#334953':hammer?'#49534e':'#746e62';
  const silver=whale?'#516975':hammer?'#899997':'#a79f8b';
  const belly=whale?'#c6c7b8':'#dad9cb',black='#10171a';
  // Length from rostrum, half breadth, half depth, and vertical centre.
  const sections=loft(whale?[
    [0,0,0,-.036],[.004,.123,.021,-.036],[.018,.178,.053,-.031],
    [.054,.197,.091,-.015],[.17,.205,.156,.001],[.275,.19,.174,0],
    [.42,.151,.147,-.001],[.58,.094,.105,.002],[.714,.053,.061,.006],
    [.792,.032,.035,.008],[.817,.019,.038,.015],[.839,0,0,.026]
  ]:hammer?[
    [0,0,0,-.013],[.018,.065,.037,-.015],[.08,.087,.064,-.01],
    [.19,.123,.105,-.005],[.31,.125,.123,0],[.48,.093,.092,0],[.66,.044,.049,0],
    [.751,.026,.034,0],[.795,.021,.045,.018],[.84,0,0,.055]
  ]:[
    [0,0,0,-.022],[.013,.042,.028,-.019],[.062,.085,.06,-.014],
    [.146,.116,.094,-.006],[.296,.137,.127,-.001],[.42,.122,.113,0],
    [.57,.083,.084,.004],[.712,.046,.049,.005],[.767,.029,.036,.009],
    [.806,.023,.049,.023],[.85,0,0,.069]
  ]);
  const point=(t:number,a:number)=>{
    const [w,h,o]=sections(t);
    const f=whale?.71+.29*fade(.14,.56,t):1;
    const y=power(sin(a),f);
    const ridge=whale?.008*fade(.192,.32,t)*(1-fade(.59,.79,t))*max(0,cos((y-.21)*19))**5*fade(-.27,0,y):0;
    return new V((w+ridge)*power(cos(a),f),o+h*y,1-2*t);
  };
  const dye=(t:number,a:number)=>{
    const y=sin(a),edge=whale?-.55:-.37-.09*sin(9*t);
    const line=!hammer&&!whale?.75*fade(.07,.24,t)*(1-fade(.42,.62,t))*Math.exp(-(((y+.29+.14*cos(t*13))/.088)**2)):0;
    return mix(mix(back,silver,fade(1,-.3,y)),belly,max(line,1-fade(edge-.062,edge+.036,y+.027*sin(25*t))));
  };
  // The peduncle drives the tail. A small counterstroke keeps the nose steady.
  skin.move=detail.move=eye.move=(p:P)=>{
    const t=(1-p.z)*.5,q=fade(.18,1,t);
    const w=.013+.217*q*q+.019*fade(.3,0,t);
    return wave(new V(w,.008*q,0),-t*5.58);
  };
  skin.surface(128,72,(t,a)=>point(t*(whale?.839:hammer?.84:.85),a),(t,a)=>dye(.85*t,a));
  const sidePoint=(side:number,t:number,a:number)=>{
    const p=point(t,a);p.x*=side;return p;
  };
  // Span stations describe both curved edges of a tapered hydrofoil.
  function fin(rows:number[][],kind:'top'|'bottom'|'wing'|'tail',tip=false,side=1){
    const at=loft(rows);
    skin.surface(26,22,(t,a)=>{
      const [span,z1,z2,h,y]=at(t);
      const z=z1+(z2-z1)*(.5+.5*cos(a));
      return kind==='wing'?new V(side*span,y+h*sin(a)+.012*cos(a)*t,z):new V(h*sin(a),span,z);
    },(t,a)=>{
      const c=kind==='bottom'?belly:kind==='wing'&&sin(a)<-.14?belly:mix(silver,back,.45+.42*t);
      const d=t-.058*cos(a);
      if(tip&&d>.724)return mix(c,black,fade(.742,.82,d));
      if(tip&&kind==='top')return mix(c,'#ece4ce',fade(.51,.76,d));
      return mix(c,'#c5c3b8',.36*fade(.92,1,-cos(a)));
    });
  }
  const reef=!whale&&!hammer;
  const mid=whale?.08:0;
  fin([[0,.469-mid,.073-mid,.014],[.13,.408-mid,.059-mid,.032],[.22,.315-mid,.136-mid,.024],
       [.72,.148-mid,.084-mid,.011],[.95,.071-mid,.038-mid,.005],[1,.043-mid,.043-mid,0]].map(
      ([u,l,r,b])=>[u,.076+u*(whale?.267:.246),l,r,b]),'top',reef);
  fin([[0,.035,-.223,-.5,.014],[.5,.105,-.36,-.42,.012],[1,whale?.18:.165,-.44,-.44,0]],'top',reef);
  fin([[0,-.038,-.283,-.55,.014],[.64,-.10,-.414,-.494,.009],[1,-.134,-.51,-.51,0]],'bottom');
  // Asymmetric caudal fork, with a subterminal notch in the upper lobe.
  fin([[0,-.024,-.51,-.732,.016],[.13,.044,-.555,-.703,.032],
    [.55,.197,-.726,-.855,.018],[.78,.273,-.841,-.907,.011],[.84,.29,-.869,-.902,.009],
    [.91,.317,-.905,-.967,.007],[1,.352,-.999,-1,0]],'tail',reef);
  fin([[0,.028,-.559,-.715,.022],[.38,-.075,-.613,-.704,.018],
    [.8,whale?-.21:-.158,-.742,-.795,.01],[1,whale?-.27:-.19,-.836,-.836,0]],'tail',reef);
  if(hammer){
    // Continuous scalloped cephalofoil, slightly swept back at the eyes.
    const spread=loft([[0,.997,.788,.039],[.24,.978,.827,.045],[.48,.95,.819,.038],
      [.72,.921,.804,.029],[.91,.922,.781,.038],[.99,.911,.792,.035],[1,.877,.833,.021]]);
    skin.surface(88,28,(t,a)=>{
      const u=2*t-1,[l,r,h]=spread(Math.abs(u));
      return new V(.327*u,-.009+.018*u*u+h*sin(a),r+(l-r)*(.5+.5*cos(a))-.02*Math.exp(-((u*15)**2)));
    },(_,a)=>mix(belly,back,fade(-.26,.63,sin(a))));
  }
  for(const s of [1,-1]){
    fin([[0,.067,.58,.194,.015,-.059],[.24,.181,.484,.207,.027,-.067],[.57,.308,.336,.163,.017,-.091],
      [.87,.432,.19,.119,.007,-.148],[1,.47,.106,.106,0,-.16]],'wing',reef,s);
    fin([[0,.024,.01,-.242,.018,-.06],[.48,.105,-.094,-.209,.014,-.085],[1,.167,-.236,-.236,0,-.115]],'wing',false,s);
    for(let i=0;i<5;i++){
      const g=(whale?.154:.171)+i*(whale?.022:.015);
      const cut=(t:number)=>sidePoint(s,g+.009*sin(PI*t),(.5-t)*(whale?1.43:1.08)+.05);
      detail.tube(cut,t=>(whale?.006:.0037)*sin(PI*t)**.45,'#30282a',15,7);
      detail.tube(t=>cut(t).add(new V(.0008*s,0,-.006)),t=>.004*sin(PI*t),silver,15,6);
    }
    const o=hammer?new V(s*.325,.012,.877):sidePoint(s,whale?.031:.066,.08);
    const axis=new V(s,.035,hammer?.19:.37).normalize();
    const r=whale?.011:hammer?.018:.015;
    detail.oval(o,r*.6,r*1.12,r*1.32,back,9,15);
    lens(eye,o.clone().addScaledVector(axis,r*.56),axis,r,whale?'#726a54':'#948e79',.94,whale?.77:.66);
    if(s===1)root.userData.focus=o.toArray();
    if(!whale)detail.oval(hammer?new V(.239*s,-.01,.916):sidePoint(s,.03,-.36),.009,.003,.009,black);
  }
  if(whale){
    const lip=(t:number)=>new V(.321*(t-.5),-.038-.006*cos(t*2*PI),.997-.032*(2*t-1)**4);
    detail.tube(lip,t=>.009*sin(PI*t)**.35,black,28,9);
    detail.tube(t=>lip(t).add(new V(0,-.013,-.002)),t=>.009*sin(PI*t)**.4,'#a99d8a',28,8);
  }else{
    const cut=(t:number)=>point(.058+.056*(2*t-1)**2,-PI*.5+1.01*(t*2-1));
    detail.tube(cut,t=>.0038*sin(PI*t)**.36,'#352328',28,7);
    detail.tube(t=>cut(t).add(new V(0,-.002,-.006)),t=>.004*sin(PI*t)**.5,belly,28,7);
  }
  finish(root,skin,id);finish(root,detail,'');finish(root,eye,'');
  return root;
}
