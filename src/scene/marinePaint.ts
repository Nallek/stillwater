import type { ReefFish } from '../game/reef';

type Pen=CanvasRenderingContext2D;
const ink='#091331', ivory='#ffffef';
function line(c:Pen, color:string, width:number, p:number[]){
  c.beginPath();c.moveTo(p[0],p[1]);
  for(let j=2;j<p.length;j+=2)c.lineTo(p[j],p[j+1]);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function spot(c:Pen,x:number,y:number,r:number,color:string){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}

// The UV coordinates are distances down the spine and height relative to it.
// Work in that plane so markings meet across the back and under the chin.
export function paintReef(c:Pen,id:ReefFish,rand:()=>number){
  c.save();
  c.lineJoin=c.lineCap='round';
  function wash(a:number,b:number,color:string){
    const f=c.createLinearGradient(a,0,b,0);
    f.addColorStop(0,color+'00');f.addColorStop(1,color);
    c.fillStyle=f;c.fillRect(0,-120,268,240);
  }
  switch(id){
    case 'clown':
      for(const [w,p] of [
        [23,[78,-83,68,-38,64,-13,67,9,79,39,83,74]],
        [31,[154,-82,148,-42,141,-24,126,-13,144,-7,150,20,159,71]],
        [18,[236,-41,232,-4,234,15,238,44]],
      ] as const){
        line(c,ink,w+10,[...p]);line(c,ivory,w,[...p]);
      }
      break;
    case 'regal':
      c.fillStyle='#091445';
      c.beginPath();c.moveTo(19,-41);c.bezierCurveTo(84,-22,89,-101,159,-97);
      c.lineTo(274,-37);c.lineTo(274,23);c.bezierCurveTo(201,46,138,3,96,1);
      c.bezierCurveTo(164,-20,83,-47,46,-15);c.lineTo(19,-17);c.fill();
      c.fillStyle='#1f72fe';c.beginPath();c.ellipse(157,-36,37,21,0,0,Math.PI*2);c.fill();
      line(c,ink,8,[48,-21,90,-36,117,-34]);
      break;
    case 'lemon':
      for(let x=72;x<235;x+=7)line(c,'#e482043c',2,[x+5,-89,x,0,x+12,79]);
      line(c,'#ffffc5',5,[211,0,241,-1]);line(c,'#fff07c',2,[0,8,89,13,201,7]);
      break;
    case 'gramma':
      wash(108,160,'#ffd60a');
      for(let j=0;j<106;j++)spot(c,116+rand()*57,rand()*100-50,rand()*2.8+.7,j%3?'#621498':'#ffbb18');
      line(c,ink,6,[5,-21,42,-9,68,8]);line(c,'#fdbc6a',2,[4,-16,38,-3,70,16]);
      spot(c,96,-46,11,ink);break;
    case 'cardinal':
      for(const [x,w] of [[42,23],[101,21],[188,30]]){
        const p=[x+16,-83,x-1,-11,x,26,x+11,81];
        line(c,'#cfb89a',w+6,p);line(c,ink,w,p);
      }
      for(const x of [68,128,150,217,235])for(let y=-57;y<71;y+=17)
        spot(c,x+rand()*6,y+rand()*5,4,ivory);
      break;
    case 'copper':
      for(const [x,w] of [[69,17],[119,31],[182,38],[244,17]]){
        const p=[x+5,-110,x,-36,x-3,2,x+3,62,x-3,114];
        line(c,'#673c2c',w+4,p);line(c,'#eb7811',w,p);line(c,'#ffc334',w*.62,p);
      }
      spot(c,207,-64,26,ivory);spot(c,207,-64,21,ink);spot(c,204,-67,14,'#202036');
      break;
    case 'flame':
      for(const [x,w] of [[93,24],[130,8],[158,12],[179,6],[210,9]])
        line(c,ink,w,[x+4,-39-rand()*24,x,-17,x+6,18+rand()*25]);
      wash(209,264,'#ee2311');break;
    case 'mandarin':
      c.fillStyle='#d55709';c.fillRect(0,-72,264,155);
      for(let x=-8;x<280;x+=35){
        const p:number[]=[];
        for(let y=-56;y<64;y+=3)p.push(x+Math.sin(x*.081+y*.079)*11+3*Math.cos(.13*y+x),y);
        line(c,ink,19,p);line(c,'#008dee',13,p);line(c,'#0bf3fd',4,p);
      }
      for(const [x,y] of [[18,-2],[65,15],[102,-21],[163,8],[210,-9],[253,2]]){
        for(const [r,col] of [[15,ink],[13,'#19edee'],[9,'#0066bd'],[6,'#655e09']] as const)spot(c,x,y,r,col);
      }
      break;
    case 'chromis':
      for(let i=0;i<210;i++)spot(c,rand()*249,rand()*106-61,rand()*2,'#fbff9c71');
      line(c,'#138bab',5,[10,-20,44,-22,73,-19,116,-34,217,-20]);
      spot(c,84,2,7,'#0a648b');break;
    case 'wrasse':
      wash(187,242,'#50c557');
      for(let k=-3;k<3;k++){
        const p=[41,10*k,114,k*13+6,182,k*11+4,229,k*6+2];
        line(c,'#262689',9,p);line(c,'#ff8d21',5,p);
      }
      spot(c,226,-17,9,'#33f5da');spot(c,226,-17,6,ink);break;
    case 'dart':
      wash(73,166,'#ff9748');wash(137,234,'#eb3924');wash(187,264,'#a72525');
      line(c,'#a7519d',3,[7,-9,38,-18,64,-17]);break;
    case 'anthias':
      line(c,'#fabae4',10,[8,-17,46,-11,87,12]);line(c,'#cd2575',6,[8,-17,46,-11,87,12]);
      for(let j=0;j<100;j++)spot(c,rand()*195+65,rand()*88-57,1.6,'#ffdb72ad');
      break;
  }
  c.restore();
}

export function reefFin(c:Pen,id:ReefFish,tail:boolean,rand:()=>number){
  const band=(x:number,w:number,color:string)=>{c.fillStyle=color;c.fillRect(x,0,w,256);};
  if(id==='clown'){
    band(0,192,'#ff7616');band(141,47,ink);band(188,4,ivory);
    if(tail){c.fillStyle=ink;c.fillRect(0,0,170,19);c.fillRect(0,237,170,19);}
  }else if(id==='regal'){
    band(0,192,tail?'#ffdf02':'#194aff');
    if(tail){c.fillStyle=ink;c.fillRect(0,0,192,25);c.fillRect(0,231,192,25);}
    else band(142,47,ink);
  }else if(id==='cardinal'){
    band(0,183,'#0f102af8');
    for(let i=0;i<7;i++)for(let j=0;j<5;j++)spot(c,j*34+13+rand()*6,i*38+9,6,ivory);
  }else if(id==='flame'&&!tail){
    band(119,73,'#16124f');
    for(let y=0;y<256;y+=17)line(c,'#4b8aff',6,[113,y,190,y+7]);
  }else if(id==='gramma'){
    if(tail)band(0,192,'#ffcf11');
    else {c.fillStyle='#ffdc2c';c.fillRect(0,0,192,104);}
  }else if(id==='copper'){
    band(0,192,'#fff6d6cd');band(125,23,'#ffa32e');band(170,8,ink);
  }else if(id==='mandarin'){
    for(let j=0;j<192;j+=36){band(j,23,ink);band(j+4,15,'#fb7312');}
  }else if(id==='dart'){
    if(!tail){c.fillStyle=ivory;c.fillRect(0,126,192,130);}
    band(169,18,tail?'#70204d':'#ffc661');
  }else if(id==='lemon')band(0,174,'#ffdb00f9');
  else if(id==='wrasse'&&tail)band(0,164,'#47da63c7');
  else if(id==='anthias')band(172,20,'#ee1364');
}
