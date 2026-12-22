import {z} from 'zod';
import {currentPricingRate} from './model-pricing';
import {modelRateEnvironment} from './model-rate-refresh';
import {withRoutingDefaults} from './model-routing-defaults';
import {AppError} from './core.mjs';
import {modelRateSchema,type ModelRate} from './model-protocol';

export const MODEL_TASKS=['conversation','orchestration','creative','campaigns','extraction','analysis','review','coding','browser','video_motion'] as const;
export type ModelTask=typeof MODEL_TASKS[number];
export const MODEL_TIERS=['light','standard','advanced'] as const;
export type ModelTier=typeof MODEL_TIERS[number];
export type RoutingRequest={task:ModelTask;tier?:ModelTier;modelKey?:ModelKey;escalation?:{reason:'validation_failed'|'contradictory_evidence'|'incomplete_result';attempt:1}};
export const REASONING_MODELS={
 sol:{provider:'openai',model:'gpt-6.1-sol'},
 haiku:{provider:'anthropic',model:'claude-haiku-5-5'},
 sonnet:{provider:'anthropic',model:'claude-sonnet-5-5'},
 astra:{provider:'openai',model:'gpt-6-astra'},
 opus:{provider:'anthropic',model:'claude-opus-5-5'},
 solpro:{provider:'openrouter',model:'openai/gpt-6.1-sol-pro'},
 terra:{provider:'openrouter',model:'openai/gpt-6.1-terra'},
 fable:{provider:'openrouter',model:'anthropic/claude-fable-5.1'},
 fable52:{provider:'openrouter',model:'anthropic/claude-fable-5.2'},
 // Two-brain policy (upgrade 2026-12-15): exactly two brains, like the
 // reference product. Rapide does 90-95% of work; Puissant is escalation only.
 rapide:{provider:'openrouter',model:'deepseek/deepseek-v4.1-flash'},
 puissant:{provider:'openrouter',model:'anthropic/claude-opus-5.5'},
} as const;
export type ModelKey=keyof typeof REASONING_MODELS;
const taskModel:Record<ModelTask,ModelKey>={conversation:'sol',orchestration:'sol',creative:'sonnet',campaigns:'sonnet',extraction:'haiku',analysis:'astra',review:'opus',coding:'opus',browser:'sonnet',video_motion:'opus'};
const adaptiveTaskModel:Record<ModelTask,ModelKey>={conversation:'haiku',orchestration:'sonnet',creative:'sonnet',campaigns:'sonnet',extraction:'haiku',analysis:'opus',review:'opus',coding:'opus',browser:'sonnet',video_motion:'opus'};
const tierModel:Record<ModelTier,ModelKey>={light:'haiku',standard:'sonnet',advanced:'opus'};
const openRouterModels:Partial<Record<ModelKey,string>>={solpro:'openai/gpt-6.1-sol-pro',terra:'openai/gpt-6.1-terra',fable:'anthropic/claude-fable-5.1',fable52:'anthropic/claude-fable-5.2',haiku:'anthropic/claude-haiku-5.5',sonnet:'anthropic/claude-sonnet-5.5',opus:'anthropic/claude-opus-5.5',rapide:'deepseek/deepseek-v4.1-flash',puissant:'anthropic/claude-opus-5.5'};
const routingSchema=z.object({task:z.enum(MODEL_TASKS),modelKey:z.enum(['sol','solpro','terra','fable','fable52','haiku','sonnet','astra','opus','rapide','puissant']).optional(),tier:z.enum(MODEL_TIERS).optional(),escalation:z.object({reason:z.enum(['validation_failed','contradictory_evidence','incomplete_result']),attempt:z.literal(1)}).strict().optional()}).strict();
const entrySchema=z.object({enabled:z.literal(true),transport:z.enum(['openai','anthropic','openrouter']).optional(),rate:modelRateSchema,maxInputTokens:z.number().int().min(1).max(100000),maxOutputTokens:z.number().int().min(128).max(32768)}).strict();
export type RoutedModel={key:ModelKey;provider:'openai'|'anthropic'|'openrouter';model:string;rate:ModelRate;maxInputTokens:number;maxOutputTokens:number;apiKey:string;url:string;headers:Record<string,string>;routing:RoutingRequest};
export function routingEnabled(env:Record<string,string|undefined>){return env.MODEL_ROUTING_ENABLED==='true';}
export function routingReadiness(env:Record<string,string|undefined>){
 const enabled=routingEnabled(env),adaptive=enabled&&env.MODEL_ROUTING_POLICY==='adaptive',twoBrains=enabled&&env.MODEL_ROUTING_POLICY==='two-brains';
 const tiers=Object.fromEntries(MODEL_TIERS.map(tier=>{if(!adaptive)return [tier,false];try{routedModel(env,{task:'conversation',tier});return [tier,true];}catch{return [tier,false];}}));
 const brains=Object.fromEntries((['rapide','puissant'] as const).map(key=>{if(!twoBrains)return [key,false];try{routedModel(env,{task:'conversation',modelKey:key});return [key,true];}catch{return [key,false];}}));
 return {enabled,policy:twoBrains?'two-brains':adaptive?'adaptive':enabled?'task':'default',tiers,brains};
}
// Selection accepts a server-owned task, never user text, a model name, URL or key.
// One identified validation problem permits one higher-capability attempt. It is
// not an automatic retry policy, especially after a tool has changed a service.
export function routedModel(env:Record<string,string|undefined>,request:RoutingRequest={task:'conversation'},now=Date.now()):RoutedModel{
 env=modelRateEnvironment(withRoutingDefaults(env),now);
 const decision=routingSchema.safeParse(request);if(!decision.success)throw new AppError('Contexte de routage invalide.',400,'model_route_invalid');
 const adaptive=env.MODEL_ROUTING_POLICY==='adaptive',twoBrains=env.MODEL_ROUTING_POLICY==='two-brains';
 const {task,tier,escalation,modelKey}=decision.data;let key=modelKey??(twoBrains?(tier==='advanced'?'puissant':'rapide'):task==='video_motion'?'opus':adaptive&&tier?tierModel[tier]:(adaptive?adaptiveTaskModel:taskModel)[task]);
 if(modelKey&&escalation)throw new AppError('Le modèle choisi ne peut pas être remplacé automatiquement.',409,'manual_model_locked');
 if(escalation){if(key==='astra'||key==='opus'||key==='puissant')throw new AppError('La limite de montée en gamme est atteinte.',409,'model_escalation_limit');key=twoBrains?'puissant':adaptive?(key==='haiku'?'sonnet':'opus'):'astra';}
 let catalog:unknown;try{catalog=JSON.parse(env.MODEL_ROUTING_CATALOG_JSON||'{}');}catch{throw new AppError('Catalogue IA invalide.',503,'model_not_configured');}
 const entries=z.record(z.unknown()).safeParse(catalog),parsed=entrySchema.safeParse(entries.success?entries.data[key]:undefined);
 if(!parsed.success)throw new AppError('Le modèle requis et son tarif doivent être configurés.',503,'rate_unverified');
 const definition=REASONING_MODELS[key],entry=parsed.data,provider=entry.transport||definition.provider,model=provider==='openrouter'?openRouterModels[key]:definition.model;
 if(['solpro','terra','fable','fable52','rapide','puissant'].includes(key)&&provider!=='openrouter')throw new AppError('Ce modèle n’est pas disponible pour le moment.',503,'model_not_configured');
 if(model)entry.rate=currentPricingRate(model,provider,now)||entry.rate;
 const age=now-Date.parse(entry.rate.verifiedAt);
 if(!model||provider!=='openrouter'&&provider!==definition.provider||entry.rate.model!==model||entry.rate.provider&&entry.rate.provider!==provider||!Number.isFinite(age)||age<0||age>86400000||provider==='openrouter'&&(typeof entry.rate.fundingFeeBps!=='number'||!Number.isFinite(entry.rate.fundingFeeBps)||entry.rate.fundingFeeBps<0||entry.rate.fundingFeeBps>10000))throw new AppError('Le tarif exact du modèle et le taux de change doivent être vérifiés.',503,'rate_unverified');
 const apiKey=env[provider==='openrouter'?'OPENROUTER_API_KEY':provider==='openai'?'OPENAI_API_KEY':'ANTHROPIC_API_KEY']?.trim();if(!apiKey)throw new AppError('Le fournisseur IA requis n’est pas configuré sur le serveur.',503,'model_not_configured');
 const headers:Record<string,string>=provider==='openai'?{'Authorization':'Bearer '+apiKey,'Content-Type':'application/json'}:provider==='openrouter'?{'Authorization':'Bearer '+apiKey,'Content-Type':'application/json','X-OpenRouter-Metadata':'enabled'}:{'x-api-key':apiKey,'anthropic-version':'2023-06-01','Content-Type':'application/json'};
 return {key,provider,model,rate:{...entry.rate,provider},maxInputTokens:Math.min(entry.maxInputTokens,typeof entry.rate.maxInputTokens==='number'?entry.rate.maxInputTokens:entry.maxInputTokens),maxOutputTokens:entry.maxOutputTokens,apiKey,url:provider==='openai'?'https://api.openai.com/v1/responses':provider==='openrouter'?'https://openrouter.ai/api/v1/messages':'https://api.anthropic.com/v1/messages',headers,routing:decision.data};
}
