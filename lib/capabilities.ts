import {codeSandboxReady} from './code-sandbox';
import {routedModel} from './model-router';
import {routineReadiness} from './routines';
import { config } from './server';
import { modelReadiness } from './metering';
import { workReadiness } from './work';
import { researchReadiness } from './research';
import { browserReadiness } from './browser';
import { socialReadiness } from './social-adapters';
import { NETWORKS } from './platform-contracts';
import { falCatalog, falAvailability } from './providers';
import type { BillingIdentity } from './billing';
import { renderReadiness, videoEditingReadiness } from './media-render';
import { durableReadiness } from './durable-missions';
import { toolCatalog } from './tools-catalog.mjs';
// B-14: this is the single source of capability readiness. Surfaces (the
// workspace route, plan copy) read it instead of hardcoding their own
// booleans, so what is sold and what is shown cannot drift apart.
function expertReady(){try{routedModel(config(),{task:'review',modelKey:'fable52'});return true;}catch{return false;}}
export function workspaceCapabilities(who: BillingIdentity) { const c = config(), model = modelReadiness(), work = workReadiness(), research = researchReadiness(), browser = browserReadiness(); let media = false; try {
    media = !!c.FAL_KEY && falAvailability().ready && falCatalog().length > 0;
}
catch { /* An invalid catalog is unavailable. */ } return { asOf: Date.now(), expert:{ready:expertReady(),role:'read_only_advisor',limitPerRun:1},operations:{ready:true,privateTables:true,externalWrites:false}, canWrite: ['owner', 'admin', 'editor'].includes(who.role), canApprove: ['owner', 'admin', 'approver'].includes(who.role), conversation: { ready: model.ready, reason: model.reason }, work: { ready: work.enabled, reason: work.reason }, autonomy: { ready: durableReadiness().enabled, reason: durableReadiness().enabled ? null : 'activation_pending' }, research, routines:routineReadiness(), analysis:{ready:!!c.BUCKET,features:['select','filter','group','sort','limit','csv_export'],limits:{rows:500,columns:40,inputBytes:131072,steps:8}},software:{ready:!!c.BUCKET,sourceZip:true,executionReady:codeSandboxReady(c),testsReady:codeSandboxReady(c),deploymentReady:false,executionReason:codeSandboxReady(c)?null:'isolated_runtime_required',limits:{files:32,bytes:131072}},documents:{ready:true,formats:['docx','xlsx','pptx','pdf','html','csv','md'],pdfScripts:'latin'}, credentials:{ready:c.VAULT_ENABLED==='true'&&!!c.CREDENTIAL_VAULT},browser: { ready: browser.ready, reason: browser.ready ? null : 'verification_pending', limits: browser.limits }, media: { ready: media, reason: media ? null : falAvailability().reason || 'configuration_pending' }, assembly: renderReadiness(), videoEditing:videoEditingReadiness(), social: NETWORKS.map(network => ({ network, ...socialReadiness(network) })), tools: toolCatalog({sandbox:codeSandboxReady(c),research:!!research.ready,browser:browser.ready,media,credentials:c.VAULT_ENABLED==='true'&&!!c.CREDENTIAL_VAULT,routines:routineReadiness().ready,autonomy:durableReadiness().enabled,social:NETWORKS.some(network=>{try{return !!(socialReadiness(network) as {ready?:boolean}).ready;}catch{return false;}}),toolsRegistry:c.TOOLS_REGISTRY_ENABLED==='true'}), toolsRegistry:{enabled:c.TOOLS_REGISTRY_ENABLED==='true',reason:c.TOOLS_REGISTRY_ENABLED==='true'?null:'activation_pending'}, mediaPipeline:{enabled:c.MEDIA_PIPELINE_ENABLED==='true',asr:(()=>{try{return falCatalog().some(item=>(item.tasks||[]).includes('transcription'));}catch{return false;}})(),asrReason:'asr_not_configured_unless_catalogued',edit:videoEditingReadiness()}, siteOrders:{enabled:c.SITE_ORDERS_ENABLED==='true',reason:c.SITE_ORDERS_ENABLED==='true'?null:'activation_pending'}, limits: { parallelTasks: 3, standardResearch: { queries: 5, pages: 10 }, latePublicationMinutes: 15 } }; }
