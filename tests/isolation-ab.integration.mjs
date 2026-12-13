// Phase 1 — isolation A/B: account B can neither list nor read anything owned by A.
// Real migrated SQLite, real server/work/memory code, every external boundary injected.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),runtime=process.env.BRAAND_TOOLCHAIN||path.join(root,'node_modules'),{build}=createRequire(path.join(runtime,'package.json'))('esbuild');

const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
for(const name of readdirSync(path.join(root,'drizzle')).filter(name=>name.endsWith('.sql')).sort())sql.exec(readFileSync(path.join(root,'drizzle',name),'utf8'));
function binding(db){function statement(query,args=[]){return {bind(...v){return statement(query,v);},async first(column){const row=db.prepare(query).get(...args);return column?row?.[column]??null:row??null;},async all(){return {results:db.prepare(query).all(...args)};},async run(){return this._run();},_run(){const r=db.prepare(query).run(...args);return {meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}};}};}return {prepare:q=>statement(q),async batch(items){db.exec('BEGIN');try{const r=items.map(x=>x._run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}};}
const env={DB:binding(sql),APP_ORIGIN:'https://braand.test'};
const fx=globalThis.__isolationTest={env,headers:new Headers()};
function as(userId,email){fx.headers=new Headers({'x-braand-identity-id':userId,'x-braand-identity-email':email});}
const output=path.join(root,'.tmp','isolation-ab-test.mjs');mkdirSync(path.dirname(output),{recursive:true});
await build({stdin:{contents:`export * as server from './lib/server.ts';export * as work from './lib/work.ts';export * as memory from './lib/agent-memory.ts';`,resolveDir:root,loader:'ts'},outfile:output,bundle:true,platform:'node',format:'esm',nodePaths:[runtime],plugins:[{name:'isolation-fixtures',setup(b){
 b.onResolve({filter:/^(cloudflare:workers|next\/headers|next\/navigation)$/},a=>({path:a.path,namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path==='cloudflare:workers'?'export const env=globalThis.__isolationTest.env;':a.path==='next/headers'?'export async function headers(){return globalThis.__isolationTest.headers;}':'export function redirect(){throw Error("Unexpected redirect");}'}));
 b.onResolve({filter:/^\.\/metering$/},a=>a.importer.endsWith('work.ts')?{path:'meter',namespace:'meter'}:null);
 b.onLoad({filter:/.*/,namespace:'meter'},()=>({contents:'export async function startRunBudget(){throw Error("Billing forbidden in this test");}export async function finishRunBudget(){throw Error("Billing forbidden in this test");}export async function reconcileOpenRouterUsage(){return;}'}));
 b.onResolve({filter:/^\.\/agent$/},()=>({path:'agent',namespace:'agent'}));
 b.onLoad({filter:/.*/,namespace:'agent'},()=>({contents:'export async function runAgent(){throw Error("Real models forbidden in this test");}'}));
}}]});
const {server,work,memory}=await import(pathToFileURL(output).href);
globalThis.fetch=async()=>{throw Error('External network forbidden');};
const now=Date.now();
as('user-a','alice@test.invalid');const A=await server.identity(new Request('https://braand.test/api/test'));
as('user-b','bob@test.invalid');const B=await server.identity(new Request('https://braand.test/api/test'));
const plan=(title)=>({objective:title,constraints:['Conserver la voix de marque'],language:'fr',timezone:'Europe/Paris',maxCredits:10,expiresAt:now+86400000,steps:[{id:'draft',title:'Préparer',instruction:'Préparer le livrable privé.',criteria:['Un texte utilisable'],dependsOn:[],maxCredits:5},{id:'review',title:'Relire',instruction:'Relire le livrable.',criteria:['Contrôles explicites'],dependsOn:['draft'],maxCredits:5}]});
const status=async(promise)=>{try{await promise;return 'allowed';}catch(error){return typeof error?.status==='number'?`${error.status}:${error.code??'no_code'}`:String(error);}};
let count=0;const check=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};

await check('B lists an empty space and can neither read nor touch A’s resources',async()=>{
 as('user-a');const conversation=await server.createResource(A.tenant,'conversation','Discussion A');const secret=await server.createResource(A.tenant,'deliverable','Livrable A',{content:'SECRET-A'},'saved');
 as('user-b');
 const listed=await server.list(B.tenant);assert.ok(!listed.some(r=>r.id===secret.id),'A’s resource leaked into B’s list');
 assert.ok((await status(server.getResource(B.tenant,secret.id))).startsWith('404:'),'A’s resource readable from B’s own space');
 assert.ok((await status(server.authorize(A.tenant,B.user.userId))).startsWith('403:'),'A’s space readable by B via authorize');
 assert.ok((await status(server.authorize(A.tenant,B.user.userId,'write'))).startsWith('403:'));
 assert.ok((await status(server.updateResource(B.tenant,secret.id,secret.version-1,{title:'Piraté'}))).startsWith('404:'));
 assert.ok((await status(server.updateResource(B.tenant,secret.id,secret.version,{title:'Piraté'}))).startsWith('404:'));
 await server.getResource(A.tenant,conversation.id); // sanity: A still reads its own resource
});

await check('B cannot see, event-read or command A’s agent work',async()=>{
 as('user-a');const conversation=await server.createResource(A.tenant,'conversation','Mandat A');const prepared=await work.prepareWork(A,conversation.id,plan('Mission A'));
 as('user-b');
 const listed=await work.listWork(B.tenant);assert.ok(!listed.items.some(item=>item.id===prepared.work.id),'A’s work listed by B');
 assert.ok((await status(work.getWork(B.tenant,prepared.work.id))).startsWith('404:'));
 assert.ok((await status(work.workEvents(B.tenant,prepared.work.id,0))).startsWith('404:'));
 assert.ok((await status(work.commandWork(B,prepared.work.id,{commandId:'11111111-1111-4111-8111-111111111111',action:'activate',version:prepared.work.version,approved:true}))).startsWith('404:'));
 const summary=await work.workSummary(B.tenant);assert.ok(!summary.items.some(item=>item.id===prepared.work.id));
 await work.getWork(A.tenant,prepared.work.id); // sanity: A still sees its own work
});

await check('inside a shared workspace B never reads A’s personal memory, only shared memory',async()=>{
 const org='org-shared',space='ws-shared';
 sql.prepare("INSERT INTO organizations(id,name,owner_id,created_at) VALUES (?,?,?,?)").run(org,'Équipe',A.user.userId,now);
 sql.prepare("INSERT INTO organization_members(organization_id,user_id,role,active) VALUES (?,?,'owner',1),(?,?,'editor',1)").run(org,A.user.userId,org,B.user.userId);
 sql.prepare("INSERT INTO workspaces(id,name,created_at,organization_id) VALUES (?,?,?,?)").run(space,'Espace partagé',now,org);
 sql.prepare("INSERT INTO members(id,workspace_id,user_id,role) VALUES (?,?,?,'owner'),(?,?,?,'editor')").run('m-a',space,A.user.userId,'m-b',space,B.user.userId);
 as('user-a');const sharedA=await server.identity(new Request('https://braand.test/api/test',{headers:{'x-braand-identity-id':A.user.userId,'x-braand-identity-email':'alice@test.invalid','x-braand-workspace':space}}));
 assert.equal(sharedA.tenant,space);
 const personal=await server.createResource(space,'knowledge','Préférence A',{scope:'user',userId:A.user.userId,content:'SECRET-A-MEMOIRE'},'saved');
 await server.createResource(space,'knowledge','Note partagée',{scope:'workspace',content:'Partagée avec l’équipe'},'saved');
 as('user-b');fx.headers=new Headers({'x-braand-identity-id':B.user.userId,'x-braand-identity-email':'bob@test.invalid'});
 const contextB=await memory.workspaceMemoryContext(space,null,B.user.userId);
 assert.ok(!JSON.stringify(contextB).includes('SECRET-A-MEMOIRE'),'A’s personal memory leaked to B');
 assert.ok(JSON.stringify(contextB).includes('Partagée avec l’équipe'),'shared memory should stay visible');
 const contextA=await memory.workspaceMemoryContext(space,null,A.user.userId);
 assert.ok(JSON.stringify(contextA).includes('SECRET-A-MEMOIRE'),'A should still see its own personal memory');
 assert.ok((await status(memory.reviseKnowledge(space,{id:personal.id,version:personal.version,title:'Volé',content:'x',source:'b@test'},B.user.userId))).startsWith('404:'));
 assert.ok((await status(memory.forgetKnowledge(space,{id:personal.id,version:personal.version},B.user.userId))).startsWith('404:'));
 assert.equal(memory.memoryVisible({scope:'user',userId:A.user.userId},null,B.user.userId),false);
});

await check('B cannot read A’s files and public file metadata carries no storage key',async()=>{
 const fid='file-a';sql.prepare("INSERT INTO files(id,workspace_id,owner_id,display_name,storage_name,size_bytes,detected_mime,status,storage_key,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(fid,A.tenant,A.user.userId,'Rapport A.pdf','secret-object','1024','application/pdf','ready','ws/'+A.tenant+'/'+fid+'/secret-object.pdf',now,now);
 as('user-b');
 assert.ok((await status(server.getFile(B.tenant,fid))).startsWith('404:'));
 const listed=await server.list(B.tenant);assert.ok(!listed.some(r=>r.id===fid));
 const own=await server.getFile(A.tenant,fid);const publicDto=JSON.stringify(own.public);
 for(const forbidden of ['storage_key','storage_name','secret-object'])assert.ok(!publicDto.includes(forbidden),'public file metadata leaks '+forbidden);
});

await check('A’s audit journal never lands in B’s workspace',async()=>{
 as('user-a');await server.auditLog(A.tenant,A.user.userId,'work.prepared','target-a');
 const leaked=sql.prepare('SELECT COUNT(*) n FROM audit WHERE workspace_id=?').get(B.tenant).n;assert.equal(leaked,0);
 as('user-b');await server.auditLog(B.tenant,B.user.userId,'work.prepared','target-b');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM audit WHERE workspace_id=? AND target=?').get(B.tenant,'target-a').n,0,'B’s journal contains A’s entry');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM audit WHERE workspace_id=? AND target=?').get(A.tenant,'target-b').n,0,'A’s journal contains B’s entry');
});

await check('nothing A created ever lands in B’s personal space (full-schema sweep)',async()=>{
 const aIds=['SECRET-A','SECRET-A-MEMOIRE','target-a','Rapport A.pdf','secret-object','Mission A','Livrable A'];
 const rows=sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>r.name);
 let scoped=0;for(const table of rows){
  const columns=sql.prepare('PRAGMA table_info("'+table+'")').all().map(c=>c.name);
  if(!columns.includes('workspace_id'))continue;scoped++;
  const dump=JSON.stringify(sql.prepare('SELECT * FROM "'+table+'" WHERE workspace_id=?').all(B.tenant));
  for(const marker of aIds)assert.ok(!dump.includes(marker),'table '+table+' in B’s space references A’s data ('+marker+')');
 }
 assert.ok(scoped>10,'expected the schema to carry workspace-scoped tables, saw '+scoped);
});
console.log(count+' isolation A/B checks passed; real schema, real code paths, no external service called.');
sql.close();
