import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeNumbers,compareOptions,extractTable} from '../lib/decision-tools.ts';

test('analyzeNumbers computes margins, break-even, ROI and conversion from provided figures',()=>{
 const out=analyzeNumbers({currency:'XOF',ops:[
  {op:'margin',cost:1000,price:1500},
  {op:'margin',cost:10000,marginRate:0.3},
  {op:'break_even',fixedCosts:100000,unitPrice:2500,unitCost:1500},
  {op:'roi',gain:150000,cost:100000},
  {op:'conversion',visitors:4000,sales:120},
 ]});
 const [margin,suggested,breakeven,roi,conversion]=out.results;
 assert.equal(out.currency,'XOF');
 assert.equal(margin.margin,500);assert.equal(margin.marginRate,33.333);assert.equal(margin.markupRate,50);
 assert.equal(suggested.suggestedPrice,14285.71);assert.equal(suggested.margin,4285.71);
 assert.equal(breakeven.unitsToBreakEven,100);assert.equal(breakeven.revenueToBreakEven,250000);assert.equal(breakeven.contribution,1000);
 assert.equal(roi.roi,50);assert.equal(roi.net,50000);assert.equal(roi.verdict,'rentable');
 assert.equal(conversion.conversionRate,3);
 assert.match(out.note,/aucun chiffre n'est inventé/);
});

test('analyzeNumbers refuses incomplete or contradictory figures',()=>{
 assert.throws(()=>analyzeNumbers({ops:[{op:'margin',cost:1000}]}),error=>error.code==='numbers_invalid');
 assert.throws(()=>analyzeNumbers({ops:[{op:'break_even',fixedCosts:1000,unitPrice:500,unitCost:500}]}),error=>error.code==='numbers_invalid');
 assert.throws(()=>analyzeNumbers({ops:[{op:'margin',cost:-5,price:10}]}));
});

test('compareOptions ranks transparently and gives one recommendation',()=>{
 const out=compareOptions({question:'Hébergement du rendu vidéo',options:[
  {name:'Conteneur à la demande',cost:15000,delayDays:2,risk:1,reversibility:'reversible'},
  {name:'VPS toujours allumé',cost:25000,delayDays:5,risk:2,reversibility:'internal'},
  {name:'Prestataire externe',cost:50000,delayDays:1,risk:4,reversibility:'external'},
 ]});
 assert.equal(out.recommendation.name,'Conteneur à la demande');
 assert.equal(out.ranked[0].name,'Conteneur à la demande');
 assert.deepEqual(out.criteriaUsed,['cost','delay','risk']);
 assert.equal(out.ranked[2].name,'Prestataire externe');
 const weighted=compareOptions({options:[
  {name:'Lent et sûr',cost:1000,delayDays:10,risk:0,reversibility:'reversible'},
  {name:'Rapide et risqué',cost:1000,delayDays:1,risk:5,reversibility:'reversible'},
 ],weights:{cost:0,delay:0,risk:1}});
 assert.equal(weighted.recommendation.name,'Lent et sûr');
 assert.throws(()=>compareOptions({options:[{name:'A',reversibility:'reversible'},{name:'B',reversibility:'reversible'}]}),error=>error.code==='numbers_invalid');
});

test('extractTable parses Markdown and CSV into analyze_data rows',()=>{
 const md=extractTable({text:`| Produit | Prix |\n| --- | --- |\n| Savon karité | 1500 |\n| Beurre |  |`});
 assert.deepEqual(md.columns,['Produit','Prix']);
 assert.deepEqual(md.rows,[['Savon karité',1500],['Beurre',null]]);
 assert.equal(md.truncated,false);
 const csv=extractTable({text:'nom;montant\n"Bois, teck";2500\n"Acajou";4000'});
 assert.deepEqual(csv.columns,['nom','montant']);
 assert.deepEqual(csv.rows,[['Bois, teck',2500],['Acajou',4000]]);
 const quoted=extractTable({text:'a,b\n"ligne ""citée""",2',format:'csv'});
 assert.deepEqual(quoted.rows,[['ligne "citée"',2]]);
 assert.throws(()=>extractTable({text:'une simple phrase sans tableau'}),error=>error.code==='table_not_found');
 const big=extractTable({text:'a,b\n'+Array.from({length:510},(_,i)=>i+','+i).join('\n')});
 assert.equal(big.rows.length,500);assert.equal(big.truncated,true);
});
