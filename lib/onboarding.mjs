// B-15: post-signup onboarding. Three guided quick wins that prefill the
// composer; progress is persisted per user (same browser-owned pattern as
// the sidebar / work-mode preferences) and the whole block is skippable.
// Pure logic only, so it is unit-tested without a browser.

export const ONBOARDING_WINDOW_DAYS = 30;

export const QUICK_WINS = Object.freeze([
  Object.freeze({
    id: "page",
    title: "Votre page en ligne",
    result: "Une page de présentation de votre activité, prête à partager à vos clients.",
    prompt:
      "Crée une page de présentation pour mon activité : [décrivez votre activité, votre ville et ce que vous vendez]. " +
      "Ton simple et convaincant, un titre clair, vos services, et un bouton de contact WhatsApp : [votre numéro].",
  }),
  Object.freeze({
    id: "contenu",
    title: "Un visuel + un texte qui vendent",
    result: "Une publication prête pour Facebook, Instagram ou WhatsApp, image et légende comprises.",
    prompt:
      "Prépare une publication pour promouvoir [votre produit ou service, avec son prix en FCFA] : " +
      "un visuel accrocheur et une légende courte en français, avec un appel à l’action clair.",
  }),
  Object.freeze({
    id: "document",
    title: "Un document professionnel",
    result: "Un devis, une lettre ou un tableau propre, prêt à envoyer ou à imprimer.",
    prompt:
      "Prépare un document professionnel : [un devis / une lettre / un tableau] pour [le destinataire], " +
      "avec ces informations : [détails, montants en FCFA, dates]. Présentation propre et prête à envoyer.",
  }),
]);

const QUICK_WIN_IDS = new Set(QUICK_WINS.map((win) => win.id));

export function onboardingStorageKey(userId) {
  return "braand.onboarding." + String(userId || "local");
}

/** Parse persisted state; anything malformed means "not started yet". */
/** @param {string|null|undefined} raw @returns {{done: string[], dismissed: boolean, startedAt: number|null}|null} */
export function parseOnboardingState(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const done = Array.isArray(value.done)
      ? [...new Set(value.done.filter((id) => QUICK_WIN_IDS.has(id)))]
      : [];
    return {
      done,
      dismissed: value.dismissed === true,
      startedAt: Number.isFinite(value.startedAt) ? value.startedAt : null,
    };
  } catch {
    return null;
  }
}

export function emptyOnboardingState(now = Date.now()) {
  return {done: [], dismissed: false, startedAt: now};
}

/** @param {{done: string[], dismissed: boolean, startedAt: number|null}|null} state @param {string} id @param {number} [now] */
export function markQuickWinDone(state, id, now = Date.now()) {
  const base = state ?? emptyOnboardingState(now);
  if (!QUICK_WIN_IDS.has(id) || base.done.includes(id)) return base;
  return {...base, done: [...base.done, id]};
}

/** @param {{done: string[], dismissed: boolean, startedAt: number|null}|null} state @param {number} [now] */
export function dismissOnboarding(state, now = Date.now()) {
  return {...(state ?? emptyOnboardingState(now)), dismissed: true};
}

export function onboardingComplete(state) {
  return !!state && QUICK_WINS.every((win) => state.done.includes(win.id));
}

/**
 * @param {{done: string[], dismissed: boolean, startedAt: number|null}|null} state
 * @param {{workspaceCreatedAt?: number|null, now?: number}} [options]
 * Show the quick wins to a signed-in user who has not finished or skipped
 * them. A brand-new account (workspace created within the window, or of
 * unknown age) sees them; a long-standing account that never started is
 * not nagged, but one that already started can finish.
 */
export function shouldShowOnboarding(state, {workspaceCreatedAt = null, now = Date.now()} = {}) {
  if (state?.dismissed || onboardingComplete(state)) return false;
  if (state) return true;
  if (!Number.isFinite(workspaceCreatedAt)) return true;
  return now - workspaceCreatedAt <= ONBOARDING_WINDOW_DAYS * 86400000;
}
