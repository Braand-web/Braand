// B-14: plan copy must stay honest against CAPABILITY_AVAILABILITY, the
// single source in lib/plan-capabilities.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {CAPABILITY_AVAILABILITY,PLAN_COPY,FORBIDDEN_PLAN_CLAIMS} from '../lib/plan-capabilities.mjs';

test('no plan promises a capability that is not available as sold',()=>{
 const copy=Object.values(PLAN_COPY).flatMap(plan=>Object.values(plan)).join(' ').toLowerCase();
 for(const claim of FORBIDDEN_PLAN_CLAIMS)assert.ok(!copy.includes(claim),`forbidden claim present: ${claim}`);
 assert.equal(CAPABILITY_AVAILABILITY.browser,'activation_pending');
 assert.equal(CAPABILITY_AVAILABILITY.autonomy,'activation_pending');
 assert.ok(!copy.includes('navigateur'),'browser is gated, not a plan feature');
});

test('support is e-mail only on every plan while no channel exists',()=>{
 assert.equal(CAPABILITY_AVAILABILITY.support,'email_only');
 for(const [plan,copy] of Object.entries(PLAN_COPY))assert.equal(copy.support,'Aide par e-mail',plan);
});

test('every plan has complete copy from the single source',()=>{
 assert.deepEqual(Object.keys(PLAN_COPY).sort(),['business','enterprise','essential','pro']);
 for(const copy of Object.values(PLAN_COPY))for(const field of ['audience','intro','autonomy','support'])assert.ok(copy[field]?.length>3,field);
});
