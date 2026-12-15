// B-02: the visitor landing. The root route is a public shell whose
// identity headers are stripped by the worker (build/worker.ts), so the
// signed-in / visitor decision happens client-side once /api/workspace
// answers. Only the plain root route shows the landing: every deep link
// (sign-in, pricing, settings, a view, an invite, a payment return) keeps
// opening the studio exactly as before. Pure logic, unit-tested.

const DEEP_LINK_PARAMS = [
  "auth",
  "return_to",
  "pricing",
  "settings",
  "view",
  "invite",
  "billingOrder",
  "conversation",
  "section",
  "accueil",
];

/** True when the URL is the plain visitor entry point (no deep link). */
export function isPlainGuestRoute(search) {
  const params = new URLSearchParams(typeof search === "string" ? search : "");
  return DEEP_LINK_PARAMS.every((name) => !params.has(name));
}

/** Existing Google sign-in flow, optionally returning to a deep link. */
export function signInHref(returnTo = "/") {
  const safe = typeof returnTo === "string" && returnTo.startsWith("/") && !returnTo.startsWith("//")
    ? returnTo
    : "/";
  return "/?auth=sign-in&return_to=" + encodeURIComponent(safe);
}

// Agency offer (B-17): publication boost / campaigns run for the client,
// sold and followed up on WhatsApp. Prices are "à partir de", never a
// guaranteed result.
export const AGENCY_OFFER = Object.freeze({
  fromPricePerDayXaf: 1200,
  whatsappNumber: "237683109305",
});

export function agencyWhatsAppHref() {
  const text = "Bonjour, je veux en savoir plus sur l’offre agence Braand (boost de publications et campagnes).";
  return "https://wa.me/" + AGENCY_OFFER.whatsappNumber + "?text=" + encodeURIComponent(text);
}
