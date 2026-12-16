// B-06 single-proposal settlement: FAILED/CANCELLED fal terminals refund the
// hold exactly once instead of polling forever, and an uncertain submission
// older than the grace age is refunded by the reconciliation sweep. Real
// billing + SQLite; only the fal HTTP boundary and unrelated services fake.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root=path.resolve(import.meta.dirname,'..');
const {build}=createRequire(path.join(root,'node_modules/package.json'))('esbuild');
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(path.join(root,'drizzle')).filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync(path.join(root,'drizzle',f),'utf8'));
function statement(query,args=[]){return {bind(...v){return statement(query,v);},async first(column){const r=sql.prepare(query).get(...args);return column?r?.[column]??null:r??null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return this._run();},_run(){const r=sql.prepare(query).run(...args);return {meta:{changes:Number(r.changes)}};}};}
const DB={prepare:q=>statement(q),async batch(ss){sql.exec('BEGIN');try{const rows=ss.map(s=>s._run());sql.exec('COMMIT');return rows;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const now=Date.now(),catalog=[{id:'google/nano-banana-2.1',name:'Image A',kind:'image',credits:10,costCeilingXaf:30,verifiedAt:new Date(now).toISOString(),inputSchema:{type:'object'},description:'image',tasks:['image']}];
const f={env:{DB,FAL_KEY:'fal-test',FAL_CATALOG_JSON:JSON.stringify(catalog)},resources:new Map(),audits:[]};
globalThis.__mediaJobsFixture=f;
const out=path.join(root,'.local-build/media-jobs-test.mjs');mkdirSync(path.dirname(out),{recursive:true});
await build({entryPoints:[path.join(root,'lib/media-jobs.ts')],outfile:out,bundle:true,platform:'node',format:'esm',logLevel:'error',nodePaths:[path.join(root,'node_modules')],plugins:[{name:'fixture',setup(b){
 b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'cloudflare',namespace:'fx'}));
 b.onResolve({filter:/^\.\/(server|media-assets|work|media-plans)$/},a=>({path:a.path.slice(2),namespace:'fx'}));
 b.onLoad({filter:/.*/,namespace:'fx'},a=>({loader:'js',contents:{
  server:`const f=globalThis.__mediaJobsFixture;let n=0;
   export const config=()=>f.env;export const db=()=>f.env.DB;export const uid=()=>'uid-'+(++n);
   export async function unseal(){throw Error('no meta');}
   export async function authorize(){return {role:'owner'};}
   export async function identity(){throw Error('no identity in fixture');}
   export function failure(e){throw e;}
   export async function auditLog(tenant,actor,action,target,detail){f.audits.push({tenant,actor,action,target,detail});}
   export async function getResource(t,id){const r=f.resources.get(id);if(!r)throw Error('missing '+id);return structuredClone(r);}
   export async function createResource(tenant,kind,title,data,status){const id='res-'+(++n);const r={id,workspace_id:tenant,kind,title,data,status,version:1,created_at:0,updated_at:0};f.resources.set(id,r);return structuredClone(r);}
   export async function updateResource(t,id,version,patch){const r=f.resources.get(id);Object.assign(r,patch.data?{data:patch.data}:{},patch.status?{status:patch.status}:{});r.version++;return structuredClone(r);}`,
  'media-assets':`export async function persistMedia(){}`,
  work:`export async function wakeWorkForResource(){}`,
  'media-plans':`export async function advanceMediaPlans(){return {checked:0};}`,
  cloudflare:`export const env=globalThis.__mediaJobsFixture.env;`,
 }[a.path]}));
}}]});
const jobs=await import(pathToFileURL(out).href);

sql.prepare('INSERT INTO organizations VALUES (?,?,?,?)').run('org','Org','user',now);
sql.prepare('INSERT INTO workspaces(id,name,created_at,organization_id) VALUES (?,?,?,?)').run('ws','Space',now,'org');
// Wallet: 20 credits. Hold 10 for a generation fal will report FAILED.
sql.prepare('INSERT INTO credit_lots(id,organization_id,source,source_id,granted,balance,starts_at,created_at) VALUES (?,?,?,?,?,?,?,?)').run('lot-1','org','topup','order-1',2000,2000,now-1000,now-1000);
sql.prepare('INSERT INTO credit_holds(id,organization_id,workspace_id,actor,reference,units,created_at) VALUES (?,?,?,?,?,?,?)').run('hold-1','org','ws','user','media:op-1',1000,now);
f.resources.set('prop-1',{id:'prop-1',workspace_id:'ws',kind:'proposal',title:'Visuel',data:{kind:'media'},status:'generating',version:2,created_at:now,updated_at:now});
sql.prepare('INSERT INTO resources(id,workspace_id,kind,title,data,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').run('prop-1','ws','proposal','Visuel','{"kind":"media"}','generating',now,now);
sql.prepare("INSERT INTO operations(id,workspace_id,resource_id,status,amount,detail,external_id,created_at,updated_at) VALUES (?,?,?,'waiting_external',?,?,?,?,?)").run('op-1','ws','prop-1',10,JSON.stringify({model:'google/nano-banana-2.1',holdId:'hold-1'}),'req-failed',now,now);
sql.prepare("INSERT INTO provider_usage(id,organization_id,workspace_id,run_id,hold_id,provider,role,request_id,rate,usage,status,created_at) VALUES ('fal:op-1','org','ws','op-1','hold-1','fal','creative','req-failed','{}','{}','unknown',?)").run(now);

let falStatus='IN_PROGRESS';
globalThis.fetch=async(url)=>{
 const href=String(url);assert.ok(href.startsWith('https://queue.fal.run/'),'only fal is called: '+href);
 if(href.endsWith('/status'))return Response.json({status:falStatus});
 throw Error('result must not be fetched for a non-completed request');
};
let result=await jobs.pollMediaProposal('ws','prop-1');
assert.equal(result.status,'IN_PROGRESS','non-terminal state keeps polling');
assert.equal(sql.prepare("SELECT status FROM credit_holds WHERE id='hold-1'").get().status,'reserved');

falStatus='FAILED';
result=await jobs.pollMediaProposal('ws','prop-1');
assert.equal(result.status,'FAILED');assert.equal(result.refundedCredits,10);
assert.deepEqual({...sql.prepare("SELECT status,actual FROM credit_holds WHERE id='hold-1'").get()},{status:'settled',actual:0},'hold refunded at zero');
assert.equal(sql.prepare("SELECT balance FROM credit_lots WHERE id='lot-1'").get().balance,2000,'wallet fully restored');
assert.equal(sql.prepare("SELECT status FROM operations WHERE id='op-1'").get().status,'failed');
assert.equal(sql.prepare("SELECT status FROM resources WHERE id='prop-1'").get().status,'failed');
assert.equal(sql.prepare("SELECT status FROM provider_usage WHERE id='fal:op-1'").get().status,'rejected');
assert.ok(f.audits.some(a=>a.action==='media.generation_failed'&&a.detail.refundedCredits===10),'refund is journalised');
// Idempotent: polling again never refunds twice.
result=await jobs.pollMediaProposal('ws','prop-1');
assert.equal(result.status,'failed');
assert.equal(sql.prepare("SELECT balance FROM credit_lots WHERE id='lot-1'").get().balance,2000);
assert.equal(f.audits.filter(a=>a.action==='media.generation_failed').length,1);

// Uncertain submission (no request_id): swept and refunded after grace age,
// exactly once; a fresh one is left alone.
sql.prepare('INSERT INTO credit_holds(id,organization_id,workspace_id,actor,reference,units,created_at) VALUES (?,?,?,?,?,?,?)').run('hold-2','org','ws','user','media:op-2',1000,now-90000000);
f.resources.set('prop-2',{id:'prop-2',workspace_id:'ws',kind:'proposal',title:'Visuel 2',data:{kind:'media'},status:'uncertain',version:2,created_at:now,updated_at:now});
sql.prepare('INSERT INTO resources(id,workspace_id,kind,title,data,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').run('prop-2','ws','proposal','Visuel 2','{"kind":"media"}','uncertain',now,now);
sql.prepare("INSERT INTO operations(id,workspace_id,resource_id,status,amount,detail,created_at,updated_at) VALUES (?,?,?,'needs_reconciliation',?,?,?,?)").run('op-2','ws','prop-2',10,JSON.stringify({model:'google/nano-banana-2.1',holdId:'hold-2'}),now-90000000,now-90000000);
sql.prepare("INSERT INTO operations(id,workspace_id,resource_id,status,amount,detail,created_at,updated_at) VALUES (?,?,?,'needs_reconciliation',?,?,?,?)").run('op-3','ws','prop-2',10,JSON.stringify({model:'google/nano-banana-2.1',holdId:'hold-2'}),now,now);
assert.deepEqual(await jobs.reconcileUncertainMedia(now),{refunded:1},'only the aged uncertain operation is refunded');
assert.deepEqual(await jobs.reconcileUncertainMedia(now),{refunded:0},'sweep is idempotent');
assert.deepEqual({...sql.prepare("SELECT status,actual FROM credit_holds WHERE id='hold-2'").get()},{status:'settled',actual:0});
assert.equal(sql.prepare("SELECT status FROM operations WHERE id='op-3'").get().status,'needs_reconciliation','fresh uncertain operation stays queued');
assert.equal(sql.prepare("SELECT balance FROM credit_lots WHERE id='lot-1'").get().balance,2000,'no double refund');
assert.ok(f.audits.some(a=>a.action==='media.submission_uncertain_refunded'),'sweep refund is journalised');

console.log('PASS B-06 media jobs: FAILED terminal refunded once and journalised, aged uncertain submission swept once, fresh one kept');
