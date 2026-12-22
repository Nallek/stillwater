import { MathUtils, Vector3 } from 'three';
import { GuideId, FIELD_GUIDE, isGuideFish } from '../game/fieldGuide';
import type { AquascapeRig } from './aquascape';
import { INNER_HALF_D, INNER_HALF_W, WATER_Y, sandHeightAt } from './constants';

type Swimmer=GuideId|'rasbora'|'danio'|'gourami'|'corydoras';
type Style='shoal'|'sprint'|'thicket'|'breathe'|'surface'|'sift'|'hover'|'browse'|'guard'|'patrol'|'host';
type Habit=[style:Style, period:number, pace:number, company:number];
// A common beat for schoolmates, an individual beat for foraging and rests.
// Pace and period are compressed to make the behaviour legible in a tank.
const habits:Record<Swimmer,Habit>={
  rasbora:['shoal',12,.95,.38], neon:['shoal',10,1,.42], harlequin:['shoal',14,.9,.32],
  rummy:['shoal',9,1.09,.56], skirt:['shoal',17,.8,.28], cloud:['shoal',11,1,.37],
  chromis:['shoal',10,1,.43], anthias:['shoal',13,.94,.32],
  danio:['sprint',7,1.12,.24], zebra:['sprint',6,1.22,.28], boesemani:['sprint',10,1.25,.26],
  tiger:['sprint',8,1.1,.27], swordtail:['sprint',13,.89,.17],
  threadfin:['thicket',13,.79,.21], platy:['thicket',17,.78,.12], guppy:['thicket',9,.85,.18],
  galaxy:['thicket',8,.82,.23], cherryBarb:['thicket',13,.86,.14],
  angel:['thicket',24,.82,.06], discus:['thicket',22,.68,.23],
  betta:['breathe',24,.82,0], gourami:['breathe',19,.84,0],
  hatchet:['surface',14,.84,.28], killifish:['surface',11,.71,.11],
  panda:['sift',10,.9,.14], corydoras:['sift',13,.94,.25],
  ram:['sift',15,.85,.08], mandarin:['sift',9,.86,0],
  cardinal:['hover',23,.76,.14], dart:['hover',11,1,.06],
  gramma:['guard',14,.84,0], peacock:['guard',12,.86,.08], krib:['guard',14,.91,.04],
  lemon:['browse',17,.94,0], copper:['browse',18,.96,0], flame:['browse',14,1,0],
  wrasse:['patrol',7,1.14,0], shark:['patrol',13,1.05,0], regal:['patrol',17,1.06,0],
  clown:['host',9,1,.09],
};
const {sin,cos,max,min}=Math, smooth=MathUtils.smoothstep,clamp=MathUtils.clamp;
export const newRoutine=()=>({pace:1,company:0,pitch:0,drive:0,drag:0,activity:''});
type Routine=ReturnType<typeof newRoutine>;

// Use each species' real cover or feeding substrate as its focal point.
// Read the live bounds on every visit so moving a rock moves the territory.
export function forage(out:Routine,id:Swimmer,p:Vector3,goal:Vector3,bed:AquascapeRig,
  time:number,phase:number,flow:number,preferred:number,scale:number){
  const [style,period,pace,company]=habits[id];
  const guide=isGuideFish(id)?FIELD_GUIDE[id]:null;
  const t=time*6.283185/period, beat=t+phase;
  const surge=(.5+.5*cos(beat))**4;
  const pause=smooth(sin(beat),-.23,.85);
  const sand=sandHeightAt(p.x,p.z),depth=INNER_HALF_D;
  const active=style==='shoal'||style==='sprint';
  const focal=guide?.favorite??(id==='gourami'?'frogbit':'riverStone');
  let home;
  if(!active||id==='chromis'){
    let count=0;
    for(const b of bed.placedBoxes)if(b.id===focal||(id==='clown'&&b.id==='bubbletip'))count++;
    let rank=Math.floor(phase)%max(1,count);
    if(count)for(const b of bed.placedBoxes){
      if(b.id!==focal&&!(id==='clown'&&b.id==='bubbletip'))continue;
      if(rank--===0){home=b.box;break;}
    }
  }
  const x=home?(home.min.x+home.max.x)*.5:INNER_HALF_W*.49*sin(phase+.64);
  const z=home?home.max.z+.18*scale:depth*(.31+.22*cos(phase));
  const top=home?home.max.y:preferred,closeness=Math.hypot(x-p.x,z-p.z);
  out.activity=guide?.activity??'';
  out.pace=pace;out.company=company;out.pitch=0;out.drive=.46;out.drag=.95;
  if(active){
    // A flowing lane with a shared turning point. Fast danios sprint
    // and coast, while the little tetras hold a tighter formation.
    const run=style==='sprint',offset=sin(phase)*.23;
    const path=(time*(run?.59:.397)/Math.sqrt(INNER_HALF_W))*(.8+.2*flow)+period+offset;
    goal.set(INNER_HALF_W*((run?.76:.54)*sin(path)+.092*cos(phase)),
      preferred+.132*sin(beat)+.066*cos(phase),
      depth*(.43*sin(.72*path)+.194*cos(phase)));
    if(run){
      out.pace*=.69+.79*(.5+.5*sin(t+.45*phase));
      out.drag=.63;
      if(sin(t+.45*phase)>.59)out.activity='Accelerating across the channel';
    }else if(id==='chromis'&&home&&sin(t*.46)>.18){
      goal.set(x+.39*cos(phase),top+.42+.21*sin(beat),z+.19*sin(phase));
      out.activity='Regrouping above the branching coral';
    }else if(id==='anthias'){
      goal.y+=surge*.224;out.pitch=-.112*surge;
    }
  }else if(style==='sift'){
    const lift=id==='corydoras'?smooth(sin(t),.31,.96):0;
    const peck=(.5+.5*sin(time*5.8+phase))**4*pause*(1-lift);
    goal.set(INNER_HALF_W*.57*sin(.48*beat),sand+.145*scale+.172*(1-pause)+lift*.63,
      depth*(.34+.41*sin(.37*beat)));
    out.pace*=1-.83*pause*(1-lift);out.pitch=.193*peck;out.drag=1.85;
    if(lift>.58)out.activity='Joining the shoal above the bottom';
    else if(p.y<sand+.3&&pause>.5)out.activity=id==='mandarin'?'Picking tiny prey from the bottom':
      id==='ram'?'Taking a mouthful of sand':'Sifting sand with sensitive barbels';
    else out.activity='Searching the substrate';
  }else if(style==='surface'||style==='breathe'){
    const breath=style==='breathe',rise=smooth(cos(beat),.51,.96);
    const hover=breath?pause:.77*(1-surge);
    goal.set(home&&pause>.5?x+.21*cos(phase):INNER_HALF_W*.54*sin(.58*beat),
      WATER_Y-(breath?.465-.354*rise:.191+.061*(1-surge)),home&&pause>.5?z:.43*depth*cos(.41*beat));
    out.drive=.72;out.pace*=1-.8*hover;out.drag=1.55;
    out.pitch=breath?-.248*rise:-.102*surge;
    if(breath&&rise>.54)out.activity='Rising for a breath at the surface';
    else if(hover>.56)out.activity=breath?'Resting just below the surface':'Watching for prey at the surface';
    else if(id==='gourami')out.activity='Exploring with trailing feelers';
  }else if(style==='host'&&home){
    const a=.75*time+phase;
    const r=.43+.52*surge;
    goal.set(x+r*cos(a),top+.23+.135*sin(2.4*a),z-.43+r*sin(a));
    out.activity=closeness<.84?'Bobbing beside the host anemone':'Returning to the host anemone';
    out.drive=1.38;out.drag=1.26;
  }else if(style==='hover'||style==='guard'){
    const hover=style==='hover',launch=id==='dart'?surge:0;
    const h=home?(hover?top+.227:.48*top+.185):preferred;
    goal.set(x+.22*sin(beat)+.13*cos(phase),h+.081*sin(beat)+launch*.31,
      z+.183+.065*cos(beat)+launch*.22);
    out.drive=1.53;out.drag=2.27;
    if(goal.distanceToSquared(p)<.19){
      out.pace*=.18+.78*surge;
      out.pitch=id==='dart'?-.33:-.044;
      if(hover)out.activity=launch>.38?'Darting after drifting prey':'Holding position with short fin beats';
      else if(home)out.activity='Watching the entrance to a shelter';
    }else if(home)out.activity='Returning to cover';
  }else if(style==='patrol'){
    goal.set(.73*INNER_HALF_W*sin(.57*beat),id==='shark'?sand+.35:preferred+.24*cos(beat),
      depth*(.24+.41*cos(.76*beat)));
    out.pace*=.81+.48*surge;
    if(id==='wrasse'){
      const dip=smooth(sin(.57*beat+.74),-.3,.69);
      goal.y=MathUtils.lerp(goal.y,sand+.55,dip);
      goal.z=MathUtils.lerp(goal.z,depth*(.33+.17*sin(.88*beat)),dip);
      if(dip>.6)out.activity='Hunting low over the sand';
    }
  }else{
    const graze=style==='browse';
    const visit=home?smooth(sin(beat),-.55,.79):0;
    const pick=graze&&closeness<.62?(.5+.5*sin(5.3*time+phase))**4:0;
    goal.set(MathUtils.lerp(INNER_HALF_W*.54*cos(.42*beat),x+.174*sin(beat*2),visit),
      MathUtils.lerp(preferred+.14*cos(beat),graze?top+.081:min(preferred,top+.124),visit),
      MathUtils.lerp(.39*depth*sin(.6*beat),z+.13,visit));
    out.pace*=1-.63*visit;out.pitch=.174*pick;out.drive=.64;
    if(graze&&pick>.21)out.activity=id==='copper'?'Probing a crevice with the snout':'Picking at the reef surface';
    else if(visit>.68&&home&&!graze)out.activity='Pausing at the edge of cover';
  }
  goal.x=clamp(goal.x,-INNER_HALF_W+.29,INNER_HALF_W-.29);
  goal.z=clamp(goal.z,-depth+.28,depth-.28);
  goal.y=clamp(goal.y,sandHeightAt(goal.x,goal.z)+.12*scale,WATER_Y-.104*scale);
}
