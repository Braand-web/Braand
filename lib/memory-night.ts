import {auditLog,config,db} from './server';
import {memoryCategory} from './agent-memory';

// Nightly memory loop (Lot 3): memory -> skill candidates -> ideas -> morning
// report, driven by the existing platform-tick job.
//
// Safety contract:
// - OFF by default: nothing runs unless MEMORY_NIGHT_ENABLED='true'.
// - Deterministic derivation only, no model call: creditsUsed is always 0,
//   which is within any credit cap. MEMORY_NIGHT_MAX_CREDITS (default 5,
//   clamped 0..50) is recorded in the journal so a future model-assisted
//   version inherits a hard, displayed bound instead of inventing one.
// - Idempotent: the (workspace_id, run_date) journal row is claimed first
//   (INSERT OR IGNORE); a repeated tick the same UTC day does nothing.
//   Candidates and ideas also have deterministic ids derived from their
//   source memory, so they can never duplicate across nights.
// - Nothing becomes durable or active by itself: skill candidates are
//   status 'candidate' (unreviewed, like save_skill_candidate), ideas are
//   status 'proposed', and pending memory proposals are only counted in the
//   report for the user to confirm. External content is never promoted.
// - Bounded: at most 20 workspaces per tick, 3 candidates and 3 ideas per
//   workspace per night. Every run is journalised (memory_night_runs) and
//   audited (memory.night_report).
const MAX_WORKSPACES_PER_TICK=20,MAX_CANDIDATES=3,MAX_IDEAS=3;
export function memoryNightReadiness(){
 const c=config(),cap=Number(c.MEMORY_NIGHT_MAX_CREDITS);
 return {enabled:c.MEMORY_NIGHT_ENABLED==='true',creditCap:Number.isFinite(cap)?Math.min(50,Math.max(0,Math.floor(cap))):5,creditsUsedPerRun:0,mode:'deterministic_no_model'};
}
async function digestId(prefix:string,parts:string[]){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(parts)));
 return prefix+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
type Row={id:string;title:string;data:string;status:string;created_at:number;updated_at:number};
function parse(row:Row):Record<string,unknown>{try{const v:unknown=JSON.parse(row.data);return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};}catch{return {};}}
async function runWorkspace(tenant:string,runDate:string,now:number,creditCap:number){
 const reportId=await digestId('memory-report-',[tenant,runDate]);
 const claim=await db().prepare('INSERT OR IGNORE INTO memory_night_runs(workspace_id,run_date,report_id,credits_used,credit_cap,created_at) VALUES (?,?,?,0,?,?)').bind(tenant,runDate,reportId,creditCap,now).run();
 if(!claim.meta.changes)return null; // already ran today: idempotent no-op
 const rows=(await db().prepare("SELECT id,title,data,status,created_at,updated_at FROM resources WHERE workspace_id=? AND kind='knowledge' AND status IN ('saved','proposed') ORDER BY updated_at DESC LIMIT 100").bind(tenant).all<Row>()).results;
 const saved=rows.filter(r=>r.status==='saved'),proposed=rows.filter(r=>r.status==='proposed');
 const dayAgo=now-86400000;
 const shared=(r:Row)=>typeof parse(r).userId!=='string';
 const retained=saved.filter(r=>r.updated_at>=dayAgo&&shared(r)).slice(0,10).map(r=>({id:r.id,title:r.title,category:memoryCategory(parse(r))}));
 const personalRetained=saved.filter(r=>r.updated_at>=dayAgo&&!shared(r)).length;
 // Skill candidates from method learnings (exact user quotes) and saved
 // rules: a repeatable method the user stated, proposed for review, never
 // activated. Personal memories keep their owner on the candidate.
 const candidateIds:string[]=[],sharedCandidateIds:string[]=[];
 for(const row of saved){
  if(candidateIds.length>=MAX_CANDIDATES)break;
  const data=parse(row),learning=data.learning as Record<string,unknown>|undefined;
  const isMethod=learning?.kind==='method'||memoryCategory(data)==='rule'&&typeof data.content==='string'&&data.content.length>=40;
  if(!isMethod||typeof data.content!=='string')continue;
  const id=await digestId('night-skill-',[tenant,row.id]);
  const inserted=await db().prepare("INSERT OR IGNORE INTO resources(id,workspace_id,kind,title,data,status,created_at,updated_at) VALUES (?,?,'skill',?,?,'candidate',?,?)")
   .bind(id,tenant,('Méthode proposée : '+row.title).slice(0,160),JSON.stringify({objective:data.content.slice(0,3000),steps:[data.content.slice(0,3000)],checks:['Relire et valider avant activation.'],source:typeof data.source==='string'?data.source:'Mémoire '+row.id,origin:'night_loop',sourceMemoryId:row.id,evaluation:'not_evaluated',scope:'private',...(typeof data.userId==='string'?{userId:data.userId}:{})}),now,now).run();
  if(inserted.meta.changes){candidateIds.push(id);if(typeof data.userId!=='string')sharedCandidateIds.push(id);}
 }
 // Ideas from saved goals: a next-action proposal, never executed.
 const ideaIds:string[]=[],sharedIdeaIds:string[]=[];
 for(const row of saved){
  if(ideaIds.length>=MAX_IDEAS)break;
  const data=parse(row);
  if(memoryCategory(data)!=='goal'||typeof data.content!=='string')continue;
  const id=await digestId('night-idea-',[tenant,row.id]);
  const inserted=await db().prepare("INSERT OR IGNORE INTO resources(id,workspace_id,kind,title,data,status,created_at,updated_at) VALUES (?,?,'idea',?,?,'proposed',?,?)")
   .bind(id,tenant,('Idée : avancer « '+row.title+' »').slice(0,160),JSON.stringify({content:'Prochaine action possible pour cet objectif : '+data.content.slice(0,1000),sourceMemoryId:row.id,origin:'night_loop',...(typeof data.userId==='string'?{userId:data.userId}:{})}),now,now).run();
  if(inserted.meta.changes){ideaIds.push(id);if(typeof data.userId!=='string')sharedIdeaIds.push(id);}
 }
 const report={date:runDate,generatedAt:now,retained,proposedPending:proposed.filter(shared).slice(0,10).map(r=>({id:r.id,title:r.title,category:memoryCategory(parse(r))})),proposedPendingCount:proposed.filter(shared).length,personalRetained,skillCandidates:sharedCandidateIds,ideas:sharedIdeaIds,creditsUsed:0,creditCap,note:'Voici ce que Braand a retenu et proposé pendant la nuit. Rien n’est activé sans votre confirmation : corrigez ou confirmez dans Paramètres › Mémoire.'};
 await db().prepare("INSERT OR IGNORE INTO resources(id,workspace_id,kind,title,data,status,created_at,updated_at) VALUES (?,?,'memory_report',?,?,'saved',?,?)")
  .bind(reportId,tenant,'Rapport du matin — '+runDate,JSON.stringify(report),now,now).run();
 await db().prepare('UPDATE memory_night_runs SET candidates=?,ideas=?,proposed_pending=? WHERE workspace_id=? AND run_date=?')
  .bind(candidateIds.length,ideaIds.length,proposed.length,tenant,runDate).run();
 await auditLog(tenant,'system','memory.night_report',reportId,{date:runDate,candidates:candidateIds.length,ideas:ideaIds.length,proposedPending:proposed.length,creditsUsed:0,creditCap});
 // Notify the workspace owner (in-app + push per their preferences;
 // feed_digest is opt-in by default). Best-effort, dedupe-keyed by report.
 try{
  const owner=await db().prepare('SELECT o.owner_id FROM workspaces w JOIN organizations o ON o.id=w.organization_id WHERE w.id=?').bind(tenant).first<{owner_id:string}>();
  if(owner?.owner_id){
   const {enqueueUserNotification}=await import('./surfaces');
   await enqueueUserNotification({tenant,userId:owner.owner_id},{category:'feed_digest',title:'Rapport du matin prêt',body:`${candidateIds.length} méthode(s) proposée(s), ${ideaIds.length} idée(s), ${proposed.length} mémoire(s) à confirmer. Rien n’est activé sans vous.`,ref:reportId,dedupeKey:'memory-night:'+reportId});
  }
 }catch{/* the report itself is already journalised */}
 return {tenant,reportId,candidates:candidateIds.length,ideas:ideaIds.length,proposedPending:proposed.length};
}
// Called from platform-tick (every minute). The UTC night window plus the
// per-day journal claim make the effective cadence once per workspace per
// day; a missed window simply means no report that day, never a catch-up
// burst. `force` exists for tests and manual verification only.
export async function runMemoryNightTick(now=Date.now(),force=false){
 const readiness=memoryNightReadiness();
 if(!readiness.enabled)return {disabled:true,ran:0};
 const hour=new Date(now).getUTCHours();
 if(!force&&(hour<2||hour>5))return {disabled:false,ran:0,reason:'outside_night_window_utc'};
 const runDate=new Date(now).toISOString().slice(0,10);
 // Only workspaces that actually have memory, oldest activity first is not
 // meaningful here; the journal claim filters out those already done today.
 const tenants=(await db().prepare("SELECT DISTINCT workspace_id FROM resources WHERE kind='knowledge' AND status IN ('saved','proposed') AND workspace_id NOT IN (SELECT workspace_id FROM memory_night_runs WHERE run_date=?) LIMIT ?").bind(runDate,MAX_WORKSPACES_PER_TICK).all<{workspace_id:string}>()).results;
 let ran=0,candidates=0,ideas=0;
 for(const {workspace_id} of tenants){
  const result=await runWorkspace(workspace_id,runDate,now,readiness.creditCap);
  if(result){ran++;candidates+=result.candidates;ideas+=result.ideas;}
 }
 return {disabled:false,ran,candidates,ideas,creditsUsed:0,creditCap:readiness.creditCap,date:runDate};
}
export async function latestMemoryReport(tenant:string){
 const row=await db().prepare("SELECT id,title,data,created_at FROM resources WHERE workspace_id=? AND kind='memory_report' AND status='saved' ORDER BY created_at DESC LIMIT 1").bind(tenant).first<{id:string;title:string;data:string;created_at:number}>();
 if(!row)return null;
 try{return {id:row.id,title:row.title,createdAt:row.created_at,...JSON.parse(row.data) as Record<string,unknown>};}catch{return null;}
}
