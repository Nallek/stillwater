// A shared album, separate from the (small, synchronous) aquarium saves.
// Only fetch full-resolution PNGs for the print the player is looking at.
const limit = 24;
type Print = { title:string, stamp:string, filename:string, thumb:string };
type Entry = Print & { id:number };
type Operation<T> = (cards:IDBObjectStore, images:IDBObjectStore, result:(value:T)=>void)=>void;

function transaction<T>(mode:IDBTransactionMode, run:Operation<T>) {
  return new Promise<T>((resolve,reject)=>{
    const db=indexedDB.open('stillwater_postcards',1);
    db.onupgradeneeded=()=>{
      db.result.createObjectStore('cards',{keyPath:'id',autoIncrement:true});
      db.result.createObjectStore('images');
    };
    db.onerror=()=>reject(db.error);
    db.onsuccess=()=>{
      const conn=db.result;
      try {
        const tx=conn.transaction(['cards','images'],mode);
        let value:T;
        tx.onabort=()=>reject(tx.error);
        tx.oncomplete=()=>resolve(value);
        run(tx.objectStore('cards'),tx.objectStore('images'),v=>{value=v;});
      } catch(e) { reject(e); }
      finally { conn.close(); }
    };
  });
}

export function keepPostcard(paper:HTMLCanvasElement, image:Blob, title:string, stamp:string, filename:string){
  const thumb=document.createElement('canvas');
  const scale=Math.min(1,480/Math.max(paper.width,paper.height));
  thumb.width=Math.max(1,Math.round(paper.width*scale));
  thumb.height=Math.max(1,Math.round(paper.height*scale));
  const ctx=thumb.getContext('2d')!;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(paper,0,0,thumb.width,thumb.height);
  const entry:Print={title,stamp,filename,thumb:thumb.toDataURL('image/jpeg',.84)};
  // Count and write together, including when two aquariums are open in tabs.
  return transaction<number | null>('readwrite',(cards,images,result)=>{
    const count=cards.count();
    count.onsuccess=()=>{
      if(count.result>=limit) return result(null);
      const next=cards.add(entry);
      next.onsuccess=()=>{ images.add(image,next.result); result(Number(next.result)); };
    };
  });
}

export function setupAlbum(takePhoto:()=>void, onRemove:(id:number)=>void){
  const el=(id:string)=>document.getElementById(id)!;
  const album=el('album') as HTMLDialogElement;
  const grid=el('album-grid'), view=el('album-view');
  const image=el('album-image') as HTMLImageElement;
  const download=el('album-download') as HTMLAnchorElement;
  const caption=el('album-caption'), status=el('album-status');
  const remove=el('album-remove') as HTMLButtonElement;
  const back=el('album-grid-link');
  const prev=el('album-prev') as HTMLButtonElement, next=el('album-next') as HTMLButtonElement;
  let entries:Entry[]=[], index=0, serial=0, url='', confirming=false;

  function release(){
    serial++;
    if(url)URL.revokeObjectURL(url);
    url='';
    download.removeAttribute('href');
    image.removeAttribute('src');
    confirming=false;
    remove.textContent='Remove';
  }
  function spread(){
    release();
    view.hidden=true;
    grid.hidden=false;
    status.textContent=entries.length+' / '+limit+' kept in this browser';
    grid.replaceChildren();
    if(!entries.length){
      const empty=document.createElement('section');
      empty.innerHTML='<h3>Send a postcard to yourself</h3><p>Frame a scene, take a postcard and choose Keep. Pictures from all your tanks live here.</p>';
      const button=document.createElement('button');
      button.className='mini-btn buy';
      button.textContent='Open camera';
      button.onclick=()=>{album.close();takePhoto();};
      empty.append(button);
      grid.append(empty);
    }
    for(const [i,entry] of entries.entries()){
      const button=document.createElement('button');
      const thumb=document.createElement('img'), day=document.createElement('small');
      thumb.src=entry.thumb;
      thumb.alt='';
      day.textContent=entry.stamp;
      button.append(thumb,document.createTextNode(entry.title),day);
      button.onclick=()=>show(i);
      grid.append(button);
    }
  }

  async function show(i:number){
    if(!entries.length)return;
    release();
    const rev=serial;
    index=(i+entries.length)%entries.length;
    const entry=entries[index];
    grid.hidden=true;
    view.hidden=false;
    prev.disabled=next.disabled=entries.length<=1;
    status.textContent=(index+1)+' / '+entries.length;
    caption.textContent=entry.title+'   ·   '+entry.stamp;
    image.alt=entry.title;
    image.src=entry.thumb;
    download.textContent='Loading…';
    remove.disabled=false;
    back.focus();
    try {
      const png=await transaction<Blob>('readonly',(_,images,result)=>{
        const read=images.get(entry.id);
        read.onsuccess=()=>result(read.result);
      });
      if(serial!==rev)return;
      url=URL.createObjectURL(png);
      image.src=download.href=url;
      download.download=entry.filename;
      download.textContent='Save PNG ↓';
    } catch {
      if(serial===rev) download.textContent='Image unavailable';
    }
  }
  remove.onclick=async()=>{
    if(!confirming){confirming=true;remove.textContent='Remove for good?';return;}
    const id=entries[index].id, rev=serial;
    remove.disabled=true;
    try{
      await transaction<void>('readwrite',(cards,images)=>{cards.delete(id);images.delete(id);});
      onRemove(id);
      if(!album.open||!entries.some(e=>e.id===id))return;
      entries=entries.filter(e=>e.id!==id);
      spread();
    } catch {
      if(rev===serial){
        status.textContent='Could not remove postcard';
        remove.disabled=false;
      }
    }
  };
  remove.onblur=()=>{confirming=false;remove.textContent='Remove';};
  prev.onclick=()=>show(index-1);
  next.onclick=()=>show(index+1);
  back.onclick=()=>{ spread(); grid.querySelectorAll('button')[index]?.focus(); };
  album.addEventListener('keydown',e=>{
    if(view.hidden)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      show(index+(e.key==='ArrowLeft'?-1:1));
    }
  });

  async function open(){
    el('journal-panel').classList.add('hidden');
    view.hidden=true;
    grid.hidden=false;
    status.textContent='Opening…';
    album.showModal();
    const rev=++serial;
    try {
      const cards=await transaction<Entry[]>('readonly',(cards,_,result)=>{
        const read=cards.getAll();
        read.onsuccess=()=>result(read.result);
      });
      if(rev!==serial)return;
      entries=cards.reverse();
      spread();
    } catch {
      if(rev===serial)status.textContent='Album unavailable. Check your browser storage settings.';
    }
  }
  for(const id of ['open-album','studio-album'])el(id).onclick=open;
  el('close-album').onclick=()=>album.close();
  album.onclose=()=>{
    release();
    grid.replaceChildren();
    entries=[];
  };
  return {open, get active(){return album.open;}};
}
