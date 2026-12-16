import {parseSSE} from './core.mjs';
import {RECOVERY_MAX_MS,pollDelay,pollingExpired} from './session-resilience.mjs';
type StreamEvent={event:string;data:unknown;id?:string};
type RunSnapshot={run:{status:string;error?:string};events:{seq:number;type:string;data:unknown}[];nextAfter?:number;hasMore?:boolean};
type RecoveryOptions={maxMs?:number;sleep?:(ms:number,signal:AbortSignal)=>Promise<void>;now?:()=>number};
const defaultSleep=(ms:number,signal:AbortSignal)=>new Promise<void>((resolve,reject)=>{
 const done=()=>{signal.removeEventListener('abort',abort);resolve();};
 const timer=setTimeout(done,ms),abort=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);reject(new DOMException('Arrêté','AbortError'));};
 signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
});
// Streaming resume after a network cut: events already received are never
// replayed (sequence guard), and the snapshot is polled with backoff until
// the run reaches a terminal status — up to 15 minutes, so a long tool
// step is never abandoned after ~2 minutes while it still works
// server-side. Transient snapshot failures retry inside the same budget.
export async function* recoverChatEvents(stream:ReadableStream<Uint8Array>,readRun:(runId:string,after:number)=>Promise<RunSnapshot>,signal:AbortSignal,options:RecoveryOptions={}):AsyncGenerator<StreamEvent>{
 const maxMs=options.maxMs??RECOVERY_MAX_MS,sleep=options.sleep??defaultSleep,now=options.now??Date.now;
 let runId='',after=0,terminal=false,sequential=false;
 try{for await(const event of parseSSE(stream)){if(signal.aborted)throw new DOMException('Arrêté','AbortError');if(event.id&&/^\d+$/.test(event.id)){const seq=Number(event.id);if(seq<=after)continue;after=seq;sequential=true;}if(event.event==='run'&&typeof event.data?.runId==='string')runId=event.data.runId;if(['done','error'].includes(event.event))terminal=true;yield event;}}
 catch(error){if(signal.aborted||!runId||!sequential)throw error;}
 if(terminal)return;if(signal.aborted)throw new DOMException('Arrêté','AbortError');if(!runId||!sequential)throw Error('Flux interrompu avant confirmation. Les résultats reçus sont conservés.');
 const startedAt=now();let failures=0,attempt=0;
 while(!pollingExpired(startedAt,now(),maxMs)){
  if(signal.aborted)throw new DOMException('Arrêté','AbortError');
  let snapshot:RunSnapshot;
  try{snapshot=await readRun(runId,after);failures=0;}
  catch(error){
   if(signal.aborted)throw error;
   // The cut that killed the stream often kills the first polls too: retry
   // with backoff for as long as the recovery budget lasts.
   failures++;
   await sleep(pollDelay(failures,{base:500,max:10000}),signal);continue;
  }
  for(const event of snapshot.events){if(event.seq<=after)continue;after=event.seq;if(['done','error'].includes(event.type))terminal=true;yield {event:event.type,data:event.data,id:String(event.seq)};}
  if(terminal)return;
  if(!snapshot.hasMore&&snapshot.run.status!=='streaming'){if(snapshot.run.status==='completed'){yield {event:'done',data:{runId}};return;}yield {event:'error',data:{message:snapshot.run.error||'Le travail est interrompu. Les résultats enregistrés sont conservés.'}};return;}
  if(snapshot.hasMore)continue;
  await sleep(pollDelay(attempt++,{base:500,max:5000}),signal);
 }
 throw Error('La récupération du flux a atteint son délai de 15 minutes. Les résultats restent enregistrés ; rouvrez la discussion.');
}
