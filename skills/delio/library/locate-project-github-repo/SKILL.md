---
name: locate-project-github-repo
description: Finds a project's GitHub repo, clones it and confirms its identity.
---
# Locate Project GitHub Repo

Finds the GitHub repository behind a site or project the user names, clones it into the task workspace and presents what it contains. It does not build, preview or deploy the project — those are follow-up steps on request.

## When to Use
- « montre moi le depot github de X », « trouve le repo de mon site ».
- « clone ce projet », or any request to import an existing codebase into the task workspace.
- A change is requested in a project whose code is not already in the current workspace (e.g. extend another product's checkout) — find and clone it first.

## Procedure
1. List the user's own GitHub repos first: `curl -sS "https://api.github.com/users/<account>/repos?per_page=100&sort=updated"` and match names against the request.
2. If no match, search GitHub: `curl -sS "https://api.github.com/search/repositories?q=<name>"`.
3. Grep the live site for a link back to its repo: `curl -sS -L "https://<domain>/" -o page.html && grep -oiE "github[^\"' ]*" page.html | sort -u`. Many sites expose none.
4. Before asking anyone, search the local machine: grep the task-workspaces and common user folders (Desktop, Documents, Downloads, OneDrive) for the project name, excluding node_modules — a codebase built or migrated by another bot may exist only in a workspace and never have been pushed to GitHub.
5. If GitHub, the live site and the local search all fail, ask where the code lives: use `mcp_agents.coordinate_bots` to query the other bots (a migration or build done by a teammate bot leaves the code in that bot's workspace), and ask the user for the repo URL only as a last resort — do not guess. The repo may be private or live under a different account than the user's own.
6. Clone shallow into the task workspace: `git clone --depth 1 <url>`. Clone into a fresh subfolder of the CURRENT task's workspace — never reuse or edit a clone left by another thread; each thread works on its own copy.
7. Confirm identity before presenting: the repo name often does NOT match the live domain. Read `wrangler.toml` (worker name), app config (`PUBLIC_APP_URL` or equivalent), and recent commit messages for references to the site or brand.
8. Present a summary table: language/framework, hosting, backend, project size (file count), last commit — plus what the app contains (public pages, admin panel, payments, integrations).
9. When the request is to ADD a capability, check whether it already exists before proposing anything: grep the cloned code for it (e.g. `grep -n "mcp" <worker>.mjs`) AND verify against production with a live API call (e.g. `curl -s -X POST https://<api-domain>/<endpoint> ...`). The code may already ship the feature to production — the task is then to extend it, not build it.

## Pitfalls
- Never conclude « no repo exists » because the name doesn't match the domain: verify by config files and commit messages instead.
- A project the user names may not exist on GitHub at all: a site built or migrated by another bot lives in that bot's task workspace — grep the workspaces for the project name and ask the team via `mcp_agents.coordinate_bots` before concluding the code is unreachable.
- The project may live under a collaborator's or another account, not the user's own GitHub account — the user-provided URL settles it.
- Clone with `--depth 1`: full history of a large repo wastes time when the goal is inspection.
- Never propose to build a capability that is already deployed in production: verify the code AND hit the live endpoint before writing any proposal, or the whole plan starts from a false premise.

## Verification
The cloned directory exists in the task workspace and its config files reference the live domain from the request, which is stated to the user as the identity proof.
---