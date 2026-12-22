import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export function security({hash, origin, secure}) {
  const [salt, digest] = hash.split(':');
  if (!/^[a-f0-9]{64}$/i.test(salt || '') || !/^[a-f0-9]{128}$/i.test(digest || '')) throw Error('Invalid NIX_PASSWORD_HASH. Run npm run setup.');
  const sessions = new Map(), attempts = new Map();
  const ttl = 8*60*60*1000;
  const cookieName = secure ? '__Host-nix' : 'nix_session';
  const options = { httpOnly:true, secure, sameSite:'lax', path:'/', maxAge:ttl };
  function session(req) {
    const token = req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    const s = sessions.get(token);
    if (!s || s.expires < Date.now()) { if(token) sessions.delete(token); return null; }
    return {token,...s};
  }
  function requireAuth(req,res,next) {
    const s=session(req); if(!s) return res.status(401).json({error:'Unlock Nix to continue.'});
    req.nix=s; next();
  }
  // Same-origin only; use explicit header on every authenticated mutation.
  function csrf(req,res,next) {
    if (req.headers.origin !== origin || req.headers['x-nix-csrf'] !== req.nix.csrf) return res.status(403).json({error:'Invalid request origin or session.'});
    next();
  }
  async function login(req,res) {
    if(req.headers.origin !== origin) return res.status(403).json({error:'Invalid request origin.'});
    const pwd=req.body?.password;
    if(typeof pwd!=='string'||pwd.length>1024) return res.status(400).json({error:'Enter your password.'});
    const now=Date.now(), keys=['all',req.ip];
    for(const key of keys) {
      const entry=attempts.get(key);
      if(entry && entry.until>now && entry.count >= (key==='all'?30:5)) {
        return res.status(429).json({error:'Too many attempts. Try again in 15 minutes.'});
      }
    }
    for(const key of keys){const old=attempts.get(key); attempts.set(key,old&&old.until>now?{...old,count:old.count+1}:{until:now+900000,count:1});}
    const actual=await derive(pwd,salt,64);
    if(!timingSafeEqual(actual,Buffer.from(digest,'hex'))) return res.status(401).json({error:'Incorrect access key.'});
    const previous=session(req); if(previous) sessions.delete(previous.token);
    attempts.delete(req.ip);
    const token=randomBytes(32).toString('hex'), csrfToken=randomBytes(32).toString('hex');
    sessions.set(token,{csrf:csrfToken,expires:now+ttl}); res.cookie(cookieName,token,options).json({ok:true});
  }
  function logout(req,res) {sessions.delete(req.nix.token); res.clearCookie(cookieName,{httpOnly:true,secure,sameSite:'lax',path:'/'}).json({ok:true});}
  function revoke(req,res) {sessions.clear(); res.clearCookie(cookieName,{httpOnly:true,secure,sameSite:'lax',path:'/'}).json({ok:true});}
  const timer=setInterval(()=>{const now=Date.now(); for(const [k,v] of sessions) if(v.expires<now)sessions.delete(k); for(const [k,v] of attempts) if(v.until<now)attempts.delete(k);},60000); timer.unref();
  return {session,requireAuth,csrf,login,logout,revoke};
}
