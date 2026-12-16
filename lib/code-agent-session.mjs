// Signed, short-lived session for the Braand code mode: the in-container agent
// SDK reaches Anthropic only through the platform proxy (ANTHROPIC_BASE_URL),
// authenticated by this token. The token carries the tenant, the budget hold
// and the allowed model — never any secret: the proxy holds the real API key.
// HMAC-SHA256, same pattern as the live-preview tokens.

const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - text.length % 4) % 4)), c => c.charCodeAt(0));
const key = secret => crypto.subtle.importKey('raw', enc.encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']);

// One hour (B-08): the token is readable by the runner process, so its life
// is short. A longer task needs a refresh path before activation.
export const CODE_AGENT_SESSION_TTL_MS = 3600 * 1000;
export const CODE_AGENT_MODELS = Object.freeze(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2']);

/** @param {{tenant:string,organization:string,userId:string,conversationId:string,workId:string,holdId:string,model:string,budgetUnits:number,expiresAt?:number}} s @param {string} secret */
export async function signCodeAgentSession(s, secret, now = Date.now()) {
  if (!secret || secret.length < 32) throw new Error('code_agent_proxy_secret_missing');
  if (typeof s.tenant !== 'string' || !s.tenant || s.tenant.length > 160) throw new Error('code_agent_session_invalid');
  if (typeof s.organization !== 'string' || !s.organization || s.organization.length > 160) throw new Error('code_agent_session_invalid');
  if (typeof s.userId !== 'string' || !s.userId || s.userId.length > 160) throw new Error('code_agent_session_invalid');
  if (typeof s.conversationId !== 'string' || !s.conversationId || s.conversationId.length > 160) throw new Error('code_agent_session_invalid');
  if (typeof s.workId !== 'string' || !s.workId || s.workId.length > 160) throw new Error('code_agent_session_invalid');
  if (typeof s.holdId !== 'string' || !s.holdId || s.holdId.length > 160) throw new Error('code_agent_session_invalid');
  if (!CODE_AGENT_MODELS.includes(s.model)) throw new Error('code_agent_model_unknown');
  if (!Number.isSafeInteger(s.budgetUnits) || s.budgetUnits <= 0) throw new Error('code_agent_session_invalid');
  const payload = b64url(enc.encode(JSON.stringify({
    t: s.tenant, o: s.organization, u: s.userId, c: s.conversationId, w: s.workId, h: s.holdId,
    m: s.model, b: s.budgetUnits, e: s.expiresAt ?? now + CODE_AGENT_SESSION_TTL_MS,
  })));
  const signature = b64url(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(payload)));
  return payload + '.' + signature;
}

/** @returns {Promise<{tenant:string,organization:string,userId:string,conversationId:string,workId:string,holdId:string,model:string,budgetUnits:number,expiresAt:number}|null>} */
export async function verifyCodeAgentSession(token, secret, now = Date.now()) {
  if (typeof token !== 'string' || !secret || token.length > 2048) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  let ok = false;
  try {ok = await crypto.subtle.verify('HMAC', await key(secret), fromB64url(signature), enc.encode(payload));} catch {return null;}
  if (!ok) return null;
  let d;try {d = JSON.parse(new TextDecoder().decode(fromB64url(payload)));} catch {return null;}
  if (!d || typeof d.t !== 'string' || !d.t || typeof d.o !== 'string' || !d.o || typeof d.u !== 'string' || !d.u ||
      typeof d.c !== 'string' || !d.c || typeof d.w !== 'string' || !d.w || typeof d.h !== 'string' || !d.h ||
      !CODE_AGENT_MODELS.includes(d.m) || !Number.isSafeInteger(d.b) || d.b <= 0 ||
      !Number.isFinite(d.e) || d.e < now) return null;
  return {tenant: d.t, organization: d.o, userId: d.u, conversationId: d.c, workId: d.w, holdId: d.h, model: d.m, budgetUnits: d.b, expiresAt: d.e};
}

// The only environment the code-mode container ever receives. The real API key
// is absent by construction: the proxy adds it server-side.
export function codeAgentRunnerEnv({session, token, proxyBaseUrl, agentName, saasName, maxTurns, approvalWaitMs}) {
  return {
    ANTHROPIC_BASE_URL: proxyBaseUrl,
    ANTHROPIC_AUTH_TOKEN: token,
    ANTHROPIC_MODEL: session.model,
    CODE_AGENT_NAME: agentName,
    CODE_AGENT_SAAS_NAME: saasName,
    // The 3B prompt is NOT in the environment (B-08): it travels on the
    // runner's stdin task ({prompt, promptAppend}), out of Bash's reach.
    CODE_AGENT_WORK_ID: session.workId,
    CODE_AGENT_MAX_TURNS: String(maxTurns),
    ...(Number.isSafeInteger(approvalWaitMs) && approvalWaitMs > 0 ? {CODE_AGENT_APPROVAL_WAIT_MS: String(approvalWaitMs)} : {}),
  };
}
