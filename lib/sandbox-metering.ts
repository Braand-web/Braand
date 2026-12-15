// Sandbox compute metering + per-plan quota (B-07). Exec minutes are charged
// in credits on the run's existing hold through agent_tool_usage: claim
// reserves the ceiling atomically (same guard as every paid tool), confirm
// settles the actual minutes, reject frees the reservation. The plan quota
// caps total sandbox minutes per billing period per workspace.
import {db} from './server';
import {AppError} from './core.mjs';
import {claimToolUsage,confirmToolUsage,rejectToolUsage} from './tool-usage';
import type {RunBudget} from './metering';
import type {SandboxMeter} from './code-sandbox';
import {sandboxPlanQuota,sandboxUnitsPerMinute} from './sandbox-policy.mjs';
import {config} from './server';

export async function sandboxPlan(organization:string,now=Date.now()):Promise<{plan:string;periodStart:number}>{
 const row=await db().prepare("SELECT COALESCE(catalog_plan,plan) plan,start_at FROM billing_subscriptions WHERE organization_id=? AND status='active' AND start_at<=? AND end_at>? ORDER BY start_at DESC LIMIT 1").bind(organization,now,now).first<{plan:string;start_at:number}>().catch(()=>null);
 if(row?.plan)return {plan:row.plan,periodStart:row.start_at};
 return {plan:'free',periodStart:now-30*86400000};
}

/** Minutes already consumed (settled) or reserved (pending) this period. */
export async function sandboxMinutesUsed(tenant:string,periodStart:number,unitsPerMinute:number):Promise<number>{
 const row=await db().prepare("SELECT COALESCE(SUM(CASE WHEN status='complete' THEN COALESCE(actual_units,0) WHEN status IN ('pending','unknown') THEN ceiling_units ELSE 0 END),0) units FROM agent_tool_usage WHERE workspace_id=? AND provider='code_sandbox' AND created_at>=?").bind(tenant,periodStart).first<{units:number}>().catch(()=>null);
 return (row?.units||0)/unitsPerMinute;
}

export function makeSandboxMeter(budget:RunBudget,tenant:string,plan:string,periodStart:number):SandboxMeter{
 const quota=sandboxPlanQuota(plan);
 const rate=sandboxUnitsPerMinute((config() as Record<string,unknown>).CODE_SANDBOX_UNITS_PER_MINUTE);
 return {
  async claim({tool,ceilingUnits,timeoutSeconds}){
   const used=await sandboxMinutesUsed(tenant,periodStart,rate);
   if(used+timeoutSeconds/60>quota.minutesPerPeriod)throw new AppError('Le quota de temps de calcul du bac à sable de votre forfait est atteint pour cette période ('+quota.minutesPerPeriod+' minutes). Rends le résultat obtenu et ses limites.',409,'sandbox_quota_exhausted');
   const id=await claimToolUsage(budget,'code_sandbox',tool,ceilingUnits,{unitsPerMinute:rate,timeoutSeconds,plan});
   return {
    confirm:(actualUnits:number)=>confirmToolUsage(id,actualUnits),
    reject:()=>rejectToolUsage(id),
   };
  },
 };
}
