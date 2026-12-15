import {config,db,uid} from '@/lib/server';
import {payloadDigest,verifyHmacSha256Signature} from '@/lib/webhook-signature.mjs';
// Meta/WhatsApp webhook receiver, prepared behind META_WEBHOOK_ENABLED
// (OFF by default). While the flag is off this endpoint does not exist for
// providers: do not register it in the Meta app until the App Review /
// WhatsApp Business verification is done and event processing is wired.
// When enabled: GET answers the hub challenge only for the configured
// verify token; POST verifies X-Hub-Signature-256 over the raw body with
// the app secret (same HMAC pattern as agent-events/SasPay), stores only
// a payload digest for dedup, and honestly reports unprocessed events.
function enabled(){return config().META_WEBHOOK_ENABLED==='true';}
export async function GET(request:Request){
 if(!enabled())return Response.json({error:'Webhook non activé.'},{status:404});
 const url=new URL(request.url),token=config().META_WEBHOOK_VERIFY_TOKEN;
 if(!token||url.searchParams.get('hub.mode')!=='subscribe'||url.searchParams.get('hub.verify_token')!==token){
  return Response.json({error:'Vérification refusée.'},{status:403});
 }
 return new Response(url.searchParams.get('hub.challenge')||'',{status:200,headers:{'Content-Type':'text/plain'}});
}
export async function POST(request:Request){
 if(!enabled())return Response.json({error:'Webhook non activé.'},{status:404});
 const raw=await request.text();
 if(raw.length>1_000_000)return Response.json({error:'Événement trop volumineux.'},{status:413});
 const valid=await verifyHmacSha256Signature({
  secret:config().META_APP_SECRET,
  rawBody:raw,
  signature:request.headers.get('x-hub-signature-256')||'',
 });
 if(!valid)return Response.json({error:'Signature invalide.'},{status:401});
 const digest=await payloadDigest(raw);
 const inserted=await db().prepare(
  "INSERT OR IGNORE INTO connector_webhook_events(id,provider,payload_digest,status,created_at) VALUES (?,?,?,'received_unprocessed',?)",
 ).bind(uid(),'meta',digest,Date.now()).run().catch(()=>null);
 if(!inserted)return Response.json({error:'Stockage des événements indisponible.'},{status:503});
 return Response.json({received:true,processed:false,duplicate:inserted.meta.changes===0,reason:'connector_webhook_processing_not_wired'});
}
