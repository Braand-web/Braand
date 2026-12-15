import assert from "node:assert/strict";
import test from "node:test";
import {creditsToResults,creditResultsLabel} from "../lib/credit-results.mjs";
test("credits are translated into pictured results (B-03)",()=>{
 assert.deepEqual(creditsToResults(100),{currentRequests:200,documents:40,heavyLoops:33});
 assert.match(creditResultsLabel(15),/30 demandes courantes/);
 assert.equal(creditsToResults(0).currentRequests,0);
});
