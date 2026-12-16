// Presentation only. Provider URLs, accounting, error codes and tool arguments stay unchanged.
export const NETWORK_ERROR_MESSAGE = "Connexion interrompue. Vérifiez votre réseau, puis réessayez : rien n’a été perdu.";
export const TIMEOUT_ERROR_MESSAGE = "Le serveur met trop de temps à répondre. Réessayez dans quelques instants : votre brouillon est conservé.";

// Rule: a specific French message from the server is shown as-is; anything
// technical, English or code-like becomes a clear French message that says
// what happened and what to do next. Raw codes never reach the screen.
const FRENCH_MARKERS = /[àâäéèêëîïôöùûüçœæ]|\b(le|la|les|des|du|une?|et|ou|à|au|aux|en|sur|pour|avec|sans|votre|vos|vous|nous|cette?|ces|est|sont|pas|plus|par|dans|qui|que|ne|se|son|sa|ses|être|avoir|faire|tout|tous|nouvelle|nouveau|mes|mon|ma|impossible|indisponible|réessayez|vérifiez|actualisez|contactez|connexion|fichier|compte|paiement|crédits?|forfait|espace|discussion|demande|opération|accès|autorisation|refusée?|expirée?|introuvable|enregistrée?|conservée?|temporairement|veuillez|merci|attention|aucun|aucune|déjà|encore|avant|après|entre|sous|vers|depuis|pendant|chaque|autre|même|très|bien|mal|trop|assez|peu|beaucoup|comment|quand|où|pourquoi|quel|quelle|quels|quelles|celui|celle|ceux|elles|ils|elle|lui|leur|leurs|notre|nos)\b/i;

export function looksFrench(message: string): boolean {
 return FRENCH_MARKERS.test(message);
}
const TECHNICAL_MARKERS = /\b(failed|failure|error|errors|invalid|unauthorized|forbidden|not found|unavailable|missing|mismatch|duplicate|exceeds?|exceeded|too large|too many|required|denied|timeout|timed out|network|fetch|abort|aborted|cancelled|canceled|unknown|unsupported|unexpected|exception|stack|syntax|parse|json|http|status|code|token|secret|api[_-]?key|binding|storage|session mismatch|checkout|merchant|workflow|sandbox|errno|econn|enotfound|etimedout|socket|dns|ssl|tls|certificate|permission denied|not allowed|quota|rate limit|internal server|bad gateway|service unavailable|gateway timeout|conflict|gone|payload|request entity|unprocessable|precondition|locked|not implemented|method not allowed|request timeout|insufficient storage)\b/i;
const CODE_LIKE = /(^|\s)[a-z]+(?:_[a-z]+){1,}(\s|$|[.:])|https?:\/\/|\bat\s+\w+\s*\(|\.m?[jt]sx?:\d+|^\s*[{[]|TypeError|ReferenceError|RangeError|SyntaxError|DOMException|ZodError/;

function statusMessage(status: number): string | null {
 if (status === 401) return "Votre session a expiré. Reconnectez-vous pour continuer, votre travail enregistré est conservé.";
 if (status === 403) return "Vous n’avez pas accès à cette action. Vérifiez votre rôle dans l’espace ou demandez au propriétaire de vous y autoriser.";
 if (status === 404) return "Cet élément est introuvable : il a peut-être été supprimé ou déplacé. Actualisez la page pour voir l’état actuel.";
 if (status === 409) return "Cet élément a changé entre-temps, peut-être dans un autre onglet. Actualisez avant de réessayer pour ne rien écraser.";
 if (status === 413) return "Ce contenu est trop volumineux. Réduisez sa taille ou divisez-le en plusieurs envois, puis réessayez.";
 if (status === 429) return "Trop de demandes en peu de temps. Attendez quelques instants, puis réessayez.";
 if (status >= 500) return "Le service est temporairement indisponible. Réessayez dans quelques instants ; si le problème persiste, contactez le support Braand.";
 return null;
}

export function userFacingError(error: unknown, fallback = "Impossible de terminer cette opération. Réessayez."): string {
 const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
 const name = error instanceof Error ? error.name : "";
 const status = error && typeof error === "object" && "status" in error && typeof (error as {status: unknown}).status === "number"
  ? (error as {status: number}).status : undefined;
 const message = raw.replace(/^\s*(?:Error|TypeError|ReferenceError|RangeError|SyntaxError)\s*:\s*/i, "").trim();
 const code = error && typeof error === "object" && "code" in error ? String((error as {code?: unknown}).code || "") : "";
 if (code === "client_timeout") return TIMEOUT_ERROR_MESSAGE;
 if (code === "network_error") return NETWORK_ERROR_MESSAGE;

 if (/modèle requis.*tarif|tarif.*(?:modèle|taux de change)|fournisseur IA requis|catalogue IA invalide/i.test(message)) return "L’assistant est temporairement indisponible. Votre brouillon est conservé. Réessayez dans quelques instants.";
 if (/saspay/i.test(message)) return /commande.*enregistr/i.test(message)
  ? "Le service de paiement est indisponible. Votre commande reste enregistrée."
  : "Le service de paiement est indisponible. Réessayez ou contactez le support Braand.";
 if (/openrouter|anthropic|claude|(?:api[_-]key|secret).*modèle/i.test(message)) return "L’assistant est temporairement indisponible. Votre brouillon est conservé. Contactez le support Braand si le problème persiste.";
 if (/fal\.ai|fal[_-](?:key|api)/i.test(message)) return "Le service de création est temporairement indisponible. Contactez le support Braand si le problème persiste.";
 if (/composio/i.test(message)) return "Les connexions aux applications sont temporairement indisponibles. Réessayez ou contactez le support Braand.";

 // Browser / network failures arrive in English ("Failed to fetch", …).
 if (/failed to fetch|networkerror|load failed|network request failed|err_internet|err_network|err_connection/i.test(message) || name === "NetworkError")
  return "Connexion interrompue. Vérifiez votre connexion internet, puis réessayez dans un instant. Votre saisie est conservée.";
 if (name === "TimeoutError" || /timed out|timeout/i.test(message))
  return "L’opération prend trop de temps et n’a pas abouti. Vérifiez votre connexion, puis réessayez.";
 if (name === "NotAllowedError" || /permission denied|not allowed by the user agent/i.test(message))
  return "Le navigateur a refusé cette action. Autorisez-la dans le navigateur si vous souhaitez continuer, ou réessayez.";
 if (name === "AbortError" && !FRENCH_MARKERS.test(message))
  return "L’opération a été interrompue avant la fin. Réessayez quand vous êtes prêt.";

 const looksFrench = FRENCH_MARKERS.test(message);
 const looksTechnical = TECHNICAL_MARKERS.test(message) || CODE_LIKE.test(message);
 // A specific French server message wins, even with an HTTP status attached.
 if (message && looksFrench && !CODE_LIKE.test(message)) return message;
 if (status !== undefined) {
  const byStatus = statusMessage(status);
  if (byStatus) return byStatus;
 }
 if (!message || looksTechnical || !looksFrench) return fallback;
 return message;
}
