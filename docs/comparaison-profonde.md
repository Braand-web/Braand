# Comparaison profonde — état ligne par ligne (lot/comparaison-profonde)

Base : `0259fe8`. Migration additive `drizzle/0032_deep_comparison.sql`.
SasPay, auth et isolation non touchés. Aucun secret. Lien de partage : flag
`FILE_SHARE_LINKS_ENABLED=false` par défaut (création et téléchargement fermés).

## Livré dans ce lot

1. **Latence p50/p95 par modèle + reprise streaming** — échantillons journalisés
   dans `model_latency_samples` depuis `lib/metering.ts` (best-effort : avant
   migration, la réponse n'est jamais bloquée), percentiles nearest-rank
   `lib/latency.mjs`, exposés dans `adminAi().latency`. Reprise de flux
   `lib/chat-recovery.ts` durcie : backoff, tolérance aux échecs transitoires
   de polling, aucun événement rejoué (garde de séquence, testée).
2. **Citations cliquables + calcul déterministe** — les sources de recherche
   portent un champ `citation` Markdown cliquable daté (`lib/citation-format.mjs`,
   URL http(s) sans identifiants uniquement ; les chips de citations natives
   existaient déjà). Nouvel outil `calculate` (`lib/calculator.mjs`, parseur
   borné sans eval, nombres français `1 234,56`, `%`, fonctions), découvert
   dans l'area `analysis`, tests nombres FR.
3. **Réversibilité + partage expirant** — corbeille récupérable :
   `GET /api/files/trash`, `POST /api/files/{id}/restore` (fenêtre de rétention
   30 j existante, audit). Liens de partage expirants (max 7 j, jeton haché
   SHA-256 en base, révocables, téléchargement en pièce jointe uniquement) :
   `POST /api/files/{id}/share|unshare`, `GET /api/files/shared/{token}` —
   **flag OFF** tant que non validé en staging.
4. **Recherche plein texte fichiers** — `GET /api/files/search?q=` scopé au
   workspace (titre + texte extrait, insensible aux accents, classement et
   extrait `lib/file-search.mjs`). Pas encore sémantique (voir restes).
5. **Durcissement web** — HSTS 1 an + includeSubDomains, COOP
   same-origin-allow-popups, X-DNS-Prefetch-Control, X-Permitted-Cross-Domain-Policies
   (`lib/response-security.mjs`, CSP frame-ancestors déjà présente, pas de CSP
   script-src stricte pour ne pas casser l'app). CSRF : rejet `Sec-Fetch-Site:
   cross-site` en plus du contrôle Origin existant (`lib/server.ts`). Scan
   uploads (B-40) : macros Office (`vbaProject.bin`, embeddings, ActiveX) et
   contenu actif PDF (JavaScript/Launch/EmbeddedFiles/RichMedia) refusés sur
   les deux chemins d'upload — scan structurel, pas un antivirus. SSRF (B-44) :
   déjà couvert par `browser-policy` (HTTPS public, aucun littéral IP, suffixes
   internes refusés) ; la résolution DNS/rebinding reste du ressort du
   fournisseur navigateur/recherche.
6. **Mode économe data + accessibilité** — décision pure testée
   `lib/data-saver.mjs` (préférence > Save-Data > connexion lente) et CSS
   `prefers-reduced-data` + `forced-colors` dans `app/design-system.css`.
   L'interrupteur UI dans les réglages reste à brancher.
7. **Marge vraie + funnel (B-31/B-64)** — `adminFinance().measuredMargin`
   (revenus payés − remboursements − coûts modèles mesurés − outils metered,
   avec note honnête : infra/e-mails/paiement/support/taxes non mesurés, donc
   pas la marge nette) et `.funnel` (inscrits → vérifiés → activés → payants)
   depuis les tables existantes.
8. **Smoke test prod (B-74)** — `node scripts/smoke-prod.mjs [url]` lecture
   seule (health, home, HSTS, CSP, nosniff, pricing), logique pure testée
   `lib/smoke-checks.mjs`. Vérifié contre la prod actuelle : OK.

## Restes (non livrés ici, à ne pas déclarer faits)

- Langues locales testées/annoncées (wolof, bambara, lingala, swahili) et zéro
  anglais résiduel (B-66) : exige un jeu d'évaluation linguistique.
- QC automatique par type de livrable avant livraison : partiel existant
  (file checks), pas de grille unifiée texte/tableur/deck/PDF/site/code/vidéo.
- Mobile 2 Go RAM prouvé, hors-ligne lecture/file d'envoi : exige tests sur
  appareil réel ; seul le mode économe data (décision + CSS) est livré.
- Aide FR intégrée à jour du code (B-51) + support in-app avec délais (B-18).
- Vie privée lisible client : résidence, rétention, export/suppression prouvés (B-13).
- Modération contenus + comptes sensibles/mineurs : règles, file de revue, escalade.
- Connexion alternative à Google (B-16), appareils/ré-authentification (B-59).
- Permissions intra-équipe par membre/projet (B-26), rôles admin séparés (B-29).
- Remboursements tracés de bout en bout (B-30/B-60), taxes/parcours payant (B-62).
- Scalabilité prouvée 100/1 000/10 000 utilisateurs ; bascule provider testée.
- Gouvernance : flags source unique (B-23), couverture mesurée (B-54),
  supply-chain CI épinglée (B-46/B-48), pagination explicite (B-56).
- Distribution (B-67/B-17, partenariats, preuve sociale, roadmap publique).
- Notifications : préférences fines par type, résumé actionnable.
- Recherche sémantique dans les fichiers (le plein texte est livré).
- CSP script-src stricte avec nonces : à faire en report-only d'abord.
- Activation partage de fichiers : appliquer 0032 + `FILE_SHARE_LINKS_ENABLED=true`
  après validation staging.
