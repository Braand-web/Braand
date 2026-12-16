import {userFacingError,NETWORK_ERROR_MESSAGE,TIMEOUT_ERROR_MESSAGE} from './user-facing-errors';
import {readBraandStorage} from "./client-storage";
import {CLIENT_API_TIMEOUT_MS} from './session-resilience.mjs';
export function workspaceHeaders(initial?:HeadersInit){const h=new Headers(initial);if(typeof window!=='undefined'){const space=readBraandStorage('braand.workspace');if(space&&!h.has('x-braand-workspace')){h.set('x-braand-workspace',space);document.cookie='braand_workspace='+encodeURIComponent(space)+'; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}}return h;}
// Every client call is bounded (30 s): a hung request must surface as a
// French, actionable error instead of a spinner forever. A caller abort
// still propagates as AbortError; only our own deadline becomes a timeout.
export async function api<T=unknown>(path:string,options?:RequestInit&{timeoutMs?:number}):Promise<T>{
 const {timeoutMs,...init}=options||{};
 const timeout=AbortSignal.timeout(Math.min(180000,Math.max(1000,timeoutMs??CLIENT_API_TIMEOUT_MS)));
 const signal=options?.signal?AbortSignal.any([options.signal,timeout]):timeout;
 let response:Response;
 try{response=await fetch(path,{...init,headers:workspaceHeaders(init.headers),signal});}
 catch(error){
  if(init.signal?.aborted)throw error;
  if(timeout.aborted)throw Object.assign(new Error(TIMEOUT_ERROR_MESSAGE),{status:0,code:'client_timeout'});
  throw Object.assign(new Error(NETWORK_ERROR_MESSAGE),{status:0,code:'network_error'});
 }
 let data:unknown;
 try{data=await response.json();}
 catch{
  if(init.signal?.aborted)throw new DOMException('Arrêté','AbortError');
  if(timeout.aborted)throw Object.assign(new Error(TIMEOUT_ERROR_MESSAGE),{status:0,code:'client_timeout'});
  if(!response.ok)throw Object.assign(new Error(userFacingError('')),{status:response.status,code:undefined,retryAfter:retryAfterSeconds(response)});
  throw Object.assign(new Error(NETWORK_ERROR_MESSAGE),{status:response.status,code:'network_error'});
 }
 if(!response.ok){const error=data&&typeof data==='object'?data as Record<string,unknown>:{};throw Object.assign(new Error(userFacingError(typeof error.error==='string'?error.error:'Impossible de terminer cette opération.')),{status:response.status,code:typeof error.code==='string'?error.code:undefined,retryAfter:retryAfterSeconds(response)});}return data as T;
}
function retryAfterSeconds(response:Response):number|undefined{
 const raw=Number(response.headers.get('retry-after'));
 return Number.isFinite(raw)&&raw>0?raw:undefined;
}
export const post=(data:unknown)=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
