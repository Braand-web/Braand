// Reservations are disabled: the wallet shows the full balance, holds never
// set credits aside, and the account selector has no reserved line.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('wallet available is the lot balance only; holds never subtract from it', () => {
  const billing=read('../lib/billing.ts');
  assert.ok(billing.includes("THEN balance-reserved ELSE 0 END),0) available,COALESCE(SUM(reserved),0) reserved"));
  assert.ok(!billing.includes('A18: displayed balance'));
  assert.ok(!billing.includes('Le solde disponible ne couvre pas'));
  assert.match(billing,/Reservations are disabled/);
  const workspace=read('../app/api/workspace/route.ts');
  assert.ok(workspace.includes('credits:billing.wallet.available,reserved:billing.wallet.reserved'));
  assert.ok(!workspace.includes('available+billing.wallet.reserved'));
});

test('the account selector shows no reserved credits', () => {
  const studio=read('../app/studio.tsx');
  assert.ok(!studio.includes('réservés'));
  assert.ok(!studio.includes('has-credit-reservation'));
  assert.ok(!studio.includes('account-reserved-credits'));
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
