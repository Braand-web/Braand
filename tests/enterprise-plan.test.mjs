import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";

// B-01: Enterprise could be sold but never delivered (CHECK constraints).
test("0023 migration lets enterprise subscriptions be stored, keeping legacy rows",()=>{
 const database=new DatabaseSync(":memory:");
 const migrations=readdirSync("drizzle").filter(name=>/^\d+_.*\.sql$/u.test(name)).sort();
 for(const name of migrations.filter(file=>file!=="0023_enterprise_plan.sql"))database.exec(readFileSync(`drizzle/${name}`,"utf8"));
 const now=Date.now();
 database.prepare("INSERT INTO organizations (id,name,owner_id,created_at) VALUES (?,?,?,?)").run("org-legacy","Legacy","owner-legacy",now);
 database.prepare("INSERT INTO billing_subscriptions (id,organization_id,plan,catalog_plan,credit_allowance,cycle,start_at,end_at,order_id) VALUES (?,?,?,?,?,?,?,?,?)")
  .run("sub-legacy","org-legacy","pro","essential",100,"period",now,now+86400000,"order-legacy");
 // Before the fix, enterprise is rejected by both CHECKs.
 assert.throws(()=>database.prepare("INSERT INTO billing_subscriptions (id,organization_id,plan,catalog_plan,cycle,start_at,end_at,order_id) VALUES (?,?,?,?,?,?,?,?)")
  .run("sub-ent","org-legacy","enterprise","enterprise","annual",now,now+86400000,"order-ent"));
 database.exec(readFileSync("drizzle/0023_enterprise_plan.sql","utf8"));
 // Legacy row preserved verbatim.
 const legacy=database.prepare("SELECT plan,catalog_plan,credit_allowance FROM billing_subscriptions WHERE id=?").get("sub-legacy");
 assert.deepEqual({...legacy},{plan:"pro",catalog_plan:"essential",credit_allowance:100});
 // Enterprise subscription (new purchase) and upgrade both store now.
 database.prepare("INSERT INTO billing_subscriptions (id,organization_id,plan,catalog_plan,credit_allowance,contract_price,cycle,start_at,end_at,order_id) VALUES (?,?,?,?,?,?,?,?,?,?)")
  .run("sub-ent","org-legacy","enterprise","enterprise",2500,799000,"annual",now,now+31536000000,"order-ent");
 database.prepare("UPDATE billing_subscriptions SET plan='enterprise',catalog_plan='enterprise' WHERE id=?").run("sub-legacy");
 assert.equal(database.prepare("SELECT catalog_plan FROM billing_subscriptions WHERE id=?").get("sub-ent").catalog_plan,"enterprise");
 // Unknown plans are still rejected.
 assert.throws(()=>database.prepare("INSERT INTO billing_subscriptions (id,organization_id,plan,cycle,start_at,end_at,order_id) VALUES (?,?,?,?,?,?,?)")
  .run("sub-bad","org-legacy","unlimited","period",now,now+86400000,"order-bad"));
 database.close();
});
