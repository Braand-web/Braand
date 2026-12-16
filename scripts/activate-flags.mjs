// Flip one flag group on the production Worker (or flip it back:
// kill-switch). Production vars are remote and preserved by keep_vars
// deploys, so activation is a settings PATCH that preserves every other
// binding and verifies nothing was lost — same contract as
// scripts/activate-code-sandbox.mjs. No secret is printed.
//
// Usage (CI): FLAG_GROUP=safe FLAG_ACTION=activate node scripts/activate-flags.mjs
// Groups and their proof live in scripts/flag-registry.mjs. The push
// group also provisions the VAPID keypair when absent: the private key
// is generated here, stored as a Worker secret, and never printed or
// persisted anywhere else. Regenerating (public key present but private
// secret missing) invalidates existing subscriptions; browsers simply
// re-subscribe, and dead endpoints are pruned by the sender.
import {FLAG_GROUPS, flagVarsForGroup} from './flag-registry.mjs';

const account = process.env.CLOUDFLARE_ACCOUNT_ID, token = process.env.CLOUDFLARE_API_TOKEN;
const group = process.env.FLAG_GROUP || 'safe', action = process.env.FLAG_ACTION || 'activate';
const main = 'aira-production';
if (!account || !token) throw Error('Cloudflare credentials missing');
const vars = flagVarsForGroup(group, action); // throws on unknown group/action

const api = async (path, method = 'GET', body) => {
  const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + path, {
    method,
    headers: {authorization: 'Bearer ' + token, ...(body instanceof FormData || body === undefined ? {} : {'content-type': 'application/json'})},
    body: body instanceof FormData || body === undefined ? body : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw Error('Cloudflare refused ' + method + ' ' + path + ': ' + JSON.stringify((data.errors || []).map((e) => e.code)));
  return data.result;
};

async function patch(update) {
  const settings = await api('/workers/scripts/' + main + '/settings');
  const names = settings.bindings.map((b) => b.name), managed = update.map((b) => b.name);
  const bindings = [...settings.bindings.filter((b) => !managed.includes(b.name)), ...update];
  const textCount = bindings.filter((b) => ['plain_text', 'secret_text'].includes(b.type)).length;
  const varLimit = Number(process.env.BRAAND_VAR_LIMIT) || 128;
  if (textCount > varLimit) throw Error(main + ': variable limit reached (' + textCount + ' > ' + varLimit + '); nothing changed');
  const form = new FormData();
  form.set('settings', JSON.stringify({bindings}));
  await api('/workers/scripts/' + main + '/settings', 'PATCH', form);
  const after = (await api('/workers/scripts/' + main + '/settings')).bindings;
  const lost = names.filter((n) => !after.some((b) => b.name === n));
  if (lost.length) throw Error(main + ': bindings lost: ' + lost.join(', '));
  for (const want of update.filter((b) => b.type === 'plain_text')) {
    const got = after.find((b) => b.name === want.name);
    if (!got || got.text !== want.text) throw Error(main + ': ' + want.name + ' not applied (read back ' + (got?.text ?? 'absent') + ')');
  }
  return {settings, textCount};
}

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');

async function vapidBindings(existing) {
  const hasPublic = existing.some((b) => b.name === 'PUSH_VAPID_PUBLIC_KEY' && b.type === 'plain_text' && b.text);
  const hasPrivate = existing.some((b) => b.name === 'PUSH_VAPID_PRIVATE_KEY');
  if (hasPublic && hasPrivate) { console.log('VAPID keypair already provisioned; keeping it (existing subscriptions stay valid).'); return []; }
  if (hasPublic && !hasPrivate) console.log('WARNING: public VAPID key without private secret; regenerating the pair (existing push subscriptions will re-subscribe).');
  const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  // Private key stored as base64url of the 32-byte scalar; lib/push-sender
  // rebuilds the JWK from it. Never printed.
  return [
    {type: 'plain_text', name: 'PUSH_VAPID_PUBLIC_KEY', text: b64url(publicRaw)},
    {type: 'secret_text', name: 'PUSH_VAPID_PRIVATE_KEY', text: privateJwk.d},
    {type: 'plain_text', name: 'PUSH_VAPID_SUBJECT', text: process.env.PUSH_VAPID_SUBJECT || 'mailto:contact@braand.fun'},
  ];
}

const before = await api('/workers/scripts/' + main + '/settings');
const update = vars.map((v) => ({type: 'plain_text', name: v.name, text: v.text}));
if (group === 'push' && action === 'activate') update.push(...await vapidBindings(before.bindings));
const {textCount} = await patch(update);
console.log(`Flag group "${group}" ${action === 'activate' ? 'activated' : 'disabled (kill-switch)'} on ${main}: ${vars.map((v) => `${v.name}=${v.text}`).join(', ')} (${textCount} text variables). All other bindings preserved and read back.`);
for (const entry of FLAG_GROUPS[group]) console.log(`- ${entry.name}: ${entry.proof}`);
