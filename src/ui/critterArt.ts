import { CritterId, critters } from '../game/critters';

const cache=new Map<string,string>();
const repeat=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const ink='#282038';
const circle=(x:number,y:number,r:number,color:string)=>
  `<circle cx="${x}" cy="${y}" r="${r}" stroke="none" fill="${color}"/>`;
const eye=(x:number,y:number,r:number)=>circle(x,y,r+1.1,'#fff6b2')+circle(x,y,r,ink)+circle(x-1,y-1,r*.33,'white');
const both=(s:string)=>s+'<g transform="translate(100 0) scale(-1 1)">'+s+'</g>';

// Pen-and-wash plates used by the field journal and tank selector.
export function critterArt(id:CritterId) {
  const old=cache.get(id);
  if(old)return old;
  const {color,gait}=critters[id];
  const white='#fff9d4', gold='#ffbe26';
  let art='';
  if(gait==='burrow'){
    for(const [x,y,h] of [[28,78,43],[79,77,54],[54,85,71]]){
      art+=`<ellipse cx="${x}" cy="${y}" rx="12" ry="3" fill="#726047"/>
        <g transform="translate(${x},${y}) scale(1,${h/72})">
        <path fill="#f3dfb6" d="M-4 0 C1-42 -1-53 -15-60 Q-23-67 -15-71 Q-9-74 -2-67 Q11-52 4 0Z"/>`+
        eye(-12,-66,2.2)+circle(-4,-56,2.1,ink)+circle(2,-31,2,ink)+
        repeat(15,i=>circle((i*3%5)-Math.max(0,i-10)*.91,-5-3.65*i,.76,'#69523e'))+'</g>';
    }
  }else if(gait==='shark'){
    art='<path fill="url(#wash)" d="M3 49Q8 37 36 37L50 22 47 39 76 46Q90 35 97 26L89 48 94 62 81 53Q56 61 35 60L15 57Q3 56 3 49Z"/>'+
      '<path fill="#fff7df" stroke="none" d="M4 52Q20 56 77 52Q46 66 10 55Z"/>'+
      '<path fill="url(#wash)" d="M30 50L52 72 44 53M61 45 69 37 69 46"/>'+
      repeat(5,i=>`<path stroke-width=".8" d="M${16+i*2.5} 43q3 3 2 9"/>`)+eye(11,47,1.7);
    if(id==='hammerhead')art+='<path fill="url(#wash)" d="M12 38Q10 28 16 24L10 21Q1 35 3 52L9 68 16 66Q10 57 15 53Z"/>'+eye(12,65,1.7);
    if(id==='whale')art+=repeat(26,i=>circle(10+i*13%62,43+i*7%9,.84,white));
    if(id==='blacktip')art+='<path fill="#15222e" d="M43 29 50 22 48 31Z M89 36 97 26 93 37Z"/>';
  }else if(gait==='ray'){
    const outline=id==='eagle'?'M4 49Q11 38 38 24Q50 1 62 24Q90 37 96 49Q73 43 50 62Q29 43 4 49Z':
      id==='southern'?'M49 10Q27 26 9 39Q29 55 50 62L91 37Z':'M50 10C96 13 89 65 50 63C9 65 7 14 50 10Z';
    art='<path d="M49 48C49 71 78 76 44 96" stroke-width="2.5"/><path fill="url(#wash)" d="'+outline+'"/>'+
      both(eye(42,27,1.9)+'<path d="M39 31q0 8 4 4"/>');
    if(id!=='southern')art+=repeat(29,i=>circle(23+i*39%54,32+i*13%16,id==='eagle'?.89:1.84,id==='eagle'?white:'#2fa4ed'));
  }else if(gait==='moray'){
    art='<path fill="url(#wash)" d="M5 24Q34 10 53 44C80 90 93 32 95 31C97 92 58 91 38 59Q29 45 7 47L24 37Z"/>'+
      eye(21,27,3.2)+'<path d="M32 24Q66 86 85 59" stroke="#fff9c97a" stroke-width="2.5"/>';
    if(id==='zebraMoray')art+=repeat(12,i=>`<path stroke="#ffeecc" stroke-width="2" d="M${38+i*4.5} ${30+37*Math.sin(i*.185)}l-11 8"/>`);
  }else if(gait==='octopus'){
    art=both(repeat(4,i=>{
      const d=`M48 45 C${22+i*10} 59 ${12+i*11} ${27+i*18} ${7+i*11} ${48+i*13}q-4 11 6 8`;
      return `<path stroke-width="8" stroke="#6c371e" d="${d}"/><path stroke-width="5.4" stroke="${color}" d="${d}"/>`;
    }))+'<path fill="url(#wash)" d="M32 45Q24 3 55 6Q88 7 67 46Q70 64 46 62Q25 60 32 45Z"/>'+
      both(circle(35,43,5,ink)+circle(35,43,3.6,gold)+'<path d="M32 43H38"/>');
    if(id==='blueRing')art+=repeat(11,i=>circle(38+i*17%28,14+i*9%21,3,'#226be1')+circle(38+i*17%28,14+i*9%21,1.36,color));
  }else if(gait==='hitch'){
    const pygmy=id==='pygmy';
    art='<path fill="#ffc960" d="M63 38Q83 43 82 61L60 63Z"/>'+
      '<path fill="url(#wash)" d="M43 14 40 4 50 9 60 4 60 16Q83 29 64 48Q58 59 68 72C89 101 43 103 44 84C44 71 61 75 56 85C59 78 48 79 49 85C52 96 74 90 58 76Q27 61 42 45Q53 35 40 32L'+
      (pygmy?'26 37 24 31':'13 40 11 33')+' 30 23Q31 14 43 14Z"/>'+
      '<path stroke="#9c3a39" d="M46 33Q66 25 52 49T58 76M47 22Q65 17 65 28M41 50 62 57M43 58 62 62M47 66 63 68M65 85 71 86"/>'+
      repeat(13,j=>circle(58+8*Math.sin(j*.55),20+j*4.2,pygmy?3.2:1.8,pygmy?'#bc2457':white))+eye(40,22,4.2);
  }else if(gait==='drift'){
    const moon=id==='luna',y=moon?54:45;
    const lip=id==='nettle'?'#ff8644':moon?'#e2e7ff':'#47eef7';
    art=repeat(14,j=>`<path stroke="${j%2?lip:color}" stroke-width="${1+j%4*.72}" d="M${21+j*4.5} ${y-5} q-9 12 2 21 t${j%3*4} ${moon?8:16+j%4*4}"/>`)+
      `<path fill="url(#wash)" fill-opacity=".88" stroke="${lip}" d="M10 ${y}C11 ${moon?10:-10} 89 ${moon?10:-10} 90 ${y}Q56 ${y+15} 10 ${y}Z"/>`+
      repeat(7,i=>`<path stroke="${lip}" stroke-width="1" d="M50 ${moon?21:5}Q${i*11+18} 19 ${i*11+16} ${y+1}"/>`);
    if(moon)art+=repeat(4,i=>`<path d="M47 35a6 6 0 1 1-7 6" transform="rotate(${90*i} 50 41)" stroke="#fffefa" stroke-width="3"/>`);
    if(id==='lagoonJelly')art+=repeat(22,i=>circle(23+i*13%54,19+i*23%26,1.8,white));
  }else if(id==='batStar'||id==='blueStar'){
    const long=id==='blueStar';
    art='<path fill="url(#wash)" d="M50 6'+repeat(5,i=>{
      const p=(a:number,r:number)=>[50+Math.sin(a*Math.PI/5)*r,50-Math.cos(a*Math.PI/5)*r].join(' ');
      return 'Q'+p(i*2+.24,43)+' '+p(i*2+1,long?12:22)+'Q'+p(i*2+1.76,43)+' '+p(i*2+2,44);
    })+'Z"/>'+repeat(5,i=>`<g transform="rotate(${i*72} 50 50)">${repeat(5,j=>circle(50,20+6*j,j*.23+.8,long?'#93f5ff':gold))}</g>`)+circle(50,50,4,white);
  }else if(gait==='scuttle'){
    const pom=id==='boxer';
    art=both(repeat(4,i=>`<path stroke="${color}" stroke-width="4" d="M33 53 12 ${31+12*i}l${i*4-8} 14"/>`))+
      '<path fill="url(#wash)" d="M22 51 31 33 68 33 79 51Q69 87 33 72Z"/>'+
      both(eye(38,36,5)+'<path fill="#fb6231" d="M36 56Q13 59 13 33L22 20 24 32 33 24Q37 41 25 42L37 48Z"/>'+
        (pom?repeat(13,j=>circle(20+9*Math.sin(j*2.4),22+10*Math.cos(j*2.4),5,j%2?'#f85c87':'#ffd8c6')):''))+
      '<path stroke="#fff9b5" d="M39 48H61M38 54H63M36 61H60M44 68H56"/>';
  }else if(id==='bunny'){
    art='<path stroke-width="7" d="M29 54 16 19M39 51 46 16M76 53 71 26M77 50 87 28"/>'+
      '<path fill="url(#wash)" d="M9 62Q11 30 55 38T92 72Q50 89 9 72Z"/>'+
      repeat(17,i=>circle(20+i*23%61,46+i*31%23,1.8,ink));
  }else if(id==='mantis'){
    art=repeat(8,i=>circle(40+6*i,43+32*Math.sin(.3*i),14-i*.6,i%2?'#093984':color))+
      '<path fill="#04b495" d="M23 34Q23 12 56 31L62 56 31 65Z"/><path stroke="#ef502e" stroke-width="9" d="M23 45 10 66 30 64M47 38 43 68 57 58"/>'+
      repeat(2,i=>`<g transform="translate(${25+i*29} 23) rotate(${i*41-24})"><ellipse fill="#9cf7ec" rx="13" ry="9"/><path d="M-13 0H13"/>${circle(0,0,4,ink)}</g>`);
  }else{
    art='<path fill="#ffba19" d="M31 53Q60 1 96 42Q73 91 32 67Z"/><path fill="#542143" d="M18 56Q42 17 93 38Q75 72 31 69Z"/>'+
      repeat(5,i=>`<path stroke="${i%2?white:gold}" stroke-width="4" d="M${43+i*10} 36 q-7 11 3 ${25-i*3}"/>`)+
      repeat(5,i=>`<path stroke="${color}" stroke-width="4" d="M30 55Q17 ${42+i*10} ${6+i*5} ${47+i*9}"/>`)+
      circle(32,49,11,white)+'<path stroke-width="4" d="M23 47 28 52 32 48 36 52 41 46"/>';
  }
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="wash" x2=".35" y2="1"><stop stop-color="#fffad2"/><stop offset=".37" stop-color="${color}"/><stop offset="1" stop-color="${id==='bunny'?'#ffdda9':'#ac4876'}"/></linearGradient></defs><g fill="none" stroke="#362239" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${art}</g></svg>`;
  const url='data:image/svg+xml,'+encodeURIComponent(svg);
  cache.set(id,url);
  return url;
}
