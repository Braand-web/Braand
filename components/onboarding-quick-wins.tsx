"use client";

import {useCallback,useMemo,useSyncExternalStore} from "react";
import {ArrowUpRight,Check,X} from "lucide-react";
import {
 QUICK_WINS,
 dismissOnboarding,
 markQuickWinDone,
 onboardingStorageKey,
 parseOnboardingState,
 shouldShowOnboarding,
} from "@/lib/onboarding.mjs";
import {WELCOME_CREDITS,WELCOME_DAYS} from "@/lib/welcome-credits.mjs";
import styles from "./onboarding-quick-wins.module.css";

// B-15: three guided quick wins on the empty chat after sign-up. Clicking a
// card prefills the composer (nothing is sent or charged until the user
// sends, with the usual credit ceiling). Progress and skipping persist per
// user in localStorage, like the sidebar / work-mode preferences.

type State={done:string[];dismissed:boolean;startedAt:number|null};

const SERVER_SNAPSHOT="__server__";
function subscribe(onChange:()=>void){
 window.addEventListener("storage",onChange);
 window.addEventListener("braand-onboarding",onChange);
 return()=>{window.removeEventListener("storage",onChange);window.removeEventListener("braand-onboarding",onChange);};
}
function save(userId:string,state:State){
 try{localStorage.setItem(onboardingStorageKey(userId),JSON.stringify(state));}catch{/* private mode: onboarding simply reappears */}
 window.dispatchEvent(new Event("braand-onboarding"));
}

export default function OnboardingQuickWins({userId,workspaceCreatedAt,onPick}:{
 userId:string;
 workspaceCreatedAt?:number|null;
 onPick:(prompt:string)=>void;
}){
 // Hidden until localStorage has been read (server snapshot), so returning
 // users who finished or skipped never see a flash of the cards.
 const getSnapshot=useCallback(()=>{try{return localStorage.getItem(onboardingStorageKey(userId))??"";}catch{return "";}},[userId]);
 const raw=useSyncExternalStore(subscribe,getSnapshot,()=>SERVER_SNAPSHOT);
 const state=useMemo<State|null>(()=>parseOnboardingState(raw||null),[raw]);

 if(raw===SERVER_SNAPSHOT||!shouldShowOnboarding(state,{workspaceCreatedAt:workspaceCreatedAt??null}))return null;

 const doneCount=state?.done.length??0;
 const pick=(id:string,prompt:string)=>{
  save(userId,markQuickWinDone(state,id));
  onPick(prompt);
 };
 const skip=()=>{
  save(userId,dismissOnboarding(state));
 };

 return <section className={styles.wrap} aria-labelledby="onboarding-title">
  <div className={styles.head}>
   <div>
    <h2 id="onboarding-title">Votre premier résultat, en trois pas guidés</h2>
    <p>Vos {WELCOME_CREDITS} crédits de bienvenue sont valables {WELCOME_DAYS} jours après l’inscription. Choisissez un pas : la demande se prépare dans la zone de texte, vous la complétez et vous envoyez quand vous êtes prêt. Le plafond de crédits s’affiche avant chaque envoi.</p>
   </div>
   <div className={styles.headSide}>
    <span className={styles.progress} aria-label={`${doneCount} pas sur ${QUICK_WINS.length} terminés`}>{doneCount}/{QUICK_WINS.length}</span>
    <button type="button" className={styles.skip} onClick={skip}><X size={15} aria-hidden="true"/>Passer</button>
   </div>
  </div>
  <div className={styles.cards}>
   {QUICK_WINS.map(win=>{
    const done=state?.done.includes(win.id)??false;
    return <button key={win.id} type="button" className={styles.card+(done?" "+styles.cardDone:"")} onClick={()=>pick(win.id,win.prompt)} aria-label={`${win.title}${done?" (déjà fait, recommencer)":""}`}>
     <span className={styles.cardTitle}>{done?<Check size={16} aria-hidden="true"/>:null}{win.title}<ArrowUpRight size={15} aria-hidden="true"/></span>
     <span className={styles.cardResult}>{win.result}</span>
     {done&&<span className={styles.cardDoneLabel}>Fait — cliquez pour recommencer</span>}
    </button>;
   })}
  </div>
 </section>;
}
