-- B-01: the Enterprise plan (79 900 / 799 000 XAF) could be sold but never
-- delivered: billing_subscriptions rejected 'enterprise' in both CHECKs
-- (plan from 0001, catalog_plan from 0013), so fulfilment failed at
-- reconciliation. Rebuild the table with the full catalog in both columns.
-- B-05 (partial): the 0002 quota guards under-delivered versus the sold
-- catalog (Pro got Essentiel limits, Business storage/transfer below the
-- catalog, Enterprise fell into the ELSE branch). Recreate them reading
-- COALESCE(catalog_plan,plan) with the catalog values from lib/billing-core.
-- Additive and backward-compatible: every existing row keeps its values.
DROP TRIGGER IF EXISTS project_quota;
--> statement-breakpoint
DROP TRIGGER IF EXISTS run_concurrency;
--> statement-breakpoint
DROP TRIGGER IF EXISTS storage_quota;
--> statement-breakpoint
DROP TRIGGER IF EXISTS transfer_quota;
--> statement-breakpoint
DROP TRIGGER IF EXISTS refund_settlement_validate;
--> statement-breakpoint
DROP TRIGGER IF EXISTS refund_settlement_apply;
--> statement-breakpoint
CREATE TABLE billing_subscriptions_new(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,plan TEXT NOT NULL CHECK(plan IN ('essential','pro','business','enterprise')),cycle TEXT NOT NULL CHECK(cycle IN ('period','annual')),start_at INTEGER NOT NULL,end_at INTEGER NOT NULL,version INTEGER NOT NULL DEFAULT 1,status TEXT NOT NULL DEFAULT 'active',order_id TEXT NOT NULL UNIQUE,catalog_plan TEXT CHECK(catalog_plan IS NULL OR catalog_plan IN ('essential','pro','business','enterprise')),credit_allowance INTEGER CHECK(credit_allowance IS NULL OR credit_allowance>=0),catalog_version TEXT,contract_price INTEGER CHECK(contract_price IS NULL OR contract_price>0));
--> statement-breakpoint
INSERT INTO billing_subscriptions_new(id,organization_id,plan,cycle,start_at,end_at,version,status,order_id,catalog_plan,credit_allowance,catalog_version,contract_price)
SELECT id,organization_id,plan,cycle,start_at,end_at,version,status,order_id,catalog_plan,credit_allowance,catalog_version,contract_price FROM billing_subscriptions;
--> statement-breakpoint
DROP TABLE billing_subscriptions;
--> statement-breakpoint
ALTER TABLE billing_subscriptions_new RENAME TO billing_subscriptions;
--> statement-breakpoint
CREATE INDEX billing_subscriptions_org ON billing_subscriptions(organization_id,start_at,end_at);
--> statement-breakpoint
CREATE TRIGGER project_quota BEFORE INSERT ON resources WHEN NEW.kind='project' BEGIN
 SELECT CASE WHEN (SELECT COUNT(*) FROM resources r JOIN workspaces w ON w.id=r.workspace_id WHERE w.organization_id=(SELECT organization_id FROM workspaces WHERE id=NEW.workspace_id) AND r.kind='project' AND r.status NOT IN ('archived','cancelled')) >= COALESCE((SELECT CASE COALESCE(catalog_plan,plan) WHEN 'enterprise' THEN 200 WHEN 'business' THEN 50 WHEN 'pro' THEN 30 ELSE 10 END FROM billing_subscriptions WHERE organization_id=(SELECT organization_id FROM workspaces WHERE id=NEW.workspace_id) AND status='active' AND start_at<=NEW.created_at AND end_at>NEW.created_at ORDER BY start_at DESC LIMIT 1),2) THEN RAISE(ABORT,'project_quota') END;
END;
--> statement-breakpoint
CREATE TRIGGER run_concurrency BEFORE INSERT ON runs WHEN NEW.status='streaming' BEGIN
 SELECT CASE WHEN (SELECT COUNT(*) FROM runs r JOIN workspaces w ON w.id=r.workspace_id WHERE w.organization_id=(SELECT organization_id FROM workspaces WHERE id=NEW.workspace_id) AND r.status='streaming') >= COALESCE((SELECT CASE COALESCE(catalog_plan,plan) WHEN 'enterprise' THEN 10 WHEN 'business' THEN 3 WHEN 'pro' THEN 2 ELSE 1 END FROM billing_subscriptions WHERE organization_id=(SELECT organization_id FROM workspaces WHERE id=NEW.workspace_id) AND status='active' AND start_at<=NEW.created_at AND end_at>NEW.created_at ORDER BY start_at DESC LIMIT 1),1) THEN RAISE(ABORT,'concurrency_limit') END;
END;
--> statement-breakpoint
CREATE TRIGGER storage_quota BEFORE INSERT ON billing_meter WHEN NEW.kind='storage' AND NEW.quantity>0 AND NEW.id NOT LIKE 'opening-storage:%' BEGIN
 SELECT CASE WHEN NEW.quantity+COALESCE((SELECT SUM(quantity) FROM billing_meter WHERE organization_id=NEW.organization_id AND kind='storage'),0)>COALESCE((SELECT CASE COALESCE(catalog_plan,plan) WHEN 'enterprise' THEN 107374182400 WHEN 'business' THEN 26843545600 WHEN 'pro' THEN 10737418240 ELSE 2147483648 END FROM billing_subscriptions WHERE organization_id=NEW.organization_id AND status='active' AND start_at<=NEW.created_at AND end_at>NEW.created_at ORDER BY start_at DESC LIMIT 1),268435456) THEN RAISE(ABORT,'storage_quota') END;
END;
--> statement-breakpoint
CREATE TRIGGER transfer_quota BEFORE INSERT ON billing_meter WHEN NEW.kind='transfer' AND NEW.quantity>0 BEGIN
 SELECT CASE WHEN NEW.quantity+COALESCE((SELECT SUM(quantity) FROM billing_meter WHERE organization_id=NEW.organization_id AND kind='transfer' AND created_at>=NEW.created_at-2592000000),0)>COALESCE((SELECT CASE COALESCE(catalog_plan,plan) WHEN 'enterprise' THEN 536870912000 WHEN 'business' THEN 80530636800 WHEN 'pro' THEN 32212254720 ELSE 10737418240 END FROM billing_subscriptions WHERE organization_id=NEW.organization_id AND status='active' AND start_at<=NEW.created_at AND end_at>NEW.created_at ORDER BY start_at DESC LIMIT 1),1073741824) THEN RAISE(ABORT,'transfer_quota') END;
END;
--> statement-breakpoint
CREATE TRIGGER refund_settlement_validate BEFORE INSERT ON billing_refund_settlements BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM billing_refund_quotes q JOIN billing_refunds r ON r.id=q.refund_id JOIN billing_orders o ON o.id=r.order_id
  WHERE q.id=NEW.quote_id AND r.id=NEW.refund_id AND q.actor=NEW.actor AND q.organization_id=NEW.organization_id
   AND q.amount=NEW.amount AND q.expected_version=r.version AND q.expires_at>NEW.created_at
   AND r.status IN ('requested','partially_confirmed') AND o.status IN ('refund_requested','partially_refunded')
   AND o.payment_environment=NEW.environment AND o.currency=NEW.currency AND EXISTS(SELECT 1 FROM billing_invoices i WHERE i.order_id=o.id)
   AND json_extract(o.product,'$.kind')!='upgrade'
   AND NOT EXISTS(SELECT 1 FROM billing_orders u WHERE u.status='fulfilled' AND json_extract(u.product,'$.subscriptionId') IN (SELECT id FROM billing_subscriptions WHERE order_id=o.id))
   AND NEW.amount+COALESCE((SELECT SUM(amount) FROM billing_refund_settlements WHERE refund_id=r.id),0)<=o.amount
 ) THEN RAISE(ABORT,'stale_refund_quote') END;
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM credit_lots l JOIN billing_refunds r ON l.source_id=r.order_id WHERE r.id=NEW.refund_id AND l.organization_id=NEW.organization_id AND l.reserved>0
 ) THEN RAISE(ABORT,'refund_has_reservations') END;
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM json_each((SELECT plan FROM billing_refund_quotes WHERE id=NEW.quote_id),'$.lots') j
  LEFT JOIN credit_lots l ON l.id=json_extract(j.value,'$.id')
  WHERE l.id IS NULL OR l.organization_id!=NEW.organization_id OR l.balance!=json_extract(j.value,'$.balance')
   OR l.reserved!=0 OR l.frozen!=json_extract(j.value,'$.frozen') OR json_extract(j.value,'$.revoke')>l.balance
 ) OR (SELECT COUNT(*) FROM json_each((SELECT plan FROM billing_refund_quotes WHERE id=NEW.quote_id),'$.lots')) != (
  SELECT COUNT(*) FROM credit_lots l JOIN billing_refunds r ON r.order_id=l.source_id WHERE r.id=NEW.refund_id AND l.organization_id=NEW.organization_id
 ) THEN RAISE(ABORT,'refund_credits_changed') END;
END;
--> statement-breakpoint
CREATE TRIGGER refund_settlement_apply AFTER INSERT ON billing_refund_settlements BEGIN
 INSERT INTO credit_ledger(id,organization_id,lot_id,kind,units,reference,created_at)
 SELECT NEW.id||':'||json_extract(value,'$.id'),NEW.organization_id,json_extract(value,'$.id'),'refund',json_extract(value,'$.revoke'),NEW.id,NEW.created_at
 FROM json_each((SELECT plan FROM billing_refund_quotes WHERE id=NEW.quote_id),'$.lots') WHERE json_extract(value,'$.revoke')>0;
 UPDATE credit_lots SET balance=balance-COALESCE((SELECT json_extract(value,'$.revoke') FROM json_each((SELECT plan FROM billing_refund_quotes WHERE id=NEW.quote_id),'$.lots') WHERE json_extract(value,'$.id')=credit_lots.id),0),frozen=0
 WHERE organization_id=NEW.organization_id AND source_id=(SELECT order_id FROM billing_refunds WHERE id=NEW.refund_id);
 UPDATE billing_orders SET status=CASE WHEN (SELECT SUM(amount) FROM billing_refund_settlements WHERE refund_id=NEW.refund_id)=amount THEN 'refunded' ELSE 'partially_refunded' END,updated_at=NEW.created_at
 WHERE id=(SELECT order_id FROM billing_refunds WHERE id=NEW.refund_id);
 UPDATE billing_subscriptions SET status='cancelled',version=version+1
 WHERE order_id=(SELECT order_id FROM billing_refunds WHERE id=NEW.refund_id) AND (SELECT status FROM billing_orders WHERE id=order_id)='refunded';
 UPDATE billing_refunds SET version=version+1,status=CASE WHEN (SELECT status FROM billing_orders WHERE id=order_id)='refunded' THEN 'confirmed' ELSE 'partially_confirmed' END WHERE id=NEW.refund_id;
 INSERT INTO billing_credit_notes(id,organization_id,refund_settlement_id,invoice_id,number,document,created_at)
 SELECT 'credit-note:'||NEW.id,NEW.organization_id,NEW.id,i.id,'AIR-CN-'||NEW.id,
 json_object('invoiceNumber',i.number,'invoiceId',i.id,'originalInvoice',json(i.document),'total',NEW.amount,'currency',NEW.currency,'environment',NEW.environment,'externalReference',NEW.external_reference,'confirmedAt',NEW.created_at,'confirmationSource','administrator_external_evidence'),NEW.created_at
 FROM billing_invoices i JOIN billing_refunds r ON r.order_id=i.order_id WHERE r.id=NEW.refund_id;
 INSERT INTO billing_audit(id,actor,organization_id,action,target,detail,created_at)
 VALUES('refund-confirmed:'||NEW.id,NEW.actor,NEW.organization_id,'refund.externally_confirmed',NEW.refund_id,json_object('settlementId',NEW.id,'amount',NEW.amount,'environment',NEW.environment,'quoteId',NEW.quote_id),NEW.created_at);
 INSERT INTO billing_notifications(id,organization_id,kind,message,created_at)
 VALUES('refund:'||NEW.id,NEW.organization_id,'refund_confirmed','Un remboursement externe a été rapproché. Consultez votre historique de facturation.',NEW.created_at);
END;
