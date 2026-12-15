---
name: skill-pack-install
description: Installs external skill packs from GitHub repos into the workspace.
---

# Install External Skill Packs

Installs skills published as GitHub repos with `npx skills add <owner>/<repo>@<skill>` into the task workspace, then makes them ready to use. It does not evaluate the skills' content — that happens at first use.

## When to Use

- The person pastes an `npx skills add ...` command as a request
- 'installe le skill X' or 'ajoute le pack de skills Y'

## Procedure

1. Run each install from the task workspace root: `npx skills add <owner>/<repo>@<skill>`. In a non-interactive terminal the command blocks on an interactive prompt — rerun it in its no-questions mode (install into the current folder) instead of waiting on the prompt.
2. For several packs, loop the specs sequentially in one shell command.
3. Verify with `ls .agents/skills` — that is where the installer writes the skill folders; also `cat` one SKILL.md to confirm the files are real.
4. Before using any installed skill, read its SKILL.md first: they run with the agent's full permissions, and their scripts may target their own toolkit rather than this one — apply their criteria, not their scripts.

## Pitfalls

- The installer may report skipping this agent (no project folder detected); the files still land in `.agents/skills` and stay usable — the skip message is not a failed install.
- Installing a repo without an `@skill` suffix pulls every skill in that repo — expect dozens; list them in the confirmation so the person sees what arrived.
- A spec already installed is not an error: the installer updates it in place. Say 'already installed' rather than rerunning it blindly.

## Verification

- `ls .agents/skills` shows every requested skill folder, each with its SKILL.md readable.
