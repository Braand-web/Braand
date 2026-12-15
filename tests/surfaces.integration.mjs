// Lot 8 surfaces integration: server pins (B-65), goals + commitments,
// side chats, Feed flag OFF then bounded generation, fine notification
// preferences + digest + dedupe, push prepared flag OFF, voice notes with
// honest ASR degradation, and owner/workspace isolation throughout.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {build} from 'esbuild';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),sql=new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');for(const file of readdirSync(path.join(root,'drizzle')).filter(name=>name.endsWith('.sql')).sort())sql.exec(readFileSync(path.join(root,'drizzle',file),'utf8'));
function statement(query,args=[]){return {bind(...values){return statement(query,values);},async first(){return sql.prepare(query).get(...args)||null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return this._run();},_run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};}
globalThis.__surfacesTest={env:{DB:{prepare:query=>statement(query),async batch(items){return items.map(item=>item._run());}}},headers:new Headers({'x-braand-identity-id':'surfaces-owner','x-braand-identity-email':'owner@test.invalid'})};
const outfile=path.join(root,'.tmp','surfaces-test.mjs');mkdirSync(path.dirname(outfile),{recursive:true});
await build({stdin:{contents:`export * as surfaces from './lib/surfaces';export * as server from './lib/server';`,resolveDir:root,loader:'ts'},outfile,bundle:true,platform:'node',format:'esm',plugins:[{name:'surfaces-fixture',setup(b){
 b.onResolve({filter:/^(cloudflare:workers|next\/headers|next\/navigation)$/},a=>({path:a.path,namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path==='cloudflare:workers'?'export const env=globalThis.__surfacesTest.env;':a.path==='next/headers'?'export async function headers(){return globalThis.__surfacesTest.headers;}':'export function redirect(){throw Error("Unexpected redirect");}'}));
}}]});
const {surfaces,server}=await import(pathToFileURL(outfile).href);
const who=await server.identity(new Request('https://braand.test/api/goals'));
globalThis.fetch=async()=>{throw Error('Unexpected external call');};

// --- Library pins B-65: server-synced, local migration, no foreign pins.
const doc=await server.createResource(who.tenant,'deliverable','Devis client',{content:'x'},'saved');
let pins=await surfaces.syncLibraryPins(who,{resourceIds:[doc.id,'inexistant']});
assert.deepEqual(pins.pins,[doc.id]);assert.equal(pins.imported,1);
pins=await surfaces.setLibraryPin(who,{resourceId:doc.id,pinned:false});
assert.deepEqual(pins.pins,[]);
await assert.rejects(()=>surfaces.setLibraryPin(who,{resourceId:'autre-espace',pinned:true}),e=>e.status===404);

// --- Goals + commitments.
let state=await surfaces.mutateGoal(who,{action:'create',title:'100 clients payants',detail:'Avant décembre.',targetDate:'2027-01-01'});
const goal=state.goals[0];assert.equal(goal.status,'active');assert.equal(goal.progress,0);
state=await surfaces.mutateGoal(who,{action:'update',id:goal.id,progress:40});
assert.equal(state.goals[0].progress,40);
state=await surfaces.mutateGoal(who,{action:'commitment',id:goal.id,body:'Relancer 10 prospects',dueAt:Date.now()-1000});
assert.equal(state.dueCommitments.length,1);assert.equal(state.dueCommitments[0].overdue,true);
state=await surfaces.mutateGoal(who,{action:'commitment_done',id:goal.id,eventId:state.dueCommitments[0].id});
assert.equal(state.dueCommitments.length,0);
state=await surfaces.mutateGoal(who,{action:'update',id:goal.id,progress:100});
assert.equal(state.goals[0].status,'done');

// --- Side chats: real conversation resource, parent validated, archive.
const main=await server.createResource(who.tenant,'conversation','Discussion principale',{},'saved');
let side=await surfaces.mutateSideChat(who,{action:'create',topic:'Devis client A',parentConversationId:main.id});
assert.equal(side.sideChats.length,1);assert.ok(side.created.conversationId);
const conversation=await server.getResource(who.tenant,side.created.conversationId);
assert.equal(conversation.kind,'conversation');assert.equal(conversation.data.sideChat,true);
await assert.rejects(()=>surfaces.mutateSideChat(who,{action:'create',topic:'X',parentConversationId:doc.id}),e=>e.status===404);
side=await surfaces.mutateSideChat(who,{action:'archive',id:side.sideChats[0].id,archived:true});
assert.equal(side.sideChats[0].archived,true);

// --- Feed: OFF by default, generation refused; ON: bounded + idempotent.
assert.equal((await surfaces.listFeed(who)).enabled,false);
await assert.rejects(()=>surfaces.generateFeed(who),e=>e.code==='feed_disabled');
await surfaces.mutateGoal(who,{action:'create',title:'Lancer la boutique',detail:'',targetDate:null});
globalThis.__surfacesTest.env.FEED_ENABLED='true';
let feed=await surfaces.generateFeed(who);
assert.equal(feed.enabled,true);assert.ok(feed.created>=1&&feed.units.length<=5);
feed=await surfaces.generateFeed(who);
assert.equal(feed.created,0);
feed=await surfaces.mutateFeedUnit(who,{id:feed.units[0].id,status:'hidden'});
assert.ok(!feed.units.some(unit=>unit.id===undefined));

// --- Notifications: anti-spam defaults, fine prefs, dedupe, digest.
let notif=await surfaces.notificationState(who);
assert.ok(notif.preferences.filter(p=>p.channel!=='in_app').every(p=>!p.enabled));
assert.equal(notif.digest.unread,0);
let queued=await surfaces.enqueueUserNotification({tenant:who.tenant,userId:who.user.userId},{category:'feed_digest',title:'Fil du jour',dedupeKey:'feed:today'});
assert.equal(queued.queued,false);assert.equal(queued.reason,'preference_off');
queued=await surfaces.enqueueUserNotification({tenant:who.tenant,userId:who.user.userId},{category:'approval_needed',title:'Valider le devis',dedupeKey:'approval:1'});
assert.equal(queued.queued,true);
queued=await surfaces.enqueueUserNotification({tenant:who.tenant,userId:who.user.userId},{category:'approval_needed',title:'Valider le devis',dedupeKey:'approval:1'});
assert.equal(queued.queued,false);assert.equal(queued.reason,'duplicate');
notif=await surfaces.notificationState(who);
assert.equal(notif.digest.unread,1);assert.match(notif.digest.summary,/Validations à faire/);
notif=await surfaces.saveNotificationPreferences(who,{preferences:notif.preferences.map(p=>p.category==='feed_digest'&&p.channel==='in_app'?{...p,enabled:true,digest:'daily'}:p)});
assert.equal(notif.preferences.find(p=>p.category==='feed_digest'&&p.channel==='in_app').enabled,true);
notif=await surfaces.mutateNotification(who,{action:'read_all'});
assert.equal(notif.digest.unread,0);

// --- Push: prepared, OFF by default; ON stores write-only keys.
await assert.rejects(()=>surfaces.registerPushSubscription(who,{endpoint:'https://push.example.test/abc',keys:{p256dh:'cle-publique-test',auth:'auth-test'}}),e=>e.code==='push_disabled');
globalThis.__surfacesTest.env.PUSH_ENABLED='true';
const registered=await surfaces.registerPushSubscription(who,{endpoint:'https://push.example.test/abc',keys:{p256dh:'cle-publique-test',auth:'auth-test'}});
assert.equal(registered.status,'prepared');
assert.doesNotMatch(JSON.stringify(registered),/cle-publique-test|auth-test/);
assert.doesNotMatch(JSON.stringify(await surfaces.notificationState(who)),/cle-publique-test|auth-test/);

// --- Voice notes: browser transcript kept; audio without ASR is honest.
let voice=await surfaces.createVoiceNote(who,{transcript:'Prépare un devis pour le client A.',language:'fr'});
assert.equal(voice.notes[0].status,'transcribed');
sql.prepare("INSERT INTO files(id,workspace_id,display_name,storage_name,size_bytes,detected_mime,status,created_at,updated_at) VALUES ('audio-1',?,'note.m4a','note.m4a',1000,'audio/mp4','ready',0,0)").run(who.tenant);
voice=await surfaces.createVoiceNote(who,{fileId:'audio-1',durationMs:12000});
assert.equal(voice.notes[0].status,'transcription_unavailable');
assert.match(voice.notes[0].reason,/aucun modèle de transcription/i);
assert.equal(voice.readiness.asrAvailable,false);
sql.prepare("INSERT INTO files(id,workspace_id,display_name,storage_name,size_bytes,detected_mime,status,created_at,updated_at) VALUES ('img-1',?,'photo.png','photo.png',1000,'image/png','ready',0,0)").run(who.tenant);
await assert.rejects(()=>surfaces.createVoiceNote(who,{fileId:'img-1'}),e=>e.status===415);
await assert.rejects(()=>surfaces.createVoiceNote(who,{fileId:'audio-autre-espace'}),e=>e.status===404);

// --- Isolation: another user sees none of it.
globalThis.__surfacesTest.headers=new Headers({'x-braand-identity-id':'surfaces-other','x-braand-identity-email':'other@test.invalid'});
const other=await server.identity(new Request('https://braand.test/api/goals'));
assert.equal((await surfaces.listGoals(other)).goals.length,0);
assert.deepEqual((await surfaces.listLibraryPins(other)).pins,[]);
assert.equal((await surfaces.listSideChats(other)).sideChats.length,0);
assert.equal((await surfaces.listVoiceNotes(other)).notes.length,0);
assert.equal((await surfaces.notificationState(other)).digest.unread,0);
await assert.rejects(()=>surfaces.mutateGoal(other,{action:'update',id:goal.id,progress:1}),e=>e.status===404);

console.log('Surfaces: pins B-65, goals/commitments, side chats, feed flag+bounded, notifications prefs/digest/dedupe, push prepared, voice honest ASR, isolation passed.');
