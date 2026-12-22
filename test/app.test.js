import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes,scryptSync,randomUUID } from 'node:crypto';
import { createApp } from '../server.js';
import { makeArtifact } from '../private/artifacts.js';
const dir=mkdtempSync(join(tmpdir(),'nix-test-'));
const salt=randomBytes(32).toString('hex'), password='test-only-password-2026', hash=salt+':'+scryptSync(password,salt,64).toString('hex');
const origin='http://localhost:3000';
test('private workspace and encrypted history',async()=>{
  const server=createApp({PUBLIC_ORIGIN:origin,NIX_PASSWORD_HASH:hash,NIX_DATA_KEY:randomBytes(32).toString('hex'),NIX_DATA_DIR:dir}).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;
  const call=(path,method='GET',body,headers={})=>fetch(base+path,{method,redirect:'manual',headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
  try{
    assert.equal((await call('/health')).status,200);
    assert.equal((await call('/workspace')).status,302);
    assert.equal((await call('/api/state')).status,401);
    assert.equal((await call('/script.js')).status,401);
    assert.equal((await call('/api/login','POST',{password:'wrong'},{origin})).status,401);
    const login=await call('/api/login','POST',{password},{origin});
    assert.equal(login.status,200);
    const raw=login.headers.get('set-cookie');assert.ok(raw.includes('HttpOnly'));assert.ok(raw.includes('SameSite=Lax'));
    const cookie=raw.split(';')[0];const ses=await (await call('/api/session','GET',undefined,{cookie})).json();
    const headers={cookie,origin,'X-Nix-CSRF':ses.csrf};
    assert.equal((await call('/workspace','GET',undefined,{cookie})).status,200);
    assert.equal((await call('/api/memory','POST',{title:'private',text:'PRIVATE-TEST-CONTENT'},{cookie,origin})).status,403);
    assert.equal((await call('/api/memory','POST',{title:'private',text:'PRIVATE-TEST-CONTENT'},headers)).status,200);
    assert.equal(readFileSync(join(dir,'vault.enc')).includes(Buffer.from('PRIVATE-TEST-CONTENT')),false);
    const id=randomUUID();assert.equal((await call('/api/chat/'+id,'PUT',{title:'test',messages:[{role:'user',text:'hi'}]},headers)).status,200);
    const state=await (await call('/api/state','GET',undefined,{cookie})).json();assert.equal(state.chats.length,1);assert.equal(state.memories[0].text,'PRIVATE-TEST-CONTENT');assert.equal('google' in state,false);
    assert.equal((await call('/api/chat/'+id,'DELETE',undefined,headers)).status,200);
    assert.equal((await call('/api/logout','POST',{},headers)).status,200);assert.equal((await call('/api/state','GET',undefined,{cookie})).status,401);
  }finally{await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
});
test('file formats contain real PDF or Office data',async()=>{
  for(const format of ['docx','xlsx','pptx','pdf','md','txt']){
    const {data}=await makeArtifact(format,'Test document','First line\nSecond\tLine');
    assert.ok(data.length>10);
    if(['docx','xlsx','pptx'].includes(format))assert.equal(data.subarray(0,2).toString(),'PK');
    if(format==='pdf')assert.equal(data.subarray(0,4).toString(),'%PDF');
  }
});
