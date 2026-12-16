"use client";
// "Autoriser" card: shown in the conversation when Braand needs a service the
// person has not connected yet (Gmail, GitHub, OneDrive, Facebook…).
// Guided connection: the person opens the official page (and types the code
// when the service uses a device flow), Braand polls the pending connection
// and resumes the task by itself — no « C'est fait, continuer » button, no
// approval question. Without a pendingId (legacy flow) there is no polling
// to promise: the card only shows the link and says so honestly.
import {useEffect,useRef,useState} from "react";
import {Link2,Check,Copy,LoaderCircle,RefreshCw} from "lucide-react";
import "./proposal-card.css";

export type ConnectRequest={toolkit:string;reason:string;redirectUrl:string;pendingId?:string;userCode?:string;verificationUrl?:string};
const NAMES:Record<string,string>={gmail:"Gmail",googledrive:"Google Drive",googlesheets:"Google Sheets",googledocs:"Google Docs",googlecalendar:"Google Agenda",one_drive:"OneDrive",onedrive:"OneDrive",excel:"Excel (Microsoft 365)",outlook:"Outlook",microsoft_teams:"Teams",facebook:"Facebook",instagram:"Instagram",linkedin:"LinkedIn",whatsapp:"WhatsApp",notion:"Notion",slack:"Slack",dropbox:"Dropbox",shopify:"Shopify",metaads:"Meta Ads",youtube:"YouTube",tiktok:"TikTok",github:"GitHub",gitlab:"GitLab"};
export const serviceName=(toolkit:string)=>NAMES[toolkit.toLowerCase()]||toolkit.replace(/[_-]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());

type Phase="idle"|"waiting"|"connected"|"expired"|"failed"|"timeout";
type GuidedStatus={status?:string;resumePrompt?:string;redirectUrl?:string;userCode?:string;verificationUrl?:string;pendingId?:string;expiresAt?:string};

const POLL_MS=4000;
// ~15 minutes of visible polling; time spent with the tab hidden (the person
// is on the service's page) does not consume the budget.
const MAX_POLLS=Math.ceil(15*60*1000/POLL_MS);

export function ConnectCard({request,onContinue}:{request:ConnectRequest;onContinue:(text:string)=>void}){
 const name=serviceName(request.toolkit);
 const [pendingId,setPendingId]=useState(request.pendingId);
 const [linkUrl,setLinkUrl]=useState(request.verificationUrl||request.redirectUrl);
 const [userCode,setUserCode]=useState(request.userCode);
 const [phase,setPhase]=useState<Phase>(request.pendingId?"waiting":"idle");
 const [cycle,setCycle]=useState(0);
 const [regenerating,setRegenerating]=useState(false);
 const [regenError,setRegenError]=useState("");
 const [copied,setCopied]=useState(false);
 const [copyFailed,setCopyFailed]=useState(false);
 const resumedRef=useRef(false);
 const onContinueRef=useRef(onContinue);
 const nameRef=useRef(name);
 const linkRef=useRef<HTMLAnchorElement>(null);
 const focusLinkRef=useRef(false);

 // A new request for the same toolkit replaces the card content in place
 // (the parent keys by toolkit): reset local state when its identity changes.
 // Regeneration only mutates local state, never the prop, so it is unaffected.
 const requestKey=request.pendingId||`${request.redirectUrl}|${request.verificationUrl||""}|${request.userCode||""}`;
 const [seenKey,setSeenKey]=useState(requestKey);
 if(seenKey!==requestKey){
  setSeenKey(requestKey);
  setPendingId(request.pendingId);
  setLinkUrl(request.verificationUrl||request.redirectUrl);
  setUserCode(request.userCode);
  setPhase(request.pendingId?"waiting":"idle");
  setRegenError("");
  setCopied(false);
  setCopyFailed(false);
  setCycle(value=>value+1);
 }
 // Declared before the polling effect so a new request re-arms the
 // exactly-once guard before polling restarts for it. Skips the first run
 // (and StrictMode effect replays) so a resume already sent stays sent.
 const prevKeyRef=useRef(requestKey);
 useEffect(()=>{
  if(prevKeyRef.current!==requestKey){prevKeyRef.current=requestKey;resumedRef.current=false;}
 },[requestKey]);

 // Resume exactly once. `connected` without a resumePrompt falls back to a
 // default instruction; `resumed` without one means the backend already
 // resumed the task, so only the visual state changes (no duplicate send).
 const resumeOnce=(resumePrompt?:string,fallback=true)=>{
  if(resumedRef.current)return;
  resumedRef.current=true;
  setPhase("connected");
  const prompt=typeof resumePrompt==="string"&&resumePrompt.trim()?resumePrompt:fallback?`La connexion à ${nameRef.current} est établie. Continue là où tu t’étais arrêté, sans me redemander d’approbation.`:"";
  if(prompt)onContinueRef.current(prompt);
 };
 const resumeRef=useRef(resumeOnce);
 // Latest callbacks for the polling loop, without restarting it (and its
 // attempt budget) whenever the parent re-renders.
 useEffect(()=>{
  onContinueRef.current=onContinue;
  nameRef.current=name;
  resumeRef.current=resumeOnce;
 });

 useEffect(()=>{
  if(!pendingId||resumedRef.current)return;
  let cancelled=false,stopped=false,inFlight=false,attempts=0;
  let timer:ReturnType<typeof setTimeout>|undefined;
  let controller:AbortController|undefined;
  const schedule=(delay:number)=>{if(!cancelled&&!stopped)timer=setTimeout(()=>{void tick();},delay);};
  const tick=async()=>{
   if(cancelled||stopped||inFlight)return;
   if(document.hidden){schedule(POLL_MS);return;}
   if(attempts>=MAX_POLLS){stopped=true;setPhase("timeout");return;}
   attempts+=1;
   inFlight=true;
   controller=new AbortController();
   try{
    const response=await fetch(`/api/connections/guided?pendingId=${encodeURIComponent(pendingId)}`,{cache:"no-store",headers:{Accept:"application/json"},signal:controller.signal});
    if(cancelled||stopped)return;
    if(response.ok){
     const data=await response.json().catch(()=>null) as GuidedStatus|null;
     if(cancelled||stopped)return;
     if(data?.status==="connected"){stopped=true;resumeRef.current(data.resumePrompt,true);return;}
     if(data?.status==="resumed"){stopped=true;resumeRef.current(data.resumePrompt,false);return;}
     if(data?.status==="expired"){stopped=true;setPhase("expired");return;}
     if(data?.status==="failed"){stopped=true;setPhase("failed");return;}
    }
    // waiting, unknown status or transient HTTP error: keep polling,
    // bounded by MAX_POLLS.
    schedule(POLL_MS);
   }catch{
    if(!cancelled&&!stopped)schedule(POLL_MS);
   }finally{
    inFlight=false;
   }
  };
  const onVisibility=()=>{
   if(document.hidden||cancelled||stopped||inFlight)return;
   if(timer)clearTimeout(timer);
   void tick();
  };
  document.addEventListener("visibilitychange",onVisibility);
  void tick();
  return()=>{
   cancelled=true;
   stopped=true;
   if(timer)clearTimeout(timer);
   controller?.abort();
   document.removeEventListener("visibilitychange",onVisibility);
  };
 },[pendingId,cycle]);

 useEffect(()=>{
  if(focusLinkRef.current&&phase==="waiting"){
   focusLinkRef.current=false;
   linkRef.current?.focus();
  }
 },[phase,cycle]);

 useEffect(()=>{
  if(!copied)return;
  const timer=setTimeout(()=>setCopied(false),2500);
  return()=>clearTimeout(timer);
 },[copied]);

 const regenerate=async()=>{
  if(!pendingId||regenerating)return;
  setRegenerating(true);
  setRegenError("");
  try{
   const response=await fetch("/api/connections/guided",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({action:"regenerate",pendingId})});
   if(!response.ok)throw new Error("regenerate failed");
   const data=await response.json().catch(()=>null) as GuidedStatus|null;
   if(data?.status==="connected"){resumeOnce(data.resumePrompt,true);return;}
   if(data?.status==="resumed"){resumeOnce(data.resumePrompt,false);return;}
   if(data?.status!=="waiting")throw new Error("regenerate failed");
   if(typeof data.pendingId==="string"&&data.pendingId)setPendingId(data.pendingId);
   const nextLink=data.verificationUrl||data.redirectUrl;
   if(nextLink)setLinkUrl(nextLink);
   // A regenerated link invalidates the previous code: never keep showing
   // a stale one when the response carries no new code.
   setUserCode(typeof data.userCode==="string"&&data.userCode?data.userCode:undefined);
   setCopied(false);
   setCopyFailed(false);
   focusLinkRef.current=true;
   setPhase("waiting");
   setCycle(value=>value+1);
  }catch{
   setRegenError("Je n’ai pas pu préparer un nouveau lien. Réessayez dans un instant — votre tâche est conservée.");
  }finally{
   setRegenerating(false);
  }
 };

 const copyCode=async()=>{
  if(!userCode)return;
  try{
   await navigator.clipboard.writeText(userCode);
   setCopied(true);
   setCopyFailed(false);
  }catch{
   setCopied(false);
   setCopyFailed(true);
  }
 };

 const needsNewLink=phase==="expired"||phase==="failed"||phase==="timeout";
 const statusText=phase==="waiting"?"En attente de connexion…"
  :phase==="connected"?"Connecté, je reprends…"
  :phase==="expired"?"Ce lien a expiré. Votre tâche n’est pas perdue : préparez un nouveau lien pour continuer."
  :phase==="failed"?"La connexion n’a pas abouti. Votre tâche n’est pas perdue : préparez un nouveau lien pour réessayer."
  :phase==="timeout"?"Je n’ai pas encore détecté la connexion. Votre tâche n’est pas perdue : préparez un nouveau lien pour réessayer."
  :"";

 return <div className="proposal-card" role="group" aria-label={"Autoriser "+name}>
  <div className="proposal-card-head"><span className="proposal-card-icon"><Link2 size={17}/></span><div><strong>Autoriser {name}</strong><small>{pendingId?"Une seule étape, puis je reprends tout seul":"Braand a besoin de votre accord pour continuer"}</small></div></div>
  {request.reason?<p className="proposal-card-prompt">{request.reason}</p>:null}
  {pendingId
   ?<p className="proposal-card-note">Dès que c’est connecté, je reprends automatiquement là où je m’étais arrêté — rien d’autre à faire.</p>
   :<p className="proposal-card-note">Après la connexion, revenez ici et dites-moi de continuer : pour ce service, je ne peux pas encore détecter la connexion automatiquement.</p>}
  <p className="proposal-card-note">Vous vous connectez sur la page officielle du service. Braand ne voit jamais votre mot de passe.</p>
  {userCode&&phase!=="connected"?<div style={{display:"grid",gap:"var(--space-2)"}}>
   <span className="proposal-card-note">Code à saisir sur la page {name} :</span>
   <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"var(--space-2)"}}>
    <code style={{fontSize:"1.75rem",fontWeight:700,letterSpacing:"0.18em",lineHeight:1.2,padding:"var(--space-2) var(--space-3)",border:"1px solid var(--color-border)",borderRadius:"var(--radius-md)",background:"var(--color-surface-2)",userSelect:"all"}}>{userCode}</code>
    <button type="button" className="button small secondary" onClick={()=>void copyCode()}>{copied?<><Check size={15}/>Code copié</>:<><Copy size={15}/>Copier le code</>}</button>
   </div>
   <span aria-live="polite" className="proposal-card-note">{copyFailed?"La copie automatique a échoué : sélectionnez le code pour le copier manuellement.":""}</span>
  </div>:null}
  <div className="proposal-card-actions">
   {!needsNewLink&&phase!=="connected"?<a ref={linkRef} className="button small" href={linkUrl} target="_blank" rel="noopener noreferrer">Autoriser {name}</a>:null}
   {needsNewLink?<button type="button" className="button small" disabled={regenerating} onClick={()=>void regenerate()}>{regenerating?<><LoaderCircle size={15} className="spin"/>Préparation du nouveau lien…</>:<><RefreshCw size={15}/>Nouveau lien</>}</button>:null}
  </div>
  {statusText?<p className="proposal-card-note" role="status" aria-live="polite" style={{display:"flex",alignItems:"center",gap:"var(--space-2)"}}>{phase==="waiting"?<LoaderCircle size={15} className="spin" aria-hidden="true"/>:phase==="connected"?<Check size={15} aria-hidden="true"/>:null}<span>{statusText}</span></p>:null}
  {regenError?<p className="proposal-card-error" role="alert">{regenError}</p>:null}
 </div>;
}
