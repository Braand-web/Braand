// Server-side proxy for the Braand code mode. The in-container agent SDK is
// pointed at this route (ANTHROPIC_BASE_URL) with a short-lived session token;
// this is the only place where the real provider API key exists. The upstream
// is the platform's own LLM provider (OpenRouter by default, Anthropic
// directly otherwise — same selection rule as lib/llm.ts). It enforces the
// session's model, the hold's remaining budget (same unit math as the rest of
// the platform) and journals every call's cost in provider_usage.
import {db, config, uid} from './server';
import {AppError, parseSSE} from './core.mjs';
import {reserve, type BillingIdentity} from './billing';
import {modelRateSchema, modelRecordSchema, type ModelRate, type ModelUsage} from './model-protocol';
import {usageUnits} from './billing-core.mjs';
import {estimateInputTokens, generationCost, requestCostUnits} from './llm';
import {currentPricingRate} from './model-pricing';
import {verifyCodeAgentSession, codeAgentRunnerEnv, signCodeAgentSession, CODE_AGENT_MODELS} from './code-agent-session.mjs';
import {requestNetworkAccess, codeAccessStatus} from './code-agent-approvals';

type ProxyConfig={CODE_AGENT_PROXY_SECRET?:string;CODE_AGENT_PROVIDER?:string;CODE_AGENT_ANTHROPIC_API_KEY?:string;CODE_AGENT_OPENROUTER_API_KEY?:string;ANTHROPIC_API_KEY?:string;OPENROUTER_API_KEY?:string;CODE_AGENT_RATE_JSON?:string;ANTHROPIC_RATE_JSON?:string;OPENROUTER_RATE_JSON?:string;LLM_PROVIDER?:string};
type ProxyEnv=ProxyConfig&{DB?:unknown};
type Provider='anthropic'|'openrouter';

// ——— Anthropic-shaped errors: the SDK consumer understands these ———
function apiError(status:number,type:string,message:string){
  return Response.json({type:'error',error:{type,message}},{status,headers:{'Cache-Control':'private, no-store'}});
}
function failure(error:unknown){
  if(error instanceof AppError)return apiError(error.status,error.code==='budget_exhausted'?'invalid_request_error':'api_error',error.message);
  console.error('code-agent-proxy',error);
  return apiError(500,'api_error','Erreur interne du proxy.');
}
// Same provider selection as the chat path: an explicit code-mode override
// wins, then the platform's LLM_PROVIDER, then the presence of an OpenRouter key.
export function codeAgentProvider(env:ProxyConfig):Provider{
  const raw=env.CODE_AGENT_PROVIDER||env.LLM_PROVIDER||(env.OPENROUTER_API_KEY?'openrouter':'anthropic');
  if(raw!=='openrouter'&&raw!=='anthropic')throw new AppError('Fournisseur IA du mode code invalide.',503,'model_not_configured');
  return raw;
}
// Session models are platform names; OpenRouter prefixes them. Anthropic keeps
// the platform name as-is. One map, kept next to the proxy that applies it.
const OPENROUTER_MODEL_NAMES:Record<string,string>={'claude-opus-5-5':'anthropic/claude-opus-5.5','claude-sonnet-5-5':'anthropic/claude-sonnet-5.5','claude-fable-5-2':'anthropic/claude-fable-5.2'};
// The verified rate for the code mode: its own snapshot when configured, else
// the platform's snapshot for the selected provider. Never an unverified or
// stale rate. OpenRouter metering settles on the provider receipt, so its
// funding fee must be part of the verified snapshot.
export function codeAgentRate(env:ProxyEnv,provider:Provider,model:string,now=Date.now()):ModelRate{
  const raw=env.CODE_AGENT_RATE_JSON||(provider==='openrouter'?env.OPENROUTER_RATE_JSON:env.ANTHROPIC_RATE_JSON);
  if(!raw)throw new AppError('Le tarif du mode code n’est pas vérifié. Demande conservée.',503,'rate_unverified');
  let value:unknown;try{value=JSON.parse(raw);}catch{throw new AppError('Le tarif du mode code est invalide.',503,'rate_unverified');}
  const parsed=modelRateSchema.safeParse(value);if(!parsed.success)throw new AppError('Le tarif du mode code est invalide.',503,'rate_unverified');
  const rate=parsed.data,verifiedAt=Date.parse(rate.verifiedAt),age=now-verifiedAt;
  if(!Number.isFinite(verifiedAt))throw new AppError('Le tarif du mode code est invalide.',503,'rate_unverified');
  if(age<0||age>86400000)throw new AppError('La vérification du tarif du mode code a expiré. Demande conservée.',503,'rate_unverified');
  if(rate.provider&&rate.provider!==provider)throw new AppError('Le tarif du mode code ne correspond pas au fournisseur de la session.',503,'rate_unverified');
  const openRouterName:string|undefined=OPENROUTER_MODEL_NAMES[model];
  if(rate.model!==model&&rate.model!==openRouterName)throw new AppError('Le tarif du mode code ne correspond pas au modèle de la session.',503,'rate_unverified');
  if(provider==='openrouter'&&(typeof rate.fundingFeeBps!=='number'||!Number.isFinite(rate.fundingFeeBps)||rate.fundingFeeBps<0||rate.fundingFeeBps>10000))throw new AppError('Le tarif du mode code exige des frais de financement OpenRouter vérifiés.',503,'rate_unverified');
  return {...rate,provider};
}
// A dedicated code-mode snapshot wins; otherwise the code mode rides the
// platform's own verified OpenRouter pricing (same sources, same validator,
// same 24-hour rule). Never an unverified or invented rate.
function verifiedRate(env:ProxyEnv,provider:Provider,model:string,now:number):ModelRate{
  try{return codeAgentRate(env,provider,model,now);}
  catch(error){
    if(provider!=='openrouter'||!(error instanceof AppError))throw error;
    let live:ModelRate|undefined;
    try{live=currentPricingRate(OPENROUTER_MODEL_NAMES[model],provider,now);}catch{/* The platform snapshot being unavailable keeps the original refusal. */}
    if(!live)throw error;
    return {...live,provider};
  }
}
function apiKey(env:ProxyEnv,provider:Provider):string{
  const key=(provider==='openrouter'?env.CODE_AGENT_OPENROUTER_API_KEY||env.OPENROUTER_API_KEY||'':env.CODE_AGENT_ANTHROPIC_API_KEY||env.ANTHROPIC_API_KEY||'').trim();
  if(!key)throw new AppError('La clé API du mode code ('+(provider==='openrouter'?'OpenRouter':'Anthropic')+') n’est pas configurée côté serveur.',503,'code_agent_key_missing');
  return key;
}
const upstreamHeaders=(provider:Provider,key:string):Record<string,string>=>provider==='openrouter'
  ?{'Authorization':'Bearer '+key,'Content-Type':'application/json','X-OpenRouter-Metadata':'enabled'}
  :{'x-api-key':key,'anthropic-version':'2023-06-01','Content-Type':'application/json'};
const bearer=(request:Request)=>{
  const auth=request.headers.get('authorization');
  if(auth?.startsWith('Bearer '))return auth.slice(7).trim();
  const header=request.headers.get('x-api-key');
  return header?header.trim():'';
};
// Ceiling for one call with `tokens` of output — same formula as metering,
// plus the OpenRouter funding fee so the ceiling never under-counts a settle.
export const CODE_AGENT_PROXY_LIMITS=Object.freeze({bodyBytes:4*1024*1024,messages:2000,maxOutputTokens:32768,maxInputTokens:250000,callsPerSession:1000});
// Ceiling uses the REAL estimated input of this call (B-08: it used to be
// computed with 1 input token, so a huge context blew the hold in one call).
export const codeAgentCeilingUnits=(inputTokens:number,tokens:number,rate:ModelRate)=>Math.ceil(((Math.ceil(inputTokens*1.2)*Math.max(rate.input,rate.cacheWrite,rate.cacheWriteHour||0)+tokens*rate.output)/1e6*rate.usdXaf+rate.overheadXaf)*(rate.provider==='openrouter'?1+(rate.fundingFeeBps||0)/10000:1)/4*100);
// Settled units for the hold so far — same row semantics as the chat metering
// (a shared hold may contain rows from several providers).
const consumedUnits=async(holdId:string,rate:ModelRate)=>{
  const rows=await db().prepare('SELECT usage,status,provider,cost_xaf,rate FROM provider_usage WHERE hold_id=?').bind(holdId).all<{usage:string|null;status:string;provider:string;cost_xaf:number|null;rate:string}>();
  if(rows.results.some(row=>['pending','unknown'].includes(row.status)))throw new AppError('Un coût du mode code reste à rapprocher.',409,'usage_unknown');
  return {units:rows.results.reduce((n,row)=>n+(['complete','estimated'].includes(row.status)?requestCostUnits(row,row.rate?modelRateSchema.parse(JSON.parse(row.rate)):rate,usageUnits):0),0),calls:rows.results.length};
};

// The launcher for one code-mode task: reserve the budget hold, mint the
// session and return exactly what the container receives — no secret among it.
export async function startCodeAgentTask(who:BillingIdentity,p:{conversationId:string;workId:string;model:string;credits:number;proxyBaseUrl:string;agentName:string;saasName:string;prompt3B:string;maxTurns?:number;approvalWaitMs?:number}){
  if(!CODE_AGENT_MODELS.includes(p.model))throw new AppError('Modèle du mode code inconnu.',400,'code_agent_model_unknown');
  const hold=await reserve(who,'code-agent:'+p.workId,Math.round(p.credits*100),{upToAvailable:true});
  const session={tenant:who.tenant,organization:who.organization,userId:who.user.userId,conversationId:p.conversationId,workId:p.workId,holdId:hold.id,model:p.model,budgetUnits:hold.units};
  const env=config() as ProxyConfig;
  const token=await signCodeAgentSession(session,env.CODE_AGENT_PROXY_SECRET||'');
  return {session,holdId:hold.id,containerEnv:codeAgentRunnerEnv({session,token,proxyBaseUrl:p.proxyBaseUrl,agentName:p.agentName,saasName:p.saasName,maxTurns:p.maxTurns??200,approvalWaitMs:p.approvalWaitMs}),stdinTask:{promptAppend:p.prompt3B}};
}

export async function handleCodeAgentProxy(request:Request,env:ProxyEnv,now=Date.now()):Promise<Response>{
  try{
    const url=new URL(request.url),path=url.pathname.replace(/\/+$/,'');
    // The approval round-trip rides the same session token and base URL as
    // the protocol: create/claim on POST, status on GET. Nothing else.
    if(path.endsWith('/v1/approvals')){
      const session=await verifyCodeAgentSession(bearer(request),env.CODE_AGENT_PROXY_SECRET||'',now);
      if(!session)return apiError(401,'authentication_error','Jeton de session du mode code invalide ou expiré.');
      if(request.method==='POST'){
        let body:unknown;try{body=await request.json();}catch{throw new AppError('Corps de la demande invalide.',400);}
        const parsed=body&&typeof body==='object'?(body as {tool?:unknown;input?:unknown}):{};
        if(typeof parsed.tool!=='string')throw new AppError('Outil de la demande requis.',400);
        if(!(parsed.input&&typeof parsed.input==='object')||JSON.stringify(parsed.input).length>4096)throw new AppError('Paramètres de la demande invalides.',400);
        const state=await requestNetworkAccess(session,{tool:parsed.tool,input:parsed.input as Record<string,unknown>},now);
        return Response.json(state,{headers:{'Cache-Control':'private, no-store'}});
      }
      if(request.method==='GET')return Response.json(await codeAccessStatus(session,url.searchParams.get('id')||'',now),{headers:{'Cache-Control':'private, no-store'}});
      return apiError(405,'invalid_request_error','POST ou GET attendu.');
    }
    if(request.method!=='POST')return apiError(405,'invalid_request_error','POST attendu.');
    // Only the protocol suffix reaches upstream — the route mount never does.
    const suffix=path.match(/\/v1\/messages(?:\/count_tokens)?$/)?.[0];
    if(!suffix)return apiError(404,'not_found_error','Chemin inconnu.');
    const session=await verifyCodeAgentSession(bearer(request),env.CODE_AGENT_PROXY_SECRET||'',now);
    if(!session)return apiError(401,'authentication_error','Jeton de session du mode code invalide ou expiré.');
    const provider=codeAgentProvider(env),upstream=provider==='openrouter'?'https://openrouter.ai':'https://api.anthropic.com';
    // Bounded body (B-08): refuse oversized payloads before parsing.
    if(Number(request.headers.get('content-length')||0)>CODE_AGENT_PROXY_LIMITS.bodyBytes)return apiError(413,'invalid_request_error','Corps de requête trop volumineux.');
    const raw=await request.text();
    if(new TextEncoder().encode(raw).byteLength>CODE_AGENT_PROXY_LIMITS.bodyBytes)return apiError(413,'invalid_request_error','Corps de requête trop volumineux.');
    let parsedBody:unknown;try{parsedBody=JSON.parse(raw);}catch{return apiError(400,'invalid_request_error','JSON invalide.');}
    const incoming=modelRecordSchema.parse(parsedBody);
    if(incoming.model!==session.model)return apiError(400,'invalid_request_error','Modèle refusé : la session du mode code est limitée à '+session.model+'.');
    if(!Array.isArray(incoming.messages)||incoming.messages.length>CODE_AGENT_PROXY_LIMITS.messages)return apiError(400,'invalid_request_error','Messages invalides ou trop nombreux.');
    // Field allowlist (B-08): server tools, MCP servers, containers and any
    // other passthrough field never reach upstream.
    const tools=Array.isArray(incoming.tools)?incoming.tools:undefined;
    if(tools&&tools.some(tool=>tool&&typeof tool==='object'&&'type' in tool&&(tool as {type?:unknown}).type!==undefined&&(tool as {type?:unknown}).type!=='custom'))return apiError(400,'invalid_request_error','Outils serveur refusés dans le mode code.');
    const body:Record<string,unknown>={};
    for(const field of ['model','messages','system','tools','tool_choice','max_tokens','temperature','top_p','top_k','stop_sequences','stream','thinking','metadata'])if(incoming[field]!==undefined)body[field]=incoming[field];
    const rate=verifiedRate(env,provider,session.model,now),key=apiKey(env,provider),headers=upstreamHeaders(provider,key);
    // Real input size of THIS call, same conservative estimator as the chat
    // path; it feeds both count_tokens and the budget ceiling below.
    const inputTokens=estimateInputTokens(body);
    if(inputTokens>CODE_AGENT_PROXY_LIMITS.maxInputTokens)return apiError(400,'invalid_request_error','Contexte trop volumineux pour le mode code.');
    // Token counting is answered locally for every provider: relaying it
    // upstream unmeasured was part of B-08.
    if(suffix.endsWith('/count_tokens')){
      return Response.json({input_tokens:inputTokens},{headers:{'Cache-Control':'private, no-store'}});
    }
    if(provider==='openrouter'){body.model=OPENROUTER_MODEL_NAMES[session.model];body.provider={require_parameters:true,allow_fallbacks:true};}
    const consumedState=await consumedUnits(session.holdId,rate);
    if(consumedState.calls>=CODE_AGENT_PROXY_LIMITS.callsPerSession)throw new AppError('Nombre d’appels du mode code atteint pour cette tâche.',429,'code_agent_call_limit');
    const available=session.budgetUnits-consumedState.units;
    const requestedOutputTokens=Math.min(typeof body.max_tokens==='number'&&Number.isSafeInteger(body.max_tokens)&&body.max_tokens>0?body.max_tokens:32000,CODE_AGENT_PROXY_LIMITS.maxOutputTokens);
    if(codeAgentCeilingUnits(inputTokens,1,rate)>available)throw new AppError('Le budget du mode code pour cette tâche est épuisé ou insuffisant.',402,'budget_exhausted');
    let low=1,high=requestedOutputTokens;
    while(low<high){const mid=Math.ceil((low+high)/2);if(codeAgentCeilingUnits(inputTokens,mid,rate)<=available)low=mid;else high=mid-1;}
    if(low<Math.min(128,requestedOutputTokens))throw new AppError('Le budget restant du mode code est trop bas pour une réponse utile.',402,'budget_exhausted');
    body.max_tokens=low;
    const id=uid();
    const claimed=await db().prepare("INSERT INTO provider_usage(id,organization_id,workspace_id,run_id,hold_id,provider,role,rate,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM provider_usage WHERE hold_id=? AND status IN ('pending','unknown'))").bind(id,session.organization,session.tenant,session.workId,session.holdId,provider,'code_agent',JSON.stringify(rate),now,session.holdId).run();
    if(!claimed.meta.changes)throw new AppError('Un appel du mode code est déjà en cours sur ce budget.',409,'usage_unknown');
    let response:Response;
    try{response=await fetch(upstream+suffix,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.any([request.signal,AbortSignal.timeout(600000)])});}
    catch(error){await db().prepare("UPDATE provider_usage SET status='unknown' WHERE id=?").bind(id).run();throw error;}
    if(!response.ok||!response.body){await db().prepare("UPDATE provider_usage SET status=? WHERE id=?").bind(response.status>=500?'unknown':'rejected',id).run();return new Response(response.body,{status:response.status,headers:{'Content-Type':response.headers.get('content-type')||'application/json','Cache-Control':'private, no-store'}});}
    await db().prepare('UPDATE provider_usage SET request_id=? WHERE id=?').bind(response.headers.get('request-id'),id).run();
    // One branch streams to the SDK untouched; the other meters the usage.
    const [toClient,toMeter]=response.body.tee();
    const save=(async()=>{
      let usage:ModelUsage={},complete=false,finished=false,messageId='';
      const write=async(row:{usage:ModelUsage|null;cost:number|null;status:'complete'|'unknown'})=>{
        if(finished)return;finished=true;
        await db().prepare('UPDATE provider_usage SET usage=?,cost_xaf=?,status=? WHERE id=?').bind(row.usage===null?null:JSON.stringify(row.usage),row.cost,row.status,id).run();
      };
      try{for await(const event of parseSSE(toMeter)){
        if(event.event==='message_start'&&event.data?.message){
          if(typeof event.data.message.id==='string')messageId=event.data.message.id;
          if(event.data.message.usage)usage={...usage,...modelRecordSchema.parse(event.data.message.usage)};
        }
        if(event.event==='message_delta'&&event.data?.usage)usage={...usage,...modelRecordSchema.parse(event.data.usage)};
        if(event.event==='message_stop'){complete=true;break;}
      }}catch{/* Interrupted metering: the cost stays unresolved. */}
      if(complete&&Object.keys(usage).length>0){
        let cost:number|null=null;try{cost=usageUnits(usage,rate).xaf;}catch{cost=null;}
        if(cost!==null)return write({usage,cost,status:'complete'});
      }
      // OpenRouter may end a stream without usage events; the provider receipt
      // is the authoritative cost then, exactly as for the chat path.
      if(provider==='openrouter'&&/^gen-[a-zA-Z0-9_-]+$/.test(messageId)){
        try{const receipt=await generationCost(messageId,rate);return write({usage:null,cost:receipt.xaf,status:'complete'});}
        catch{/* Receipt unavailable: the cost stays unresolved. */}
      }
      return write({usage:null,cost:null,status:'unknown'});
    })();
    void save.catch(()=>undefined);
    return new Response(toClient,{status:response.status,headers:{'Content-Type':response.headers.get('content-type')||'text/event-stream','Cache-Control':'private, no-store'}});
  }catch(error){return failure(error);}
}
