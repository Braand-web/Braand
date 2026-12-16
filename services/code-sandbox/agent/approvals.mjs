// The ask branch of the code mode's guardrails: a network tool waits for the
// user's decision instead of failing. The container reaches the platform only
// through ANTHROPIC_BASE_URL (the proxy), with the same session token; this
// module keeps all of that in one testable place. Pure logic + injectable I/O.
export const APPROVAL_POLL_MS = 5000;
export const APPROVAL_DEFAULT_WAIT_MS = 600000;
export const APPROVAL_MAX_WAIT_MS = 30 * 60000;

const clampWait = value => {
  const wait = Number(value);
  if (!Number.isSafeInteger(wait) || wait <= 0) return APPROVAL_DEFAULT_WAIT_MS;
  return Math.min(wait, APPROVAL_MAX_WAIT_MS);
};

const deny = message => ({behavior: 'deny', message});

/**
 * Resolve one 'ask' decision for a network tool call.
 * @param {Record<string,string|undefined>} env the runner environment
 * @param {string} name tool name
 * @param {unknown} input tool input
 * @param {{fetch?:typeof fetch,sleep?:(ms:number)=>Promise<void>,now?:()=>number}} [io]
 * @returns {Promise<{behavior:'allow',updatedInput:unknown}|{behavior:'deny',message:string}>}
 */
export async function resolveAskDecision(env, name, input, io = {}) {
  const base = typeof env.ANTHROPIC_BASE_URL === 'string' ? env.ANTHROPIC_BASE_URL.replace(/\/+$/, '') : '';
  const token = env.ANTHROPIC_AUTH_TOKEN;
  const doFetch = io.fetch || globalThis.fetch;
  const sleep = io.sleep || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const now = io.now || (() => Date.now());
  if (!base || !token || typeof doFetch !== 'function') {
    return deny('Validation humaine requise pour cet accès réseau, mais la liaison à la plateforme est indisponible. Expliquez pourquoi cet accès est nécessaire et demandez à l’utilisateur de relancer la tâche.');
  }
  const headers = {'authorization': 'Bearer ' + token, 'content-type': 'application/json'};
  const post = async body => {
    const response = await doFetch(base + '/v1/approvals', {method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('approval_http_' + response.status);
    return response.json();
  };
  const get = async id => {
    const response = await doFetch(base + '/v1/approvals?id=' + encodeURIComponent(id), {headers, signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('approval_http_' + response.status);
    return response.json();
  };
  // A single call site: create (or claim an approved request, single-use).
  const attempt = async () => {
    const state = await post({tool: name, input});
    if (state.status === 'approved') return {behavior: 'allow', updatedInput: input};
    if (state.status === 'rejected') return deny('L’utilisateur a refusé cet accès réseau. N’insistez pas : proposez une voie sans cet accès.');
    return {pending: state};
  };
  let pending;
  try {
    const first = await attempt();
    if (!('pending' in first)) return first;
    pending = first.pending;
  } catch {
    return deny('La demande de validation de cet accès réseau n’a pas pu être envoyée. Expliquez pourquoi cet accès est nécessaire, puis demandez à l’utilisateur de relancer la tâche.');
  }
  const deadline = now() + clampWait(io.waitMs ?? env.CODE_AGENT_APPROVAL_WAIT_MS);
  while (now() < deadline) {
    await sleep(APPROVAL_POLL_MS);
    try {
      const state = await get(pending.id);
      if (state.status === 'rejected') return deny('L’utilisateur a refusé cet accès réseau. N’insistez pas : proposez une voie sans cet accès.');
      if (state.status === 'expired' || state.status === 'consumed') return deny('La demande d’accès réseau n’est plus valide. Reprenez la tâche : une nouvelle demande sera soumise à l’utilisateur.');
      if (state.status === 'approved') {
        const claimed = await attempt();
        if (!('pending' in claimed)) return claimed;
        pending = claimed.pending;
      }
    } catch {/* A transient poll failure keeps waiting until the deadline. */}
  }
  return deny('La demande d’accès réseau ' + pending.id + ' attend toujours l’utilisateur. Expliquez pourquoi cet accès est nécessaire et attendez sa validation ; la relance de la tâche utilisera sa décision.');
}
