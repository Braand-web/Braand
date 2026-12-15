# Connecteurs — Lot 6 (préparation, flags OFF)

État honnête au 2026-12-15 : aucun accès prioritaire ci-dessous n'est
accordé à Braand. Ce lot prépare tout ce qui ne dépend pas des revues
fournisseurs ; il n'active rien, n'appelle aucun service externe et ne
contient aucun secret. SasPay, l'authentification et l'isolation
workspace/utilisateur sont inchangés.

## Règle commune

- **Lecture par défaut, écriture = approbation exacte** (carte avec
  paramètres exacts, rôle `approve`, B-43). Aucun outil d'écriture n'est
  jamais dans l'allowlist silencieuse.
- **B-36** : un tag fournisseur `readOnlyHint` ne prouve rien.
  `COMPOSIO_ALLOWLIST_ENFORCED=false` (défaut) = mode *shadow* : le
  comportement actuel est conservé, mais chaque lecture non vérifiée est
  journalisée dans `connector_policy_events` (migration 0031, sans
  arguments ni résultats). `=true` = *enforced* : seules les lectures
  vérifiées Braand (`lib/connector-policy.mjs`, liste vide au départ)
  sans destination externe (URL, e-mail, champ destinataire) s'exécutent
  en silence ; tout le reste passe par la carte d'approbation, y compris
  les lectures sociales non validées.
- Promotion d'un outil en lecture vérifiée : journal shadow + lecture
  réelle en staging avec les scopes accordés + ajout du slug exact dans
  `readTools`. Jamais de slug deviné.
- Réglages › Connecteurs affiche les 5 connecteurs prioritaires avec
  l'état honnête (« Non connecté — revue requise », ou connexion via le
  catalogue explicitement non validée) et les scopes minimaux visés.

## Scopes minimaux documentés (cibles de revue, non accordés)

| Connecteur | Lecture (phase 1) | Écriture (phase ultérieure, approbation) | Revue bloquante |
|---|---|---|---|
| Facebook (Page) | `pages_show_list`, `pages_read_engagement` | `pages_manage_posts`, `pages_manage_engagement` | Meta App Review |
| Instagram | `instagram_basic`, `pages_show_list` | `instagram_content_publish`, `instagram_manage_comments` | Meta App Review |
| WhatsApp Business | `whatsapp_business_management` (pas de scope lecture pure) | `whatsapp_business_messaging` (template approuvé + fenêtre 24 h) | Vérification WhatsApp Business + numéro |
| Gmail | `https://www.googleapis.com/auth/gmail.readonly` (scope *restreint*) | `gmail.send`, `gmail.modify` | Vérification OAuth Google + évaluation sécurité (CASA) |
| Google Agenda | `https://www.googleapis.com/auth/calendar.readonly` | `calendar.events` | Vérification OAuth Google |

Les scopes lecture et écriture ne sont jamais demandés ensemble : la
phase écriture est une revue séparée, après la phase lecture.

## GitHub (B-28)

- Fait : state OAuth **à usage unique**, stocké haché (SHA-256) en base
  (`connector_oauth_states`), lié utilisateur + workspace + navigateur
  (cookie HttpOnly), consommé atomiquement avant l'échange du code ;
  refus de stocker un token aux scopes plus larges que demandés.
- Préparé, flag OFF : `GITHUB_FINE_GRAINED_ENABLED=false`. L'ancien flux
  OAuth `repo read:user` reste disponible et est **étiqueté large** dans
  Réglages. Flag à `true` sans GitHub App enregistrée = connexion
  refusée (jamais de repli silencieux vers le scope large).
- Cible GitHub App (par dépôt choisi par l'utilisateur) :
  `metadata: read`, `contents: write` (push de branche pour PR
  approuvée), `pull_requests: write`. Rien d'autre : pas d'admin, pas de
  workflows, pas de secrets.
- Reste (propriétaire) : enregistrer la GitHub App, fournir slug + clé
  privée + secret webhook via le coffre/secrets serveur, puis câbler
  l'échange de token d'installation et le callback d'installation.

## Rôles (B-43)

- Approbation connecteur, PR GitHub, propositions : rôle `approve`
  (owner/admin/approver). `editor` (write seul) ne peut pas approuver.
- Un membre `approver` seul n'est plus re-vérifié en `write` après le
  claim d'exécution.
- Inviter un `admin` : propriétaire uniquement ; personne n'invite un
  `owner` ; rôles inconnus refusés.
- Limite connue : une proposition connecteur est liée au compte du
  demandeur, donc seul le demandeur (avec le rôle approve) peut
  l'approuver ; l'approbation par un tiers exigerait de repenser la
  propriété du compte connecté.

## Webhooks signés

- Existants vérifiés : SasPay (inchangé) et agent-events (HMAC SHA-256,
  timestamp, déduplication).
- Préparé, flag OFF : `META_WEBHOOK_ENABLED=false`,
  `POST /api/webhooks/meta` vérifie `X-Hub-Signature-256` (HMAC SHA-256
  du corps brut avec le secret d'app, comparaison constante, échec
  fermé) et ne stocke qu'un digest (`connector_webhook_events`).
  `GET` répond au challenge uniquement avec le verify token configuré.
  Ne pas enregistrer cette URL chez Meta avant la revue et le câblage du
  traitement des événements : la réponse dit honnêtement
  `processed:false`.

## Flags (tous OFF par défaut)

`COMPOSIO_ALLOWLIST_ENFORCED`, `GITHUB_FINE_GRAINED_ENABLED`,
`META_WEBHOOK_ENABLED`. Migration additive `0031_connectors_prep.sql`
(tables `connector_oauth_states`, `connector_policy_events`,
`connector_webhook_events` ; hashes et métadonnées uniquement).
