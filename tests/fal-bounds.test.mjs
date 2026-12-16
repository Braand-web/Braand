// B-09: the quoted ceiling grows with resolution, quality and audio choices.
import test from 'node:test';
import assert from 'node:assert/strict';
import {boundedModel, mediaPriceFactor} from '../lib/fal-bounds.mjs';

const spec=properties=>({paths:{'/m':{post:{requestBody:{content:{'application/json':{schema:{type:'object',required:['prompt'],properties:{prompt:{type:'string'},...properties}}}}}}}}});
const video=properties=>boundedModel({id:'fal-ai/x',name:'X',kind:'video',tasks:['video_short']},spec({duration:{type:'string',enum:['5','10']},...properties})).model;

test('price factor is monotonic in resolution, quality and audio', () => {
  assert.equal(mediaPriceFactor({resolution:{enum:['480p','720p']}}),1);
  assert.ok(mediaPriceFactor({resolution:{enum:['720p','1080p']}})>1);
  assert.ok(mediaPriceFactor({resolution:{enum:['720p','4k']}})>mediaPriceFactor({resolution:{enum:['720p','1080p']}}));
  assert.ok(mediaPriceFactor({quality:{enum:['standard','high']}})>mediaPriceFactor({quality:{enum:['standard']}}));
  assert.ok(mediaPriceFactor({generate_audio:{type:'boolean'}})>1);
  assert.equal(mediaPriceFactor({generate_audio:{type:'boolean',enum:[false]}}),1);
});

test('bounded ceiling grows with the expensive options, duration included', () => {
  const base=video({resolution:{type:'string',enum:['720p']}});
  const hd=video({resolution:{type:'string',enum:['720p','1080p']}});
  const uhdAudio=video({resolution:{type:'string',enum:['720p','4k']},generate_audio:{type:'boolean'}});
  assert.ok(hd.maxUnits>base.maxUnits,'1080p ceiling above 720p');
  assert.ok(uhdAudio.maxUnits>hd.maxUnits,'4K+audio ceiling above 1080p');
  assert.ok(uhdAudio.limits.seconds===uhdAudio.maxUnits);
});
// B-10: audio (speech) models bill per 1000 spoken characters and stay
// bounded only through a capped text field.
test('audio models bound by spoken characters and stay closed without a text field', () => {
  const audioSpec=properties=>({paths:{'/m':{post:{requestBody:{content:{'application/json':{schema:{type:'object',required:['text'],properties:{text:{type:'string',maxLength:2000},...properties}}}}}}}}});
  const voice=boundedModel({id:'elevenlabs/tts/eleven-v4',name:'Eleven v4',kind:'audio',tasks:['audio_speech']},audioSpec({})).model;
  assert.equal(voice.unit,'1000 characters');
  assert.equal(voice.maxUnits,2);
  assert.equal(voice.limits.characters,2000);
  assert.deepEqual(voice.inputSchema.required,['text']);
  const capped=boundedModel({id:'x/tts',name:'X',kind:'audio',tasks:['audio_speech']},audioSpec({text:{type:'string',maxLength:25000}})).model;
  assert.ok(capped.maxUnits<=10000,'character ceiling capped');
  const promptOnly={paths:{'/m':{post:{requestBody:{content:{'application/json':{schema:{type:'object',required:['prompt'],properties:{prompt:{type:'string'},music_prompt:{type:'string'}}}}}}}}}};
  assert.equal(boundedModel({id:'x/music',name:'X',kind:'audio',tasks:['audio_music']},promptOnly).skip,'facturation audio non bornée : aucun champ texte');
});
