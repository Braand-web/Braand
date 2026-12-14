// Deterministic, provider-free decision tools: business arithmetic from the
// user's own figures, a transparent weighted option comparison and a table
// extractor that feeds analyze_data. They compute only what they are given,
// invent no number and grant no permission.
import {z} from 'zod';
import {AppError} from './core.mjs';

const money=(value:number)=>Math.round(value*100)/100;
const percent=(value:number)=>Math.round(value*100000)/1000;

const numbersInput=z.object({
 currency:z.string().trim().min(1).max(8).default('XOF'),
 ops:z.array(z.object({op:z.enum(['margin','break_even','roi','conversion'])}).passthrough()).min(1).max(12),
}).strict();

export function analyzeNumbers(input:unknown){
 const p=numbersInput.parse(input??{});
 const results=p.ops.map((raw,index)=>{
  const label=`calcul ${index+1}`;
  if(raw.op==='margin'){
   const spec=z.object({op:z.literal('margin'),cost:z.number().finite().gt(0),price:z.number().finite().gt(0).optional(),marginRate:z.number().finite().gt(0).lt(0.9).optional()}).strict().parse(raw);
   if(spec.price!==undefined){
    const margin=money(spec.price-spec.cost);
    return {op:'margin',margin,currency:p.currency,marginRate:percent(margin/spec.price),markupRate:percent(margin/spec.cost),warning:margin<0?'Perte : le prix de vente est inférieur au coût.':undefined};
   }
   const rate=spec.marginRate;
   if(rate===undefined)throw new AppError(`« margin » exige un prix de vente ou un taux de marge cible (${label}).`,400,'numbers_invalid');
   const suggestedPrice=money(spec.cost/(1-rate));
   return {op:'margin',suggestedPrice,currency:p.currency,margin:money(suggestedPrice-spec.cost),marginRate:percent((suggestedPrice-spec.cost)/suggestedPrice)};
  }
  if(raw.op==='break_even'){
   const spec=z.object({op:z.literal('break_even'),fixedCosts:z.number().finite().min(0),unitPrice:z.number().finite().gt(0),unitCost:z.number().finite().min(0)}).strict().parse(raw);
   const contribution=spec.unitPrice-spec.unitCost;
   if(contribution<=0)throw new AppError('Le prix de vente unitaire doit dépasser le coût unitaire pour atteindre un seuil.',400,'numbers_invalid');
   const units=Math.ceil(spec.fixedCosts/contribution);
   return {op:'break_even',unitsToBreakEven:units,revenueToBreakEven:money(units*spec.unitPrice),currency:p.currency,contribution:money(contribution)};
  }
  if(raw.op==='roi'){
   const spec=z.object({op:z.literal('roi'),gain:z.number().finite().min(0),cost:z.number().finite().gt(0)}).strict().parse(raw);
   const roi=percent((spec.gain-spec.cost)/spec.cost);
   return {op:'roi',roi,net:money(spec.gain-spec.cost),currency:p.currency,verdict:roi>=0?'rentable':'non rentable'};
  }
  const spec=z.object({op:z.literal('conversion'),visitors:z.number().finite().int().gt(0),sales:z.number().finite().int().min(0)}).strict().parse(raw);
  return {op:'conversion',conversionRate:percent(spec.sales/spec.visitors),perTenThousand:Math.round(spec.sales/spec.visitors*10000)};
 });
 return {currency:p.currency,results,note:'Résultats calculés uniquement à partir des chiffres fournis ; aucun chiffre n\'est inventé.'};
}

const reversibilityScore={reversible:1,internal:0.6,external:0.2} as const;
const compareInput=z.object({
 question:z.string().trim().max(200).optional(),
 options:z.array(z.object({
  name:z.string().trim().min(1).max(80),
  cost:z.number().finite().min(0).optional(),
  delayDays:z.number().finite().min(0).optional(),
  risk:z.number().finite().int().min(0).max(5).optional(),
  reversibility:z.enum(['reversible','internal','external']),
 }).strict()).min(2).max(6),
 weights:z.object({cost:z.number().min(0).max(1).optional(),delay:z.number().min(0).max(1).optional(),risk:z.number().min(0).max(1).optional()}).strict().optional(),
}).strict();

export function compareOptions(input:unknown){
 const p=compareInput.parse(input??{});
 const w={cost:p.weights?.cost??0.3,delay:p.weights?.delay??0.2,risk:p.weights?.risk??0.3};
 const maxOf=(key:'cost'|'delayDays'|'risk')=>Math.max(...p.options.map(option=>option[key]??0));
 const maxima={cost:maxOf('cost'),delayDays:maxOf('delayDays'),risk:maxOf('risk')};
 const used={cost:w.cost>0&&maxima.cost>0,delay:w.delay>0&&maxima.delayDays>0,risk:w.risk>0&&maxima.risk>0};
 const usedWeight=Object.entries(used).filter(([,on])=>on).reduce((sum,[key])=>sum+w[key as keyof typeof w],0);
 if(usedWeight<=0)throw new AppError('Il faut au moins un critère chiffré (coût, délai ou risque) pour comparer.',400,'numbers_invalid');
 const ranked=p.options.map((option,index)=>{
  const parts={
   cost:used.cost?w.cost*(1-(option.cost??0)/maxima.cost):0,
   delay:used.delay?w.delay*(1-(option.delayDays??0)/maxima.delayDays):0,
   risk:used.risk?w.risk*(1-(option.risk??0)/5):0,
  };
  const score=Math.round((parts.cost+parts.delay+parts.risk)/usedWeight*1000)/10;
  return {name:option.name,index,score,parts,reversibility:option.reversibility,reversibilityNote:reversibilityScore[option.reversibility],detail:{
   cost:option.cost,delayDays:option.delayDays,risk:option.risk,
  }};
 }).sort((a,b)=>b.score-a.score||a.index-b.index);
 const best=ranked[0],tied=ranked.filter(option=>option.score===best.score).length>1;
 const strongest=(Object.entries(best.parts) as ['cost'|'delay'|'risk',number][])
  .filter(([key])=>used[key]&&best.parts[key]>0)
  .sort((a,b)=>b[1]-a[1])[0]?.[0];
 return {
  question:p.question,
  recommendation:{name:best.name,score:best.score,
   reason:tied?'Égalité : précisez les données ou les pondérations pour départager.':'Meilleur équilibre selon vos données, surtout sur « '+strongest+' ».',
  },
  criteriaUsed:Object.keys(used).filter(key=>used[key as keyof typeof used]),
  scale:'Score 0-100 : coût et délai relatifs au plus cher/plus lent des options, risque sur 5, réversibilité (reversible 1, internal 0,6, external 0,2) indiquée à part. Calcul déterministe à partir des données fournies.',
  ranked,
 };
}

const extractInput=z.object({
 text:z.string().min(1).max(100_000),
 format:z.enum(['auto','markdown','csv']).default('auto'),
 delimiter:z.enum([',',';','\t']).optional(),
}).strict();
const MAX_COLUMNS=40,MAX_ROWS=500,MAX_CELL=1000;

export function extractTable(input:unknown){
 const p=extractInput.parse(input??{});
 const lines=p.text.split(/\r?\n/).filter(line=>line.trim().length>0);
 let format=p.format;
 if(format==='auto'){
  const pipeLines=lines.filter(line=>line.trim().startsWith('|')).length;
  if(pipeLines>=2)format='markdown';
  else{
   const counts:Record<string,number>={',':0,';':0,'\t':0};
   for(const line of lines.slice(0,5))for(const key of Object.keys(counts))counts[key]+=line.split(key).length-1;
   const best=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
   if(!best||best[1]===0)throw new AppError('Aucun tableau détecté : il faut des lignes « | … | » ou un séparateur , ; ou tabulation.',400,'table_not_found');
   format='csv';
   p.delimiter=best[0] as ',';
  }
 }
 let columns:string[],rows:string[][];
 if(format==='markdown'){
  const parsed=lines.filter(line=>line.trim().startsWith('|')).map(line=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(cell=>cell.trim()));
  if(parsed.length<2)throw new AppError('Tableau Markdown trop court : il faut l\'en-tête et au moins une ligne de données.',400,'table_not_found');
  columns=parsed[0];
  rows=parsed.slice(1).filter(row=>!row.every(cell=>/^:?-{2,}:?$/.test(cell)));
 }else{
  const delimiter=p.delimiter??',';
  const parseCsvLine=(line:string)=>{const cells:string[]=[];let current='',quoted=false;
   for(let i=0;i<line.length;i++){const char=line[i];
    if(quoted){if(char==='"'&&line[i+1]==='"'){current+='"';i++;}else if(char==='"')quoted=false;else current+=char;}
    else if(char==='"'&&current==='')quoted=true;
    else if(char===delimiter){cells.push(current);current='';}
    else current+=char;}
   cells.push(current);return cells;};
  columns=parseCsvLine(lines[0]);
  rows=lines.slice(1).map(parseCsvLine);
 }
 if(!columns.length||columns.every(column=>column===''))throw new AppError('En-tête du tableau illisible.',400,'table_not_found');
 const truncated=rows.length>MAX_ROWS||columns.length>MAX_COLUMNS;
 columns=columns.slice(0,MAX_COLUMNS).map((column,index)=>column||`colonne ${index+1}`);
 rows=rows.slice(0,MAX_ROWS).map(row=>{const cells=row.slice(0,MAX_COLUMNS).map(cell=>cell.slice(0,MAX_CELL));while(cells.length<columns.length)cells.push('');return cells;});
 return {columns,rows:rows.map(row=>row.map(cell=>{
  const value=cell.trim();
  if(value==='')return null;
  if(/^-?\d+(?:[.,]\d+)?$/.test(value))return Number(value.replace(',','.'));
  return value;
 })),rowCount:rows.length,truncated,
  next:`Passez ces données à analyze_data (format inline, columns/rows) pour les filtrer, les grouper ou les exporter.`};
}
