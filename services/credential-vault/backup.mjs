// Encrypted backup of the credential vault (B-12). The vault database was
// outside the main backup perimeter: losing it meant every saved login gone,
// restoring the main archive rebuilt a service without its coffre.
//
// Design constraints:
// - Rows are exported as stored: `cipher` stays envelope ciphertext sealed
//   under VAULT_MASTER_KEY. This backup adds a second AES-256-GCM layer under
//   a *separate* backup key, so the archive alone (without either key) and
//   the backup key alone (without the master key) reveal no password.
// - No HTTP route exposes this: a whole-vault export is an operator action,
//   run locally (scripts/vault-backup-drill.mjs proves the round-trip).
// - Envelope carries keyId + version so keys can rotate (multi-key restore:
//   pass a {keyId: base64Key} map); AAD binds id/keyId/version.
// - Plaintext-shaped rows are rejected on both export and restore: a row
//   carrying a `password` field can never enter or leave an archive.
import {b64, unb64} from './crypto.mjs';

const encoder = new TextEncoder(), decoder = new TextDecoder();
export const VAULT_BACKUP_FORMAT = 'braand-vault-backup-v1';
const MAX_CREDENTIALS = 100_000, MAX_LOG_ROWS = 100_000;
const aad = (id, keyId) => `${VAULT_BACKUP_FORMAT}:${id}:${keyId}`;

async function aesKey(base64Key) {
  const raw = unb64(base64Key || '');
  if (raw.byteLength !== 32) throw Error('vault_backup_key_invalid');
  return crypto.subtle.importKey('raw', raw, {name: 'AES-GCM'}, false, ['encrypt', 'decrypt']);
}
function validateRows(credentials, log) {
  if (!Array.isArray(credentials) || credentials.length > MAX_CREDENTIALS) throw Error('vault_backup_invalid');
  if (!Array.isArray(log) || log.length > MAX_LOG_ROWS) throw Error('vault_backup_invalid');
  for (const row of credentials) {
    if (!row || typeof row !== 'object') throw Error('vault_backup_invalid');
    if ('password' in row || 'username' in row || 'code' in row) throw Error('vault_backup_plaintext_refused');
    for (const field of ['id', 'workspace_id', 'user_id', 'origin', 'label', 'method', 'cipher', 'usage_permission'])
      if (typeof row[field] !== 'string' || !row[field]) throw Error('vault_backup_invalid');
    if (row.method !== 'password' || !['auto', 'ask'].includes(row.usage_permission)) throw Error('vault_backup_invalid');
    // cipher must be the sealed envelope shape, never a bare secret.
    let cipher; try { cipher = JSON.parse(row.cipher); } catch { throw Error('vault_backup_invalid'); }
    if (!cipher || cipher.version !== 1 || !cipher.wrapped?.iv || !cipher.wrapped?.data || !cipher.payload?.iv || !cipher.payload?.data)
      throw Error('vault_backup_invalid');
  }
  for (const row of log) {
    if (!row || typeof row !== 'object' || 'password' in row || 'code' in row) throw Error('vault_backup_invalid');
  }
}

/** rows: {credentials, log} as read from the vault DB. Returns a JSON-safe envelope. */
export async function createVaultBackup({id, createdAt, keyId, backupKey, credentials, log = []}) {
  if (!/^[a-f0-9-]{36}$/.test(id || '') || !Number.isSafeInteger(createdAt) || !/^[a-zA-Z0-9_-]{1,64}$/.test(keyId || ''))
    throw Error('vault_backup_invalid');
  validateRows(credentials, log);
  const plain = encoder.encode(JSON.stringify({format: VAULT_BACKUP_FORMAT, id, createdAt, credentials, log}));
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: encoder.encode(aad(id, keyId))}, await aesKey(backupKey), plain));
    return {format: VAULT_BACKUP_FORMAT, version: 1, id, createdAt, keyId, credentials: credentials.length, logRows: log.length, iv: b64(iv), data: b64(data)};
  } finally { plain.fill(0); }
}

/** keys: {keyId: base64Key} — old archives stay restorable after rotation. */
export async function restoreVaultBackup(envelope, keys) {
  if (!envelope || envelope.format !== VAULT_BACKUP_FORMAT || envelope.version !== 1
    || !/^[a-f0-9-]{36}$/.test(envelope.id || '') || typeof envelope.iv !== 'string' || typeof envelope.data !== 'string')
    throw Error('vault_backup_invalid');
  const backupKey = keys?.[envelope.keyId];
  if (!backupKey) throw Error('vault_backup_key_unknown');
  let plain;
  try {
    plain = new Uint8Array(await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: unb64(envelope.iv), additionalData: encoder.encode(aad(envelope.id, envelope.keyId))},
      await aesKey(backupKey), unb64(envelope.data)));
  } catch { throw Error('vault_backup_integrity_failed'); }
  try {
    const parsed = JSON.parse(decoder.decode(plain));
    if (parsed.format !== VAULT_BACKUP_FORMAT || parsed.id !== envelope.id) throw Error('vault_backup_invalid');
    validateRows(parsed.credentials, parsed.log || []);
    if (parsed.credentials.length !== envelope.credentials) throw Error('vault_backup_invalid');
    return {id: parsed.id, createdAt: parsed.createdAt, credentials: parsed.credentials, log: parsed.log || []};
  } finally { plain.fill(0); }
}
