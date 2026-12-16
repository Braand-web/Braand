// B-26: explicit shared-workspace warning at invitation; a reader never
// reads another member's conversations.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {conversationHiddenFrom, INVITE_VISIBILITY_WARNING} from '../lib/workspace-visibility.mjs';

const conv=(ownerId)=>({kind:'conversation',data:ownerId?{ownerId}:{}});

test('reader isolation on conversations', () => {
  assert.equal(conversationHiddenFrom(conv('alice'),'reader','bob'),true);
  assert.equal(conversationHiddenFrom(conv('bob'),'reader','bob'),false);
  assert.equal(conversationHiddenFrom(conv(null),'reader','bob'),true,'legacy ownerless conversations stay hidden from readers');
  for (const role of ['owner','admin','editor','approver']) assert.equal(conversationHiddenFrom(conv('alice'),role,'bob'),false,role+' keeps the shared view');
  assert.equal(conversationHiddenFrom({kind:'project',data:{}},'reader','bob'),false);
});

test('invitation shows the explicit shared-space warning and guards are wired', () => {
  const ui=readFileSync(new URL('../app/billing-sections.tsx',import.meta.url),'utf8');
  assert.ok(ui.includes('cet espace est partagé'));
  assert.ok(ui.includes('lecture seule ne voit pas les conversations des autres'));
  assert.ok(INVITE_VISIBILITY_WARNING.includes('espace est partagé'));
  for (const file of ['../app/api/workspace/route.ts','../app/api/resources/[id]/route.ts','../app/api/chat/route.ts']) {
    assert.match(readFileSync(new URL(file,import.meta.url),'utf8'),/conversationHiddenFrom\(/,file);
  }
});
