# Mesure sessions + smoke production

Lot du 16/12/2026 (ordre Franck : analyser toutes les sessions users).
Les données de production ne sont lisibles que depuis GitHub Actions, où
vit le secret Cloudflare : tout passe donc par des workflows, en lecture
seule, et le rapport est imprimé dans le log du run.

## 1. Rapport sessions agrégé — `inspect-sessions.yml`

- Lancer à la main : GitHub → Actions → **Inspect production sessions
  (aggregates only)** → Run workflow. Automatique aussi chaque lundi
  06 h 00 UTC.
- Le rapport (log + résumé du run) couvre : utilisateurs (total, vérifiés,
  nouveaux 7/30 j), sessions auth actives, funnel B-64, espaces/organisations,
  runs par statut/jour avec taux failed, messages par rôle, agent work par
  statut + `error_code`, travaux bloqués > 24 h, étapes par statut et étapes
  abandonnées (parent terminal, étape non terminale), usage outils et coût
  provider XAF par provider/statut, latence modèle p50/p95, credit holds par
  statut (gelés = `reserved` > 24 h ou `needs_reconciliation`), lots gelés,
  credit ledger par kind, commandes par statut, tickets support par
  catégorie/statut (+ retards de 1re réponse), satisfaction `up/down`,
  suggestions, alertes opérations ouvertes, trafic par jour/source/appareil,
  connexions par provider, sessions connecteurs et navigateur, ressources
  par kind/statut.
- **Agrégés uniquement** : `COUNT`/`SUM`/`GROUP BY` sur des dimensions
  grossières. Aucune colonne de contenu ou d'identité (email, contenu,
  objectif, sujet, token…) n'est lue ; les identifiants ne servent qu'à
  l'intérieur de `COUNT(DISTINCT …)` et en jointure. Les requêtes vivent
  dans `lib/inspect-sessions-queries.mjs` et sont validées avant envoi par
  `validateAggregateQuery` (test `tests/mesure-sessions.test.mjs`, qui
  exécute aussi chaque requête sur un schéma SQLite de substitution et
  vérifie que chaque table existe dans `db/*-schema.ts` / `drizzle/*.sql`).
- Une table absente (migration pas encore appliquée) ne casse que sa
  section, signalée « Section indisponible » ; le run n'échoue que si
  aucune requête ne répond ou si les credentials manquent.
- Accès : secret existant `CLOUDFLARE_API_TOKEN` (repli
  `BRAAND_PROVIDER_DEPLOY_TOKEN`), compte en clair comme les autres
  workflows. La base D1 est découverte via le binding `DB` du Worker
  `aira-production` (variable `BRAAND_PRODUCTION_D1_ID` acceptée en
  surcharge). Aucun nouveau secret à créer.
- Aperçu local des requêtes sans toucher la prod :
  `node scripts/inspect-sessions.mjs --dry-run`.

## 2. Funnel B-64

Section « Funnel B-64 » du rapport, depuis les tables existantes (aucune
instrumentation ajoutée) : visites 30 j (`traffic_daily` vues +
`traffic_visitors` visiteurs-jours, clé `public-v2`) → inscrits et vérifiés
(`auth_users`) → 1er message (espaces distincts, `messages` rôle `user`) →
1er livrable (espaces distincts, `resources` kind `deliverable`) → 1er
paiement (organisations distinctes, `billing_orders` payées). Les unités
diffèrent par étape (vues, comptes, espaces, organisations) : lire en
ordres de grandeur et en évolution, pas en taux de conversion exact.
L'admin (`adminFinance().funnel`) garde sa version inscrits → vérifiés →
activés → payants.

## 3. Smoke production B-74 — `smoke-prod.yml` + étape CI

- `node scripts/smoke-prod.mjs [url]` (défaut `https://braand.fun`),
  lecture seule : health, home joignable **sans marqueurs de l'ancienne
  landing** (supprimée le 16/12), HSTS/CSP/nosniff, pricing, `/auth/form`
  anonyme (`authenticated:false`), `/api/workspace` refusé sans session
  (401), et révision déployée quand les credentials Cloudflare sont là.
- Planifié toutes les 6 h (`smoke-prod.yml`, lançable à la main) et en
  **post-déploiement dans `ci.yml`** avec `EXPECTED_SHA` = le SHA déployé :
  la révision lue sur le Worker doit être exactement celle-là.
- Échec = code de sortie 1, `::error::` nommant les contrôles en échec,
  détail dans le log et le résumé du run, run GitHub en échec (alerte).
  Rien n'est redéployé automatiquement : corriger, puis relancer le
  workflow ou redéployer.
- Logique pure testée dans `lib/smoke-checks.mjs`
  (`tests/mesure-sessions.test.mjs`, `tests/deep-comparison.test.mjs`) ;
  vérifié aussi contre un serveur mock local (sain : exit 0 ; landing
  réintroduite : exit 1).
