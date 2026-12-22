import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname,join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { security } from './private/security.js';
import { createStore, selectMemory } from './private/store.js';
import { weather,searchWeb,extractWeb,googleIntegration } from './private/integrations.js';
import { makeArtifact,readPdf } from './private/artifacts.js';

const root=dirname(fileURLToPath(import.meta.url));
export function createApp(env=process.env) {
  const origin=new URL(env.PUBLIC_ORIGIN||'http://localhost:3000').origin;
  const secure=origin.startsWith('https:');
  if(!secure&&!['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)) throw Error('HTTPS is required outside localhost.');
  if(!env.NIX_PASSWORD_HASH)throw Error('Missing private password. Run npm run setup.');
  const auth=security({hash:env.NIX_PASSWORD_HASH,origin,secure});
  const vault=createStore(env.NIX_DATA_DIR||join(root,'data'),env.NIX_DATA_KEY);
  vault.read(); // Fail closed if the encryption key is wrong.
  const google=googleIntegration(vault,origin,env.GOOGLE_CLIENT_ID,env.GOOGLE_CLIENT_SECRET);
  const app=express();app.disable('x-powered-by');
  app.use((req,res,next)=>{
    res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), geolocation=()'});
    if(secure)res.set('Strict-Transport-Security','max-age=31536000');
    next();
  });
  app.use((req,res,next)=>req.path==='/api/pdf'?next():express.json({limit:'1mb'})(req,res,next));
  const file=(res,name)=>res.sendFile(join(root,'public',name));
  const loginCsp="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
  const workspaceCsp="default-src 'self'; script-src 'self' https://js.puter.com https://*.puter.com; style-src 'self' 'unsafe-inline'; connect-src 'self' https: wss:; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; frame-src https://*.puter.com https://puter.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
  app.get('/health',(_,res)=>res.json({status:'ok',app:'Nix AI'}));
  app.get('/',(req,res)=>{if(auth.session(req))return res.redirect('/workspace');res.set('Content-Security-Policy',loginCsp);file(res,'index.html');});
  app.get('/style.css',(_,res)=>file(res,'style.css'));
  app.get('/login.js',(_,res)=>file(res,'login.js'));
  app.get('/vendor/lenis.js',(_,res)=>res.sendFile(join(root,'node_modules/lenis/dist/lenis.min.js')));
  app.post('/api/login',auth.login);
  app.get(['/workspace','/admin'],(req,res)=>{if(!auth.session(req))return res.redirect('/');res.set('Content-Security-Policy',workspaceCsp);file(res,'workspace.html');});
  app.get('/script.js',auth.requireAuth,(_,res)=>file(res,'script.js'));
  app.get('/vendor/marked.js',auth.requireAuth,(_,res)=>res.sendFile(join(root,'node_modules/marked/lib/marked.umd.js')));
  app.get('/vendor/purify.js',auth.requireAuth,(_,res)=>res.sendFile(join(root,'node_modules/dompurify/dist/purify.min.js')));
  app.use('/api',auth.requireAuth);
  app.use('/api',(req,res,next)=>['GET','HEAD'].includes(req.method)?next():auth.csrf(req,res,next));
  app.get('/api/session',(req,res)=>res.json({csrf:req.nix.csrf,model:env.NIX_MODEL||'gemini-3.5-flash-lite',web:Boolean(env.TAVILY_API_KEY),googleConfigured:google.configured,googleConnected:Boolean(vault.read().google)}));
  app.post('/api/logout',auth.logout);app.post('/api/revoke-sessions',auth.revoke);
  app.get('/api/state',(_,res)=>{const {chats,memories,events}=vault.read();res.json({chats,memories,events});});
  app.put('/api/chat/:id',(req,res)=>{
    const id=req.params.id, chat=req.body;
    if(!/^[a-f0-9-]{36}$/i.test(id)||typeof chat.title!=='string'||!Array.isArray(chat.messages)||chat.messages.length>2000)return res.status(400).json({error:'Invalid conversation.'});
    const messages=chat.messages.map(m=>({role:m.role,text:m.text,sources:Array.isArray(m.sources)?m.sources.filter(s=>typeof s.title==='string'&&typeof s.url==='string'&&/^https?:\/\//i.test(s.url)).slice(0,8).map(s=>({title:s.title.slice(0,250),url:s.url.slice(0,2000)})):[]}));
    if(messages.some(m=>!['user','assistant'].includes(m.role)||typeof m.text!=='string'||m.text.length>120000))return res.status(400).json({error:'Invalid messages.'});
    const result={id,title:chat.title.slice(0,120),messages,updated:new Date().toISOString()};
    vault.update(d=>{d.chats=d.chats.filter(c=>c.id!==id);d.chats.unshift(result);});res.json(result);
  });
  app.delete('/api/chat/:id',(req,res)=>{vault.update(d=>{d.chats=d.chats.filter(c=>c.id!==req.params.id);});res.json({ok:true});});
  app.post('/api/memory',(req,res)=>{
    const {title,text,priority}=req.body;if(typeof title!=='string'||typeof text!=='string'||!title.trim()||!text.trim()||text.length>40000)return res.status(400).json({error:'Enter a title and memory (under 40,000 characters).'});
    const m={id:randomUUID(),title:title.trim().slice(0,180),text:text.trim(),priority:!!priority,at:new Date().toISOString()};vault.update(d=>d.memories.unshift(m));res.json(m);
  });
  app.delete('/api/memory/:id',(req,res)=>{vault.update(d=>{d.memories=d.memories.filter(m=>m.id!==req.params.id);});res.json({ok:true});});
  app.post('/api/memory/select',(req,res)=>{if(typeof req.body.query!=='string')return res.status(400).json({error:'Query required.'});res.json(selectMemory(vault.read().memories,req.body.query));});
  app.post('/api/weather',async(req,res)=>res.json(await weather(String(req.body.city||'Bangalore').slice(0,100))));
  app.post('/api/web',async(req,res)=>{const q=String(req.body.query||'').trim().slice(0,1500);if(!q)return res.status(400).json({error:'Search query required.'});res.json(await searchWeb(q,env.TAVILY_API_KEY));});
  app.post('/api/read-web',async(req,res)=>res.json(await extractWeb(String(req.body.url||''),env.TAVILY_API_KEY)));
  app.get('/api/google/start',(req,res)=>res.redirect(google.start(req.nix.token)));
  app.get('/api/google/callback',async(req,res)=>{try{await google.callback(req.nix.token,req.query.state,req.query.code);res.redirect('/workspace?google=connected');}catch{res.redirect('/workspace?google=failed');}});
  app.post('/api/google/disconnect',async(_,res)=>{await google.disconnect();res.json({ok:true});});
  app.post('/api/google/inbox',async(req,res)=>res.json(await google.inbox(String(req.body.query||'is:unread').slice(0,200))));
  app.post('/api/google/doc',async(req,res)=>{
    const {title,content}=req.body;if(typeof title!=='string'||typeof content!=='string'||!title.trim()||!content.trim()||content.length>100000)return res.status(400).json({error:'Title and document text required.'});
    res.json(await google.createDoc(title.slice(0,120),content));
  });
  app.post('/api/artifact',async(req,res)=>{
    const {format,title,content}=req.body;if(typeof title!=='string'||typeof content!=='string'||content.length>100000||!content.trim())return res.status(400).json({error:'Document content required.'});
    const {data,type}=await makeArtifact(format,title.slice(0,120),content);
    const name=title.replace(/[^a-zA-Z0-9 _-]/g,'').slice(0,60)||'Nix-document';
    res.type(type).attachment(name+'.'+format).send(data);
  });
  app.post('/api/pdf',express.json({limit:'12mb'}),async(req,res)=>res.json({text:await readPdf(String(req.body.data||''))}));
  app.use((_,res)=>res.status(404).json({error:'Not found.'}));
  app.use((err,req,res,next)=>{if(res.headersSent)return next(err);console.error('Nix request failed:',err.name);res.status(err.status===413?413:err.status===400?400:502).json({error:err.status===413?'Request too large.':err.status===400?'Invalid request.':'Request could not be completed. Check service configuration and try again.'});});
  return app;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  try{const port=Number(process.env.PORT||3000), host=process.env.HOST||'127.0.0.1';createApp().listen(port,host,()=>console.log('Nix AI is ready at '+(process.env.PUBLIC_ORIGIN||'http://localhost:'+port)));}catch(e){console.error(e.message);process.exit(1);}
}
