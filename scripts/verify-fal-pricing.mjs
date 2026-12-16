// Verify fal.ai billing units and prices for every bounded candidate model.
// Run with the administrator's fal key in the environment: FAL_KEY=... node scripts/verify-fal-pricing.mjs
// The key is read from the environment only and never printed or saved.
// Without a key the script stops with the exact step to take; it never
// invents a price or guesses a billing unit.
import {writeFile} from 'node:fs/promises';
import {CANDIDATES,boundedModel} from './fal-model-candidates.mjs';

const KEY=process.env.FAL_KEY;
if(!KEY){console.error('FAL_KEY manquante. Lancez : FAL_KEY=<cle> node scripts/verify-fal-pricing.mjs (la cle reste dans l\'environnement, jamais affichee).');process.exit(2);}
const PRICING_URL='https://api.fal.ai/v1/models/pricing';

async function fetchJson(url){const response=await fetch(url,{headers:{Authorization:'Key '+KEY},signal:AbortSignal.timeout(30000)});const text=await response.text();if(!response.ok)throw Error('HTTP '+response.status+' — '+(text.includes('authorization_error')?'cle refusee par fal':text.slice(0,200)));return JSON.parse(text);}

const rows=new Map();
try{const pricing=await fetchJson(PRICING_URL);for(const row of pricing.prices||[])rows.set(row.endpoint_id,row);}
catch(error){console.error('Lecture des prix fal impossible : '+error.message);console.error('Verifiez que la cle fal est valide et qu\'elle a acces aux prix (https://api.fal.ai/v1/models/pricing).');process.exit(1);}

const report={checkedAt:new Date().toISOString(),pricingSource:PRICING_URL,models:[]};
let priced=0,closed=0,unitMismatch=0;
for(const candidate of CANDIDATES){
  const entry={id:candidate.id,name:candidate.name,kind:candidate.kind,tasks:candidate.tasks};
  try{
    const response=await fetch('https://fal.ai/api/openapi/queue/openapi.json?endpoint_id='+encodeURIComponent(candidate.id),{signal:AbortSignal.timeout(20000)});
    if(!response.ok){entry.status='schema_unavailable';entry.detail='schema HTTP '+response.status;closed++;report.models.push(entry);continue;}
    const result=boundedModel(candidate,await response.json());
    if(result.skip){entry.status='unbounded';entry.detail=result.skip;closed++;report.models.push(entry);continue;}
    entry.unit=result.model.unit;entry.maxUnits=result.model.maxUnits;
    const price=rows.get(candidate.id);
    if(!price){entry.status='not_priced';entry.detail='absent de la reponse pricing fal';closed++;}
    else if(price.unit!==result.model.unit){entry.status='unit_mismatch';entry.detail='fal facture "'+price.unit+'" a '+price.unit_price+' USD, le catalogue attend "'+result.model.unit+'" — demander un alignement d\'unite avant activation';entry.falPrice={unit:price.unit,unitPrice:price.unitPrice,currency:price.currency};unitMismatch++;}
    else{entry.status='ready';entry.falPrice={unit:price.unit,unitPrice:price.unitPrice,currency:price.currency};entry.suggestedPolicyItem={id:candidate.id,unit:result.model.unit,maxUnits:result.model.maxUnits};priced++;}
  }catch(error){entry.status='error';entry.detail=String(error).slice(0,200);closed++;}
  report.models.push(entry);
}
report.summary={ready:priced,closed:closed,unitMismatch};
const out=new URL('../fal-pricing-report.json',import.meta.url);
await writeFile(out,JSON.stringify(report,null,1));
console.log('Modeles prets (unite confirmee + prix verifie) : '+priced);
console.log('Modeles fermes (schema non bornable ou prix absent) : '+closed);
console.log('Ecarts d\'unite a trancher : '+unitMismatch);
console.log('Rapport ecrit : '+out.pathname.slice(1));
for(const m of report.models.filter(x=>x.status==='ready'))console.log('  ready  '+m.id+'  '+m.falPrice.unitPrice+' USD / '+m.falPrice.unit);
for(const m of report.models.filter(x=>x.status==='unit_mismatch'))console.log('  ECART  '+m.id+'  fal="'+m.falPrice.unit+'" vs catalogue="'+m.unit+'"');
