import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,calculateExpressions,parseFrenchNumber,formatFrenchNumber} from '../lib/calculator.mjs';
import {percentile,summarizeLatency} from '../lib/latency.mjs';
import {markdownCitation,safeSourceUrl} from '../lib/citation-format.mjs';
import {rankFileSearch,searchSnippet} from '../lib/file-search.mjs';
import {hashShareToken,isShareActive,newShareToken,shareTtlMs,SHARE_LINK_MAX_TTL_MS} from '../lib/share-links.mjs';
import {shouldSaveData,dataSaverHints} from '../lib/data-saver.mjs';
import {evaluateSmoke} from '../lib/smoke-checks.mjs';
import {secureResponse} from '../lib/response-security.mjs';
import {scanUploadThreats} from '../lib/file-policy.mjs';

test('calculator: French numbers, percent, functions, precedence',()=>{
  assert.equal(parseFrenchNumber('1 234,56'),1234.56);
  assert.equal(parseFrenchNumber('1.234,56'),1234.56);
  assert.equal(parseFrenchNumber('1,234.56'),1234.56);
  assert.equal(calculate('1 234,56 × 2'),2469.12);
  assert.equal(calculate('(10 + 5) / 3'),5);
  assert.equal(calculate('200 × 15 %'),30);
  assert.equal(calculate('2^10'),1024);
  assert.equal(calculate('sqrt(144) + max(3; 7)'),19);
  assert.equal(calculate('-5 + 3'),-2);
  assert.match(formatFrenchNumber(1234.5),/1.234,5/u);
  assert.equal(calculateExpressions({expressions:['1,5+1,5']}).results[0].value,3);
  for(const bad of ['1/0','foo(2)','1+','(1+2','1;2','process.exit()',''])assert.throws(()=>calculate(bad),bad);
});

test('latency p50/p95 per model, nearest-rank',()=>{
  assert.equal(percentile([100,200,300,400],50),200);
  assert.equal(percentile([100,200,300,400],95),400);
  assert.equal(percentile([],50),null);
  const summary=summarizeLatency([
    {model:'rapide',durationMs:100,firstTextMs:40},
    {model:'rapide',durationMs:300,firstTextMs:60},
    {model:'puissant',durationMs:900,firstTextMs:null},
  ]);
  assert.equal(summary[0].model,'rapide');
  assert.equal(summary[0].samples,2);
  assert.equal(summary[1].firstTextP50Ms,null);
});

test('citations are clickable only for real public URLs',()=>{
  assert.equal(markdownCitation({title:'Rapport [2026]',url:'https://example.com/a',accessedAt:0}),
    '[Rapport 2026 ](https://example.com/a) (consulté le 1970-01-01)');
  assert.equal(safeSourceUrl('javascript:alert(1)'),null);
  assert.equal(safeSourceUrl('https://user:pass@example.com/'),null);
  assert.equal(markdownCitation({title:'x',url:'pas une url'}),null);
});

test('file full-text search ranks title above body, accent-insensitive',()=>{
  const rows=[
    {id:'a',title:'Budget prévisionnel',text:'rien ici',updatedAt:1},
    {id:'b',title:'Notes',text:'le budget previsionnel est prêt',updatedAt:2},
    {id:'c',title:'Autre',text:'sans rapport',updatedAt:3},
  ];
  const results=rankFileSearch(rows,'prévisionnel');
  assert.deepEqual(results.map(r=>r.id),['a','b']);
  assert.match(searchSnippet('avant '.repeat(30)+'cible après','cible'),/cible/u);
  assert.deepEqual(rankFileSearch(rows,'x'),[]);
});

test('share links: hashed token, bounded ttl, expiry and revocation',async()=>{
  const token=newShareToken(()=>new Uint8Array(32).fill(7));
  assert.match(token,/^[a-f0-9]{64}$/u);
  const hash=await hashShareToken(token);
  assert.match(hash,/^[a-f0-9]{64}$/u);
  assert.notEqual(hash,token);
  assert.equal(await hashShareToken('pas-un-jeton'),null);
  assert.equal(shareTtlMs(24*30),SHARE_LINK_MAX_TTL_MS);
  assert.throws(()=>shareTtlMs(0));
  assert.equal(isShareActive({expires_at:2000,revoked_at:null},1000),true);
  assert.equal(isShareActive({expires_at:1000,revoked_at:null},1000),false);
  assert.equal(isShareActive({expires_at:2000,revoked_at:500},1000),false);
});

test('data saver: preference wins, then Save-Data, then slow link',()=>{
  assert.equal(shouldSaveData({preference:'on',effectiveType:'4g'}),true);
  assert.equal(shouldSaveData({preference:'off',saveData:true}),false);
  assert.equal(shouldSaveData({saveData:true}),true);
  assert.equal(shouldSaveData({effectiveType:'3g'}),true);
  assert.equal(shouldSaveData({effectiveType:'4g',downlinkMbps:10}),false);
  assert.equal(dataSaverHints(true).autoplayMedia,false);
});

test('smoke evaluation requires health, headers and pricing',()=>{
  const good=evaluateSmoke({
    health:{status:200,body:{status:'ok'}},
    home:{status:200,headers:{'strict-transport-security':'max-age=31536000; includeSubDomains',
      'content-security-policy':"frame-ancestors 'self'",'x-content-type-options':'nosniff'}},
    pricing:{status:200},
  });
  assert.equal(good.ok,true);
  const bad=evaluateSmoke({health:{status:503,body:{}},home:{status:200,headers:{}},pricing:{status:404}});
  assert.equal(bad.ok,false);
  assert.ok(bad.checks.filter(c=>!c.ok).length>=4);
});

test('security headers: HSTS 1 year, COOP, CSP preserved',()=>{
  const response=secureResponse(new Response('ok'),new Request('https://braand.fun/'));
  assert.match(response.headers.get('strict-transport-security'),/max-age=31536000/u);
  assert.equal(response.headers.get('cross-origin-opener-policy'),'same-origin-allow-popups');
  assert.match(response.headers.get('content-security-policy'),/frame-ancestors/u);
  const http=secureResponse(new Response('ok'),new Request('http://localhost/'));
  assert.equal(http.headers.get('strict-transport-security'),null);
});

test('upload scan refuses active PDF content, accepts plain PDF',()=>{
  const pdf=text=>new TextEncoder().encode('%PDF-1.7\n'+text);
  assert.equal(scanUploadThreats(pdf('1 0 obj <<>> endobj'),'application/pdf'),null);
  assert.equal(scanUploadThreats(pdf('/OpenAction << /S /JavaScript >>'),'application/pdf')?.code,'pdf_active_content');
  assert.equal(scanUploadThreats(new Uint8Array([1,2,3]),'image/png'),null);
});

test('streaming resume survives transient poll failures without replay',async()=>{
  const {recoverChatEvents}=await import('../lib/chat-recovery.ts');
  let pulls=0;
  const stream=new ReadableStream({pull(controller){
    if(++pulls===1)controller.enqueue(new TextEncoder().encode('event: run\nid: 1\ndata: {"runId":"r1"}\n\n'));
    else controller.error(new Error('coupure réseau'));
  }});
  let polls=0;
  const readRun=async()=>{
    polls++;
    if(polls<3)throw new Error('réseau encore coupé');
    return {run:{status:'completed'},events:[
      {seq:1,type:'run',data:{runId:'r1'}},
      {seq:2,type:'text_delta',data:{text:'bonjour'}},
      {seq:3,type:'done',data:{runId:'r1'}},
    ]};
  };
  const events=[];
  for await(const event of recoverChatEvents(stream,readRun,new AbortController().signal,{sleep:async()=>{}}))
    events.push(event.event);
  assert.deepEqual(events,['run','text_delta','done']);
  assert.equal(polls,3);
});
