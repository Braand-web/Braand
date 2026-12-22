// Two brains by default (Rapide DeepSeek V4.1 Flash, Puissant Claude Opus
// 5.5, owner mandate 2026-12-15), without extra Worker variables (the
// Worker is at its 64-variable limit). The catalog is derived from the current
// OpenRouter tariff: same Braand fees and sources, one entry per level —
// light Haiku 5.5, standard Sonnet 5.5, advanced Opus 5.5 and an optional
// read-only Fable 5.2 advisor. Sonnet, Opus and Fable
// start with an expired verification date, so they can never be billed before
// the live OpenRouter price refresh confirms their real cost. Explicit
// MODEL_ROUTING_* variables always win (rollback without code).
import {modelRateSchema} from './model-protocol';

export const ADAPTIVE_BRAIN_DEFAULT=true;
const LEVELS={haiku:'anthropic/claude-haiku-5.5',sonnet:'anthropic/claude-sonnet-5.5',opus:'anthropic/claude-opus-5.5',fable52:'anthropic/claude-fable-5.2',rapide:'deepseek/deepseek-v4.1-flash',puissant:'anthropic/claude-opus-5.5'} as const;
const cache=new Map<string,string>();

export function withRoutingDefaults<T extends object>(env:T):T{
 const values=env as Record<string,unknown>;
 // Explicit catalog (production): synthesize the two brains when absent,
 // reusing an existing entry's Braand fees/sources with an expired
 // verification date, so the live price refresh must confirm their real
 // OpenRouter cost before either can be billed (fail-closed).
 if(values.MODEL_ROUTING_ENABLED==='true'&&typeof values.MODEL_ROUTING_CATALOG_JSON==='string'){
  try{
   const catalog=JSON.parse(values.MODEL_ROUTING_CATALOG_JSON) as Record<string,{enabled?:unknown;transport?:unknown;maxInputTokens?:unknown;maxOutputTokens?:unknown;rate?:unknown}>;
   const missing=(['rapide','puissant'] as const).filter(key=>!catalog[key]);
   if(missing.length){
    const donor=Object.values(catalog).find(entry=>entry?.enabled===true&&entry?.transport==='openrouter'&&modelRateSchema.safeParse(entry.rate).success);
    if(donor){
     const base=modelRateSchema.parse(donor.rate);
     for(const key of missing)catalog[key]={enabled:true,transport:'openrouter',maxInputTokens:typeof donor.maxInputTokens==='number'?donor.maxInputTokens:90000,maxOutputTokens:typeof donor.maxOutputTokens==='number'?donor.maxOutputTokens:8192,rate:{...base,model:LEVELS[key],verifiedAt:'1970-01-01T00:00:00.000Z'}};
     return {...env,MODEL_ROUTING_CATALOG_JSON:JSON.stringify(catalog)} as T;
    }
   }
  }catch{/* Invalid explicit catalog stays untouched: routing fails closed. */}
  return env;
 }
 if(!ADAPTIVE_BRAIN_DEFAULT||values.MODEL_ROUTING_ENABLED!==undefined||typeof values.OPENROUTER_API_KEY!=='string'||!values.OPENROUTER_API_KEY||typeof values.OPENROUTER_RATE_JSON!=='string')return env;
 if(values.LLM_PROVIDER&&values.LLM_PROVIDER!=='openrouter')return env;
 const raw=values.OPENROUTER_RATE_JSON;let catalog=cache.get(raw);
 if(!catalog){
  const parsed=modelRateSchema.safeParse((()=>{try{return JSON.parse(raw);}catch{return null;}})());
  if(!parsed.success||parsed.data.provider&&parsed.data.provider!=='openrouter')return env;
  const base=parsed.data,maxInputTokens=Math.min(100000,typeof base.maxInputTokens==='number'?base.maxInputTokens:90000);
  catalog=JSON.stringify(Object.fromEntries(Object.entries(LEVELS).map(([key,model])=>[key,{enabled:true,transport:'openrouter',maxInputTokens,maxOutputTokens:8192,
   rate:model===base.model?base:{...base,model,verifiedAt:'1970-01-01T00:00:00.000Z'}}])));
  cache.set(raw,catalog);
 }
 return {...env,MODEL_ROUTING_ENABLED:'true',MODEL_ROUTING_POLICY:typeof values.MODEL_ROUTING_POLICY==='string'?values.MODEL_ROUTING_POLICY:'two-brains',MODEL_ROUTING_CATALOG_JSON:catalog} as T;
}
