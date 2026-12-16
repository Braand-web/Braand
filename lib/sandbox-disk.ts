// Permanent computer disk (Lot 2 reste): bounded R2 snapshot/restore of
// the sandbox /workspace so a conversation's files survive container
// sleep/reset. Behind COMPUTER_DISK_ENABLED (default OFF): restore is
// only safe once proven against a real container, because a bad
// restore could overwrite user files — activation group "computer" in
// scripts/flag-registry.mjs.
//
// Contract:
// - Snapshot: tar.gz of /workspace excluding node_modules, secrets
//   (.env.local, .braand-askpass) and preview pid/log; hard cap
//   20 MiB compressed, checked inside the container before download.
// - Restore: only into an empty /workspace (marker file absent and no
//   user files), never over existing work.
// - Manifest in D1 (computer_disks) + audit; failures are swallowed by
//   callers (the sandbox session itself must never break on disk I/O).
// - Command journal already exists: auditLog "sandbox.<tool>" with a
//   sanitized command summary in lib/agent.ts.
import {auditLog, config, db} from './server';
import {runCodeSandboxTool, type CodeSandboxSession} from './code-sandbox';

export const computerDiskEnabled = () => config().COMPUTER_DISK_ENABLED === 'true';
export const DISK_MAX_BYTES = 20 * 1024 * 1024;
const SNAPSHOT_PATH = '/tmp/braand-disk.tar.gz';
const EXCLUDES = "--exclude=node_modules --exclude=.env.local --exclude=.braand-askpass --exclude=.braand-preview.pid --exclude=.braand-preview.log";

let schemaReady: Promise<void> | null = null;
function ensureSchema() {
  schemaReady ??= db().batch([
    db().prepare(`CREATE TABLE IF NOT EXISTS computer_disks(
      workspace_id TEXT NOT NULL, conversation_id TEXT NOT NULL,
      storage_key TEXT NOT NULL, bytes INTEGER NOT NULL, files INTEGER,
      updated_at INTEGER NOT NULL, PRIMARY KEY(workspace_id, conversation_id))`),
  ].map((q) => q)).then(() => undefined).catch((error) => { schemaReady = null; throw error; });
  return schemaReady;
}

const diskKey = (tenant: string, conversationId: string) =>
  `computer/${tenant}/${conversationId}/disk.tar.gz`;

type SandboxEnv = {CODE_SANDBOX?: Fetcher; CODE_SANDBOX_CALL_TOKEN?: string};
async function sandboxFetch(session: CodeSandboxSession, path: string, init: RequestInit) {
  const env = config() as unknown as SandboxEnv;
  if (!env.CODE_SANDBOX || !env.CODE_SANDBOX_CALL_TOKEN) throw new Error('sandbox_unavailable');
  return env.CODE_SANDBOX.fetch(`https://sandbox.internal/${path}`, {
    ...init,
    headers: {authorization: 'Bearer ' + env.CODE_SANDBOX_CALL_TOKEN, 'x-sandbox-name': session.sandboxName, ...(init.headers || {})},
    signal: AbortSignal.timeout(120000),
  });
}

export async function snapshotComputerDisk(
  who: {tenant: string; userId: string}, conversationId: string, session: CodeSandboxSession,
): Promise<{saved: boolean; bytes?: number; reason?: string}> {
  if (!computerDiskEnabled()) return {saved: false, reason: 'disabled'};
  const bucket = config().BUCKET;
  if (!bucket) return {saved: false, reason: 'storage_unavailable'};
  await ensureSchema();
  const made = await runCodeSandboxTool(config(), session, 'code_run', {
    command: `cd /workspace && tar -czf ${SNAPSHOT_PATH} ${EXCLUDES} . 2>/dev/null; stat -c %s ${SNAPSHOT_PATH}; find . -type f -not -path './node_modules/*' | wc -l`,
    timeoutSeconds: 120,
  }) as {exitCode?: number; stdout?: string};
  const [bytesLine, filesLine] = String(made.stdout || '').trim().split('\n');
  const bytes = Number(bytesLine), files = Number(filesLine);
  if (made.exitCode !== 0 || !Number.isFinite(bytes) || bytes <= 0) return {saved: false, reason: 'snapshot_failed'};
  if (bytes > DISK_MAX_BYTES) return {saved: false, reason: 'disk_too_large'};
  const download = await sandboxFetch(session, 'download?path=' + encodeURIComponent(SNAPSHOT_PATH), {method: 'POST'});
  if (!download.ok) return {saved: false, reason: 'download_failed'};
  const body = new Uint8Array(await download.arrayBuffer());
  if (body.length !== bytes || body.length > DISK_MAX_BYTES) return {saved: false, reason: 'size_mismatch'};
  const key = diskKey(who.tenant, conversationId);
  await bucket.put(key, body, {httpMetadata: {contentType: 'application/gzip'}});
  await db().prepare(`INSERT INTO computer_disks(workspace_id,conversation_id,storage_key,bytes,files,updated_at)
    VALUES (?,?,?,?,?,?) ON CONFLICT(workspace_id,conversation_id) DO UPDATE SET
    storage_key=excluded.storage_key,bytes=excluded.bytes,files=excluded.files,updated_at=excluded.updated_at`)
    .bind(who.tenant, conversationId, key, bytes, Number.isFinite(files) ? files : null, Date.now()).run();
  await auditLog(who.tenant, who.userId, 'computer.disk_snapshot', conversationId, {bytes, files});
  return {saved: true, bytes};
}

export async function restoreComputerDisk(
  who: {tenant: string; userId: string}, conversationId: string, session: CodeSandboxSession,
): Promise<{restored: boolean; bytes?: number; reason?: string}> {
  if (!computerDiskEnabled()) return {restored: false, reason: 'disabled'};
  const bucket = config().BUCKET;
  if (!bucket) return {restored: false, reason: 'storage_unavailable'};
  await ensureSchema();
  const row = await db().prepare('SELECT storage_key,bytes FROM computer_disks WHERE workspace_id=? AND conversation_id=?')
    .bind(who.tenant, conversationId).first<{storage_key: string; bytes: number}>();
  if (!row) return {restored: false, reason: 'no_snapshot'};
  // Never overwrite existing work: restore only into an empty workspace.
  const probe = await runCodeSandboxTool(config(), session, 'code_run', {
    command: "find /workspace -maxdepth 2 -type f -not -name '.braand-*' | head -1; echo MARKER:$([ -f /workspace/.braand-disk-restored ] && echo yes || echo no)",
    timeoutSeconds: 30,
  }) as {stdout?: string};
  const out = String(probe.stdout || '');
  if (out.includes('MARKER:yes')) return {restored: false, reason: 'already_restored'};
  if (out.split('\n')[0]?.trim()) return {restored: false, reason: 'workspace_not_empty'};
  const object = await bucket.get(row.storage_key);
  if (!object) return {restored: false, reason: 'snapshot_missing'};
  const body = new Uint8Array(await object.arrayBuffer());
  if (body.length !== row.bytes || body.length > DISK_MAX_BYTES) return {restored: false, reason: 'size_mismatch'};
  const upload = await sandboxFetch(session, 'upload?path=' + encodeURIComponent(SNAPSHOT_PATH), {
    method: 'POST',
    headers: {'content-type': 'application/octet-stream', 'content-length': String(body.length)},
    body,
  });
  if (!upload.ok) return {restored: false, reason: 'upload_failed'};
  const extracted = await runCodeSandboxTool(config(), session, 'code_run', {
    command: `cd /workspace && tar -xzf ${SNAPSHOT_PATH} && touch .braand-disk-restored && rm -f ${SNAPSHOT_PATH} && echo RESTORED`,
    timeoutSeconds: 120,
  }) as {exitCode?: number; stdout?: string};
  if (extracted.exitCode !== 0 || !String(extracted.stdout || '').includes('RESTORED')) {
    return {restored: false, reason: 'extract_failed'};
  }
  await auditLog(who.tenant, who.userId, 'computer.disk_restore', conversationId, {bytes: row.bytes});
  return {restored: true, bytes: row.bytes};
}
