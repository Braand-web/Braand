import assert from "node:assert/strict";
import test from "node:test";
import {
  CHECKOUT_SESSION_TTL_MS,
  QUOTE_TTL_MS,
  webhookOrderReference,
} from "../lib/billing-core.mjs";

test("funnel: devis 60 min et session de paiement 4 h (Mobile Money)", () => {
  assert.equal(QUOTE_TTL_MS, 60 * 60 * 1000);
  assert.equal(CHECKOUT_SESSION_TTL_MS, 4 * 60 * 60 * 1000);
});

test("funnel: le webhook retrouve la commande par métadonnées, session ou description", () => {
  assert.deepEqual(
    webhookOrderReference({ event: "transaction.success", data: { id: "tx1", metadata: { braand_order_id: "ord1" } } }),
    { orderId: "ord1", sessionId: null, transactionId: "tx1" },
  );
  assert.equal(
    webhookOrderReference({ data: { id: "tx2", description: "Braand · ord2" } }).orderId,
    "ord2",
  );
  assert.equal(
    webhookOrderReference({ data: { id: "tx3", checkout_session_id: "sess3" } }).sessionId,
    "sess3",
  );
  // Sans référence exploitable : aucun routage inventé, valeurs bornées.
  assert.deepEqual(webhookOrderReference({ data: { id: "tx4" } }),
    { orderId: null, sessionId: null, transactionId: "tx4" });
  assert.equal(webhookOrderReference({ data: { metadata: { braand_order_id: "x".repeat(500) } } }).orderId, null);
  assert.equal(webhookOrderReference(null).orderId, null);
  assert.equal(webhookOrderReference({ data: "texte" }).transactionId, null);
});
