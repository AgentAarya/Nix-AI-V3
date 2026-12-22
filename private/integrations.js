import { randomBytes,createHash } from 'node:crypto';
const timeout=()=>AbortSignal.timeout(18000);
async function json(url,options={}) {
  const res=await fetch(url,{...options,signal:timeout()});
  if(!res.ok) throw Error('External service request failed ('+res.status+').');
  return res.json();
}
export async function weather(city) {
  const geo=new URL('https://geocoding-api.open-meteo.com/v1/search'); geo.search=new URLSearchParams({name:city,count:'1',language:'en',format:'json'});
  const p=(await json(geo)).results?.[0]; if(!p) throw Error('Location not found.');
  const url=new URL('https://api.open-meteo.com/v1/forecast');url.search=new URLSearchParams({latitude:p.latitude,longitude:p.longitude,current:'temperature_2m,wind_speed_10m,weather_code',timezone:'auto'});
  const v=await json(url);return {city:p.name,country:p.country,current:v.current,units:v.current_units,source:'https://open-meteo.com/'};
}
export async function searchWeb(query,key) {
  if(!key) throw Error('Web search requires a Tavily API key.');
  const r=await json('https://api.tavily.com/search',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({query,search_depth:'basic',max_results:5})});
  return (r.results||[]).filter(x=>/^https?:\/\//i.test(x.url)).map(x=>({title:String(x.title).slice(0,250),url:x.url,text:String(x.content).slice(0,3500)}));
}
export async function extractWeb(url,key) {
  if(!key) throw Error('Website reading requires a Tavily API key.');
  const u=new URL(url); if(!['http:','https:'].includes(u.protocol)||u.username||u.password) throw Error('Use a public HTTP(S) page.');
  // No arbitrary outbound URL fetch from this server.
  const r=await json('https://api.tavily.com/extract',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({urls:[u.href],extract_depth:'basic'})});
  if(!r.results?.length) throw Error('Page could not be read.');
  return [{title:u.hostname,url:u.href,text:String(r.results[0].raw_content).slice(0,16000)}];
}
export function googleIntegration(store,origin,clientId,secret) {
  const configured=Boolean(clientId&&secret), states=new Map();
  const redirect=origin+'/api/google/callback';
  const scopes=['https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/drive.file'];
  function start(session) {
    if(!configured) throw Error('Google OAuth has not been configured.');
    const state=randomBytes(32).toString('hex'), verifier=randomBytes(48).toString('base64url');
    for(const [k,v] of states) if(v.until<Date.now()) states.delete(k);
    states.set(state,{session,verifier,until:Date.now()+600000});
    const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:'code',scope:scopes.join(' '),access_type:'offline',prompt:'consent',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
    return url.href;
  }
  async function token(params) {
    const t=await json('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({...params,client_id:clientId,client_secret:secret})});
    return {...t,expiresAt:Date.now()+Number(t.expires_in||3600)*1000};
  }
  async function callback(session,state,code) {
    const s=states.get(state); states.delete(state);
    if(!s||s.session!==session||s.until<Date.now()||typeof code!=='string') throw Error('Invalid Google authorization state.');
    const t=await token({code,code_verifier:s.verifier,redirect_uri:redirect,grant_type:'authorization_code'});
    store.update(d=>{d.google=t;}); store.event('Google connected');
  }
  async function access() {
    const g=store.read().google;if(!g) throw Error('Connect Google first.');
    if(g.expiresAt>Date.now()+60000) return g.access_token;
    if(!g.refresh_token) throw Error('Reconnect Google.');
    const t=await token({refresh_token:g.refresh_token,grant_type:'refresh_token'});
    store.update(d=>{d.google={...g,...t};});return t.access_token;
  }
  async function api(url,options={}) {return json(url,{...options,headers:{...options.headers,Authorization:'Bearer '+await access()}});}
  async function inbox(query) {
    const u=new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');u.search=new URLSearchParams({q:query||'is:unread',maxResults:'15'});
    const ids=(await api(u)).messages||[];
    return Promise.all(ids.map(async ({id})=>{
      const m=await api('https://gmail.googleapis.com/gmail/v1/users/me/messages/'+encodeURIComponent(id)+'?format=full');
      const headers=m.payload?.headers||[], get=name=>headers.find(x=>x.name.toLowerCase()===name)?.value||'';
      const collect=p=>p?.mimeType==='text/plain'&&p.body?.data?Buffer.from(p.body.data,'base64url').toString('utf8'):(p?.parts||[]).map(collect).join('\n');
      return {id,title:get('subject'),from:get('from'),date:get('date'),text:(collect(m.payload)||m.snippet||'').slice(0,4000),url:'https://mail.google.com/mail/u/0/#all/'+id};
    }));
  }
  async function createDoc(title,content) {
    const headers={'Content-Type':'application/json'};
    const d=await api('https://docs.googleapis.com/v1/documents',{method:'POST',headers,body:JSON.stringify({title})});
    await api('https://docs.googleapis.com/v1/documents/'+encodeURIComponent(d.documentId)+':batchUpdate',{method:'POST',headers,body:JSON.stringify({requests:[{insertText:{location:{index:1},text:content}}]})});
    store.event('Google document created');return {url:'https://docs.google.com/document/d/'+d.documentId+'/edit',title};
  }
  async function disconnect() {
    const g=store.read().google;
    if(g) {const r=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token:g.refresh_token||g.access_token}),signal:timeout()});if(!r.ok&&r.status!==400)throw Error('Could not revoke Google access. Revoke manually in your Google account.');}
    store.update(d=>{d.google=null;});store.event('Google disconnected');
  }
  return {configured,start,callback,inbox,createDoc,disconnect};
}
