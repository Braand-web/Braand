// Human approvals for the code mode's network tools (WebSearch, WebFetch).
// The container's canUseTool reaches these through the proxy routes; the
// decision belongs to the user, in the conversation that asked for it. The
// code_access_requests row is the authoritative, single-use record; a
// mirrored resource of kind 'code_access' carries the state to the UI.
import {z} from 'zod';
import {db, createResource, getResource, updateResource, auditLog, authorize} from './server';
import {AppError, assertVersion} from './core.mjs';
import {HUMAN_APPROVAL_TOOLS, summarizeInput} from './code-agent-guardrails.mjs';
import type {BillingIdentity} from './billing';

export const CODE_ACCESS_TTL_MS = 24 * 3600 * 1000;
// One request per (work, tool, exact input). The hash decides both dedup and
// the claim, so it must be canonical: sorted keys, no whitespace.
const canonical=(value:unknown):string=>{
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object'){const row=value as Record<string,unknown>;return '{'+Object.keys(row).sort().map(k=>JSON.stringify(k)+':'+canonical(row[k])).join(',')+'}';}
  return JSON.stringify(value??null);
};
async function sha256(text:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}
// Display copy only: strings, short. Nothing here is re-executed.
const displayInput=(tool:string,input:unknown)=>{
  const safe:Record<string,string>={};
  if(input&&typeof input==='object')for(const [key,value] of Object.entries(input as Record<string,unknown>)){
    if(typeof value==='string'&&value.trim()&&safeReference(key))safe[key]=value.trim().slice(0,500);
    if(Object.keys(safe).length>=5)break;
  }
  return safe;
};
const safeReference=(value:string)=>/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(value);

const approvalInput=z.object({tool:z.string().max(40),input:z.record(z.unknown()).default({})}).strict();

type CodeSession={tenant:string;organization:string;userId:string;conversationId:string;workId:string};
type AccessState={id:string;status:'awaiting_approval'|'approved'|'rejected'|'consumed'|'expired';expiresAt:number};

/** Create (or reuse, or claim) the human approval for one exact network call. */
export async function requestNetworkAccess(session:CodeSession,p:{tool:string;input:Record<string,unknown>},now=Date.now()):Promise<AccessState>{
  const parsed=approvalInput.parse({tool:p.tool,input:p.input});
  if(!HUMAN_APPROVAL_TOOLS.includes(parsed.tool))throw new AppError('Cet outil ne passe pas par la validation humaine.',400);
  const hash=await sha256(canonical({tool:parsed.tool,input:parsed.input}));
  await db().prepare("UPDATE code_access_requests SET status='expired',updated_at=? WHERE workspace_id=? AND status='awaiting_approval' AND expires_at<=?").bind(now,session.tenant,now).run();
  const existing=await db().prepare("SELECT id,status,expires_at FROM code_access_requests WHERE workspace_id=? AND work_id=? AND input_hash=? AND status IN ('awaiting_approval','approved') AND expires_at>? ORDER BY created_at DESC LIMIT 1")
    .bind(session.tenant,session.workId,hash,now).first<{id:string;status:'awaiting_approval'|'approved';expires_at:number}>();
  if(existing?.status==='approved'){
    const claimed=await db().prepare("UPDATE code_access_requests SET status='consumed',updated_at=? WHERE id=? AND workspace_id=? AND status='approved'").bind(now,existing.id,session.tenant).run();
    if(claimed.meta.changes){
      await mirrorResource(session.tenant,existing.id,{status:'consumed',data:{decidedAt:now}});
      return {id:existing.id,status:'approved',expiresAt:existing.expires_at};
    }
  }else if(existing){
    return {id:existing.id,status:'awaiting_approval',expiresAt:existing.expires_at};
  }
  const display=displayInput(parsed.tool,parsed.input);
  const summary=summarizeInput(parsed.tool,parsed.input)||('Appel '+(parsed.tool)+' ');
  const title='Accès réseau : '+parsed.tool;
  const resource=await createResource(session.tenant,'code_access',title,{
    kind:'code_access',tool:parsed.tool,summary:summary.slice(0,300),input:display,
    workId:session.workId,conversationId:session.conversationId,expiresAt:now+CODE_ACCESS_TTL_MS,
  },'awaiting_approval');
  await db().prepare("INSERT INTO code_access_requests(id,workspace_id,conversation_id,work_id,tool,input_hash,input_summary,status,expires_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'awaiting_approval',?,?,?)")
    .bind(resource.id,session.tenant,session.conversationId,session.workId,parsed.tool,hash,summary.slice(0,300),now+CODE_ACCESS_TTL_MS,now,now).run();
  return {id:resource.id,status:'awaiting_approval',expiresAt:now+CODE_ACCESS_TTL_MS};
}

/** Status of one request, scoped to the session that raised it. */
export async function codeAccessStatus(session:CodeSession,id:string,now=Date.now()):Promise<AccessState|null>{
  if(!id||id.length>160)return null;
  await db().prepare("UPDATE code_access_requests SET status='expired',updated_at=? WHERE workspace_id=? AND status='awaiting_approval' AND expires_at<=?").bind(now,session.tenant,now).run();
  const row=await db().prepare('SELECT id,status,expires_at FROM code_access_requests WHERE id=? AND workspace_id=? AND work_id=?')
    .bind(id,session.tenant,session.workId).first<{id:string;status:AccessState['status'];expires_at:number}>();
  return row?{id:row.id,status:row.status,expiresAt:row.expires_at}:null;
}

async function mirrorResource(tenant:string,id:string,patch:{status?:string;data?:Record<string,unknown>},version?:number){
  try{
    const resource=await getResource(tenant,id);
    if(resource.kind!=='code_access')return;
    const nextVersion=version??resource.version;
    await updateResource(tenant,id,nextVersion,{
      status:patch.status??resource.status,
      data:{...resource.data,...(patch.data??{})},
    });
  }catch{/* The table stays authoritative; a missing mirror never blocks the claim. */}
}

/** The user's decision, from the conversation UI. */
export async function decideCodeAccess(who:BillingIdentity,id:string,p:{decision:'approve'|'reject';version:number},now=Date.now()){
  await authorize(who.tenant,who.user.userId,'approve');
  const resource=await getResource(who.tenant,id);
  if(resource.kind!=='code_access')throw new AppError('Demande d’accès du mode code requise.',404);
  if(resource.status!=='awaiting_approval')throw new AppError('Cette demande a déjà été traitée.',409);
  assertVersion(resource.version,p.version);
  if(resource.data.expiresAt!==undefined&&now>Number(resource.data.expiresAt))throw new AppError('Cette demande d’accès a expiré.',409);
  const status=p.decision==='approve'?'approved':'rejected';
  const updated=await updateResource(who.tenant,id,p.version,{status,data:{...resource.data,decidedAt:now,decidedBy:who.user.userId}});
  const recorded=await db().prepare("UPDATE code_access_requests SET status=?,decided_by=?,decided_at=?,updated_at=? WHERE id=? AND workspace_id=? AND status='awaiting_approval'")
    .bind(status,who.user.userId,now,now,id,who.tenant).run();
  if(!recorded.meta.changes)throw new AppError('Cette demande a déjà été traitée.',409);
  await auditLog(who.tenant,who.user.userId,'code_access.'+p.decision,id);
  return updated;
}

/** Pending code-access requests in one conversation, for /api/decisions. */
export async function pendingCodeAccess(tenant:string,conversationId:string){
  const rows=await db().prepare("SELECT id,status FROM code_access_requests WHERE workspace_id=? AND conversation_id=? AND status IN ('awaiting_approval','approved') ORDER BY created_at LIMIT 20")
    .bind(tenant,conversationId).all<{id:string}>();
  return rows.results.map(row=>row.id);
}
