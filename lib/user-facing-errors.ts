// Presentation only. Provider URLs, accounting, error codes and tool arguments stay unchanged.

export const NETWORK_ERROR_MESSAGE = "Connexion interrompue. Vérifiez votre réseau, puis réessayez : rien n’a été perdu.";
export const TIMEOUT_ERROR_MESSAGE = "Le serveur met trop de temps à répondre. Réessayez dans quelques instants : votre brouillon est conservé.";

// A raw message is shown only when it is recognizably French (accents or
// French function words). Anything else — English provider text, stack
// fragments, codes — falls back to a known French message instead of
// leaking to the user.
const FRENCH_MARKERS = /[éèêàâùûçîïôœ]|\b(?:le|la|les|des|une?|votre|vous|est|sont|pas|pour|avec|dans|sur|aux|qui|que|réessayez|impossible|invalide|introuvable|indisponible|conservé|enregistré|merci|veuillez|nouveau|nouvelle|avant|après|déjà|encore|trop|plus|moins|chaque|aucun|aucune|besoin|atteint|limite|crédits?|discussion|réponse|demande|compte|paiement|forfait|solde|budget|plafond|action|service|support|contactez|vérifiez|ouvrez|fermez|ajoutez|choisissez|continuez|reprenez)\b/i;

export function looksFrench(message: string): boolean {
  return FRENCH_MARKERS.test(message);
}

export function userFacingError(error: unknown, fallback = "Impossible de terminer cette opération. Réessayez."): string {
 const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
 const name = error instanceof Error ? error.name : "";
 const code = error && typeof error === "object" && "code" in error ? String((error as {code?: unknown}).code || "") : "";
 if (code === "client_timeout" || name === "TimeoutError" || /timed?\s?out|timeout/i.test(message)) return TIMEOUT_ERROR_MESSAGE;
 if (code === "network_error" || /failed to fetch|networkerror|load failed|network request failed|err_(?:network|internet|connection)|fetch failed/i.test(message)) return NETWORK_ERROR_MESSAGE;
 if (/modèle requis.*tarif|tarif.*(?:modèle|taux de change)|fournisseur IA requis|catalogue IA invalide/i.test(message)) return "L’assistant est temporairement indisponible. Votre brouillon est conservé. Réessayez dans quelques instants.";
 if (/saspay/i.test(message)) return /commande.*enregistr/i.test(message)
  ? "Le service de paiement est indisponible. Votre commande reste enregistrée."
  : "Le service de paiement est indisponible. Réessayez ou contactez le support Braand.";
 if (/openrouter|anthropic|claude|(?:api[_-]key|secret).*modèle/i.test(message)) return "L’assistant est temporairement indisponible. Votre brouillon est conservé. Contactez le support Braand si le problème persiste.";
 if (/fal\.ai|fal[_-](?:key|api)/i.test(message)) return "Le service de création est temporairement indisponible. Contactez le support Braand si le problème persiste.";
 if (/composio/i.test(message)) return "Les connexions aux applications sont temporairement indisponibles. Réessayez ou contactez le support Braand.";
 return message && looksFrench(message) ? message : fallback;
}
