'use client';

import Image from 'next/image';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,AudioLines,Check,Code2,FileText,Film,Folder,Globe,Image as ImageIcon,Pin,Search,SlidersHorizontal,Upload} from 'lucide-react';
import type {Resource} from '@/lib/contracts';
import {readBraandStorage} from '@/lib/client-storage';
import {api,post} from '@/lib/client-api';
import {libraryPresentation,libraryStatus,type LibraryCategory} from '@/lib/library-presentation';
import {useFilePreview} from './file-preview/file-preview-provider';
import {previewFileFromResource,statusLabel} from './file-preview/types';
import styles from './library-gallery.module.css';

export type LibraryTab='all'|LibraryCategory|'projects'|'publications';
type Props={resources:Resource[];userId?:string;workspaceId?:string;loading:boolean;filePreviewEnabled:boolean;category?:string;onCategory?:(tab:LibraryTab)=>void;onOpen:(resource:Resource)=>void;onImport:()=>void;onAsk:(prompt:string)=>void;onCreateProject?:()=>void};
// The five sections of the library, plus the publications hub which keeps its own screen.
const TABS:[LibraryTab,string][]=[['all','Tous'],['creations','Médias'],['projects','Projets'],['pages','Applications'],['files','Fichiers'],['publications','Publications']];
const EMPTY:Record<LibraryTab,{title:string;body:string;action:string;prompt?:string;import?:boolean;project?:boolean}>={
 all:{title:'Tout commence par une idée',body:'Les médias, documents, applications, projets et fichiers importés apparaîtront ici, au même endroit.',action:'Créer avec Braand',prompt:'Je souhaite créer un nouveau contenu ou livrable. Aide-moi à préciser le résultat attendu et le format avant de commencer.'},
 creations:{title:'Aucun média pour l’instant',body:'Les images, vidéos et audios créés avec Braand apparaîtront ici.',action:'Créer un média',prompt:'Je voudrais créer un visuel pour mon entreprise.'},
 projects:{title:'Commencez par créer un nouveau projet',body:'Les projets vous aident à définir des instructions communes et à joindre des fichiers aux conversations.',action:'Nouveau projet',project:true},
 pages:{title:'Aucune application pour l’instant',body:'Créez une application ou une page avec Braand pour la voir ici.',action:'Créer une application',prompt:'Aide-moi à créer une application ou une page de destination pour mon offre.'},
 documents:{title:'Aucun document pour l’instant',body:'Rapports, devis et présentations préparés par Braand apparaîtront ici.',action:'Faire un document',prompt:'Je souhaite préparer un document. Aide-moi à préciser le format et le contenu.'},
 files:{title:'Aucun fichier pour l’instant',body:'Importez un document, une image ou un tableau : Braand pourra le lire et travailler dessus avec vous.',action:'Importer des fichiers',import:true},
 publications:{title:'',body:'',action:''},
};
const UNFINISHED=new Set(['draft','awaiting_approval','pending','generating','failed','unavailable','rejected','uploading','validating']);
type SortKey='created'|'updated'|'name';type Order='asc'|'desc';type Show='all'|'ready'|'ongoing';
const SORTS:[SortKey,string][]=[['created','Date de création'],['updated','Date de modification'],['name','Nom']];
const SHOWN:[Show,string][]=[['all','Tous'],['ready','Prêts'],['ongoing','En cours']];
const date=(at:number)=>new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short'}).format(at);
const DAY=86_400_000;
function period(at:number,now:number){const start=new Date(now);start.setHours(0,0,0,0);if(at>=start.getTime())return 'Aujourd’hui';if(at>=start.getTime()-6*DAY)return 'Cette semaine';if(at>=start.getTime()-29*DAY)return 'Ce mois-ci';return 'Plus tôt';}
function readPins(key:string|null):string[]{if(!key)return [];try{const value:unknown=JSON.parse(readBraandStorage(key)||'[]');return Array.isArray(value)?value.filter((id):id is string=>typeof id==='string'&&id.length<=160).slice(0,200):[];}catch{return [];}}
function readChoice<T extends string>(key:string,allowed:readonly T[],fallback:T):T{const value=readBraandStorage(key);return allowed.includes(value as T)?value as T:fallback;}
function remember(key:string,value:string){try{localStorage.setItem(key,value);}catch{/* private mode: keep the choice for this visit only */}}
function readSort():SortKey{const value=readBraandStorage('braand.library.sort');return value==='name'?'name':value==='created'?'created':'updated';}

function Cover({resource,filePreviewEnabled}:{resource:Resource;filePreviewEnabled:boolean}){
 const info=libraryPresentation(resource),{getSignedUrl}=useFilePreview(),root=useRef<HTMLDivElement>(null);
 const [signed,setSigned]=useState<string|null>(null),[failed,setFailed]=useState<string|null>(null);
 const raster=resource.kind==='file'&&['image/png','image/jpeg','image/webp'].includes(info.mime)&&resource.status==='ready';
 useEffect(()=>{
  if(!raster||!filePreviewEnabled)return;
  let disposed=false,started=false;
  const load=()=>{if(started)return;started=true;void getSignedUrl(resource.id,'thumbnail').then(url=>{if(!disposed)setSigned(url);}).catch(()=>{});};
  const element=root.current;
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){observer?.disconnect();load();}},{rootMargin:'160px'});
  if(element&&observer)observer.observe(element);else load();
  return()=>{disposed=true;observer?.disconnect();};
 },[resource.id,raster,filePreviewEnabled,getSignedUrl]);
 const image=info.image||(raster?(filePreviewEnabled?signed:`/api/files?id=${encodeURIComponent(resource.id)}&preview=thumbnail`):null);
 const Icon=resource.kind==='project'?Folder:resource.kind==='page'?Globe:info.type==='Vidéo'?Film:info.type==='Audio'?AudioLines:info.type==='Image'?ImageIcon:info.source?Code2:FileText;
 const unfinished=UNFINISHED.has(resource.status);
 return <div ref={root} className={styles.cover} data-kind={resource.kind}>
  <Icon size={20} strokeWidth={1.5} className={styles.listIcon}/>
  {image&&failed!==image?<Image src={image} alt="" width={640} height={480} unoptimized loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(image)}/>:resource.kind==='page'?<div className={styles.pagePreview}><span>{resource.title}</span><strong>{info.excerpt||'Page enregistrée'}</strong></div>:info.excerpt&&['deliverable','proposal'].includes(resource.kind)?<div className={styles.documentPreview}><span>{info.type}</span><strong>{resource.title}</strong><p>{info.excerpt}</p></div>:<div className={styles.typePreview}><Icon size={28} strokeWidth={1.4}/><span>{info.type}</span></div>}
  {unfinished&&<span className={styles.status} data-status={resource.status}>{libraryStatus(resource.status)}</span>}
 </div>;
}

function Option({label,active,onClick}:{label:string;active:boolean;onClick:()=>void}){
 return <button type="button" className={styles.option} aria-pressed={active} onClick={onClick}>{active&&<Check size={14}/>}{label}</button>;
}

export default function LibraryGallery({resources,userId,workspaceId,loading,filePreviewEnabled,category='all',onCategory,onOpen,onImport,onAsk,onCreateProject}:Props){
 const {openPreview}=useFilePreview(),storageKey=userId&&workspaceId?`braand.library.pins:${userId}:${workspaceId}`:null;
 const tab:LibraryTab=TABS.some(([id])=>id===category)?category as LibraryTab:category==='documents'?'files':'all';
 const [now]=useState(()=>Date.now()),[query,setQuery]=useState('');
 const [view,setView]=useState<'grid'|'list'>(()=>readChoice('braand.library.view',['grid','list'] as const,'grid'));
 const [sort,setSort]=useState<SortKey>(readSort),[order,setOrder]=useState<Order>(()=>readChoice('braand.library.order',['asc','desc'] as const,'desc')),[show,setShow]=useState<Show>(()=>readChoice('braand.library.show',['all','ready','ongoing'] as const,'all'));
 const [pins,setPins]=useState(()=>readPins(storageKey)),[notice,setNotice]=useState(''),[filtersOpen,setFiltersOpen]=useState(false);
 // B-65: pins live on the server (same on every device). Device-local pins
 // from before are migrated once; if the server is unreachable the local
 // copy keeps working and the notice says so honestly.
 useEffect(()=>{
  if(!userId||!workspaceId)return;
  let disposed=false;
  void (async()=>{
   try{
    const local=readPins(storageKey);
    const result=local.length
     ?await api<{pins:string[]}>('/api/library-pins',post({resourceIds:local}))
     :await api<{pins:string[]}>('/api/library-pins');
    if(disposed)return;
    setPins(result.pins);
    if(storageKey)remember(storageKey,JSON.stringify(result.pins));
   }catch{/* local pins remain usable offline */}
  })();
  return()=>{disposed=true;};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[userId,workspaceId]);
 const filterRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!filtersOpen)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setFiltersOpen(false);};
  const onDown=(event:PointerEvent)=>{if(filterRef.current&&!filterRef.current.contains(event.target as Node))setFiltersOpen(false);};
  document.addEventListener('keydown',onKey);document.addEventListener('pointerdown',onDown);
  return()=>{document.removeEventListener('keydown',onKey);document.removeEventListener('pointerdown',onDown);};
 },[filtersOpen]);
 const items=resources.filter(resource=>['file','media','proposal','deliverable','page','project'].includes(resource.kind)&&resource.status!=='deleted'&&(!workspaceId||resource.workspace_id===workspaceId));
 const inTab=(resource:Resource)=>{
  if(tab==='all')return true;
  if(tab==='projects')return resource.kind==='project';
  if(tab==='publications')return false;
  if(resource.kind==='project')return false;
  const category=libraryPresentation(resource).category;
  return tab==='files'?category==='files'||category==='documents':category===tab;
 };
 const inCount=(id:LibraryTab,resource:Resource)=>{
  if(id==='all')return true;
  if(id==='projects')return resource.kind==='project';
  if(resource.kind==='project')return false;
  const category=libraryPresentation(resource).category;
  if(id==='creations')return category==='creations';
  if(id==='pages')return category==='pages';
  if(id==='files')return category==='files'||category==='documents';
  return false;
 };
 const counts=Object.fromEntries(TABS.map(([id])=>[id,items.filter(resource=>inCount(id,resource)).length]));
 const needle=query.trim().toLocaleLowerCase('fr');
 const stamp=(resource:Resource)=>sort==='created'?resource.created_at:resource.updated_at;
 const visible=items.filter(resource=>inTab(resource)&&(`${resource.title} ${libraryPresentation(resource).type}`).toLocaleLowerCase('fr').includes(needle)).filter(resource=>show==='all'||(show==='ready'?!UNFINISHED.has(resource.status):UNFINISHED.has(resource.status))).sort((a,b)=>{const factor=order==='asc'?1:-1;if(sort==='name')return factor*a.title.localeCompare(b.title,'fr')||a.id.localeCompare(b.id);return factor*(stamp(a)-stamp(b))||a.id.localeCompare(b.id);});
 const fileIds=items.filter(resource=>resource.kind==='file'&&resource.status==='ready').map(resource=>resource.id);
 const pinned=visible.filter(resource=>pins.includes(resource.id));
 // Pinned items lead; the rest is grouped by when it last changed (or A→Z when sorted by name).
 const rest=visible.filter(resource=>!pins.includes(resource.id));
 const groups:{label:string;items:Resource[]}[]=[];
 if(pinned.length)groups.push({label:'Épinglés',items:pinned});
 if(sort==='name'){if(rest.length)groups.push({label:pinned.length?'Autres ressources':'Toutes les ressources',items:rest});}
 else for(const resource of rest){const label=period(stamp(resource),now),last=groups.at(-1);if(last&&last.label===label)last.items.push(resource);else groups.push({label,items:[resource]});}
 const togglePin=(resource:Resource)=>{
  const pinned=!pins.includes(resource.id);
  setPins(current=>{const next=pinned?[resource.id,...current.filter(id=>id!==resource.id)].slice(0,200):current.filter(id=>id!==resource.id);if(storageKey)remember(storageKey,JSON.stringify(next));return next;});
  setNotice(pinned?'Ressource épinglée.':'Ressource retirée des épinglés.');
  if(userId&&workspaceId)void api<{pins:string[]}>('/api/library-pins',post({resourceId:resource.id,pinned}))
   .then(result=>{setPins(result.pins);if(storageKey)remember(storageKey,JSON.stringify(result.pins));})
   .catch(()=>setNotice('Épingle conservée sur cet appareil seulement : le serveur n’a pas répondu.'));
 };
 const open=(resource:Resource)=>{if(resource.kind==='file'&&filePreviewEnabled)openPreview(resource.id,{contextFileIds:fileIds});else onOpen(resource);};
 const empty=EMPTY[tab],emptyAction=()=>{if(empty.project)onCreateProject?.();else if(empty.import||!empty.prompt)onImport();else onAsk(empty.prompt);};
 const filtersDirty=sort!=='updated'||order!=='desc'||show!=='all';
 const summary=[[counts.creations,'média'],[counts.projects,'projet'],[counts.pages,'application'],[counts.files,'fichier']].filter(([n])=>n).map(([n,word])=>`${n} ${word}${Number(n)>1?'s':''}`).join(' · ');
 return <div className={styles.gallery} data-library-gallery>
  <header className={styles.header}><div><h1>Bibliothèque</h1><p>{items.length?summary:'Vos créations, projets, applications et fichiers, au même endroit.'}</p></div><div className={styles.actions}><button type="button" className="button secondary" onClick={onImport}><Upload size={16}/>Importer des fichiers</button></div></header>
  <div className={styles.topbar}>
   <nav className={styles.tabs} aria-label="Sections de la bibliothèque">{TABS.map(([id,label])=>{const count=id==='all'?items.length:id==='publications'?0:counts[id]||0;return <button type="button" key={id} aria-current={tab===id?'page':undefined} onClick={()=>onCategory?.(id)}>{label}{count>0&&<span className={styles.count} aria-hidden="true">{count}</span>}</button>;})}</nav>
   <div className={styles.tools}>
    <label className={styles.search}><Search size={17}/><input type="search" aria-label="Rechercher dans la bibliothèque" placeholder="Chercher" value={query} onChange={event=>setQuery(event.target.value)}/></label>
    <div className={styles.filterWrap} ref={filterRef}>
     <button type="button" className={styles.filterButton} aria-label="Filtrer et trier la bibliothèque" aria-expanded={filtersOpen} data-active={filtersDirty||undefined} onClick={()=>setFiltersOpen(open=>!open)}><SlidersHorizontal size={17}/></button>
     {filtersOpen&&<div className={styles.filterPanel} role="group" aria-label="Filtres de la bibliothèque">
      <section><h3>Afficher</h3><div className={styles.optionRow}><Option label="Grille" active={view==='grid'} onClick={()=>{setView('grid');remember('braand.library.view','grid');}}/><Option label="Liste" active={view==='list'} onClick={()=>{setView('list');remember('braand.library.view','list');}}/></div></section>
      <section><h3>Trier par</h3><div className={styles.optionRow}>{SORTS.map(([id,label])=><Option key={id} label={label} active={sort===id} onClick={()=>{setSort(id);remember('braand.library.sort',id);}}/>)}</div></section>
      <section><h3>Ordre</h3><div className={styles.optionRow}>{sort==='name'?<><Option label="A à Z" active={order==='asc'} onClick={()=>{setOrder('asc');remember('braand.library.order','asc');}}/><Option label="Z à A" active={order==='desc'} onClick={()=>{setOrder('desc');remember('braand.library.order','desc');}}/></>:<><Option label="Plus récent" active={order==='desc'} onClick={()=>{setOrder('desc');remember('braand.library.order','desc');}}/><Option label="Plus ancien" active={order==='asc'} onClick={()=>{setOrder('asc');remember('braand.library.order','asc');}}/></>}</div></section>
      <section><h3>Afficher uniquement</h3><div className={styles.optionRow}>{SHOWN.map(([id,label])=><Option key={id} label={label} active={show===id} onClick={()=>{setShow(id);remember('braand.library.show',id);}}/>)}</div></section>
     </div>}
    </div>
   </div>
  </div>
  <p className={styles.srOnly} role="status" aria-live="polite">{notice}</p>
  {loading?<div className={styles.skeleton} role="status" aria-label="Chargement de la bibliothèque">{[0,1,2,3,4,5,6,7].map(index=><div key={index}/>)}</div>:visible.length?groups.map(group=><section key={group.label} className={styles.group} aria-label={group.label}>
   <h2 className={styles.groupLabel}>{group.label==='Épinglés'&&<Pin size={13}/>}{group.label}<span>{group.items.length}</span></h2>
   <div className={view==='grid'?styles.grid:styles.list} role="list" aria-label={'Ressources : '+group.label}>{group.items.map(resource=>{const info=libraryPresentation(resource),file=resource.kind==='file'?previewFileFromResource(resource):null,disabled=!!file&&file.status!=='ready',isPinned=pins.includes(resource.id);return <article key={resource.id} className={styles.item} role="listitem" data-library-resource data-kind={resource.kind} data-pinned={isPinned||undefined}>
    <button type="button" className={styles.open} onClick={()=>open(resource)} disabled={disabled} aria-label={'Ouvrir '+resource.title} title={resource.title}><Cover resource={resource} filePreviewEnabled={filePreviewEnabled}/><span className={styles.copy}><strong>{resource.title}</strong><span>{info.type}{file&&file.status!=='ready'?' · '+statusLabel(file.status):''} · <time dateTime={new Date(resource.updated_at).toISOString()}>{date(resource.updated_at)}</time></span></span>{view==='list'&&<ArrowUpRight size={16} className={styles.openArrow}/>}</button>
    <button type="button" className={styles.pin} aria-label={(isPinned?'Désépingler ':'Épingler ')+resource.title} aria-pressed={isPinned} onClick={()=>togglePin(resource)}><Pin size={15}/></button>
   </article>;})}</div>
  </section>):<section className={styles.empty}><Folder size={28} strokeWidth={1.4}/><h2>{needle?'Aucune correspondance':empty.title}</h2><p>{needle?'Essayez un autre mot, ou cherchez dans tous les onglets.':empty.body}</p>{needle?<button type="button" className="button secondary" onClick={()=>{setQuery('');onCategory?.('all');}}>Voir toutes les ressources</button>:<div className={styles.actions}>{tab!=='files'&&tab!=='projects'&&<button type="button" className="button secondary" onClick={onImport}><Upload size={15}/>Importer des fichiers</button>}<button type="button" className="button primary" onClick={emptyAction}>{empty.action}<ArrowUpRight size={15}/></button></div>}</section>}
 </div>;
}
