// Nix AI browser vault. Password never leaves the browser. The AES key is held
// in memory only; IndexedDB contains only authenticated ciphertext.
const DB='nix-ai-v3-pages', STORE='vault', ID='owner';
const enc=new TextEncoder(), dec=new TextDecoder();
const iterations=600000;
const fresh=()=>({chats:[],memories:[],events:[],settings:{tavilyKey:'',googleClientId:''}});
const b64=bytes=>{let s='';const a=new Uint8Array(bytes);for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)};
const un64=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
function validateEnvelope(x){if(!x||x.version!==1||x.iterations!==iterations||!Number.isSafeInteger(x.revision)||x.revision<1||typeof x.salt!=='string'||typeof x.iv!=='string'||typeof x.data!=='string'||un64(x.salt).length!==32||un64(x.iv).length!==12||un64(x.data).length<16)throw Error('Invalid encrypted Nix backup.');return x}
async function derive(password,salt){const raw=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function seal(key,salt,value,revision){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('Nix AI vault v1')},key,enc.encode(JSON.stringify(value)));return {version:1,iterations,revision,salt:b64(salt),iv:b64(iv),data:b64(data)}}
async function openEnvelope(password,envelope){validateEnvelope(envelope);const salt=un64(envelope.salt),key=await derive(password,salt);let value;try{value=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(envelope.iv),additionalData:enc.encode('Nix AI vault v1')},key,un64(envelope.data))))}catch{throw Error('Incorrect password or damaged backup.')}if(!Array.isArray(value.chats)||!Array.isArray(value.memories)||!Array.isArray(value.events))throw Error('Invalid vault content.');return {key,salt,value:{...fresh(),...value,settings:{...fresh().settings,...value.settings}}}}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(Error('Browser storage is unavailable.'));req.onblocked=()=>reject(Error('Close other Nix tabs and try again.'));})}
async function readRecord(){const db=await openDB();try{return await new Promise((resolve,reject)=>{const req=db.transaction(STORE).objectStore(STORE).get(ID);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)})}finally{db.close()}}
async function writeRecord(record,expected){const db=await openDB();try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),get=store.get(ID);let conflict=false;get.onsuccess=()=>{if((get.result?.revision||0)!==expected){conflict=true;tx.abort();return}store.put(record,ID)};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(Error(conflict?'Another tab changed this vault. Lock Nix and reopen before saving.':'Could not save encrypted vault.'));})}finally{db.close()}}
export {readRecord,validateEnvelope,derive,seal,openEnvelope};
export async function unlockVault(password,{restore=null}={}){
  if(typeof password!=='string'||password.length<12)throw Error('Use a password of at least 12 characters.');
  if(!crypto.subtle)throw Error('Nix requires HTTPS or localhost.');
  const existing=await readRecord();
  let key,salt,value,revision=existing?.revision||0;
  if(restore||existing){({key,salt,value}=await openEnvelope(password,restore||existing));}
  else{salt=crypto.getRandomValues(new Uint8Array(32));key=await derive(password,salt);value=fresh();}
  let current=existing;
  if(restore||!existing){current=await seal(key,salt,value,revision+1);await writeRecord(current,revision);revision=current.revision;}
  let queue=Promise.resolve(),locked=false;
  return {
    read(){if(locked)throw Error('Vault is locked.');return structuredClone(value)},
    update(fn){const task=queue.then(async()=>{if(locked)throw Error('Vault is locked.');const next=structuredClone(value),result=fn(next);const record=await seal(key,salt,next,revision+1);await writeRecord(record,revision);current=record;revision=record.revision;value=next;return structuredClone(result)});queue=task.catch(()=>{});return task},
    async backup(){await queue;if(locked)throw Error('Vault is locked.');return structuredClone(current)},
    lock(){locked=true;key=null;value=null;current=null}
  }
}
