import * as THREE from 'three';
import { eyeProfile } from './eyes';
import { isReefFish } from '../game/reef';
import { paintReef, reefFin } from './marinePaint';
import { GuideId } from '../game/fieldGuide';

// Longitudinal sections in millimetres. Rings run from the lips to the
// caudal joint. Top and bottom have separate profiles so an upturned
// mouth, a flat sand-sifter and a deep keeled belly don't share a silhouette.
function form(top: number[], belly: number[], girth: number, eye: number[], colors: string[],
  tail: [length: number, spread: number, fork: number], gill = 68) {
  return { top, belly, girth, eye, colors, tail, gill, nose: 136 };
}

export const forms = {
  clown: form([6,29,48,62,70,65,53,37,26,24],[7,27,46,59,67,63,46,32,25,23],
    38,[43,15,15],['#e73e0b','#ff6813','#ffad38','#fe6418','#ffaf4c'],[76,62,-11],76),
  chromis: form([6,23,41,55,62,58,46,27,15,13],[3,25,43,53,58,53,41,24,15,13],
    26,[43,10,15],['#009da0','#5af7e8','#fcf6bf','#86e6d4','#abdbea'],[36,69,58]),
  gramma: form([7,23,35,43,49,45,34,28,21,20],[2,22,40,48,54,46,36,24,20,19],
    26,[39,9,14],['#3b1b96','#9337dd','#ff82be','#ad48ef','#ffa644'],[69,45,-5]),
  dart: form([8,22,31,37,38,35,30,24,19,17],[1,22,33,41,42,37,31,24,18,16],
    24,[39,10,14],['#e88360','#fffcdd','#ccf6ff','#f45e39','#cf7c51'],[66,42,-3]),
  cardinal: form([12,29,47,58,63,61,51,33,23,19],[-1,29,52,68,70,62,46,28,18,16],
    29,[44,12,19],['#474966','#b9ced4','#fcfcef','#222137','#efcb8d'],[42,86,81]),
  mandarin: form([1,27,44,42,40,38,32,27,24,21],[12,30,43,49,45,38,28,23,20,18],
    39,[39,27,16],['#06458f','#12858b','#feb86d','#19b5b8','#ff982f'],[87,48,-21],79),
  regal: form([-2,25,49,68,80,79,65,47,24,16],[14,36,55,73,84,80,67,44,23,15],
    29,[46,22,14],['#1027ac','#1d67ff','#85faff','#2446d5','#2547a0'],[55,68,41],79),
  lemon: form([-6,10,38,69,88,90,75,48,22,17],[17,24,49,76,86,79,61,44,23,17],
    25,[55,24,13],['#f49c05','#ffdb03','#fff449','#ffdf0d','#ca8b22'],[60,64,18],83),
  copper: form([-1,4,12,48,87,102,98,73,39,20],[10,13,27,65,96,105,91,70,31,19],
    26,[70,20,14],['#debc9c','#fffbee','#fff7d9','#fda028','#ae6e38'],[54,48,-6],92),
  flame: form([-3,25,49,67,82,81,69,49,30,26],[14,31,55,69,79,72,58,43,29,25],
    33,[43,19,14],['#dd150e','#ff7210','#ff3618','#fa3221','#e08831'],[62,51,-9],76),
  wrasse: form([-2,15,29,43,50,48,43,32,22,19],[12,23,33,44,52,47,35,26,21,19],
    23,[44,10,14],['#242ab0','#8834b1','#e55699','#225ab1','#ff6749'],[60,44,-9]),
  anthias: form([9,27,43,60,67,61,50,34,20,15],[2,23,44,61,68,63,44,27,17,15],
    30,[45,13,15],['#eb4525','#ff8028','#ffcea0','#fe7658','#d867df'],[41,69,67],76),
  neon: form([1,15,25,32,35,32,25,17,11,10],[6,20,32,38,39,34,26,17,11,10],
    22,[34,4,13],['#263853','#3287a9','#ffede0','#d14a36','#c4e6ff'],[39,48,37]),
  harlequin: form([1,15,29,39,49,52,43,27,15,13],[9,25,40,50,55,52,39,24,15,13],
    24,[36,4,13],['#813929','#f78546','#ffe2b4','#f33a18','#ffad55'],[43,55,38]),
  galaxy: form([2,16,27,35,39,39,32,23,17,15],[8,24,37,44,45,41,32,24,16,14],
    24,[38,5,14],['#141a36','#304662','#ebac57','#ef4815','#fb6e11'],[44,45,20]),
  killifish: form([18,25,26,28,30,29,27,23,17,15],[-11,7,22,31,33,30,25,19,15,14],
    21,[38,8,14],['#775c34','#ffe8a1','#efdcad','#4facc8','#f97624'],[88,48,-24]),
  cherryBarb: form([0,15,27,35,40,41,31,21,16,13],[9,22,36,42,44,39,29,21,15,12],
    24,[36,5,13],['#671f2b','#e42d18','#ffb56e','#ec2a0b','#ff8343'],[37,53,39]),
  platy: form([15,26,35,43,50,50,42,33,28,27],[-6,20,42,57,62,56,42,27,24,23],
    30,[39,11,14],['#d43a07','#ffb119','#ffdf88','#eb3813','#ffc24c'],[80,56,-14]),
  rummy: form([2,15,24,30,33,32,24,16,10,9],[6,18,27,34,36,32,24,15,10,9],
    21,[36,5,12],['#41676d','#c6dcda','#fff2dc','#dee4df','#ffd36a'],[37,50,43]),
  panda: form([-8,9,29,48,56,51,41,24,16,12],[18,33,40,41,40,35,29,21,15,11],
    31,[51,9,13],['#887666','#ddc5a4','#fff1c9','#b99d76','#dfb77c'],[39,42,34],79),
  skirt: form([7,27,49,63,74,68,47,29,15,12],[6,32,54,68,74,63,46,29,16,11],
    23,[38,8,15],['#34304a','#bdbccd','#eee4e4','#302840','#e6c877'],[48,59,40]),
  threadfin: form([10,21,26,30,32,30,28,22,16,11],[-1,15,26,35,37,33,26,21,14,10],
    18,[36,6,12],['#416763','#a7bbad','#f3b769','#69354e','#f9c66e'],[43,59,48]),
  betta: form([12,24,33,40,44,42,37,31,25,22],[0,23,38,47,48,42,32,26,21,20],
    28,[35,8,12],['#302c42','#f4dfc8','#fccabb','#da3023','#90cccc'],[102,84,-28]),
  boesemani: form([3,18,38,53,61,60,52,36,22,17],[6,22,43,57,63,60,51,36,22,16],
    28,[38,5,12],['#264273','#408fc3','#c3ebdd','#ff9135','#fbbc3f'],[40,64,40]),
  angel: form([6,23,51,80,96,93,72,43,21,14],[4,25,53,78,91,84,65,38,20,13],
    23,[45,14,15],['#424248','#cacbd2','#fff7dd','#666075','#ea6d27'],[82,62,-6],75),
  discus: form([12,46,80,100,108,106,95,72,36,19],[-1,36,73,96,106,108,97,72,40,19],
    29,[44,21,15],['#383f49','#b03925','#e78e58','#417d86','#f24720'],[56,43,-13],81),
  guppy: form([13,23,29,32,35,34,29,21,17,16],[-4,15,32,41,40,32,22,16,15,14],
    23,[34,7,13],['#243352','#2189a6','#ffdb91','#eb5620','#fac252'],[105,78,12]),
  swordtail: form([12,23,30,38,43,43,35,26,21,19],[-3,18,33,41,46,40,30,23,18,17],
    24,[35,7,13],['#1f4840','#57b49b','#fff0c4','#eec940','#f4ad35'],[49,47,30]),
  zebra: form([5,17,24,31,33,32,25,17,13,12],[2,17,29,35,36,32,25,16,12,11],
    21,[35,5,13],['#2b3644','#efe5a5','#ffefdb','#ced2b5','#ede298'],[41,46,36]),
  cloud: form([8,18,26,30,31,31,26,20,14,13],[-1,16,27,33,35,31,24,18,13,12],
    22,[36,6,12],['#505a47','#aa8256','#ffe1b5','#e83926','#ea9a3f'],[42,46,27]),
  tiger: form([0,18,38,57,67,64,50,31,17,14],[8,25,42,55,62,57,42,26,15,13],
    31,[40,7,14],['#834221','#efa635','#ffdea3','#f7340e','#ea8e1b'],[37,61,45]),
  ram: form([8,29,51,61,70,65,53,38,22,20],[2,24,46,59,65,60,45,32,23,18],
    33,[44,13,16],['#352942','#ef9f22','#ffcf8c','#349bb8','#ed3e20'],[65,55,-4],76),
  peacock: form([6,28,39,41,42,39,36,30,23,19],[3,26,38,43,42,37,30,23,18,17],
    29,[38,10,14],['#283765','#89cde0','#ffce39','#5dacc6','#eac15a'],[76,45,-14],76),
  krib: form([4,21,39,51,54,50,42,36,27,23],[6,28,44,57,59,52,40,29,23,22],
    30,[41,9,14],['#564438','#eba956','#fbd9b4','#d7923a','#f4ba59'],[66,54,-7],74),
  hatchet: form([18,25,27,27,27,26,22,16,11,10],[-9,26,62,79,85,76,51,26,12,9],
    17,[36,5,15],['#4c473c','#dfcda7','#fff4e5','#c6b494','#ead48c'],[40,45,37],62),
  shark: form([-9,9,23,33,41,38,29,22,16,14],[19,27,33,38,37,34,28,22,15,13],
    29,[46,6,10],['#081022','#202338','#40344a','#201e31','#ce7537'],[47,60,51],73),
} satisfies Record<GuideId, ReturnType<typeof form>>;

const stations = [0, .055, .14, .245, .385, .525, .68, .82, .935, 1];
const breadth = [.08,.52,.82,.97,1,.9,.67,.42,.215,.17];
function sample(values: number[], t: number) {
  let i = 0;
  while (i < 8 && t > stations[i+1]) i++;
  const span = stations[i+1] - stations[i];
  const u = THREE.MathUtils.clamp((t - stations[i]) / span, 0, 1);
  const slope = (j: number) => {
    const a = Math.max(0,j-1), b = Math.min(9,j+1);
    return span * (values[b]-values[a]) / (stations[b]-stations[a]);
  };
  return THREE.MathUtils.lerp(values[i],values[i+1],u*u*(3-2*u))
    + u*(1-u)*((1-u)*slope(i)-u*slope(i+1));
}

export function sculptFish(id: GuideId) {
  const f = forms[id];
  const p: number[] = [], uv: number[] = [], faces: number[] = [];
  const rings = 42, sides = 28;
  for (let i=0; i<=rings; i++) {
    const t = .5 - .5 * Math.cos(i*Math.PI/rings);
    const top = sample(f.top,t), bottom = sample(f.belly,t);
    const w = sample(breadth,t)*f.girth;
    const cheek = Math.exp(-(((t-.22)/.064)**2));
    for (let j=0; j<sides; j++) {
      const a = j * 2*Math.PI/sides;
      const s = Math.sin(a), c = Math.cos(a);
      const y = (top-bottom)*.5 + s*(top+bottom)*.5;
      const z = f.nose - 264*t + (1-t)**34 * (1.8-4*s*s) - t**18 * s*s*3;
      const x = w*c*(1 + .06*cheek*(1-s*s) + (id==='panda' ? -.24 : .04)*s);
      p.push(x*.001,y*.001,z*.001);
      uv.push(t,.5+y/240);
      const k = i*sides+j, n = i*sides+(j+1)%sides;
      if (i < rings) faces.push(k,k+sides,n,n,k+sides,n+sides);
      if (j>0 && j<sides-1) {
        const end = rings*sides;
        if (i===0) faces.push(0,j,j+1,end,end+j+1,end+j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

type Pen = CanvasRenderingContext2D;
function speckles(seed: number) {
  return () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
}
function paint(c: Pen, id: GuideId) {
  // Side elevation. Canvas and model share the same units and midline.
  const { colors: [back,side,belly], top, gill } = forms[id];
  const h = Math.max(...top);
  const rand = speckles(5468 + gill*h);
  const dot = (x:number,y:number,w:number,r:number,color:string) => {
    c.fillStyle=color; c.beginPath(); c.ellipse(x,y,w,r,0,0,Math.PI*2); c.fill();
  };
  const stroke = (color:string,width:number,...coords:number[]) => {
    c.strokeStyle=color; c.lineWidth=width; c.beginPath(); c.moveTo(coords[0],coords[1]);
    for (let j=2;j<coords.length;j+=2) c.lineTo(coords[j],coords[j+1]);
    c.stroke();
  };
  const fade=c.createLinearGradient(0,-h,0,h);
  fade.addColorStop(0,back); fade.addColorStop(.47,side); fade.addColorStop(.72,side); fade.addColorStop(1,belly);
  c.fillStyle=fade; c.fillRect(-3,-120,270,240);
  const ink='#141c29', cream='#fff3c1';
  if (id==='neon') {
    const flare=c.createLinearGradient(108,2,191,4);
    flare.addColorStop(0,'#ee231300');flare.addColorStop(.48,'#e91e0e');flare.addColorStop(1,'#cd1018');
    c.beginPath();c.moveTo(107,7);c.quadraticCurveTo(204,0,266,-1);c.lineTo(268,15);
    c.quadraticCurveTo(164,31,115,32);c.fillStyle=flare;c.fill();
    stroke('#162843',8,32,-1,93,-1,161,-4,207,-2,245,0);
    stroke('#0074e1',10,0,-4,65,-8,161,-10,217,-6,258,-4);
    stroke('#47faff',6,0,-6,65,-10,161,-12,217,-8,256,-5);
    stroke('#c6ffff',1.8,15,-9,97,-13,170,-14,227,-8);
  } else if (id==='harlequin') {
    c.fillStyle=ink; c.beginPath(); c.moveTo(125,-21); c.quadraticCurveTo(179,-23,266,-4);
    c.lineTo(266,6); c.quadraticCurveTo(187,5,159,45); c.closePath(); c.fill();
    stroke('#ffce81',3,124,-23,171,-23,221,-14,259,-7);
  } else if (id==='galaxy') {
    for(let r=-4;r<=4;r++) for(let x=gill+(r%2)*7;x<260;x+=12+rand()*6) {
      dot(x,r*9+rand()*4,2.3+rand()*2,2+rand(),cream);
    }
  } else if (id==='killifish') {
    for (const x of [38,100,168,231]) stroke('#282433',31,x+7,-37,x-7,38);
    stroke('#6df4ff',4,7,-16,49,-18,81,-14);
  } else if (id==='rummy') {
    const mask=c.createLinearGradient(42,0,97,0);
    mask.addColorStop(0,'#d4100f');mask.addColorStop(1,'#ff0f0000');
    c.fillStyle=mask;c.fillRect(0,-55,100,110);
    stroke('#fcfcdc',3,75,-5,164,-6,255,-5);
    stroke(ink,6,213,3,270,1);
  } else if (id==='cherryBarb') {
    stroke('#6e181e',5,0,0,80,3,185,2,266,1);
    stroke('#ffb975',2,36,-3,186,-2,263,-3);
    for (let x=68;x<266;x+=9) dot(x,2,4,rand()*5+2,'#30131c');
  } else if (id==='platy' || id==='boesemani') {
    const flame=c.createLinearGradient(id==='platy'?45:103,0,id==='platy'?240:171,0);
    flame.addColorStop(0,'#ff8e0000'); flame.addColorStop(.82,id==='platy'?'#fc4007':'#ffba21');
    flame.addColorStop(1,id==='platy'?'#db1c0c':'#ff8510');
    c.fillStyle=flame; c.fillRect(0,-80,270,160);
    if (id==='boesemani') for(const x of [96,111,129]) stroke('#1524596e',7,x,-36,x+4,44);
    else for(let i=0;i<19;i++) dot(216+46*rand(),rand()*39-21,1+rand()*3,1+rand()*3,'#651a17ac');
  } else if (id==='skirt' || id==='angel') {
    if (id==='skirt') {
      const shade=c.createLinearGradient(95,-20,180,45);
      shade.addColorStop(0,'#201b3500');shade.addColorStop(1,'#1d1c30f7');
      c.fillStyle=shade;c.fillRect(0,-90,266,190);
    }
    for (const x of id==='angel'?[42,105,167,240]:[78,112]) {
      const w=x===167?23:13;
      stroke('#19182949',w+6,x-11,-110,x,4,x+18,110);
      stroke('#191829df',w,x-11,-110,x,4,x+18,110);
    }
  } else if (id==='panda') {
    stroke(ink,31,64,-44,46,2,28,42);
    dot(232,0,24,28,ink);
    for (let r=0;r<2;r++) for (let x=85;x<232;x+=12)
      stroke('#74563880',1.1,x,0,x-8,r?24:-26);
  } else if (id==='threadfin') {
    stroke('#9a2c32',4,45,0,174,-1,270,0);
    stroke('#90ffff',2,39,-4,184,-5,258,-3);
    for(let x=87;x<240;x+=13) stroke('#394c6359',4,x,-26,x-5,25);
  } else if (id==='betta') {
    for (let i=0;i<37;i++) {
      const x=rand()*270, y=rand()*79-40;
      const col = i<18?'#df2e15':i<27?'#252339':'#fbf4d8';
      for(let j=0;j<9;j++) dot(x+rand()*30-15,y+rand()*20-10,4+rand()*10,4+rand()*7,col);
    }
    for(let i=0;i<100;i++) dot(rand()*240,rand()*62-31,1.9,1.4,'#4cbcccac');
  } else if (id==='discus') {
    for(let x=45;x<260;x+=27) stroke('#2a1a3f73',10,x,-110,x-6,0,x,110);
    for (let r=-12;r<=12;r++) {
      let old=0;
      for (let x=0;x<=269;x+=2) {
        const y = r*9+3.2*Math.sin(x*.11+r*.9)+2.2*Math.sin(x*.21+r*.32)+4*Math.sin(.07*x+2*r);
        if (x>0) stroke('#52dacb',3.3+1.4*Math.cos(x*.18+r),x-2,old,x,y);
        old=y;
      }
    }
  }
  if (id==='guppy') {
    const wash=c.createLinearGradient(18,0,232,0);
    wash.addColorStop(0,'#f5bc66');wash.addColorStop(.48,'#3effed');wash.addColorStop(1,'#0e2243');
    c.fillStyle=wash;c.fillRect(0,-42,269,90);
    for(let i=0;i<50;i++){
      const x=67+rand()*187,y=rand()*70-35;
      dot(x,y,3+rand()*9,3+rand()*6,i%3?ink:'#fc4d0d');
    }
    for(let i=0;i<5;i++)dot(128+i*28,-5+10*Math.sin(i*1.6),4,3,'#95fffa');
  } else if (id==='swordtail') {
    for(const y of [-9,0,9])stroke(y?'#b836238c':'#97202b',y?2:5,14,y-4,95,y-3,183,y-2,270,y*.55);
    stroke('#c7ffaf',2,32,-9,116,-8,266,-4);
  } else if (id==='zebra') {
    for(let i=-2;i<=2;i++){
      stroke('#13265f',6,40,-4+i*10,96,-1+i*12,159,i*12,226,i*8,265,i*6);
      stroke('#69b9ec',1.3,48,-5+i*10,96,-3+i*12,159,i*12-2,240,i*7-1);
    }
  } else if (id==='cloud') {
    stroke('#1c243e',10,18,0,132,2,243,0);
    stroke('#83ffff',5,20,-4,116,-4,235,-5);
    stroke(cream,2,9,-6,148,-7,227,-6);
    dot(251,-1,26,12,'#f32c10');dot(231,0,11,12,ink);
  } else if (id==='tiger') {
    dot(7,1,18,21,'#e84508');
    for(const x of [42,88,159,232]){
      const w=x===159?35:x===42?14:21;
      stroke('#20202d',w,x+10,-82,x,0,x-17,72);
      stroke('#3e6953',2,x+12-w/2,-82,x+1-w/2,0,x-15-w/2,72);
    }
  } else if (id==='ram' || id==='peacock') {
    if(id==='ram') {
      stroke(ink,16,27,-60,45,-12,61,39);
      dot(113,30,43,26,'#f65b419d');dot(143,-9,22,26,ink);
      for(let x=140;x<230;x+=24) stroke('#1b2a5645',9,x,-63,x+5,38);
    } else {
      stroke('#a71729',3,4,-5,28,-3,56,14,69,10);
      for(let x=72;x<239;x+=13)for(let j=-2;j<=1;j++){
        const y=j*13+rand()*6;
        stroke('#d21c36',3+rand()*2,x,y-6,x+3,y,x-1,y+4);
      }
      dot(239,0,14,16,'#e6eab4');dot(239,0,12,15,ink);
    }
    for(let i=0;i<158;i++)dot(40+rand()*215,rand()*114-56,1+rand()*3,2,rand()>.5?'#c6ffff':'#1edffd');
  } else if(id==='krib'){
    stroke(ink,16,0,-3,59,-9,129,-10,256,-3);
    stroke(cream,7,41,-20,130,-23,241,-12);
    const rose=c.createRadialGradient(114,35,4,114,35,63);
    rose.addColorStop(0,'#d9005e');rose.addColorStop(1,'#e0006100');
    c.fillStyle=rose;c.fillRect(46,-8,158,87);
    for(let i=0;i<14;i++)dot(40+rand()*39,rand()*23+6,3,1.7,'#7bebfb');
  } else if(id==='hatchet'){
    for(let i=0;i<255;i++){
      const x=rand()*260,y=rand()*85;
      if (Math.sin(.094*x+.083*y+Math.sin(y*.15))>.18)dot(x,y,2+rand()*6,3+rand()*7,'#342938e3');
    }
    stroke(ink,6,20,1,91,1,262,1);stroke('#fff4ae',4,39,-4,134,-6,256,-3);
  } else if(id==='shark'){
    stroke('#6277a066',2,48,-11,94,-18,196,-10,257,-6);
    stroke('#192333b0',4,25,7,124,10,251,4);
  }
  if(isReefFish(id))paintReef(c,id,rand);
  const glaze=c.createLinearGradient(0,-h,0,h);
  glaze.addColorStop(0,'#3021406b');glaze.addColorStop(.34,'#fffcce29');
  glaze.addColorStop(.6,'#ffe39702');glaze.addColorStop(1,'#ffe7be62');
  c.fillStyle=glaze; c.fillRect(0,-120,266,240);
  // Broken, overlapping crescent scales and translucent operculum.
  for(let j=-14;j<=14;j++) for(let x=gill+(j%2)*4.1;x<269;x+=8.2) {
    const y=j*6.6+1.3*Math.sin(x*.035);
    c.globalAlpha=.08+rand()*.23;
    stroke('#2a1420',.72,x,y-3,x+2.3,y,x,y+3);
    stroke('#fcffed',.82,x-1,y-3,x+1.4,y);
    if (rand()<.28) dot(x-1,y-1,1.25,.71,'#efffff');
  }
  c.globalAlpha=1;
  for (let k=0;k<3;k++) {
    c.beginPath(); c.moveTo(gill-8-k*3,-h*.55);
    c.bezierCurveTo(gill+10-k*3,-8,gill+7-k*3,h*.48,gill-15-k*3,h*.7);
    c.lineWidth=k===0?2.3:1.2; c.strokeStyle=k===1?'#f7ffeca6':'#42182793'; c.stroke();
  }
  const lip=(forms[id].belly[0]-forms[id].top[0])*.5;
  stroke('#421c29',1.8,0,lip,11,lip+5,20,lip+4);
  stroke('#fff1c385',1,0,lip+2,11,lip+7,19,lip+6);
}

// Each median fin has an attachment interval and a Catmull-Rom leading
// edge. A second sail, adipose fin or elongated ray is a distinct blade.
type Blade = [side: number, start: number, end: number, edge: number[][]];
const adipose: Blade = [1,212,230,[[220,23],[232,24],[237,19],[230,12]]];
export const blades: Record<GuideId, Blade[]> = {
  clown: [[1,69,215,[[84,78],[109,89],[144,83],[162,69],[189,79],[214,75],[237,56],[232,33]]],[-1,134,214,[[167,-72],[195,-74],[222,-63],[233,-46],[219,-29]]]],
  chromis: [[1,68,218,[[87,72],[133,77],[174,68],[212,66],[235,51],[218,27]]],[-1,142,209,[[175,-72],[217,-56],[233,-42],[214,-21]]]],
  gramma: [[1,68,220,[[84,65],[116,64],[160,59],[207,64],[228,57],[239,36],[216,26]]],[-1,121,205,[[151,-62],[189,-55],[235,-50],[243,-36],[207,-20]]]],
  dart: [[1,53,109,[[61,63],[68,126],[77,151],[84,145],[87,89],[101,43],[129,32]]],
    [1,122,226,[[151,51],[192,53],[232,39],[231,21]]],[-1,127,224,[[151,-53],[194,-49],[239,-42],[228,-22]]]],
  cardinal: [[1,63,132,[[80,82],[112,113],[124,114],[123,101],[142,65]]],
    [1,130,210,[[164,100],[220,115],[287,122],[237,97],[206,68],[219,29]]],
    [-1,124,206,[[154,-101],[207,-112],[239,-111],[220,-81],[219,-43],[206,-25]]]],
  mandarin: [[1,68,139,[[89,91],[103,73],[134,65],[156,36]]],[1,143,216,[[157,67],[201,67],[237,48],[226,24]]],[-1,127,217,[[139,-53],[193,-46],[235,-39],[209,-20]]]],
  regal: [[1,62,226,[[78,81],[118,95],[176,92],[225,70],[253,56],[238,24]]],[-1,125,224,[[146,-90],[190,-86],[231,-66],[255,-47],[232,-26]]]],
  lemon: [[1,60,216,[[85,101],[111,119],[155,123],[197,103],[243,66],[251,46],[216,28]]],[-1,82,212,[[125,-104],[166,-106],[202,-85],[246,-49],[215,-25]]]],
  copper: [[1,81,227,[[110,108],[163,116],[203,117],[227,109],[244,80],[246,54],[230,31]]],[-1,117,226,[[158,-117],[193,-114],[235,-92],[246,-66],[226,-28]]]],
  flame: [[1,63,217,[[85,88],[130,97],[195,91],[254,82],[244,57],[220,33]]],[-1,112,216,[[146,-90],[196,-83],[247,-67],[233,-47],[212,-25]]]],
  wrasse: [[1,69,222,[[83,54],[124,61],[174,57],[215,52],[233,26]]],[-1,127,218,[[166,-55],[230,-40],[222,-21]]]],
  anthias: [[1,68,221,[[79,77],[91,96],[99,81],[129,83],[166,69],[219,69],[240,56],[219,25]]],[-1,136,218,[[160,-74],[183,-83],[229,-59],[220,-23]]]],
  guppy: [[1,122,171,[[153,65],[179,68],[212,62],[246,45],[221,34],[187,25]]],[-1,136,160,[[153,-42],[181,-41],[202,-31],[172,-27]]]],
  swordtail: [[1,111,166,[[125,71],[148,84],[169,79],[194,58],[182,37]]],[-1,153,197,[[182,-50],[207,-45],[224,-27]]]],
  zebra: [[1,143,187,[[163,54],[176,54],[204,37],[197,20]]],[-1,131,207,[[161,-58],[184,-47],[218,-29],[214,-14]]]],
  cloud: [[1,144,192,[[160,56],[180,61],[207,46],[208,22]]],[-1,159,205,[[184,-49],[208,-37],[221,-28],[217,-14]]]],
  tiger: [[1,106,168,[[136,105],[146,107],[156,95],[181,74],[180,47]]],[-1,160,204,[[190,-65],[202,-62],[226,-37],[220,-22]]]],
  ram: [[1,64,219,[[72,97],[79,84],[91,111],[101,90],[111,99],[134,84],[178,81],[216,80],[247,69],[245,46],[223,27]]],
    [-1,139,212,[[166,-71],[192,-75],[230,-68],[253,-58],[233,-40],[218,-26]]]],
  peacock: [[1,75,135,[[95,62],[117,71],[145,67],[162,46],[149,36]]],
    [1,143,218,[[167,58],[197,57],[226,47],[235,33],[218,21]]],[-1,139,218,[[157,-53],[193,-55],[225,-41],[240,-29],[220,-17]]]],
  krib: [[1,65,211,[[81,72],[112,76],[154,70],[192,67],[238,67],[253,59],[224,32]]],
    [-1,140,209,[[170,-77],[187,-79],[216,-68],[251,-55],[224,-31]]]],
  hatchet: [[1,183,212,[[205,53],[211,52],[232,36],[223,16]]],[-1,118,210,[[139,-80],[173,-62],[205,-41],[231,-21],[221,-14]]]],
  shark: [[1,88,169,[[113,92],[121,93],[134,80],[143,64],[170,43],[176,32]]],[-1,171,209,[[206,-54],[217,-52],[218,-31],[211,-22]]]],
  neon: [[1,112,155,[[139,57],[148,61],[164,54],[172,31]]],adipose,[-1,143,219,[[164,-54],[173,-55],[192,-39],[225,-26],[222,-15]]]],
  harlequin: [[1,108,155,[[140,83],[155,82],[183,65],[177,38]]],[-1,177,214,[[205,-46],[215,-47],[237,-32],[224,-15]]]],
  galaxy: [[1,134,187,[[152,58],[169,65],[185,62],[201,49],[197,23]]],[-1,147,193,[[159,-58],[180,-60],[209,-40],[203,-19]]]],
  killifish: [[1,173,221,[[208,49],[235,49],[254,39],[238,16]]],[-1,139,213,[[165,-44],[208,-44],[238,-27],[227,-13]]]],
  cherryBarb: [[1,110,161,[[142,69],[158,68],[182,48],[175,32]]],[-1,174,210,[[198,-52],[211,-48],[231,-31],[221,-17]]]],
  platy: [[1,120,179,[[137,73],[168,81],[199,70],[208,53],[184,37]]],[-1,130,171,[[151,-65],[182,-60],[198,-44],[179,-35]]]],
  rummy: [[1,111,158,[[135,62],[141,63],[171,47],[174,26]]],adipose,[-1,146,211,[[158,-51],[180,-43],[220,-22],[218,-16]]]],
  panda: [[1,78,130,[[103,90],[114,89],[136,67],[151,45]]],[1,186,214,[[209,36],[221,36],[228,23],[219,14]]],[-1,167,205,[[191,-45],[210,-38],[221,-21]]]],
  skirt: [[1,94,145,[[129,112],[135,112],[163,91],[166,55]]],adipose,[-1,105,230,[[124,-108],[139,-113],[172,-95],[207,-68],[234,-38],[231,-18]]]],
  threadfin: [[1,111,144,[[121,57],[131,73],[157,76],[174,67],[158,31]]],
    [1,148,213,[[255,95],[262,95],[199,47],[273,70],[276,68],[222,35],[237,26],[219,13]]],
    [-1,126,211,[[239,-101],[243,-99],[182,-48],[244,-67],[250,-65],[214,-35],[226,-22],[219,-16]]]],
  betta: [[1,137,213,[[166,62],[216,79],[262,69],[285,55],[258,35],[222,25]]],
    [-1,79,223,[[110,-62],[157,-69],[223,-83],[293,-90],[260,-55],[226,-25]]]],
  boesemani: [[1,108,144,[[133,80],[140,77],[157,58]]],[1,147,221,[[173,72],[201,72],[232,65],[247,46],[230,20]]],
    [-1,110,222,[[133,-76],[162,-80],[204,-70],[236,-49],[247,-39],[231,-17]]]],
  angel: [[1,87,208,[[140,167],[165,199],[175,202],[183,147],[207,107],[227,83],[218,46],[210,28]]],
    [-1,94,199,[[146,-135],[189,-167],[198,-160],[205,-124],[220,-82],[218,-50],[207,-31]]]],
  discus: [[1,55,226,[[70,101],[108,124],[158,129],[204,116],[234,96],[256,66],[246,53],[225,35]]],
    [-1,73,225,[[95,-115],[138,-129],[179,-126],[221,-106],[248,-77],[256,-59],[225,-39]]]],
};

export function tailShape(id: GuideId, v: number) {
  const [length,height,fork] = forms[id].tail;
  const s = v*2-1, a = Math.abs(s);
  if(id==='swordtail' && s < -.65) {
    const extension = ((-s-.65)/.35)**1.7;
    return [length + fork*a**1.45 + 73*extension, s*height - extension*29];
  }
  if(id==='cardinal'||id==='anthias')return [length+fork*a**2.9,height*s*(1+.12*a**8)];
  const fringe = id==='betta' || id==='guppy' ? 3*Math.cos(17*s) : 0;
  return [length + fork*a**1.45 - .24*height*a**12 + fringe, s*height];
}

function skinCanvas(w:number,h:number) {
  const c = document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}

const pigments = new Map<GuideId,HTMLCanvasElement>();
function pigment(id: GuideId) {
  let canvas = pigments.get(id);
  if (!canvas) {
    canvas = skinCanvas(528,480);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2,2);ctx.translate(0,120);
    paint(ctx,id);
    pigments.set(id,canvas);
  }
  return canvas;
}

export function freshwaterMap(id: GuideId, part: 'skin'|'fin'|'tail') {
  const body = part==='skin';
  const canvas = body ? pigment(id) : skinCanvas(192,256);
  if (!body) {
    const ctx = canvas.getContext('2d')!;
    const shade = forms[id].colors[3], tip = '#ffefd2', ink = '#141629';
    const tail=part==='tail';
    const pigment = ctx.createLinearGradient(0,0,192,0);
    pigment.addColorStop(0,shade+'88');
    pigment.addColorStop(.72,shade+(id==='betta'||id==='skirt'?'fa':'bf'));
    pigment.addColorStop(.93,shade+'a4'); pigment.addColorStop(1,tip+'78');
    ctx.fillStyle=pigment;ctx.fillRect(0,0,192,256);
    const band=(x:number,y:number,w:number,h:number,color:string)=>{
      ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
    };
    if (id==='rummy' && tail) {
      band(0,0,192,256,'#ffffefdc');
      for(const y of [25,128,231]) band(0,y-14,192,28,ink);
    } else if(id==='killifish') {
      band(0,108,192,40,'#ff3e09');band(0,98,192,10,'#ffcf20');
      band(0,148,192,10,'#ffcf20');band(0,17,192,13,'#db3217');band(0,226,192,13,'#db3217');
    } else if(id==='galaxy') {
      for(const x of [13,91,164]) band(x,0,15,256,ink+'dc');
      if(tail)band(0,93,192,70,'#74666baf');
    } else if(id==='panda' && !tail || id==='threadfin' && !tail) {
      band(0,0,176,238,ink+'cc');
    } else if (id==='betta' || id==='discus' || id==='angel') {
      for(let x=4;x<180;x+=23)band(x,0,6,256,id==='betta'?'#e5fafe70':id==='angel'?'#1c1a3475':'#68e3cbcb');
    }
    const rand = speckles(3734);
    if(id==='guppy'){
      band(0,0,192,256,'#fc5a10df');
      for(let i=0;i<78;i++){
        ctx.fillStyle=i%4?'#131430e8':'#ffbe35';
        ctx.beginPath();ctx.ellipse(rand()*185,rand()*256,4+rand()*9,2+rand()*4,rand(),0,Math.PI*2);ctx.fill();
      }
      band(184,0,8,256,ink);
    } else if(id==='swordtail' && tail){
      band(0,196,192,60,ink);band(0,207,192,39,'#ffd229');
    } else if(id==='zebra'){
      for(let j=0;j<5;j++)band(0,22+49*j,192,15,'#0b285aaa');
    } else if(id==='cloud'){
      if(tail){band(0,84,192,88,'#fa2308');band(155,0,37,256,'#fff6afbf');}
      else band(161,0,31,256,'#ffffbd');
    } else if(id==='tiger' && !tail){
      band(0,0,155,256,ink+'f9');
    } else if(id==='krib'){
      band(173,0,19,256,'#ff9324');
      for(let j=0;j<3;j++){
        const x=113-j*19, y=j*27+36;
        for(const r of [14,10]){
          ctx.fillStyle=r===14?'#ffc452':ink;
          ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
        }
      }
    } else if (id==='peacock' || id==='ram') {
      for(let j=0;j<64;j++)band(180*rand(),247*rand(),8,4,id==='peacock'?'#c71842bd':'#68faffde');
      band(159,0,10,256,'#101936d6');band(169,0,20,256,id==='ram'?'#ff5727':'#ffe93b');
    } else if(id==='shark' && tail){
      band(0,0,192,256,'#ff2211');band(0,0,18,256,'#b62317');
    }
    if(isReefFish(id))reefFin(ctx,id,tail,rand);
    const rays=tail?24:17;
    for(let j=0;j<=rays;j++) {
      const y=j*256/rays;
      for(const side of [-1,1]){
        ctx.beginPath();ctx.moveTo(0,y);
        ctx.quadraticCurveTo(82,y+6,192,y+side*4);
        ctx.lineWidth=1.9; ctx.strokeStyle=j%2?'#fff0cc91':'#43194060';ctx.stroke();
      }
    }
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

const plates = new Map<GuideId,string>();
export function specimenPlate(id: GuideId) {
  const cached = plates.get(id);
  if (cached) return cached;
  const canvas=skinCanvas(240,240), ctx=canvas.getContext('2d')!;
  const f=forms[id], [ex,ey,rad]=f.eye;
  const k=id==='cardinal'?.55:id==='angel'||id==='swordtail'?.53:.59;
  ctx.translate(14,120); ctx.scale(k,k);
  ctx.strokeStyle='#522b2a'; ctx.lineWidth=3;
  ctx.fillStyle=f.colors[3];
  for (const [sign,start,end,edge] of blades[id]) {
    ctx.beginPath(); ctx.moveTo(start,0);
    for (const [x,y] of edge) ctx.lineTo(x,-y);
    ctx.lineTo(end,0);ctx.closePath();ctx.fill();ctx.stroke();
  }
  if (id==='shark') ctx.fillStyle='#fa281f';
  if (id==='regal'||id==='gramma')ctx.fillStyle='#ffda11';
  if (id==='wrasse')ctx.fillStyle='#51c75a';
  ctx.beginPath();ctx.moveTo(246,0);
  for (let i=0;i<=24;i++) {
    const [x,y]=tailShape(id,i/24);
    ctx.lineTo(256+x,y);
  }
  ctx.closePath();ctx.fill();ctx.stroke();
  ctx.save();ctx.clip();
  if(id==='guppy'){
    const rand=speckles(97);
    for(let i=0;i<47;i++){
      ctx.beginPath();ctx.ellipse(267+rand()*96,rand()*158-79,rand()*5+3,3,.17,0,Math.PI*2);
      ctx.fillStyle='#152135';ctx.fill();
    }
  }
  for(let i=0;i<16;i++){
    const [x,y]=tailShape(id,i/15);
    ctx.strokeStyle='#ffe3a579';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(250,0);ctx.lineTo(256+x,y);ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  for(let i=0;i<=42;i++)ctx.lineTo(i/42*264,-sample(f.top,i/42));
  for(let i=42;i>=0;i--)ctx.lineTo(i/42*264,sample(f.belly,i/42));
  ctx.closePath();ctx.stroke();ctx.save();ctx.clip();
  ctx.drawImage(pigment(id),0,-120,264,240);
  ctx.restore();
  const [width,height,pupil,tilt,brow,, ,tint]=eyeProfile(id);
  ctx.translate(ex,-ey);ctx.rotate(tilt);ctx.scale(.8,.8);
  ctx.fillStyle=tint??f.colors[4];ctx.strokeStyle='#301e20';ctx.lineWidth=2;
  ctx.beginPath();ctx.ellipse(0,0,rad*width,rad*height*(1-.4*brow),0,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#101625';ctx.beginPath();ctx.arc(0,.03*rad,rad*pupil,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fffefa';ctx.beginPath();ctx.arc(-.2*rad,-.22*rad,rad*.066,0,Math.PI*2);ctx.fill();
  const url=canvas.toDataURL();
  plates.set(id,url);
  return url;
}
