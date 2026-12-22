import {weather,tavily,inbox,createDoc,connectedGoogle,disconnectGoogle,clearGoogle} from './integrations.js';
export function createApi(vault){
 const select=(memories,query)=>{const words=(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]).filter(w=>!['the','and','for','what','how','with','this'].includes(w));return memories.map(m=>({m,score:words.reduce((n,w)=>n+((m.title+' '+m.text).toLowerCase().includes(w)?1:0),0)})).filter(x=>x.score>0||x.m.priority).sort((a,b)=>b.score-a.score).slice(0,8).map(x=>x.m)};
 return async function api(path,method='GET',body={}){
  const data=vault.read();
  if(path==='/api/session')return {model:'gemini-3.5-flash-lite',web:!!data.settings.tavilyKey,googleConfigured:!!data.settings.googleClientId,googleConnected:connectedGoogle()};
  if(path==='/api/state')return {chats:data.chats,memories:data.memories,events:data.events};
  if(path==='/api/settings')return vault.update(d=>{d.settings={...d.settings,...body};return true});
  if(path==='/api/memory/select')return select(data.memories,body.query);
  if(path==='/api/memory'&&method==='POST')return vault.update(d=>{const title=String(body.title||'').trim().slice(0,160),text=String(body.text||'').trim().slice(0,40000);if(!title||!text)throw Error('Title and memory are required.');const m={id:crypto.randomUUID(),title,text,priority:!!body.priority};d.memories.unshift(m);return m});
  if(path.startsWith('/api/memory/')&&method==='DELETE')return vault.update(d=>{d.memories=d.memories.filter(m=>m.id!==path.split('/').at(-1));return true});
  if(path.startsWith('/api/chat/'))return vault.update(d=>{const id=path.split('/').at(-1);d.chats=d.chats.filter(c=>c.id!==id);if(method==='DELETE')return true;const saved={...body,id,updated:new Date().toISOString()};d.chats.unshift(saved);return saved});
  if(path==='/api/web'||path==='/api/read-web')return tavily(data.settings.tavilyKey,body.query,body.url);
  if(path==='/api/weather')return weather(body.city);
  if(path==='/api/google/inbox')return inbox(body.query);
  if(path==='/api/google/doc')return createDoc(body.title,body.content);
  if(path==='/api/google/disconnect'){await disconnectGoogle();return true}
  if(path==='/api/logout'||path==='/api/revoke-sessions'){clearGoogle();vault.lock();return true}
  throw Error('This operation requires the original Node.js backend.');
 }
}
