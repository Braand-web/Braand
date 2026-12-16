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
const f=globalThis.__platformTest,output=path.join(root,'.tmp','code-agent-proxy-test.mjs');mkdirSync(path.dirname(output),{recursive:true});
await build({stdin:{contents:"export * as m0 from './lib/server.ts';export * as m1 from './lib/code-agent-proxy.ts';export * as m2 from './services/code-sandbox/agent/runner-options.mjs';export * as m3 from './lib/code-agent-approvals.ts';export * as m4 from './services/code-sandbox/agent/approvals.mjs';",resolveDir:root,loader:'ts'},outfile:output,bundle:true,platform:'node',format:'esm',nodePaths:[process.env.BRAAND_TOOLCHAIN||path.join(root,'node_modules')],plugins:[{name:'platform-fixtures',setup(b){
 b.onResolve({filter:/^(cloudflare:workers|next\/headers|next\/navigation)$/},a=>({path:a.path,namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path==='cloudflare:workers'?'export const env=globalThis.__platformTest.env;':a.path==='next/headers'?'export async function headers(){return globalThis.__platformTest.headers;}':'export function redirect(){throw Error("Unexpected redirect");}'}));
 b.onResolve({filter:/^\.\/metering$/},a=>a.importer.endsWith('work.ts')?{path:'meter',namespace:'meter'}:null);
 b.onLoad({filter:/.*/,namespace:'meter'},()=>({contents:'export async function startRunBudget(){throw Error("not used here");}export async function finishRunBudget(){throw Error("not used here");}'}));
}}]});
const {m0:server,m1:proxy,m2:runnerOptions,m3:approvals,m4:ask}=await import(pathToFileURL(output).href);
globalThis.fetch=async()=>{throw Error('External network forbidden');};
const who=await server.identity(new Request('https://braand.test/api/work'));
sql.prepare("INSERT INTO credit_lots(id,organization_id,source,source_id,granted,balance,starts_at,expires_at,created_at) VALUES ('code-lot',?,'free','code-agent-proxy-test',100000,100000,?,?,?)").run(who.organization,clock-1,clock+86400000,clock);
const checks=[];async function check(name,fn){await fn();checks.push(name);console.log('PASS '+name);}
const RATE={model:'claude-sonnet-5-5',input:2,output:10,cacheWrite:2.5,cacheRead:0.1,usdXaf:600,overheadXaf:0,verifiedAt:new Date(clock).toISOString(),fundingFeeBps:50,provider:'openrouter'};
Object.assign(f.env,{OPENROUTER_API_KEY:'sk-or-test-only-not-real',CODE_AGENT_PROXY_SECRET:'unit-test-secret-0123456789abcdef0123456789',CODE_AGENT_RATE_JSON:JSON.stringify(RATE)});
const startTask=async(over={})=>proxy.startCodeAgentTask(who,{conversationId:'conv-code-1',workId:'work-code-'+Math.random().toString(36).slice(2,8),model:'claude-sonnet-5-5',credits:1,proxyBaseUrl:'https://braand.test/api/code/anthropic',agentName:'Code',saasName:'Braand',prompt3B:'Mission de test.',...over});
const call=async(containerEnv,body,over={})=>proxy.handleCodeAgentProxy(new Request('https://braand.test/api/code/anthropic/v1/messages',{method:'POST',headers:{authorization:'Bearer '+containerEnv.ANTHROPIC_AUTH_TOKEN,'content-type':'application/json'},body:JSON.stringify({model:'claude-sonnet-5-5',messages:[{role:'user',content:'Bonjour'}],...body}),...over}),f.env);
const sse=(events)=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(events.map(([event,data])=>'event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n').join('')));c.close();}}),{status:200,headers:{'content-type':'text/event-stream'}});
const waitRow=async id=>{for(let i=0;i<100;i++){const row=sql.prepare('SELECT status,cost_xaf,usage,provider FROM provider_usage WHERE id=?').get(id);if(row&&row.status!=='pending')return row;await new Promise(r=>setImmediate(r));}return sql.prepare('SELECT status,cost_xaf,usage,provider FROM provider_usage WHERE id=?').get(id);};
const holdUnits=holdId=>sql.prepare("SELECT COALESCE(SUM(CASE WHEN status IN ('complete','estimated') THEN COALESCE(cost_xaf,0)/4*100 ELSE 0 END),0) n FROM provider_usage WHERE hold_id=?").get(holdId).n;

await check('count_tokens is answered locally on OpenRouter and never reaches upstream',async()=>{
  const {containerEnv}=await startTask({workId:'work-count'});
  const countResponse=await proxy.handleCodeAgentProxy(new Request('https://braand.test/api/code/anthropic/v1/messages/count_tokens',{method:'POST',headers:{authorization:'Bearer '+containerEnv.ANTHROPIC_AUTH_TOKEN,'content-type':'application/json'},body:JSON.stringify({model:'claude-sonnet-5-5',messages:[{role:'user',content:'Compte-moi ces jetons.'}]})}),f.env);
  assert.equal(countResponse.status,200);
  const counted=await countResponse.json();
  assert.equal(typeof counted.input_tokens,'number');assert.ok(counted.input_tokens>0);
});
await check('the messages call is rewritten for OpenRouter, clamped to the hold and metered from SSE usage',async()=>{
  const {containerEnv,holdId}=await startTask({workId:'work-meter'});
  let captured=null;
  globalThis.fetch=async(url,init)=>{captured={url:String(url),init};return sse([['message_start',{type:'message_start',message:{id:'gen-meter0001',usage:{input_tokens:100}}}],['message_delta',{type:'message_delta',usage:{output_tokens:50}}],['message_stop',{type:'message_stop'}]]);};
  const response=await call(containerEnv,{max_tokens:1000});
  assert.equal(response.status,200);
  assert.equal(captured.url,'https://openrouter.ai/v1/messages');
  assert.equal(captured.init.headers.Authorization,'Bearer sk-or-test-only-not-real');
  assert.equal(captured.init.headers['X-OpenRouter-Metadata'],'enabled');
  const sent=JSON.parse(captured.init.body);
  assert.equal(sent.model,'anthropic/claude-sonnet-5.5');
  assert.deepEqual(sent.provider,{require_parameters:true,allow_fallbacks:true});
  assert.ok(sent.max_tokens>0&&sent.max_tokens<1000,'max_tokens clamped to the hold, got '+sent.max_tokens);
  const text=await response.text();assert.ok(text.includes('message_stop'));
  const row=await waitRow(sql.prepare('SELECT id FROM provider_usage WHERE hold_id=?').get(holdId).id);
  assert.equal(row.provider,'openrouter');assert.equal(row.status,'complete');assert.ok(row.cost_xaf>0);
  const expected=(100*RATE.input+50*RATE.output)/1e6*RATE.usdXaf;
  assert.ok(Math.abs(row.cost_xaf-expected)<1e-9,'cost '+row.cost_xaf+' vs '+expected);
  assert.equal(holdUnits(holdId),row.cost_xaf/4*100);
  f.env.__meterHold=holdId;
});
await check('a stream without usage is settled from the OpenRouter provider receipt',async()=>{
  const {containerEnv,holdId}=await startTask({workId:'work-receipt'});
  let generationCalls=0;
  globalThis.fetch=async(url,init)=>{const u=String(url);
    if(u.startsWith('https://openrouter.ai/api/v1/generation')){generationCalls++;assert.equal(u,'https://openrouter.ai/api/v1/generation?id=gen-receipt0001');return Response.json({data:{id:'gen-receipt0001',total_cost:0.01,provider_name:'Anthropic',finish_reason:'stop'}});}
    assert.equal(u,'https://openrouter.ai/v1/messages');assert.notEqual(init.body,null);
    return sse([['message_start',{type:'message_start',message:{id:'gen-receipt0001',usage:{}}}],['message_stop',{type:'message_stop'}]]);};
  const response=await call(containerEnv,{max_tokens:256});
  assert.equal(response.status,200);
  const row=await waitRow(sql.prepare('SELECT id FROM provider_usage WHERE hold_id=?').get(holdId).id);
  assert.equal(generationCalls,1);
  assert.equal(row.status,'complete');
  const expectedXaf=0.01*600*(1+50/10000);
  assert.ok(Math.abs(row.cost_xaf-expectedXaf)<0.001,'cost '+row.cost_xaf+' vs '+expectedXaf);
});
await check('a model outside the session and a bad token are refused',async()=>{
  const {containerEnv}=await startTask({workId:'work-guard'});
  const wrongModel=await call(containerEnv,{model:'claude-opus-5-5'});
  assert.equal(wrongModel.status,400);
  const badToken=await proxy.handleCodeAgentProxy(new Request('https://braand.test/api/code/anthropic/v1/messages',{method:'POST',headers:{authorization:'Bearer not.a.token','content-type':'application/json'},body:'{}'}),f.env);
  assert.equal(badToken.status,401);
});
await check('budget exhaustion and an unresolved concurrent cost are refused',async()=>{
  const {containerEnv,holdId}=await startTask({workId:'work-drain'});
  sql.prepare("INSERT INTO provider_usage(id,organization_id,workspace_id,run_id,hold_id,provider,role,rate,usage,cost_xaf,status,created_at) VALUES ('drain-row',?,?,?,?,?,?,?,?,?, 'complete',?)").run(who.organization,who.tenant,'work-drain',holdId,'openrouter','code_agent',JSON.stringify(RATE),JSON.stringify({input_tokens:0,output_tokens:0}),4000000,clock);
  const drained=await call(containerEnv,{max_tokens:256});
  assert.equal(drained.status,402);
  const {containerEnv:env2,holdId:pendingHold}=await startTask({workId:'work-pending'});
  sql.prepare("INSERT INTO provider_usage(id,organization_id,workspace_id,run_id,hold_id,provider,role,rate,status,created_at) VALUES ('pending-row',?,?,?,?,?,?,?,?,?)").run(who.organization,who.tenant,'work-pending',pendingHold,'openrouter','code_agent',JSON.stringify(RATE),'pending',clock);
  const blocked=await call(env2,{max_tokens:256});
  assert.equal(blocked.status,409);
});
await check('the runner options use the claude_code preset with the 3B prompt and guardrail-decided approvals',async()=>{
  const env=runnerOptions.readRunnerEnv({ANTHROPIC_MODEL:'claude-sonnet-5-5',ANTHROPIC_BASE_URL:'https://braand.test/api/code/anthropic',CODE_AGENT_WORK_ID:'w1',CODE_AGENT_MAX_TURNS:'37'});
  assert.equal(env.model,'claude-sonnet-5-5');assert.equal(env.maxTurns,37);
  assert.throws(()=>runnerOptions.readRunnerEnv({ANTHROPIC_MODEL:'gpt-x',ANTHROPIC_BASE_URL:'https://x',CODE_AGENT_WORK_ID:'w'}));
  const options=runnerOptions.buildRunnerOptions(env,'Mission.');
  assert.equal(options.systemPrompt.preset,'claude_code');assert.equal(options.systemPrompt.append,'Mission.');
  assert.deepEqual(options.settingSources,[]);
  assert.deepEqual(options.allowedTools,['Read','Glob','Grep','TaskCreate','TaskGet','TaskUpdate','TaskList','ToolSearch']);
  const allowed=await options.canUseTool('Bash',{command:'npx skills@latest add mattpocock/skills'});
  assert.equal(allowed.behavior,'allow');
  assert.deepEqual(allowed.updatedInput,{command:'npx skills@latest add mattpocock/skills'});
  const write=await options.canUseTool('Write',{file_path:'/workspace/a.txt',content:'x'});
  assert.equal(write.behavior,'allow');
  const blocked=await options.canUseTool('Bash',{command:'rm -rf /workspace'});
  assert.equal(blocked.behavior,'deny');
  const outside=await options.canUseTool('Computer',{action:'click'});
  assert.equal(outside.behavior,'deny');
  const network=await options.canUseTool('WebFetch',{url:'https://example.com'});
  assert.equal(network.behavior,'deny');
  assert.ok(!/phase suivante/.test(network.message));
});
await check('a network call raises a human approval in the conversation, claimed once',async()=>{
  const {containerEnv}=await startTask({workId:'work-approve'});
  const approvalsCall=async(method,body,id)=>proxy.handleCodeAgentProxy(new Request('https://braand.test/api/code/anthropic/v1/approvals'+(id?'?id='+encodeURIComponent(id):''),{method,headers:{authorization:'Bearer '+containerEnv.ANTHROPIC_AUTH_TOKEN,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),f.env);
  const created=await (await approvalsCall('POST',{tool:'WebFetch',input:{url:'https://example.com/page'}})).json();
  assert.equal(created.status,'awaiting_approval');
  const resource=await server.getResource(who.tenant,created.id);
  assert.equal(resource.kind,'code_access');assert.equal(resource.status,'awaiting_approval');
  assert.equal(resource.data.tool,'WebFetch');
  assert.deepEqual(resource.data.input,{url:'https://example.com/page'});
  const duplicate=await (await approvalsCall('POST',{tool:'WebFetch',input:{url:'https://example.com/page'}})).json();
  assert.equal(duplicate.id,created.id,'une demande identique en attente est réutilisée');
  const other=await (await approvalsCall('POST',{tool:'WebFetch',input:{url:'https://example.com/other'}})).json();
  assert.notEqual(other.id,created.id,'une entrée différente a sa propre demande');
  const decided=await approvals.decideCodeAccess(who,created.id,{decision:'approve',version:resource.version});
  assert.equal(decided.status,'approved');
  await assert.rejects(()=>approvals.decideCodeAccess(who,created.id,{decision:'approve',version:resource.version}),'la décision est unique');
  const claim=await (await approvalsCall('POST',{tool:'WebFetch',input:{url:'https://example.com/page'}})).json();
  assert.equal(claim.status,'approved');
  assert.equal(sql.prepare('SELECT status FROM code_access_requests WHERE id=?').get(created.id).status,'consumed');
  assert.equal((await server.getResource(who.tenant,created.id)).status,'consumed');
  const again=await (await approvalsCall('POST',{tool:'WebFetch',input:{url:'https://example.com/page'}})).json();
  assert.equal(again.status,'awaiting_approval');
  assert.notEqual(again.id,created.id,'une approbation est à usage unique');
});
await check('a rejected or expired approval never unlocks the call',async()=>{
  const {containerEnv}=await startTask({workId:'work-reject'});
  const approvalsCall=async(method,body,id)=>proxy.handleCodeAgentProxy(new Request('https://braand.test/api/code/anthropic/v1/approvals'+(id?'?id='+encodeURIComponent(id):''),{method,headers:{authorization:'Bearer '+containerEnv.ANTHROPIC_AUTH_TOKEN,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),f.env);
  const created=await (await approvalsCall('POST',{tool:'WebSearch',input:{query:'marché FCFA'}})).json();
  const resource=await server.getResource(who.tenant,created.id);
  const decided=await approvals.decideCodeAccess(who,created.id,{decision:'reject',version:resource.version});
  assert.equal(decided.status,'rejected');
  const status=await (await approvalsCall('GET',null,created.id)).json();
  assert.equal(status.status,'rejected');
  const retried=await (await approvalsCall('POST',{tool:'WebSearch',input:{query:'marché FCFA'}})).json();
  assert.equal(retried.status,'awaiting_approval');
  assert.notEqual(retried.id,created.id,'un refus ne débloque pas l’appel précédent');
  sql.prepare('UPDATE code_access_requests SET expires_at=? WHERE id=?').run(clock-1000,retried.id);
  const expiredStatus=await (await approvalsCall('GET',null,retried.id)).json();
  assert.equal(expiredStatus.status,'expired');
  const afterExpiry=await (await approvalsCall('POST',{tool:'WebSearch',input:{query:'marché FCFA'}})).json();
  assert.equal(afterExpiry.status,'awaiting_approval');
  assert.notEqual(afterExpiry.id,retried.id,'une demande expirée ne réclame rien');
});
await check('the runner waits for the decision, claims it and refuses a rejection',async()=>{
  const pollClock={value:0};
  const factory=(script)=>{
    let gets=0;
    return async(url,init)=>{
      const u=String(url);
      if(u.endsWith('/v1/approvals')&&(init?.method??'GET')==='POST'){
        if(script.claim)return new Response(JSON.stringify({id:'req-claim',status:'approved'}),{status:200});
        return new Response(JSON.stringify({id:'req-1',status:'awaiting_approval'}),{status:200});
      }
      if(u.includes('/v1/approvals?id=')){
        gets++;
        return new Response(JSON.stringify({id:'req-1',status:script.status(gets)}),{status:200});
      }
      throw new Error('unexpected call '+u);
    };
  };
  const baseEnv={ANTHROPIC_BASE_URL:'https://braand.test/api/code/anthropic',ANTHROPIC_AUTH_TOKEN:'session-token'};
  const io=fetch=>({fetch,sleep:async()=>{pollClock.value+=ask.APPROVAL_POLL_MS;},now:()=>1_000_000+pollClock.value});
  const approved=await ask.resolveAskDecision(baseEnv,'WebFetch',{url:'https://example.com'},io(factory({status:n=>n>=3?'approved':'awaiting_approval',claim:true})));
  assert.equal(approved.behavior,'allow');
  const rejected=await ask.resolveAskDecision(baseEnv,'WebFetch',{url:'https://example.com'},io(factory({status:()=>'rejected'})));
  assert.equal(rejected.behavior,'deny');
  assert.ok(/refusé/i.test(rejected.message));
  const timeoutClock={value:0};
  const timeout=await ask.resolveAskDecision(baseEnv,'WebFetch',{url:'https://example.com'},{
    fetch:factory({status:()=>'awaiting_approval'}),sleep:async()=>{timeoutClock.value+=ask.APPROVAL_POLL_MS;},now:()=>1_000_000+timeoutClock.value,waitMs:1000,
  });
  assert.equal(timeout.behavior,'deny');
  assert.ok(/attend toujours/.test(timeout.message));
  const offline=await ask.resolveAskDecision({},'WebFetch',{url:'https://example.com'});
  assert.equal(offline.behavior,'deny');
});
console.log('CHECKS '+checks.length);
