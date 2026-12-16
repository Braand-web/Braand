# Approbation humaine des accès réseau du mode code

Le mode code (Claude Agent SDK dans le conteneur) n'a ni Internet libre ni clé API :
tout passe par le proxy (`lib/code-agent-proxy.ts`, route `/api/code/anthropic`).
Ses outils réseau (`WebSearch`, `WebFetch`) sont refusés par les garde-fous partagés
(`lib/code-agent-guardrails.mjs`) jusqu'à une validation humaine explicite.

## Le flux

```
conteneur (canUseTool, 'ask')                    plateforme (Worker principal)
  POST /v1/approvals {tool, input}  ───────────▶  vérifie la session HMAC, crée
                                                  code_access_requests + ressource
                                                  kind='code_access' (status
                                                  awaiting_approval)
  ◀──────────────── {id, status:'awaiting_approval'}
  GET /v1/approvals?id=… (toutes les 5 s, 10 min par défaut)      ▲
                                                  l'utilisateur décide dans la
                                                  conversation (carte CodeAccessCard,
                                                  poll /api/decisions toutes les 15 s)
  POST /v1/approvals {tool, input}  ───────────▶  la même demande (outil + entrée
        (relance)                                 identiques) est réclamée : status
  ◀──────────────── {status:'approved'}           approved → consumed (usage unique)
  l'appel réseau repart
```

- **Usage unique** : une approbation ne couvre qu'un appel (outil + entrée
  canoniques identiques, hachés dans `input_hash`). Toute nouvelle demande en
  crée une nouvelle.
- **Déduplication** : une demande en attente à l'identique est réutilisée, pas
  dupliquée.
- **Expiration** : 24 h ; les demandes expirées sont marquées `expired` à chaque
  lecture et ne peuvent plus être réclamées.
- **Décision** : `POST /api/code-approvals/<id> {decision, version}` avec
  l'identité `approve` ; journal d'audit `code_access.approve|reject` ; la
  ressource miroir et la table évoluent ensemble, la table fait autorité.

## Où regarder

| Pièce | Fichier |
| --- | --- |
| Décision partagée (allow/deny/ask) | `lib/code-agent-guardrails.mjs` |
| Création, réclamation, décision | `lib/code-agent-approvals.ts` |
| Routes proxy `/v1/approvals` | `lib/code-agent-proxy.ts` |
| Attente côté conteneur | `services/code-sandbox/agent/approvals.mjs` |
| Branchement `canUseTool` | `services/code-sandbox/agent/runner-options.mjs` |
| Décision côté UI | `app/api/code-approvals/[id]/route.ts`, `components/approval-card.tsx` (`CodeAccessCard`) |
| Liste des décisions de conversation | `lib/decisions.ts` |
| Migration | `drizzle/0023_code_agent_approvals.sql` |

L'attente dans le conteneur est bornée par `CODE_AGENT_APPROVAL_WAIT_MS`
(600 000 ms par défaut, 30 min au maximum) : au-delà, le run se termine avec un
refus explicite et la demande reste en attente dans la conversation ; la relance
de la tâche utilisera la décision.
