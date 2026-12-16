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
