'use client';

// Lot 8 surfaces: Objectifs (goals + engagements), Fil (Feed, flag OFF by
// default), Annexes (side chats), Voix (voice notes), Notifications
// (fine preferences + actionable digest + prepared push).
import {useCallback,useEffect,useRef,useState} from 'react';
import {Archive,Bell,Check,MessagesSquare,Mic,Plus,Rss,Target,Upload} from 'lucide-react';
import {api,post} from '@/lib/client-api';
import {VoiceDictation} from './voice-dictation';
import styles from './surfaces-panel.module.css';

type Goal={id:string;title:string;detail:string;status:string;progress:number;targetDate:string|null};
type GoalEvent={id:string;goalId:string;kind:string;body:string;dueAt:number|null;createdAt:number};
type GoalsState={goals:Goal[];events:GoalEvent[];dueCommitments:{id:string;goalId:string;body:string;dueAt:number;overdue:boolean}[]};
type FeedState={enabled:boolean;units:{id:string;kind:string;title:string;body:string;status:string;createdAt:number}[];note?:string;created?:number};
type SideChat={id:string;conversationId:string;topic:string;title:string;archived:boolean;updatedAt:number};
type Preference={category:string;channel:string;enabled:boolean;digest:string};
type NotifState={categories:{id:string;label:string;hint:string}[];channels:string[];preferences:Preference[];
 notifications:{id:string;category:string;title:string;body:string;status:string;createdAt:number}[];
 digest:{unread:number;summary:string;actionable:{id:string;title:string}[]};
 push:{enabled:boolean;vapidPublicKey:string|null;note:string}};
type VoiceState={readiness:{asrAvailable:boolean;dictation:string;serverTranscription:string};
 notes:{id:string;status:string;transcript:string|null;reason:string|null;createdAt:number}[]};
type Tab='goals'|'feed'|'side'|'voice'|'notifications';
const TABS:[Tab,string][]=[['goals','Objectifs'],['feed','Fil'],['side','Annexes'],['voice','Voix'],['notifications','Notifications']];
const CHANNEL_LABELS:Record<string,string>={in_app:'Dans Braand',email:'E-mail',push:'Push'};
const GOAL_STATUS:Record<string,string>={active:'En cours',paused:'En pause',done:'Atteint',archived:'Archivé'};
const date=(at:number)=>new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short'}).format(at);

export default function SurfacesPanel({onOpenConversation,onAsk}:{onOpenConversation:(conversationId:string)=>void;onAsk:(prompt:string)=>void}){
 const [tab,setTab]=useState<Tab>('goals'),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [goals,setGoals]=useState<GoalsState|null>(null),[feed,setFeed]=useState<FeedState|null>(null);
 const [side,setSide]=useState<SideChat[]>([]),[notif,setNotif]=useState<NotifState|null>(null),[voice,setVoice]=useState<VoiceState|null>(null);
 const [goalTitle,setGoalTitle]=useState(''),[goalDetail,setGoalDetail]=useState(''),[goalDate,setGoalDate]=useState('');
 const [topic,setTopic]=useState(''),[commitment,setCommitment]=useState<Record<string,string>>({}),[commitmentDate,setCommitmentDate]=useState<Record<string,string>>({});
 const audioInput=useRef<HTMLInputElement>(null);
 const fail=(e:unknown)=>setError(e instanceof Error?e.message:'Opération impossible pour le moment.');
 const load=useCallback(async(next:Tab)=>{
  setError('');
  try{
   if(next==='goals')setGoals(await api<GoalsState>('/api/goals'));
   else if(next==='feed')setFeed(await api<FeedState>('/api/feed'));
   else if(next==='side')setSide((await api<{sideChats:SideChat[]}>('/api/side-chats')).sideChats);
   else if(next==='voice')setVoice(await api<VoiceState>('/api/voice-notes'));
   else setNotif(await api<NotifState>('/api/notifications'));
  }catch(e){fail(e);}
 },[]);
 useEffect(()=>{const timer=setTimeout(()=>void load(tab),0);return()=>clearTimeout(timer);},[tab,load]);

 const mutateGoal=async(body:unknown)=>{try{setGoals(await api<GoalsState>('/api/goals',post(body)));}catch(e){fail(e);}};
 const createGoal=async()=>{if(!goalTitle.trim())return;await mutateGoal({action:'create',title:goalTitle.trim(),detail:goalDetail,targetDate:goalDate||null});setGoalTitle('');setGoalDetail('');setGoalDate('');setNotice('Objectif créé.');};
 const createSide=async()=>{if(!topic.trim())return;try{
   const result=await api<{sideChats:SideChat[];created:{conversationId:string}}>('/api/side-chats',post({action:'create',topic:topic.trim()}));
   setSide(result.sideChats);setTopic('');onOpenConversation(result.created.conversationId);
  }catch(e){fail(e);}};
 const archiveSide=async(chat:SideChat)=>{try{setSide((await api<{sideChats:SideChat[]}>('/api/side-chats',post({action:'archive',id:chat.id,archived:!chat.archived}))).sideChats);}catch(e){fail(e);}};
 const generateFeed=async()=>{try{const result=await api<FeedState>('/api/feed',post({action:'generate'}));setFeed(result);setNotice(result.created?`${result.created} unité(s) ajoutée(s) à votre fil.`:'Votre fil du jour est déjà à jour.');}catch(e){fail(e);}};
 const feedUnit=async(id:string,status:string)=>{try{setFeed(await api<FeedState>('/api/feed',post({id,status})));}catch(e){fail(e);}};
 const savePrefs=async(preferences:Preference[])=>{try{setNotif(await api<NotifState>('/api/notifications',post({preferences})));setNotice('Préférences enregistrées.');}catch(e){fail(e);}};
 const notifAction=async(body:unknown)=>{try{setNotif(await api<NotifState>('/api/notifications',post(body)));}catch(e){fail(e);}};
 const enablePush=async()=>{
  if(!notif?.push.enabled||!notif.push.vapidPublicKey){setNotice(notif?.push.note||'Notifications push non activées.');return;}
  try{
   const registration=await navigator.serviceWorker.ready;
   const permission=await Notification.requestPermission();
   if(permission!=='granted'){setNotice('Notifications refusées par le navigateur : rien n’a été enregistré.');return;}
   const key=Uint8Array.from(atob(notif.push.vapidPublicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
   const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
   const json=subscription.toJSON();
   await api('/api/notifications',post({endpoint:json.endpoint,keys:json.keys}));
   setNotice('Abonnement push enregistré ; l’envoi s’activera côté serveur.');
  }catch(e){fail(e);}
 };
 const uploadVoice=async(file:File)=>{
  try{
   if(file.size>5*1024*1024){setError('Note vocale directe limitée à 5 Mio : joignez les audios plus longs à une discussion.');return;}
   const data=new FormData();data.set('file',file);
   const resource=await api<{id:string}>('/api/files',{method:'POST',body:data});
   setVoice(await api<VoiceState>('/api/voice-notes',post({fileId:resource.id})));
   setNotice('Note vocale conservée dans votre bibliothèque.');
  }catch(e){fail(e);}
 };
 const dictateNote=async(text:string)=>{
  try{setVoice(await api<VoiceState>('/api/voice-notes',post({transcript:text,language:'fr'})));setNotice('Note dictée enregistrée.');}
  catch(e){fail(e);}
 };

 return <div className={styles.panel}>
  <header className={styles.header}><h1>Objectifs et surfaces</h1>
   <p>Vos objectifs suivis, vos discussions annexes, vos notes vocales et vos notifications — sans spam.</p></header>
  <nav className={styles.tabs} aria-label="Surfaces">{TABS.map(([id,label])=>
   <button type="button" key={id} aria-current={tab===id?'page':undefined} onClick={()=>setTab(id)}>{label}
    {id==='notifications'&&notif&&notif.digest.unread>0&&<span className={styles.count}>{notif.digest.unread}</span>}</button>)}</nav>
  {notice&&<p className={styles.notice} role="status">{notice}</p>}
  {error&&<p className={styles.error} role="alert">{error}</p>}

  {tab==='goals'&&<section aria-label="Objectifs">
   {goals?.dueCommitments.length?<div className={styles.card}><h2>Engagements à échéance</h2>
    {goals.dueCommitments.map(item=><p key={item.id} className={styles.row}>
     <span>{item.overdue?'⚠ En retard — ':''}{item.body} <small>({date(item.dueAt)})</small></span>
     <button type="button" className="button secondary" onClick={()=>void mutateGoal({action:'commitment_done',id:item.goalId,eventId:item.id})}><Check size={14}/>Fait</button></p>)}
   </div>:null}
   <div className={styles.card}><h2>Nouvel objectif</h2>
    <label>Titre<input value={goalTitle} onChange={e=>setGoalTitle(e.target.value)} placeholder="Ex. 100 clients payants avant décembre"/></label>
    <label>Détail<textarea value={goalDetail} onChange={e=>setGoalDetail(e.target.value)} rows={2} placeholder="Pourquoi, et à quoi ressemble la réussite ?"/></label>
    <label>Date cible<input type="date" value={goalDate} onChange={e=>setGoalDate(e.target.value)}/></label>
    <button type="button" className="button primary" onClick={()=>void createGoal()} disabled={!goalTitle.trim()}><Plus size={15}/>Créer l’objectif</button>
   </div>
   {!goals?<p role="status">Chargement…</p>:goals.goals.length===0?<p className={styles.empty}><Target size={22}/>Aucun objectif pour l’instant. Créez le premier ci-dessus : Braand suivra sa progression et vos engagements datés.</p>:
    goals.goals.map(goal=><article key={goal.id} className={styles.card}>
     <div className={styles.row}><strong>{goal.title}</strong><span className={styles.badge}>{GOAL_STATUS[goal.status]||goal.status}{goal.targetDate?` · cible ${goal.targetDate}`:''}</span></div>
     {goal.detail&&<p>{goal.detail}</p>}
     <label>Progression : {goal.progress} %
      <input type="range" min={0} max={100} step={5} value={goal.progress} aria-label={`Progression de ${goal.title}`}
       onChange={e=>void mutateGoal({action:'update',id:goal.id,progress:Number(e.target.value)})}/></label>
     <div className={styles.actions}>
      {goal.status==='active'
       ?<button type="button" className="button secondary" onClick={()=>void mutateGoal({action:'update',id:goal.id,status:'paused'})}>Mettre en pause</button>
       :goal.status==='paused'&&<button type="button" className="button secondary" onClick={()=>void mutateGoal({action:'update',id:goal.id,status:'active'})}>Reprendre</button>}
      <button type="button" className="button secondary" onClick={()=>onAsk(`Aide-moi à avancer sur mon objectif « ${goal.title} » (progression ${goal.progress} %). Propose le prochain pas concret, puis demande-moi avant toute action externe.`)}>Avancer avec Braand</button>
     </div>
     <div className={styles.inline}>
      <input value={commitment[goal.id]||''} onChange={e=>setCommitment({...commitment,[goal.id]:e.target.value})} placeholder="Engagement daté, ex. Relancer 10 prospects" aria-label="Nouvel engagement"/>
      <input type="date" value={commitmentDate[goal.id]||''} onChange={e=>setCommitmentDate({...commitmentDate,[goal.id]:e.target.value})} aria-label="Échéance de l’engagement"/>
      <button type="button" className="button secondary" disabled={!commitment[goal.id]?.trim()||!commitmentDate[goal.id]}
       onClick={()=>void mutateGoal({action:'commitment',id:goal.id,body:commitment[goal.id].trim(),dueAt:new Date(commitmentDate[goal.id]+'T09:00:00').getTime()})}>Ajouter</button>
     </div>
     <ul className={styles.events}>{goals.events.filter(event=>event.goalId===goal.id).slice(0,5).map(event=>
      <li key={event.id}><small>{date(event.createdAt)}</small> {event.kind==='commitment'?`Engagement : ${event.body}`:event.body}</li>)}</ul>
    </article>)}
  </section>}

  {tab==='feed'&&<section aria-label="Fil éditorial">
   {!feed?<p role="status">Chargement…</p>:!feed.enabled?<div className={styles.card}><h2><Rss size={18}/> Fil éditorial</h2>
     <p>{feed.note} Quand il s’ouvrira, il synthétisera vos objectifs, votre rapport du matin et vos idées — borné à 5 unités par jour, sans consommer de crédits, et vous pourrez masquer ou garder chaque unité.</p></div>
    :<><div className={styles.actions}><button type="button" className="button primary" onClick={()=>void generateFeed()}>Générer le fil du jour</button></div>
     {feed.units.length===0?<p className={styles.empty}>Aucune unité pour l’instant : générez le fil du jour.</p>:
      feed.units.map(unit=><article key={unit.id} className={styles.card}><strong>{unit.title}</strong><p>{unit.body}</p>
       <div className={styles.actions}>
        <button type="button" className="button secondary" onClick={()=>void feedUnit(unit.id,unit.status==='saved'?'published':'saved')}>{unit.status==='saved'?'Gardée ✓':'Garder'}</button>
        <button type="button" className="button secondary" onClick={()=>void feedUnit(unit.id,'hidden')}>Masquer</button>
        <button type="button" className="button secondary" onClick={()=>onAsk(`À partir de cette unité de mon fil : « ${unit.title} » — ${unit.body} Propose une action concrète.`)}>En discuter</button>
       </div></article>)}</>}
  </section>}

  {tab==='side'&&<section aria-label="Discussions annexes">
   <div className={styles.card}><h2><MessagesSquare size={18}/> Nouvelle discussion annexe</h2>
    <p>Un fil séparé, lié à votre espace, pour un sujet précis — sans polluer votre discussion principale.</p>
    <div className={styles.inline}><input value={topic} onChange={e=>setTopic(e.target.value)} placeholder="Sujet, ex. Préparer le devis du client A" aria-label="Sujet de la discussion annexe"/>
     <button type="button" className="button primary" onClick={()=>void createSide()} disabled={!topic.trim()}><Plus size={15}/>Ouvrir</button></div>
   </div>
   {side.length===0?<p className={styles.empty}>Aucune discussion annexe pour l’instant. Ouvrez-en une ci-dessus pour traiter un sujet précis sans mélanger votre discussion principale.</p>:
    side.map(chat=><article key={chat.id} className={styles.card}><div className={styles.row}>
     <strong>{chat.title}</strong><span className={styles.badge}>{chat.archived?'Archivée':date(chat.updatedAt)}</span></div>
     <div className={styles.actions}>
      <button type="button" className="button secondary" onClick={()=>onOpenConversation(chat.conversationId)}>Ouvrir</button>
      <button type="button" className="button secondary" onClick={()=>void archiveSide(chat)}><Archive size={14}/>{chat.archived?'Désarchiver':'Archiver'}</button>
     </div></article>)}
  </section>}

  {tab==='voice'&&<section aria-label="Notes vocales">
   <div className={styles.card}><h2><Mic size={18}/> Notes vocales</h2>
    <p>{voice?.readiness.dictation}</p><p>{voice?.readiness.serverTranscription}</p>
    <div className={styles.actions}>
     <VoiceDictation label="Dicter une note" onText={text=>void dictateNote(text)} onNotice={setNotice}/>
     <span>Dicter une note (texte conservé)</span>
     <button type="button" className="button secondary" onClick={()=>audioInput.current?.click()}><Upload size={15}/>Importer un audio (5 Mo max)</button>
     <input hidden ref={audioInput} type="file" accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg,.mp3,.m4a,.wav,.ogg"
      onChange={e=>{const file=e.target.files?.[0];if(file)void uploadVoice(file);e.target.value='';}}/>
    </div>
    <p><small>Formats acceptés : MP3, M4A, WAV, OGG. Les audios plus longs se joignent à une discussion.</small></p>
   </div>
   {!voice?<p role="status">Chargement…</p>:voice.notes.length===0?<p className={styles.empty}>Aucune note vocale pour l’instant. Dictez une note ou importez un audio ci-dessus : sa transcription apparaîtra ici.</p>:
    voice.notes.map(note=><article key={note.id} className={styles.card}>
     <div className={styles.row}><strong>{note.status==='transcribed'?'Note dictée':'Note audio'}</strong><span className={styles.badge}>{date(note.createdAt)}</span></div>
     {note.transcript?<p>{note.transcript}</p>:<p>{note.reason||'Audio conservé dans votre bibliothèque.'}</p>}
     {note.transcript&&<button type="button" className="button secondary" onClick={()=>onAsk(note.transcript!)}>Envoyer à Braand</button>}
    </article>)}
  </section>}

  {tab==='notifications'&&<section aria-label="Notifications">
   {!notif?<p role="status">Chargement…</p>:<>
    <div className={styles.card}><h2><Bell size={18}/> Résumé</h2><p>{notif.digest.summary}</p>
     {notif.digest.unread>0&&<button type="button" className="button secondary" onClick={()=>void notifAction({action:'read_all'})}>Tout marquer comme lu</button>}
     {notif.notifications.filter(item=>item.status==='unread').slice(0,10).map(item=>
      <p key={item.id} className={styles.row}><span><strong>{item.title}</strong>{item.body?` — ${item.body}`:''}</span>
       <button type="button" className="button secondary" onClick={()=>void notifAction({action:'read',id:item.id})}>Lu</button></p>)}
    </div>
    <div className={styles.card}><h2>Préférences fines</h2>
     <p>Par type et par canal. L’e-mail et les notifications sur l’appareil restent éteints tant que vous ne les activez pas : zéro spam par défaut.</p>
     {notif.categories.map(category=><div key={category.id} className={styles.prefRow}>
      <span><strong>{category.label}</strong><small>{category.hint}</small></span>
      {notif.channels.map(channel=>{const pref=notif.preferences.find(p=>p.category===category.id&&p.channel===channel)!;
       return <label key={channel} className={styles.toggle}>
        <input type="checkbox" checked={pref.enabled} aria-label={`${category.label} — ${CHANNEL_LABELS[channel]}`}
         onChange={e=>void savePrefs(notif.preferences.map(p=>p===pref?{...p,enabled:e.target.checked}:p))}/>
        {CHANNEL_LABELS[channel]}</label>;})}
      <label>Résumé <select aria-label={`Résumé ${category.label}`}
        value={notif.preferences.find(p=>p.category===category.id&&p.channel==='in_app')?.digest||'none'}
        onChange={e=>void savePrefs(notif.preferences.map(p=>p.category===category.id&&p.channel==='in_app'?{...p,digest:e.target.value}:p))}>
       <option value="none">Aucun</option><option value="daily">Quotidien</option><option value="weekly">Hebdomadaire</option></select></label>
     </div>)}
    </div>
    <div className={styles.card}><h2>Notifications sur cet appareil</h2><p>{notif.push.note}</p>
     <button type="button" className="button secondary" disabled={!notif.push.enabled||!notif.push.vapidPublicKey} onClick={()=>void enablePush()}>
      Activer les notifications sur cet appareil</button></div>
   </>}
  </section>}
 </div>;
}
