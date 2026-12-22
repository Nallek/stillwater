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
  if(gait==='hitch'){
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
