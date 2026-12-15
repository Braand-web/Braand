// Local vault backup drill (B-12) — operator tool, never a network route.
// Proves, on fixture data only, that an encrypted vault backup restores into
// a fresh database and the credential opens with the master key.
// Usage: node scripts/vault-backup-drill.mjs
// For a real export, an operator reads the vault D1 rows out-of-band and
// calls createVaultBackup with a backup key kept outside Cloudflare
// (escrow), distinct from VAULT_MASTER_KEY and BACKUP_ENCRYPTION_KEY.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {sealCredential, openCredential, b64} from '../services/credential-vault/crypto.mjs';
import {createVaultBackup, restoreVaultBackup} from '../services/credential-vault/backup.mjs';

const root = path.resolve(import.meta.dirname, '..');
const schema = readFileSync(path.join(root, 'services/credential-vault/migrations/0001_vault.sql'), 'utf8');
const masterKey = b64(crypto.getRandomValues(new Uint8Array(32)));
const backupKey = b64(crypto.getRandomValues(new Uint8Array(32)));
const scope = JSON.stringify(['ws-drill', 'user-drill', 'cred-drill', 'https://example.com', 'password', 'ask', 1]);
const secret = {username: 'drill@example.com', password: 'drill-fixture-password'};

const source = new DatabaseSync(':memory:');
source.exec(schema);
source.prepare("INSERT INTO vault_credentials(id,workspace_id,user_id,origin,label,method,cipher,usage_permission,version,created_at) VALUES ('cred-drill','ws-drill','user-drill','https://example.com','Drill','password',?,'ask',1,?)")
  .run(JSON.stringify(await sealCredential(masterKey, scope, secret)), Date.now());

const envelope = await createVaultBackup({
  id: crypto.randomUUID(), createdAt: Date.now(), keyId: 'drill',
  backupKey, credentials: source.prepare('SELECT * FROM vault_credentials').all(), log: [],
});
console.log('archive:', JSON.stringify({...envelope, data: envelope.data.slice(0, 24) + '…'}));
if (JSON.stringify(envelope).includes(secret.password)) throw Error('drill failed: plaintext in archive');

const restored = await restoreVaultBackup(envelope, {drill: backupKey});
const target = new DatabaseSync(':memory:');
target.exec(schema);
for (const row of restored.credentials)
  target.prepare('INSERT INTO vault_credentials(id,workspace_id,user_id,origin,label,method,cipher,usage_permission,version,created_at,last_used_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(row.id, row.workspace_id, row.user_id, row.origin, row.label, row.method, row.cipher, row.usage_permission, row.version, row.created_at, row.last_used_at);
const opened = await openCredential(masterKey, scope, JSON.parse(target.prepare('SELECT cipher FROM vault_credentials').get().cipher));
if (opened.password !== secret.password) throw Error('drill failed: credential did not open after restore');
console.log('DRILL OK: vault backup restored into a fresh database, credential opens, no plaintext in archive.');
source.close(); target.close();
