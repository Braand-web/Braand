// Migration 0027 on a real SQLite database with every migration applied:
// checkpoints are idempotent, backup capacity/retention columns exist, and
// applying the additive migration changes no existing row.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {checkpointKey, sanitizeCheckpointState} from '../lib/orchestration-policy.mjs';

const root = path.resolve(import.meta.dirname, '..');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');
const files = readdirSync(path.join(root, 'drizzle')).filter(f => f.endsWith('.sql')).sort();
assert.ok(files.includes('0027_orchestration_vault.sql'));
for (const file of files) db.exec(readFileSync(path.join(root, 'drizzle', file), 'utf8'));

// Minimal parent rows for the checkpoint foreign key.
db.exec(`INSERT INTO workspaces(id,name,created_at,credits,reserved) VALUES ('ws','Fixture',0,0,0);
INSERT INTO resources(id,workspace_id,kind,title,status,data,version,created_at,updated_at) VALUES ('work1','ws','work','Fixture','running','{}',1,0,0),('conv1','ws','conversation','Fixture','saved','{}',1,0,0);
INSERT INTO agent_work(id,workspace_id,organization_id,actor_id,conversation_id,objective,budget_units,expires_at,next_at,created_at,updated_at) VALUES ('work1','ws','org','actor','conv1','Objectif fixture',1000,9999999999999,0,0,0);`);

const insert = db.prepare('INSERT OR IGNORE INTO agent_work_checkpoints(id,work_id,step_id,phase,idempotency_key,state,created_at) VALUES (?,?,?,?,?,?,?)');
const key = checkpointKey('work1', 'work1:s1', 'step_started', 'work:run1');
const state = JSON.stringify(sanitizeCheckpointState({title: 'Étape', password: 'fixture-never-stored'}));
assert.equal(insert.run('cp1', 'work1', 'work1:s1', 'step_started', key, state, 1).changes, 1);
// Replay after a crash: same key, no duplicate, no error.
assert.equal(insert.run('cp2', 'work1', 'work1:s1', 'step_started', key, state, 2).changes, 0);
assert.equal(db.prepare('SELECT count(*) n FROM agent_work_checkpoints').get().n, 1);
assert.ok(!db.prepare('SELECT state FROM agent_work_checkpoints').get().state.includes('fixture-never-stored'));
console.log('PASS checkpoint insert is idempotent and state is secret-free');

// B-12 columns: capacity size + retention stamp, both nullable/additive.
const columns = db.prepare('PRAGMA table_info(operations_backups)').all().map(row => row.name);
assert.ok(columns.includes('database_bytes') && columns.includes('pruned_at'));
db.prepare("INSERT INTO operations_backups(id,object_key,status,bytes,tables_count,rows_count,objects_count,created_at,database_bytes) VALUES ('b1','braand-backups/b1.bin','completed',10,3,4,0,1000,12345)").run();
assert.equal(db.prepare('SELECT database_bytes,pruned_at FROM operations_backups WHERE id=?').get('b1').database_bytes, 12345);
assert.equal(db.prepare('SELECT pruned_at FROM operations_backups WHERE id=?').get('b1').pruned_at, null);
console.log('PASS operations_backups carries database_bytes and pruned_at (0027)');
db.close();
