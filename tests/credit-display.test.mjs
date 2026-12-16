// A18: displayed balance excludes holds, TTC labels, 30-day wording.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('wallet available subtracts unallocated holds; snapshot does not re-add reserved', () => {
  const billing=read('../lib/billing.ts');
  assert.match(billing,/credit_holds h WHERE h\.organization_id=\? AND h\.status IN \('reserved','needs_reconciliation'\)/);
  assert.match(billing,/MAX\(0,COALESCE\(SUM\(CASE WHEN frozen=0/);
  const workspace=read('../app/api/workspace/route.ts');
  assert.ok(workspace.includes('credits:billing.wallet.available,reserved:billing.wallet.reserved'));
  assert.ok(!workspace.includes('available+billing.wallet.reserved'));
});

test('TTC and 30-day labels on every price surface', () => {
  assert.match(read('../app/billing-panel.tsx'),/TTC — prix total de la commande/);
  assert.match(read('../app/billing-panel.tsx'),/total TTC affiché au récapitulatif/);
  assert.match(read('../components/billing-offers.tsx'),/\{priceLabel\} · \{annual\?'Pour 12 mois/);
  assert.match(read('../components/pricing/pricing-dialog.tsx'),/FCFA TTC/);
  assert.match(read('../components/pricing/pricing-dialog.tsx'),/crédits pour 30 jours/);
  for (const file of ['../components/pricing/pricing-dialog.tsx','../components/billing-offers.tsx','../app/billing-panel.tsx'])
    assert.ok(!read(file).includes('crédits chaque mois,'),file+' must not promise monthly credits for a 30-day plan');
});
