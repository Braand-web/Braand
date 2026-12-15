---
name: bot-orchestration
description: Create, configure, and delegate to sub-agents, and triage their failed runs.
---
# Bot Orchestration
Create and configure the person's Deliobot sub-agents, delegate work to them, triage their incident reports, and verify their deliverables before handing them over. Does not retry threads whose failure is person-fixable or permanent, and does not report a bot's output as done before checking it personally.

## When to Use
- Incident reports that a bot's run failed ("<bot> a rencontré un problème"), before any retry.
- Requests to hand a task to a bot or resume its interrupted work.
- Requests to create a new bot or a bot dedicated to one service ("crée un bot pour...", "un bot dédié à...").
- Requests to attach an MCP server or a tool to a bot.
- Requests to attach a file a bot produced.
- Requests to switch one or all bots to a model ("mets tout les bots sur <model>").
- Requests to install a skill pack so all bots can use it if needed.
- Requests to find skill packs online before installing one.
- Questions about how bots share the browser or computer.
- The person describes an ongoing daily operation run by a team of bots ("une équipe entière qui fera X tous les jours").

## Procedure
1. Read the error text in the incident report and classify the cause before touching retry:
   - **Auth or credential** (401 Unauthorized, invalid token, sign-in expired): only the person can fix. Say in one or two sentences which account to reconnect and stop. No retry.
   - **Usage or credit limit** (Claude extra-usage refusal, Codex quota, subscription limit): only the person can fix. Name the reset date if present, and offer switching that bot to another model. No retry.
   - **Access denied** (403 with an error code): tell the person what access is missing. No retry.
   - **Transient** (upstream 503, connection_reset, fetch failed, temporary server error): call `mcp_agents.retry_thread` with the bot_id and thread_id from the report. Expect several in a row during an outage; when automatic retries are exhausted on a thread, stop and tell the person to re-ask in a few minutes rather than hammering it.
   - **Context saturation** (400 "Total number of images exceeds the maximum allowed of 8"): the thread is permanently dead. Do not retry; every attempt replays the same saturated history and fails identically. Resume the work on a fresh thread with `mcp_agents.coordinate_bots` and a corrected brief that includes image discipline (step 4).
2. Never retry the same thread more than twice in a session; after that, state in one or two sentences what blocks it and what happens next.
3. When a request must change (new instruction, different method, person's message landed in a dead thread), use `mcp_agents.coordinate_bots` with a corrected brief on a clean thread instead of `retry_thread`.
4. When briefing a bot for work that produces images (video frames, mockups, screenshots), include image discipline in the brief: extract and process images in small batches, summarize or move results out of the conversation, and never let extracted images accumulate, because passing the 8-image context limit kills the thread irreversibly.
5. Verify a bot's deliverable personally before saying it is done: read text files end to end, and for media check the actual properties (duration, resolution, frame rate, audio track) with a command such as `ffprobe` or by reading the file, not by trusting the bot's own summary.
6. Files a bot produces live in its task workspace (`/c/Users/Braand/.opendeliobot/task-workspaces/<bot-id>/...`). Copy them into the current workspace first, then attach with `mcp_agents.attach_file` and give the real path in the reply.
7. When the person sends a new instruction while their usual bot thread is dead, route it to the clean thread that carries the work, and say so — do not answer "thread is dead" without a path forward.
8. A new person message stops in-flight tool work. When it cancels a survey or delegated run, relaunch it with `mcp_agents.coordinate_bots` ("reprends la mission telle quelle") and tell the person it was relaunched, instead of letting the cancelled work die silently.

## Creating a dedicated bot
- If the tool catalog has no bot-creation function, confirm with a single direct call to the last possible group, then state that bot creation is unavailable and do the task directly — an exhaustive search of every tool group does not produce the capability.
- Verify the target MCP connection is live first with a lightweight call (for example listing its templates, models, or voices), so the bot is wired to a service that actually responds.
- Create the bot before attaching its MCP server: server settings cannot be applied during creation, so create the bot, then attach the server in a second step.
- For a single-purpose bot, set a narrow role, attach only the server it needs, and write instructions covering the whole workflow plus any gate the person asked for (for example generating only after their explicit approval).
- Confirm the final configuration — team, role, attached servers, model and effort level — and say whether a cloud computer is needed (an MCP-only bot needs none).
- Report what was verified (capabilities returned by the live service, settings applied) rather than only that the bot exists.

## Recurring team pipelines
- When the person describes a permanent daily operation, translate their written mission document into one named team of specialist agents with `mcp_agents.propose_team_setup` — one agent per function (veille, analyse, prix, marketing, création, critique, publication), each with its own rule and its gate — rather than building the workflow ad hoc in chat each day.
- Wire the daily cadence with `mcp_agents.trigger` (`when: schedule`, `action: create`, daily at a fixed local time), and tell the person when the first run lands and that results arrive in the current chat.
- Record the team's mission, scoring rules and decision gates in shared team memory with `mcp_agents.propose_team_memory`; if the call fails, retry the same payload once before moving on.
- Keep bots that carry a platform-specific survey (one per shop or marketplace) separate from the team's specialist agents, and have the daily pipeline consolidate their results.
- Where the person gave pricing or market rules (currency, conversion rate, payment methods), bake them into the agents' instructions at creation time so every run applies them without re-asking.

## Bulk model switch
- Confirm the model exists with `mcp_agents.list_models` (with a `search` on the model name) before sending any switch order, and use the exact model name shown by the catalog in the brief.
- List the team with `mcp_agents.list_bots`, note which bots are already on the target model, and only message the others.
- Send the switch instruction with `mcp_agents.coordinate_bots`, asking each bot to apply the model itself and confirm back. Include the fallback case in the brief: if the bot's model catalog does not show the model, it should report that instead of failing silently.
- Track confirmations and tell the person which bots are done and which are pending, rather than claiming the whole team is switched before answers arrive.

## Installing skill packs for the team
- Install a pack with the skills CLI: preview its contents with `npx -y skills@latest add <owner>/<repo> --list`, then install everything globally without prompts with `npx -y skills@latest add <owner>/<repo> -g -y -s '*' --copy`. The `--copy` flag keeps the files stable even if the other CLIs' skill folders change.
- The installed skills land in `~/.agents/skills` (mirrored into `~/.claude/skills`, `~/.vibe/skills`, and `~/.gemini/config/skills`). The authoritative list of what was installed is in `~/.agents/.skill-lock.json` — read it to get the exact skill names instead of listing folders.
- Copying the skill folders into `/c/Users/Braand/.opendeliobot/skills-library/skills` (the shared library) is only the first half of the job: bots receive skills only through the skill-management import, `mcp_agents.skill_manage` with `action: "import"`, `source: "<owner>/<repo>"` — for one skill inside a pack, `source: "https://github.com/<owner>/<repo>/tree/main/skills/<skill-name>"` also works. Imports are slow — run them one at a time and check progress with `mcp_agents.skills_list` after each rather than assuming the batch went through.
- If a copy-only pass happened first, the skills sit on disk but stay invisible to bots; when Deliobot's import side is rate-limited (bulk installs exhaust the hourly GitHub quota it uses — it saturates after roughly ten imports in an hour, and Delio's own connection is not limited), do not create stripped local versions without their reference files, because the skills lose their value. Do not try the skills.sh URL form as a workaround — it is rate-limited the same way. Instead create an hourly `mcp_agents.trigger` automation whose each pass imports the next batch of remaining skills in value order (the ones with business value first), stops when the quota hits, and ends itself once `mcp_agents.skills_list` shows the full list live. Tell the person what is already live and when the rest will land.

## Recommending skill packs found online
- Rank candidate packs by install count on skills.sh: fetch `https://www.skills.sh/<owner>/<repo>` for each pack, and read the pack's GitHub repo for the actual skill list. Never recommend from search snippets alone.
- Before recommending an install, check what the pack's skills actually do and flag overlap with skills already in the library (for example a pack whose generation skills duplicate what the Higgsfield connector skills already cover) — say what is genuinely new instead of pushing a redundant install.
- Present the ranking in a table (pack, installs, contents, relevance to the person's projects), give a clear recommendation, and end by asking which packs to install — do not install unprompted on a find-and-compare request.

## Pitfalls
- Do not treat a 400 image-limit error as transient, because retrying it wastes the retry budget and the thread never recovers; the work must move to a fresh thread.
- Do not retry an auth or credit failure, because the retry fails the same way and the person still has to act; classify first, retry only transient causes.
- Do not attach a bot's file straight from its workspace without checking it, because the bot's own report of completion is not verification and a broken deliverable reaches the person.
- Do not keep writing into a thread whose context is saturated, because each message fails before the bot starts; move the whole task to the clean thread.
- Do not answer a dead-thread incident with only the diagnosis; always say where the work continues or what the person should do next.
- Do not try to attach an MCP server during bot creation, because that setting is not applied at creation time; create the bot first and attach the server in a separate step.
- Do not pass more than 4 bot_ids in one `mcp_agents.coordinate_bots` call, because the call fails; split larger batches into groups of 4 and say so to the person.
- Do not repeat a page fetch more than twice when it appears stuck or failing, because repeated identical calls waste the turn; switch to the alternate source for the same facts (the pack's GitHub repo instead of its skills.sh page, or a raw README).
- Do not report a skill pack as installed for the team from the shared-library copy alone, because bots only see skills that went through the skill-management import; confirm with `mcp_agents.skills_list` before claiming done.
- Do not leave a cancelled in-flight survey dead after the person's message interrupted it, because the person expects the work to continue; relaunch it and say so.

## Bot computer and browser sharing
- Each bot already has its own browser profile (cookies, sign-ins, visible in Réglages → Profils du navigateur). What is shared is the computer behind it, so bots on the same PC queue for the same visible browser.
- To run bots in parallel, give each its own computer — the isolation unit is the computer, not the profile. Options: Delio Cloud (Réglages → Delio Cloud, then bot menu → Move to My Cloud), the person's own VPS (pair it, then right-click its circle → Make it my home), or a local VM chosen in the bot's Ordinateur panel.

## Verification
Confirm the failed run's cause was classified before any retry, retries stayed within two per thread, and any deliverable reported done was personally checked and attached from the current workspace. For a newly created bot, confirm the live MCP call returned capabilities and the bot shows the intended role with only the requested server attached. For a bulk model switch, confirm the model name came from `list_models` and every `coordinate_bots` call carried at most 4 bot_ids. For an installed skill pack, confirm the skill folders are present in the shared skills-library path AND that the `skill_manage` import with `all_bots: true` succeeded for each pack, checked via `mcp_agents.skills_list`, and that the person was told which skills are live on the team. For a recommended pack, confirm the install counts came from skills.sh pages fetched in this conversation and overlap with existing skills was flagged. For a recurring pipeline, confirm the team was proposed with `propose_team_setup`, the daily `trigger` automation exists with a stated first-run time, and the mission and its gates are recorded in team memory.