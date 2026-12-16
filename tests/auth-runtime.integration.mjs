// Real SQLite + Web Crypto. No provider is called; e-mail sign-in is retired.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {build} from 'esbuild';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const project=path.resolve(import.meta.dirname,'..');
const outfile=path.join(project,'.local-build/auth-runtime-test.mjs');
mkdirSync(path.dirname(outfile),{recursive:true});
await build({entryPoints:['lib/auth-runtime.ts'],outfile,bundle:true,platform:'node',format:'esm'});
const auth=await import(pathToFileURL(outfile));
const workerFile=path.join(project,'.local-build/auth-worker-test.mjs');
await build({entryPoints:['build/worker.ts'],outfile:workerFile,bundle:true,platform:'node',format:'esm',define:{'import.meta.env.DEV':'false'},plugins:[{name:'isolated-worker-dependencies',setup(builder){
 builder.onResolve({filter:/^(vinext\/server\/fetch-handler|\.\.\/lib\/(operations|browser-session-do))$/},args=>({path:args.path,namespace:'worker-fixture'}));
 builder.onLoad({filter:/.*/,namespace:'worker-fixture'},args=>({loader:'js',contents:args.path==='vinext/server/fetch-handler'?'export default {fetch:async request=>Response.json({id:request.headers.get("x-braand-identity-id"),email:request.headers.get("x-braand-identity-email"),legacy:request.headers.get("oai-authenticated-user-id")})}':args.path.endsWith('operations')?'export async function raiseOperationalAlert(){}export async function resolveOperationalAlert(){}':'export class BrowserSession{}'}));
}}]});
const worker=(await import(pathToFileURL(workerFile))).default;
const sql=new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+file,'utf8'));
function statement(query,args=[]){return {bind(...values){return statement(query,values);},async first(){return sql.prepare(query).get(...args)||null;},async run(){const result=sql.prepare(query).run(...args);return {meta:{changes:Number(result.changes)}};}};}
const env={DB:{prepare:query=>statement(query),async batch(statements){sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}}},APP_ENV:'test',APP_ORIGIN:'https://braand.test',AUTH_ENABLED:'true',AUTH_HASH_SECRET:'offline-auth-fixture-'.repeat(3),RESEND_MODE:'sandbox',RESEND_FROM:'sender@braand.test',RESEND_TEST_RECIPIENT:'owner@braand.test',RESEND_API_KEY:'offline-email-key',FREE_DAILY_CREDITS:'15'};
const now=Date.now();
let checks=0;
const check=async(name,fn)=>{await fn();console.log('PASS '+name);checks++;};
const req=(path,body,cookie='',extra={})=>new Request('https://braand.test'+path,{method:body?'POST':'GET',headers:{...(body?{origin:'https://braand.test','Content-Type':'application/x-www-form-urlencoded'}:{}),cookie,...extra},...(body?{body:new URLSearchParams(body).toString()}:{})});
const originalFetch=globalThis.fetch;const mails=[];let fail=false;
globalThis.fetch=async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');if(fail)throw new Error('provider-secret-that-must-stay-private');mails.push(JSON.parse(options.body));return Response.json({id:'offline-mail'});};
let loginCookie,browser,sessionCookie;
try {
 await check('disabled auth ignores both legacy and spoofed identity headers',async()=>{const r=await auth.authenticatedRequest(req('/',null,'',{'x-braand-identity-id':'victim','x-braand-identity-email':'victim@braand.test','oai-authenticated-user-id':'victim'}),{...env,AUTH_ENABLED:'false'});assert.equal(r.headers.get('x-braand-identity-id'),null);assert.equal(r.headers.get('oai-authenticated-user-id'),null);});
 await check('unknown auth configuration fails closed without an email',async()=>{assert.equal((await auth.handleAuth(req('/auth/sign-in'),{...env,AUTH_HASH_SECRET:''},now)).status,503);assert.equal(mails.length,0);});
 await check('legacy sign-in opens the Braand dialog rather than a separate login page',async()=>{const r=await auth.handleAuth(req('/auth/sign-in?return_to=%2F%3Fsettings%3Dbilling'),env,now);assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/?auth=sign-in&return_to=%2F%3Fsettings%3Dbilling');assert.equal(await r.text(),'');assert.equal(mails.length,0);});
 await check('dialog initialization uses a private secure same-site cookie without sending email',async()=>{const r=await auth.handleAuth(req('/auth/form?return_to=%2F%3Fview%3Dbilling'),env,now);assert.equal(r.status,200);loginCookie=r.headers.get('set-cookie').split(';')[0];browser=loginCookie.split('=')[1];assert.match(r.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Lax/);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.deepEqual(await r.json(),{authenticated:false,browser,returnTo:'/?view=billing'});assert.equal(mails.length,0);});
 await check('refreshing sign-in or opening another tab preserves the pending email browser binding',async()=>{const r=await auth.handleAuth(req('/auth/form',null,loginCookie),env,now);assert.equal(r.status,200);assert.equal(r.headers.getSetCookie().find(value=>value.startsWith('__Host-braand_login=')).split(';')[0],loginCookie);assert.equal(mails.length,0);});
 await check('cross-origin posts and oversized chunked forms are refused before any work',async()=>{assert.equal((await auth.handleAuth(req('/auth/sign-out',{scope:'all'},loginCookie,{origin:'https://evil.test'}),env,now)).status,400);const request=new Request('https://braand.test/auth/sign-out',{method:'POST',headers:{origin:env.APP_ORIGIN,'content-type':'application/x-www-form-urlencoded',cookie:loginCookie},body:new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('scope='+ 'a'.repeat(5000)));controller.close();}}),duplex:'half'});assert.equal((await auth.handleAuth(request,env,now)).status,400);});
 await check('e-mail links and passwords are retired and never send mail or create accounts',async()=>{for(const route of ['/auth/request','/auth/password','/auth/verify']){const r=await auth.handleAuth(req(route,{email:'owner@braand.test',password:'fixture-long-password-123',browser},loginCookie,{accept:'application/json'}),env,now);assert.equal(r.status,410);}assert.equal(mails.length,0);assert.equal(sql.prepare('SELECT COUNT(*) n FROM auth_users').get().n,0);});
 await check('a first verified sign-in creates the account and opens a session',async()=>{const started=await auth.startAccountSession(env,'owner@braand.test',now);assert.equal(started.created,true);sessionCookie='__Host-braand_session='+started.session;assert.equal(sql.prepare('SELECT COUNT(*) n FROM auth_sessions').get().n,1);});
 await check('an existing session skips the sign-in form, preserves its cookies and uses only a safe return path',async()=>{for(const [destination,expected] of [['/?settings=billing','/?settings=billing'],['https://evil.test/','/'],['/auth/sign-in','/'],['/?auth=sign-in&return_to=%2F','/']]){const r=await auth.handleAuth(req('/auth/sign-in?return_to='+encodeURIComponent(destination),null,sessionCookie),env,now);assert.equal(r.status,303);assert.equal(r.headers.get('location'),expected);assert.equal(r.headers.getSetCookie().length,0);assert.equal(await r.text(),'');}assert.equal(mails.length,0);});
 await check('an authenticated dialog returns the safe destination without resetting login cookies',async()=>{const r=await auth.handleAuth(req('/auth/form?return_to=%2F%3Fsettings%3Dbilling',null,sessionCookie),env,now);assert.deepEqual(await r.json(),{authenticated:true,returnTo:'/?settings=billing'});assert.equal(r.headers.getSetCookie().length,0);});
 await check('verified signup automatically grants exactly 15 credits for seven days with personal ownership',async()=>{
  const user=sql.prepare('SELECT id FROM auth_users').get(),lot=sql.prepare("SELECT * FROM credit_lots WHERE id=?").get('free:'+user.id);
  assert.equal(lot.organization_id,user.id);assert.equal(lot.source_id,user.id);assert.equal(lot.granted,1500);assert.equal(lot.balance,1500);assert.equal(lot.starts_at,now);assert.equal(lot.expires_at,now+7*86400000);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM billing_claims').get().n,1);
  assert.equal(sql.prepare('SELECT role FROM organization_members WHERE organization_id=? AND user_id=?').get(user.id,user.id).role,'owner');
  assert.equal(sql.prepare('SELECT organization_id FROM workspaces WHERE id=?').get(user.id).organization_id,user.id);
 });
 await check('a returning user is recognized; reconnecting after consumption or expiration cannot replenish or extend the welcome grant',async()=>{
  const before=sql.prepare('SELECT * FROM credit_lots').get();sql.prepare('UPDATE credit_lots SET balance=0 WHERE id=?').run(before.id);
  const later=now+8*86400000;
  assert.equal((await auth.startAccountSession(env,'owner@braand.test',later)).created,false);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM auth_users').get().n,1);
  assert.deepEqual({...sql.prepare('SELECT * FROM credit_lots').get()},{...before,balance:0});
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM billing_claims').get().n,1);
 });
 await check('private session overrides spoofed headers and preserves a stable user',async()=>{const user=await auth.sessionIdentity(new Headers({cookie:sessionCookie}),env,now);assert.equal(user.email,'owner@braand.test');const r=await auth.authenticatedRequest(req('/',null,sessionCookie,{'x-braand-identity-id':'victim','oai-authenticated-user-email':'victim@braand.test'}),env);assert.equal(r.headers.get('x-braand-identity-id'),user.userId);assert.equal(r.headers.get('oai-authenticated-user-email'),null);});
 await check('legacy authenticated sessions remain usable during cookie migration',async()=>{const token=sessionCookie.slice(sessionCookie.indexOf('=')+1),legacyName='__Host-'+['ai','ra'].join('')+'_session',legacyCookie=legacyName+'='+token;const user=await auth.sessionIdentity(new Headers({cookie:legacyCookie}),env,now);assert.equal(user.email,'owner@braand.test');const request=await auth.authenticatedRequest(req('/',null,legacyCookie),env);assert.equal(request.headers.get('x-braand-identity-id'),user.userId);});
 await check('identity sanitization preserves the complete body of authenticated mutations',async()=>{const request=await auth.authenticatedRequest(req('/api/chat',{message:'keep this body'},sessionCookie,{'x-braand-identity-id':'victim'}),env);assert.equal(request.headers.get('x-braand-identity-email'),'owner@braand.test');assert.equal(await request.text(),'message=keep+this+body');});
 await check('production Worker authenticates before routing and strips every supplied identity',async()=>{const extra={'x-braand-identity-id':'victim','x-braand-identity-email':'victim@braand.test','oai-authenticated-user-id':'victim'};let response=await worker.fetch(req('/api/workspace',null,'',extra),env,{});assert.deepEqual(await response.json(),{id:null,email:null,legacy:null});response=await worker.fetch(req('/api/workspace',null,sessionCookie,extra),env,{});assert.deepEqual(await response.json(),{id:sql.prepare('SELECT id FROM auth_users').get().id,email:'owner@braand.test',legacy:null});response=await worker.fetch(req('/api/workspace',null,sessionCookie,extra),{...env,DB:{prepare(){throw new Error('private-db-details');}}},{});assert.equal(response.status,503);assert.doesNotMatch(await response.text(),/private-db-details|victim/);});
 await check('public shell and bundled assets do not read sessions, expose identity or clear cookies during a storage outage',async()=>{
  let reads=0;const down={...env,DB:{prepare(){reads++;throw new Error('private quota details');}}};
  const spoof={'x-braand-identity-id':'victim','x-braand-identity-email':'victim@braand.test','oai-authenticated-user-id':'victim'};
  for(const path of ['/', '/?conversation=private-id', '/_next/static/chunks/app.js', '/brand/relais-logo-dark.svg', '/fonts/Manrope.ttf', '/favicon.svg', '/auth.css']){
   const response=await worker.fetch(req(path,null,sessionCookie,spoof),down,{});
   assert.equal(response.status,200,path);assert.deepEqual(await response.json(),{id:null,email:null,legacy:null});assert.equal(response.headers.get('set-cookie'),null);
  }
  assert.equal(reads,0,'static loading must not consume D1 reads');
  assert.equal((await worker.fetch(new Request('https://braand.test/',{method:'HEAD',headers:{cookie:sessionCookie,...spoof}}),down,{})).status,200);
 });
 await check('public-shell exception never applies to private routes, auth, mutations or similarly named paths',async()=>{
  const down={...env,DB:{prepare(){throw new Error('private quota details');}}};
  for(const path of ['/api/workspace','/api/resources/private-id','/auth/form','/_next/image?url=%2Fapi%2Ffiles%2Fprivate','/brand-private','/fonts/../api/workspace']){
   const response=await worker.fetch(req(path,null,sessionCookie,{'x-braand-identity-id':'victim'}),down,{});assert.equal(response.status,503,path);assert.equal(response.headers.get('cache-control'),'no-store');assert.doesNotMatch(await response.text(),/private quota details|victim/);
  }
  assert.equal((await worker.fetch(req('/',{action:'mutate'},sessionCookie),down,{})).status,503);
 });
 await check('duplicate session cookies and expired sessions are unauthenticated',async()=>{assert.equal(await auth.sessionIdentity(new Headers({cookie:sessionCookie+'; '+sessionCookie}),env,now),null);assert.equal(await auth.sessionIdentity(new Headers({cookie:sessionCookie}),env,now+604800001),null);});
 await check('logout requires confirmation POST and revokes the server-side session',async()=>{assert.equal((await auth.handleAuth(req('/auth/sign-out',null,sessionCookie),env,now)).status,200);assert.ok(await auth.sessionIdentity(new Headers({cookie:sessionCookie}),env,now));assert.equal((await auth.handleAuth(req('/auth/sign-out',{confirm:'yes'},sessionCookie,{origin:'https://evil.test'}),env,now)).status,400);assert.equal((await auth.handleAuth(req('/auth/sign-out',{confirm:'yes'},sessionCookie),env,now)).status,303);assert.equal(await auth.sessionIdentity(new Headers({cookie:sessionCookie}),env,now),null);});
 await check('open redirects and host-header poisoning are blocked',async()=>{for(const value of ['//evil.test','https://evil.test','/\\evil.test','/auth/verify'])assert.equal(auth.safeAuthReturn(value),'/');const poisoned=new Request('https://evil.test/auth/sign-in');assert.equal((await auth.handleAuth(poisoned,env,now)).status,403);});
 await check('expired auth metadata is removed, verified accounts are retained',async()=>{await auth.cleanupAuth(env,now+9*86400000);assert.equal(sql.prepare('SELECT COUNT(*) n FROM auth_rate_limits').get().n,0);assert.equal(sql.prepare('SELECT COUNT(*) n FROM auth_users').get().n,1);});
 const register=async(email,at)=>auth.startAccountSession(env,email,at);
 await check('separate welcome grants while the daily budget allows, and none once the day is full',async()=>{
  fail=false;
  for(const [index,email] of ['second@braand.test','third@braand.test'].entries()){
   const at=now+(10+index)*86400000;
   assert.equal((await register(email,at)).created,true);
   const user=sql.prepare('SELECT id FROM auth_users WHERE email=?').get(email),lots=sql.prepare('SELECT * FROM credit_lots WHERE source_id=?').all(user.id);
   assert.equal(lots.length,1);assert.equal(lots[0].balance,1500);assert.equal(lots[0].expires_at,at+7*86400000);
  }
  env.FREE_DAILY_CREDITS='0';
  assert.equal((await register('closed@braand.test',now+12*86400000)).created,true);
  const closed=sql.prepare('SELECT id FROM auth_users WHERE email=?').get('closed@braand.test');
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM credit_lots WHERE source_id=?').get(closed.id).n,0);
  const fullAt=now+13*86400000,fullDay=new Date(fullAt).toISOString().slice(0,10);
  sql.exec(`INSERT INTO billing_claims(user_id,organization_id,day,units,created_at) VALUES ('fill-full','fill-org','${fullDay}',1500,${fullAt})`);
  assert.equal((await register('full@braand.test',fullAt)).created,true);
  const full=sql.prepare('SELECT id FROM auth_users WHERE email=?').get('full@braand.test');
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM credit_lots WHERE source_id=?').get(full.id).n,0);
  env.FREE_DAILY_CREDITS=undefined;
  assert.equal((await register('unlimited@braand.test',fullAt)).created,true);
  const unlimited=sql.prepare('SELECT id FROM auth_users WHERE email=?').get('unlimited@braand.test');
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM credit_lots WHERE source_id=?').get(unlimited.id).n,1);
  env.FREE_DAILY_CREDITS='15';
  sql.exec(`DELETE FROM billing_claims WHERE user_id='fill-full'`);
 });
 await check('a failed wallet insertion rolls back account creation and can be retried',async()=>{
  const before=sql.prepare('SELECT COUNT(*) n FROM auth_users').get().n;
  sql.exec("CREATE TRIGGER fixture_fail_welcome BEFORE INSERT ON credit_lots BEGIN SELECT RAISE(ABORT,'fixture storage failure'); END");
  await assert.rejects(()=>register('retry@braand.test',now+12*86400000));
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM auth_users').get().n,before);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM billing_claims WHERE user_id NOT IN (SELECT id FROM auth_users)").get().n,0);
  sql.exec('DROP TRIGGER fixture_fail_welcome');
  assert.equal((await register('retry@braand.test',now+12*86400000+60001)).created,true);
  const user=sql.prepare('SELECT id FROM auth_users WHERE email=?').get('retry@braand.test');
  assert.equal(sql.prepare('SELECT balance FROM credit_lots WHERE source_id=?').get(user.id).balance,1500);
 });
 await check('an active session slides once a day, stays capped at 90 days and every device can be signed out at once',async()=>{
  const user=sql.prepare("SELECT id FROM auth_users ORDER BY created_at LIMIT 1").get();assert.ok(user);
  const b64=bytes=>Buffer.from(bytes).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.AUTH_HASH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mint=async (created,expires=created+auth.SESSION_TTL)=>{const token=b64(crypto.getRandomValues(new Uint8Array(32)));const tokenHash=b64(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('session:'+token))));sql.prepare('INSERT INTO auth_sessions(token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)').run(tokenHash,user.id,expires,created);return '__Host-braand_session='+token;};
  const first=await mint(now),second=await mint(now);
  const fresh=await auth.authenticateRequest(req('/api/workspace',null,first),env,now+1000);assert.equal(fresh.request.headers.get('x-braand-identity-id'),user.id);assert.equal(fresh.setCookie,null,'no renewal within the first day');
  const later=now+2*86400000,renewed=await auth.authenticateRequest(req('/api/workspace',null,first),env,later);assert.match(renewed.setCookie,/^__Host-braand_session=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800$/);
  const again=await auth.authenticateRequest(req('/api/workspace',null,first),env,later+1000);assert.equal(again.setCookie,null,'renewed at most once a day');
  const old=await mint(now-89*86400000-3600000,now+3600000);
  const capped=await auth.authenticateRequest(req('/api/workspace',null,old),env,now);assert.ok(capped.setCookie);assert.ok(Number(capped.setCookie.match(/Max-Age=(\d+)/)[1])<=86400,'never beyond 90 days after sign-in');
  const out=await auth.handleAuth(req('/auth/sign-out',{confirm:'yes',scope:'all'},first),env,now);assert.equal(out.status,303);
  for(const token of [first,second,old])assert.equal((await auth.authenticateRequest(req('/api/workspace',null,token),env,now+1000)).request.headers.get('x-braand-identity-id'),null);
 });
 await check('signup measurement is atomic, idempotent and independent from account deletion',async()=>{
  const count=()=>Number(sql.prepare("SELECT COALESCE(SUM(n),0) n FROM traffic_daily WHERE scope='app' AND key='public-v2' AND dim='signups'").get().n),before=count();
  const first=await auth.startAccountSession(env,'signup-measurement@braand.test',now);assert.equal(first.created,true);assert.equal(count(),before+1);
  await auth.startAccountSession(env,'signup-measurement@braand.test',now+1);assert.equal(count(),before+1);
  sql.prepare('DELETE FROM auth_users WHERE id=?').run(first.userId);assert.equal(count(),before+1);
 });
 await check('only authenticated administrators receive analytics exclusion; opt-out never authenticates',async()=>{
  const account=await auth.startAccountSession(env,'analytics-admin@braand.test',now),cookie='__Host-braand_session='+account.session;
  const adminEnv={...env,OPS_ADMIN_IDS:account.userId};
  const response=await worker.fetch(req('/account',null,cookie),adminEnv,{waitUntil(){}});
  assert.equal((await response.json()).id,account.userId);assert.match(response.headers.get('set-cookie'),/__Host-braand_internal_traffic=1;/);
  const member=await worker.fetch(req('/account',null,cookie+'; __Host-braand_internal_traffic=1'),env,{waitUntil(){}});
  assert.match(member.headers.get('set-cookie'),/__Host-braand_internal_traffic=;.*Max-Age=0/);
  const anonymous=await auth.authenticateRequest(req('/account',null,'__Host-braand_internal_traffic=1',{'x-braand-identity-id':account.userId}),adminEnv,now);
  assert.equal(anonymous.request.headers.get('x-braand-identity-id'),null);
 });
} finally {globalThis.fetch=originalFetch;sql.close();}
console.log(`${checks} independent authentication checks passed; zero real emails or payments.`);
