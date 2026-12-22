import * as THREE from 'three';
import { Skin, V, P, wave, mix, path } from './critterMesh';
import { sin, cos, PI, exp, fade, loft, finish, lens, max } from './pigment';

export function moray(zebra:boolean){
  const root=new THREE.Group(),skin=new Skin(),lips=new Skin(),jaw=new Skin(),eyes=new Skin('gloss');
  const id=zebra?'zebraMoray':'greenMoray';
  const hide=zebra?'#45271b':'#5f6e32',ochre=zebra?'#935338':'#9a9b4e',throat=zebra?'#c59466':'#c5bb6b';
  const girth=loft([[0,0,0,.041],[.008,.041,.024,.039],[.032,.071,.045,.043],
    [.094,.106,.066,.055],[.143,.129,.121,.017],[.202,.136,.146,0],
    [.33,.122,.146,-.006],[.57,.088,.117,0],[.78,.058,.083,0],[.932,.029,.047,.004],[1,0,0,.016]]);
  const spine=(t:number)=>new V(.137*sin(8*t)*fade(.1,.36,t),.258*exp(-((t/.271)**2))-.076-.025*sin(5*t),1-2*t);
  // Parallel sections of a muscular S-curve. The lower jaw is hinged
  // independently, so both dental arcades move with the breathing cycle.
  const along=(t:number,a:number)=>{
    const [w,h,offset]=girth(t);
    return spine(t).add(new V(w*cos(a),h*sin(a)+offset,0));
  };
  const tint=(t:number,a:number)=>mix(mix(hide,ochre,.15+.13*cos(t*37+sin(a*4))),throat,.82*fade(-.31,-1,sin(a)));
  skin.move=lips.move=(p:P)=>{
    const t=(1-p.z)*.5,u=fade(.14,.94,t);
    return wave(new V(.185*u,.038*u,0),-t*8.19);
  };
  skin.surface(145,44,along,tint);
  jaw.move=p=>[new V(0,.044*fade(.741,.979,p.z),.012*fade(.741,.979,p.z)),new V()];
  for(const s of [1,-1]){
    skin.surface(93,14,(t,a)=>{
      const k=s>0?.16+t*.84:.64+t*.36;
      const b=along(k,s*PI*.5);
      const h=sin(PI*t)**.6*(s>0?.083:.036);
      return b.add(new V(.014*sin(a)*(1-t**8),s*(h*(.4+.6*cos(a))-.015*(1-t**5)),0));
    },(t,a)=>mix(hide,ochre,.25+.28*cos(a)));
    const o=along(.069,.079);o.x*=s;
    const axis=new V(s,.09,.28).normalize();
    skin.oval(o,.012,.028,.034,hide,10,17);
    lens(eyes,o.clone().addScaledVector(axis,.011),axis,.0205,zebra?'#c8ac75':'#afad70',.98,.61);
    if(s>0)root.userData.focus=o.toArray();
    const nostril=path([s*.039,.226,.964],[s*.047,.237,.981],[s*.054,.246,.998]);
    lips.tube(nostril,t=>.005+.002*t,ochre,8,9);
    eyes.oval(nostril(1),.0058,.0058,.003,'#18170c');
    lips.tube(t=>{
      const b=along(.233+.012*sin(t*PI),.19-.47*t);b.x*=s;return b;
    },t=>.007*sin(PI*t),'#352912',12,7);
    if(!zebra)for(let j=0;j<11;j++){
      const f=j/10,z=.969-.147*f;
      const hi=along((1-z)/2,-.846);
      const u=(.987-z)/.318;
      const low=new V((.091+.026*u)*sin(PI*u)**.41*.61,.091-.041*u+.043*sin(PI*u)**.5,z);
      for(const sign of [-1,1]){
        const tissue=sign===1?jaw:lips;
        const base=sign>0?low:hi;
        tissue.tube(t=>new V(s*(base.x-.004*t),base.y+sign*(t*(j<3?.031:.023)-.007),z-.013*t*t),t=>.0033*(1-t),'#dacfae',5,6);
      }
    }
  }
  jaw.surface(24,24,(t,a)=>new V((.091+.026*t)*sin(PI*t)**.41*cos(a),.091-.041*t+.057*sin(PI*t)**.5*sin(a),.987-.318*t),
    (t,a)=>sin(a)>.46&&t<.59?'#694639':mix(ochre,throat,.74-.19*sin(a)));
  lips.oval(new V(0,.124,.768),.092,.061,.088,'#412c23',10,16);
  finish(root,skin,id);finish(root,lips,'');finish(root,eyes,'');finish(root,jaw,'','gape');
  return root;
}
