import assert from "node:assert/strict";
import test from "node:test";
import {checkMediaQuota,planTranscriptionChunks,segmentsToSrt,segmentsToVtt,searchTranscript} from "../lib/media-ingestion.mjs";
test("media quotas per plan bound size and duration",()=>{
 assert.equal(checkMediaQuota("essential",{bytes:1000,seconds:600}).ok,true);
 assert.equal(checkMediaQuota("essential",{bytes:1000,seconds:3600}).ok,false);
 assert.equal(checkMediaQuota("enterprise",{bytes:1000,seconds:3600}).ok,true);
});
test("long transcription is chunked bounded and resumable",()=>{
 const chunks=planTranscriptionChunks(3600,600,5);
 assert.equal(chunks[0].start,0);assert.equal(chunks.at(-1).end,3600);
 assert.ok(chunks.every(c=>c.end-c.start<=600));
});
test("subtitles and timecoded search",()=>{
 const segs=[{start:0,end:2.5,text:"Bonjour à tous",speaker:"Awa"},{start:65,end:68,text:"Le prix est de 5000 francs"}];
 assert.match(segmentsToSrt(segs),/00:01:05,000 --> 00:01:08,000/);
 assert.match(segmentsToVtt(segs),/^WEBVTT/);
 assert.equal(searchTranscript(segs,"prix francs")[0].timecode,"00:01:05");
});
