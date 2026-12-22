import { keepPostcard, setupAlbum } from './album';
import { activeHabitat } from '../game/habitats';
import { tankSpec } from '../scene/constants';
import type { EcosystemState } from '../game/ecosystem';

// Read exactly one completed, ink-composited frame. The WebGL framebuffer
// stays transient during normal play, and previews reuse a single exposure.
export function createPostcards(canvas:HTMLCanvasElement, state:EcosystemState, enter:()=>boolean, exit:()=>void){
  const el=(id:string)=>document.getElementById(id)!;
  const tools=el('studio-tools'), freeze=el('freeze');
  const preview=el('print-room') as HTMLDialogElement;
  const paper=el('print') as HTMLCanvasElement;
  const photo=document.createElement('canvas');
  const style=el('print-frame') as HTMLSelectElement;
  const download=el('download-photo') as HTMLAnchorElement;
  let keptId:number | null=null;
  const album=setupAlbum(open,id=>{
    if(id!==keptId)return;
    keptId=null;
    keep.textContent='Keep';
    status.textContent='Removed from this album.';
  });
  const keep=el('keep-photo') as HTMLButtonElement;
  const status=el('print-status');
  let image:Blob | null=null;
  let frozen=false, requested=false, serial=0;
  let url='';
  let title='', stamp='', filename='';
  function clearUrl(){
    serial++;
    if(url)URL.revokeObjectURL(url);
    url='';
    download.removeAttribute('href');
    image=null;
    keptId=null;
    keep.disabled=true;
    keep.textContent='Keep';
    status.textContent='';
  }
  function print(){
    clearUrl();
    const w=photo.width,h=photo.height;
    const bare=style.value==='bare', dark=style.value==='ink';
    const pad=bare?0:Math.round(Math.min(w,h)*.037);
    const band=bare?0:Math.round(w*.092);
    paper.width=w+2*pad;
    paper.height=h+2*pad+band;
    const ctx=paper.getContext('2d')!;
    ctx.fillStyle=dark?'#162e31':'#fff6de';
    ctx.fillRect(0,0,paper.width,paper.height);
    ctx.drawImage(photo,pad,pad);
    if(!bare){
      ctx.strokeStyle=dark?'#dcb671':'#98713c';
      ctx.lineWidth=Math.max(1,pad/22);
      ctx.strokeRect(.6*pad,.6*pad,w+.8*pad,h+.8*pad+band);
      ctx.fillStyle=dark?'#fff6db':'#293d34';
      ctx.font='italic '+w*.042+'px Georgia, serif';
      ctx.fillText(title,pad*1.24,h+pad+band*.71,w*.6);
      ctx.textAlign='right';
      ctx.fillStyle=dark?'#f6ce85':'#89522f';
      ctx.font='bold '+w*.019+'px Georgia, serif';
      ctx.fillText('S T I L L W A T E R',w+pad*.76,h+pad+band*.46);
      ctx.font=w*.018+'px Georgia, serif';
      ctx.fillText(stamp,w+pad*.76,h+pad+band*.78);
    }
    const rev=serial;
    download.textContent='Preparing…';
    paper.toBlob(blob=>{
      if(serial!==rev)return;
      if(!blob) {download.textContent='Try again';return;}
      image=blob;
      keep.disabled=false;
      download.download=filename;
      url=URL.createObjectURL(blob);
      download.href=url;
      download.textContent='Save PNG ↓';
    },'image/png');
  }
  keep.addEventListener('click',async()=>{
    if(!image)return;
    if(keptId!==null)return album.open();
    const rev=serial;
    keep.disabled=true;
    status.textContent='Saving…';
    try {
      const saved=await keepPostcard(paper,image,title,stamp,filename);
      if(serial!==rev)return;
      if(saved){
        keptId=saved;
        keep.textContent='Album →';
        status.textContent='Kept in My postcards on this browser.';
      } else {
        status.textContent='Album full. Download your PNG or make room in the album.';
      }
    } catch {
      if(serial===rev)status.textContent='Storage unavailable. You can still download the PNG.';
    } finally {
      if(serial===rev)keep.disabled=false;
    }
  });
  function toggleFreeze(){
    frozen=!frozen;
    freeze.textContent=frozen?'Resume':'Freeze';
    freeze.setAttribute('aria-pressed',String(frozen));
  }
  function close(){
    if(preview.open)preview.close();
    if(frozen)toggleFreeze();
    requested=false;
    tools.hidden=true;
    document.body.classList.remove('composing');
    exit();
  }
  function open(){
    if(!tools.hidden || !enter())return;
    el('style-panel').classList.add('hidden');
    el('btn-toggle-style').setAttribute('aria-expanded','false');
    document.body.classList.add('composing');
    tools.hidden=false;
    el('shutter').focus({preventScroll:true});
  }
  el('open-studio').addEventListener('click',open);
  el('shutter').addEventListener('click',()=>{requested=true;});
  freeze.addEventListener('click',toggleFreeze);
  el('leave-studio').addEventListener('click',close);
  el('close-print').addEventListener('click',close);
  el('retake').addEventListener('click',()=>preview.close());
  style.addEventListener('change',print);
  preview.addEventListener('close',()=>{
    clearUrl();
    photo.width=paper.width=1;
    photo.height=paper.height=1;
  });
  return {
    get active(){return !tools.hidden;},
    get paused(){return frozen||preview.open||album.active;},
    open,close,
    afterRender(){
      if(!requested)return;
      requested=false;
      const spec=tankSpec(state.tankTier);
      title=activeHabitat?.name??spec.name;
      const day=Math.floor(state.dayCount);
      stamp=spec.liters+' L    ·    Day '+day;
      filename='Stillwater-'+(activeHabitat?.id??'home')+'-day-'+day+'.png';
      photo.width=canvas.width;
      photo.height=canvas.height;
      photo.getContext('2d')!.drawImage(canvas,0,0);
      print();
      preview.showModal();
    }
  };
}
