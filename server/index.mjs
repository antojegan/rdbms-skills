import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { openDatabase, importConfiguredRoster } from './database.mjs';
import app from '../dist/server/index.js';

const origin = new URL(process.env.APP_URL || 'http://localhost:3000').origin;
const usingHttps = origin.startsWith('https:');
const redirectUri = origin+'/auth/google/callback';
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
if (!adminEmail) throw new Error('Set ADMIN_EMAIL.');
if (!usingHttps && !['localhost','127.0.0.1'].includes(new URL(origin).hostname)) throw new Error('Use an HTTPS APP_URL in production.');
const google = clientId && clientSecret ? new OAuth2Client(clientId,clientSecret,redirectUri) : null;
const {sqlite,db} = openDatabase(process.env.DATABASE_PATH || './data/rdbms.sqlite');
importConfiguredRoster(sqlite,process.env.STUDENT_ROSTER_JSON,adminEmail);
const sessionName = usingHttps?'__Host-rdbms-session':'rdbms-session';
const stateName = usingHttps?'__Host-rdbms-oauth':'rdbms-oauth';
const random = () => randomBytes(32).toString('base64url');
const hash = value => createHash('sha256').update(value).digest('hex');
const tokenFormat = /^[A-Za-z0-9_-]{43}$/;
const equal = (a,b) => typeof a==='string' && typeof b==='string' &&
  tokenFormat.test(a) && tokenFormat.test(b) && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const allowed = email => email===adminEmail || Boolean(sqlite.prepare('SELECT 1 FROM students WHERE email=?').get(email));
function cookie(name,value,age) {
  return name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(usingHttps?'; Secure':'');
}
function redirect(location,cookies=[]) {
  const headers=new Headers({location,'cache-control':'no-store'});
  for(const value of cookies) headers.append('Set-Cookie',value);
  return new Response(null,{status:303,headers});
}
function login(message='Use your approved Google email address.') {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>RDBMS Skills</title>
<style>body{background:#fff;color:#141414;font:1rem system-ui;margin:0}main{max-width:29rem;margin:14vh auto;padding:2rem;border:1px solid #ddd;border-top:5px solid #f05a24;border-radius:12px}a{display:inline-block;background:#f05a24;color:#141414;border-radius:6px;padding:.7rem 1rem;font-weight:700;text-decoration:none}</style><main><h1>RDBMS Skills</h1><p>${message}</p><a href="/auth/google">Sign in with Google</a></main></html>`,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});
}
function readCookies(header='') {
  return Object.fromEntries(header.split(';').map(part=>part.trim().split('=',2)).filter(parts=>parts.length===2));
}
async function route(request,body) {
  const url=new URL(request.url,origin);
  const path=url.pathname;
  const cookies=readCookies(request.headers.cookie);
  if (path==='/health' && request.method==='GET') return new Response('ok');
  if (!google && (path==='/' || path.startsWith('/auth/'))) {
    return new Response('RDBMS Skills is online. Google sign-in setup is pending.', {status:503,headers:{'cache-control':'no-store','content-type':'text/plain; charset=utf-8'}});
  }
  if (path==='/auth/google' && request.method==='GET') {
    const state=random(),nonce=random(),verifier=random();
    const destination=google.generateAuthUrl({scope:['openid','email'],state,nonce,prompt:'select_account',
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
    return redirect(destination,[cookie(stateName,[state,nonce,verifier].join('.'),600)]);
  }
  if (path==='/auth/google/callback' && request.method==='GET') {
    const [state,nonce,verifier]=(cookies[stateName]||'').split('.');
    const clear=cookie(stateName,'',0);
    const code=url.searchParams.get('code');
    if (!equal(state,url.searchParams.get('state')) || !code || !tokenFormat.test(nonce||'') || !tokenFormat.test(verifier||'')) return redirect('/?signin=retry',[clear]);
    try {
      const {tokens}=await google.getToken({code,codeVerifier:verifier});
      const ticket=await google.verifyIdToken({idToken:tokens.id_token,audience:clientId});
      const account=ticket.getPayload();
      const email=account?.email?.trim().toLowerCase();
      if (!account?.email_verified || !account.sub || !equal(account.nonce,nonce) || !email || !allowed(email)) return redirect('/?signin=denied',[clear]);
      const token=random(),age=60*60*24*7;
      sqlite.prepare('DELETE FROM auth_sessions WHERE expires_at<=?').run(Date.now());
      sqlite.prepare('INSERT INTO auth_sessions VALUES (?,?,?,?)').run(hash(token),account.sub,email,Date.now()+age*1000);
      return redirect('/',[clear,cookie(sessionName,token,age)]);
    } catch {
      return redirect('/?signin=retry',[clear]);
    }
  }
  const token=cookies[sessionName]||'';
  const session=tokenFormat.test(token) ? sqlite.prepare('SELECT * FROM auth_sessions WHERE token_hash=? AND expires_at>?').get(hash(token),Date.now()) : null;
  if (path==='/auth/logout' && request.method==='POST') {
    if (request.headers.origin!==origin) return new Response('Access denied',{status:403});
    if (session) sqlite.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(hash(token));
    return redirect('/',[cookie(sessionName,'',0)]);
  }
  if (!session || !allowed(session.email)) {
    if (path==='/' && request.method==='GET') {
      const status=url.searchParams.get('signin');
      return login(status==='denied'?'This Google account is not on the approved roster.':status==='retry'?'Sign-in did not complete. Please try again.':undefined);
    }
    return Response.json({error:'Sign in with an approved Google account.'},{status:401});
  }
  const forwarded=new Headers();
  for (const name of ['origin','content-type']) if(request.headers[name]) forwarded.set(name,request.headers[name]);
  forwarded.set('oai-authenticated-user-email',session.email);
  forwarded.set('oai-authenticated-user-id',session.user_id);
  return app.fetch(new Request(origin+path+url.search,{method:request.method,headers:forwarded,body}),{DB:db,ADMIN_EMAIL:adminEmail});
}
createServer(async (request,response)=>{
  try {
    let body;
    if (!['GET','HEAD'].includes(request.method)) {
      const chunks=[];
      let length=0;
      for await (const chunk of request) {
        length+=chunk.length;
        if (length>65536) {response.writeHead(413).end();return;}
        chunks.push(chunk);
      }
      body=Buffer.concat(chunks);
    }
    const result=await route(request,body);
    for(const [key,value] of result.headers) if(key!=='set-cookie') response.setHeader(key,value);
    const cookies=result.headers.getSetCookie();
    if(cookies.length) response.setHeader('Set-Cookie',cookies);
    response.setHeader('X-Content-Type-Options','nosniff');
    response.writeHead(result.status);
    response.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error(error.message);
    if (!response.headersSent) response.writeHead(500,{'content-type':'text/plain'});
    response.end('Server error.');
  }
}).listen(Number(process.env.PORT || 3000),'0.0.0.0');
