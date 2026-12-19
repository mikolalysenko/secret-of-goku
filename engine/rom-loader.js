export const defaultRomPath='./rom/secret-of-mana-us.sfc';
const expectedHash='4c15013131351e694e05f22e38bb1b3e4031dedac77ec75abecebe8520d82d5f';

export async function validateRom(source){
  let bytes=source instanceof Uint8Array?source:new Uint8Array(source);
  if(bytes.length%0x8000===512)bytes=bytes.slice(512);
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==expectedHash)throw Error('Use the original Secret of Mana (USA) ROM. Other versions are not supported.');
  return bytes;
}

// Local-only ROM cache (separate IndexedDB from engine checkpoints and
// localStorage battery saves so forgetting the ROM never erases progress).
function romDb(){
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==='undefined'){reject(Error('IndexedDB unavailable'));return;}
    const req=indexedDB.open('secret-of-goku-rom',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('rom');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
export async function cacheRom(bytes){
  try{
    const db=await romDb();
    await new Promise((ok,fail)=>{const tx=db.transaction('rom','readwrite');tx.objectStore('rom').put(bytes,'base');tx.oncomplete=ok;tx.onerror=()=>fail(tx.error);});
  }catch{/* Private browsing or unavailable storage: play without caching. */}
}
export async function cachedRom(){
  try{
    const db=await romDb();
    const raw=await new Promise(ok=>{const req=db.transaction('rom').objectStore('rom').get('base');req.onsuccess=()=>ok(req.result??null);req.onerror=()=>ok(null);});
    return raw?await validateRom(raw):null;
  }catch{return null;}
}
export async function forgetRom(){
  try{
    const db=await romDb();
    await new Promise((ok,fail)=>{const tx=db.transaction('rom','readwrite');tx.objectStore('rom').delete('base');tx.oncomplete=ok;tx.onerror=()=>fail(tx.error);});
  }catch{/* Private browsing or unavailable storage. */}
}

// Only local dev servers and packaged desktop shells look up a local ROM.
// Public web builds never request or host a ROM; players choose their own file.
export async function fetchDefaultRom({baseUrl=location.href,fetchImpl=fetch,timeoutMs}={}){
  const base=new URL(baseUrl);
  const isPackaged=base.protocol==='goku:';
  const isLoopback=['localhost','127.0.0.1','[::1]'].includes(base.hostname);
  if(!isPackaged&&!isLoopback)return null;
  const urls=isPackaged?[new URL(defaultRomPath,base)]:[new URL('/local-rom',base),new URL(defaultRomPath,base)];
  const timeout=timeoutMs??(isPackaged?60000:30000);
  for(const url of urls){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
    try{
      const response=await fetchImpl(url.href,{signal:controller.signal,cache:'no-store'});
      if(!response.ok)continue;
      const bytes=await validateRom(await response.arrayBuffer());
      return {bytes,url:url.href};
    }catch{/* Try the next local candidate, then offer the file chooser. */}
    finally{clearTimeout(timer);}
  }
  return null;
}
