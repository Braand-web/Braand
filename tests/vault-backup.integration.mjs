// Local vault backup drill (B-12): seal a fixture credential in a real
// (in-memory) vault database, export the encrypted backup, restore it into a
// fresh database and open the credential there. All values are obvious
// fixtures; no real secret, no network, no HTTP route involved.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sealCredential, openCredential, b64} from '../services/credential-vault/crypto.mjs';
import {createVaultBackup, restoreVaultBackup} from '../services/credential-vault/backup.mjs';

const root = path.resolve(import.meta.dirname, '..');
const schema = readFileSync(path.join(root, 'services/credential-vault/migrations/0001_vault.sql'), 'utf8');
const masterKey = b64(crypto.getRandomValues(new Uint8Array(32)));
const backupKeyV1 = b64(crypto.getRandomValues(new Uint8Array(32)));
const backupKeyV2 = b64(crypto.getRandomValues(new Uint8Array(32)));
const scope = JSON.stringify(['ws-fixture', 'user-fixture', 'cred-fixture', 'https://example.com', 'password', 'ask', 1]);
const secret = {username: 'fixture@example.com', password: 'fixture-password-never-in-archive'};

const source = new DatabaseSync(':memory:');
source.exec(schema);
const cipher = await sealCredential(masterKey, scope, secret);
source.prepare("INSERT INTO vault_credentials(id,workspace_id,user_id,origin,label,method,cipher,usage_permission,version,created_at) VALUES ('cred-fixture','ws-fixture','user-fixture','https://example.com','Fixture','password',?,'ask',1,?)")
  .run(JSON.stringify(cipher), Date.now());
source.prepare("INSERT INTO vault_login_log(id,workspace_id,user_id,credential_id,origin,session_id,result,created_at) VALUES ('log-1','ws-fixture','user-fixture','cred-fixture','https://example.com',NULL,'filled_not_submitted',?)")
  .run(Date.now());

const credentials = source.prepare('SELECT * FROM vault_credentials').all();
const log = source.prepare('SELECT * FROM vault_login_log').all();
const envelope = await createVaultBackup({
  id: crypto.randomUUID(), createdAt: Date.now(), keyId: 'backup-2026-12',
  backupKey: backupKeyV1, credentials, log,
});
assert.ok(!JSON.stringify(envelope).includes(secret.password), 'archive must not contain the password');
assert.ok(!JSON.stringify(envelope).includes(secret.username), 'archive must not contain the username');
assert.equal(envelope.credentials, 1);

// Restore into a fresh database (the drill), then open with the master key.
const restored = await restoreVaultBackup(envelope, {'backup-2026-12': backupKeyV1, 'backup-2027-01': backupKeyV2});
const target = new DatabaseSync(':memory:');
target.exec(schema);
for (const row of restored.credentials)
  target.prepare('INSERT INTO vault_credentials(id,workspace_id,user_id,origin,label,method,cipher,usage_permission,version,created_at,last_used_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(row.id, row.workspace_id, row.user_id, row.origin, row.label, row.method, row.cipher, row.usage_permission, row.version, row.created_at, row.last_used_at);
for (const row of restored.log)
  target.prepare('INSERT INTO vault_login_log(id,workspace_id,user_id,credential_id,origin,session_id,result,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(row.id, row.workspace_id, row.user_id, row.credential_id, row.origin, row.session_id, row.result, row.created_at);
const row = target.prepare('SELECT * FROM vault_credentials').get();
assert.deepEqual(await openCredential(masterKey, scope, JSON.parse(row.cipher)), secret);
console.log('PASS vault backup restores into a fresh database and the credential opens');

// Wrong backup key, unknown keyId (rotation without the old key), tampering.
await assert.rejects(restoreVaultBackup(envelope, {'backup-2026-12': backupKeyV2}), /vault_backup_integrity_failed/);
await assert.rejects(restoreVaultBackup(envelope, {'backup-2027-01': backupKeyV2}), /vault_backup_key_unknown/);
const tampered = {...envelope, data: envelope.data.slice(0, -4) + 'AAAA'};
await assert.rejects(restoreVaultBackup(tampered, {'backup-2026-12': backupKeyV1}), /vault_backup_integrity_failed/);
console.log('PASS wrong key, missing rotated key and tampered archive all fail closed');

// Plaintext-shaped rows can never enter an archive.
await assert.rejects(createVaultBackup({
  id: crypto.randomUUID(), createdAt: Date.now(), keyId: 'backup-2026-12', backupKey: backupKeyV1,
  credentials: [{...credentials[0], password: secret.password}],
}), /vault_backup_plaintext_refused/);
await assert.rejects(createVaultBackup({
  id: crypto.randomUUID(), createdAt: Date.now(), keyId: 'backup-2026-12', backupKey: backupKeyV1,
  credentials: [{...credentials[0], cipher: secret.password}],
}), /vault_backup_invalid/);
console.log('PASS plaintext-shaped rows are refused at export');
source.close(); target.close();
