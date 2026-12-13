import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {build} from 'esbuild';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');for(const name of readdirSync(path.join(root,'drizzle')).filter(name=>name.endsWith('.sql')).sort())sql.exec(readFileSync(path.join(root,'drizzle',name),'utf8'));
function statement(query,args=[]){return {bind(...values){return statement(query,values);},async first(column){const row=sql.prepare(query).get(...args);return column?row?.[column]??null:row??null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return this._run();},_run(){const row=sql.prepare(query).run(...args);return {meta:{changes:Number(row.changes),last_row_id:Number(row.lastInsertRowid)}};}};}
const DB={prepare:query=>statement(query),async batch(items){sql.exec('BEGIN');try{const results=items.map(item=>item._run());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}}};
const realNow=Date.now;let clock=realNow();Date.now=()=>clock;
globalThis.__platformTest={env:{DB,APP_ORIGIN:'https://braand.test'},headers:new Headers({'x-braand-identity-id':'owner','x-braand-identity-email':'owner@test.invalid'}),calls:[]};
const f=globalThis.__platformTest,output=path.join(root,'.tmp','video-tools-test.mjs');mkdirSync(path.dirname(output),{recursive:true});
await build({stdin:{contents:"export * as m0 from './lib/server.ts';export * as m1 from './lib/media-render.ts';",resolveDir:root,loader:'ts'},outfile:output,bundle:true,platform:'node',format:'esm',nodePaths:[process.env.BRAAND_TOOLCHAIN||path.join(root,'node_modules')],plugins:[{name:'platform-fixtures',setup(b){
 b.onResolve({filter:/^(cloudflare:workers|next\/headers|next\/navigation)$/},a=>({path:a.path,namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path==='cloudflare:workers'?'export const env=globalThis.__platformTest.env;':a.path==='next/headers'?'export async function headers(){return globalThis.__platformTest.headers;}':'export function redirect(){throw Error("Unexpected redirect");}'}));
 b.onResolve({filter:/^\.\/metering$/},a=>a.importer.endsWith('work.ts')?{path:'meter',namespace:'meter'}:null);
 b.onLoad({filter:/.*/,namespace:'meter'},()=>({contents:`const f=globalThis.__platformTest;export async function startRunBudget(who,runId,credits){const id='hold:'+runId;await f.env.DB.prepare("INSERT INTO credit_holds(id,organization_id,workspace_id,actor,reference,units,status,created_at) VALUES (?,?,?,?,?,?,'reserved',?)").bind(id,who.organization,who.tenant,who.user.userId,'chat:'+runId,credits*100,Date.now()).run();return {who,runId,holdId:id,limit:credits*100,rate:{}};}export async function reconcileOpenRouterUsage(){if(f.reconcileHold)await f.env.DB.prepare("UPDATE credit_holds SET status='settled',actual=20 WHERE id=? AND status='needs_reconciliation'").bind(f.reconcileHold).run();}export async function finishRunBudget(b){if(f.deferSettlement){await f.env.DB.prepare("UPDATE credit_holds SET status='needs_reconciliation' WHERE id=?").bind(b.holdId).run();return;}await f.env.DB.prepare("UPDATE credit_holds SET status='settled',actual=20 WHERE id=?").bind(b.holdId).run();}`}));
 b.onResolve({filter:/^\.\/agent$/},()=>({path:'agent',namespace:'agent'}));b.onLoad({filter:/.*/,namespace:'agent'},()=>({contents:'export async function runAgent(){throw Error("Real models forbidden in this test");}'}));
}}]});
const {m0:server,m1:render}=await import(pathToFileURL(output).href);
globalThis.fetch=async()=>{throw Error('External network forbidden');};
const who=await server.identity(new Request('https://braand.test/api/work'));
sql.prepare("INSERT INTO credit_lots(id,organization_id,source,source_id,granted,balance,starts_at,expires_at,created_at) VALUES ('video-lot',?,'free','video-tools-test',100000,100000,?,?,?)").run(who.organization,clock-1,clock+86400000,clock);
const checks=[];async function check(name,fn){await fn();checks.push(name);console.log('PASS '+name);}
Object.assign(f.env,{MEDIA_RENDER_ENABLED:'true',MEDIA_RENDER_STAGING_VERIFIED:'true',MEDIA_RENDER_VIDEO_EDIT_VERIFIED:'true',MEDIA_RENDER_URL:'https://renderer.example',MEDIA_RENDER_TOKEN:'test-only-token-not-real'});
f.env.MEDIA_RENDER_PRICING_JSON=JSON.stringify({version:'v2-test',credits:5,costCeilingXaf:10,verifiedAt:new Date(clock).toISOString(),source:'https://renderer.example/pricing'});
const file=await server.createResource(who.tenant,'file','Produit test.png',{},'ready');
sql.prepare("INSERT INTO files(id,workspace_id,display_name,storage_name,size_bytes,detected_mime,sha256,status,storage_key,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'ready',?,?,?)").run(file.id,who.tenant,file.title,'image.png',200,'image/png','d'.repeat(64),'private/test-image',clock,clock);
const editInput=(over={})=>({title:'Montage de recette',clips:[{fileId:file.id,version:file.version,sha256:'d'.repeat(64),trimStart:0,duration:3}],width:1080,height:1920,captions:[],maxCredits:8,style:{fit:'cover',motion:'zoom_in',grade:'warm',audioVolume:0.4,fadeSeconds:0.1},...over});
const jobOf=id=>sql.prepare('SELECT status,error_code,hold_id FROM media_render_jobs WHERE proposal_id=? AND workspace_id=?').get(id,who.tenant);
await check('create_video prices a draft without spending and get_video_status reports awaiting approval',async()=>{
 const before=sql.prepare('SELECT COUNT(*) n FROM credit_holds').get().n;
 const proposal=await render.prepareVideoEdit(who,editInput());
 assert.equal(proposal.status,'awaiting_approval');assert.equal(proposal.data.payload.contract,'braand-render-v2');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM credit_holds').get().n,before);
 const state=await render.videoEditResult(who,{id:proposal.id});
 assert.equal(state.status,'awaiting_approval');assert.equal(state.executionConfirmed,false);
 await assert.rejects(()=>render.prepareVideoEdit(who,editInput({maxCredits:4})),e=>e.code==='budget_exhausted');
 await assert.rejects(()=>render.videoEditResult({...who,tenant:'other'},{id:proposal.id}));
});
await check('approval queues the job and only its workspace can read the status',async()=>{
 const proposal=await render.prepareVideoEdit(who,editInput());
 await render.approveAssembly(who,proposal.id,proposal.version);
 assert.equal(jobOf(proposal.id).status,'queued');
 const state=await render.videoEditResult(who,{id:proposal.id});
 assert.equal(state.status,'IN_QUEUE');
 await assert.rejects(()=>render.cancelRender({...who,tenant:'other'},{id:proposal.id}));
 f.env.__queued=proposal.id;
});
await check('cancel_video before approval is refused without touching anything',async()=>{
 const proposal=await render.prepareVideoEdit(who,editInput({title:'Jamais approuvé'}));
 await assert.rejects(()=>render.cancelRender(who,{id:proposal.id}),e=>e.code==='render_not_started');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM media_render_jobs WHERE proposal_id=?').get(proposal.id).n,0);
});
await check('cancel_video stops a queued render, releases the full hold and replays idempotently',async()=>{
 const proposalId=f.env.__queued;
 const holdBefore=sql.prepare('SELECT status,actual FROM credit_holds WHERE id=?').get(jobOf(proposalId).hold_id);
 assert.equal(holdBefore.status,'reserved');
 const result=await render.cancelRender(who,{id:proposalId});
 assert.equal(result.cancelled,true);assert.equal(result.replayed,undefined);
 const job=jobOf(proposalId);assert.equal(job.status,'cancelled');assert.equal(job.error_code,'render_cancelled');
 const hold=sql.prepare('SELECT status,actual FROM credit_holds WHERE id=?').get(job.hold_id);
 assert.equal(hold.status,'settled');assert.equal(hold.actual,0);
 const proposal=await server.getResource(who.tenant,proposalId);assert.equal(proposal.status,'cancelled');
 const replay=await render.cancelRender(who,{id:proposalId});
 assert.equal(replay.cancelled,true);assert.equal(replay.replayed,true);
 assert.equal(sql.prepare('SELECT actual FROM credit_holds WHERE id=?').get(job.hold_id).actual,0);
});
await check('a completed render can no longer be cancelled',async()=>{
 const proposal=await render.prepareVideoEdit(who,editInput({title:'Terminé'}));
 await render.approveAssembly(who,proposal.id,proposal.version);
 sql.prepare("UPDATE media_render_jobs SET status='completed' WHERE proposal_id=?").run(proposal.id);
 await assert.rejects(()=>render.cancelRender(who,{id:proposal.id}),e=>e.code==='render_finished');
});
await check('the three video tools are wired into the agent surfaces',async()=>{
 for(const [name,file,needles] of [['descriptors','lib/platform-tools.ts',['create_video','get_video_status','cancel_video']],['runtime','lib/platform-runtime.ts',['cancel_video']],['mission tools','lib/agent-mode.mjs',['create_video','get_video_status','cancel_video']],['local mutations','lib/agent.ts',['create_video','cancel_video']],['status labels','lib/agent-status.mjs',['create_video:']]]){
  const text=readFileSync(path.join(root,file),'utf8');
  for(const needle of needles)assert.ok(text.includes(needle),name+' is missing '+needle);
 }
});
console.log('video-tools integration: '+checks.length+' checks passed');
