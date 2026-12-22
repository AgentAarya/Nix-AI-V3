import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
export function createStore(directory,keyHex) {
  if(!/^[a-f0-9]{64}$/i.test(keyHex||'')) throw Error('Missing or invalid NIX_DATA_KEY. Run npm run setup.');
  const key=Buffer.from(keyHex,'hex'), file=join(directory,'vault.enc');
  mkdirSync(directory,{recursive:true,mode:0o700});
  const initial=()=>({memories:[],chats:[],google:null,events:[]});
  function read() {
    if(!existsSync(file)) return initial();
    const data=readFileSync(file), decipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
    decipher.setAuthTag(data.subarray(12,28));
    return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString('utf8'));
  }
  function write(value) {
    const nonce=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,nonce);
    const body=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
    writeFileSync(file+'.tmp',Buffer.concat([nonce,cipher.getAuthTag(),body]),{mode:0o600});
    renameSync(file+'.tmp',file);
  }
  const update=fn=>{const data=read(); const result=fn(data); write(data); return result;};
  const event=(type)=>update(data=>{data.events.unshift({type,at:new Date().toISOString()});data.events=data.events.slice(0,200);});
  return {read,update,event};
}
export function selectMemory(memories,query) {
  const words=(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]).filter(w=>!['the','and','for','what','how','with','this'].includes(w));
  return memories.map(m=>({m,score:words.reduce((n,w)=>n+((m.title+' '+m.text).toLowerCase().includes(w)?1:0),0)}))
    .filter(x=>x.score>0||x.m.priority).sort((a,b)=>b.score-a.score).slice(0,8).map(x=>x.m);
}
