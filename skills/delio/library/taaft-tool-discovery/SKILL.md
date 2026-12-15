---
name: taaft-tool-discovery
description: Find and evaluate free AI tools on TAAFT, then put one to work in the browser.
---
# TAAFT Tool Discovery

Search the TAAFT MCP directory for tools matching a task, verify their free tier and rating, then open the chosen tool in the browser and start using it. Does not pay for credits or store any credentials.

## When to Use
- "utilise TAAFT", "cherche des outils gratuits pour ..." — requests to find AI tools (video, image, drama, etc.) before doing a task.
- Requests to produce something with tools found on TAAFT rather than with Delio's own models.

## Procedure
1. Search the directory with `mcp_taaft.search_tools` (and `mcp_taaft.search_tasks` for task-phrased categories such as "micro-dramas / short dramas"), using the task's keywords rather than the person's full sentence.
2. Call `mcp_taaft.get_tool` on the top few results to confirm the free tier, price, and TAAFT rating before recommending anything.
3. Present a short table — tool, what it does, free tier, TAAFT rating — and name the single best free pick to start with.
4. To use a tool, open it with `mcp_browser.agent_browser_open`, then snapshot and click through the signup/login flow. Take a fresh snapshot after every click because element refs go stale.
5. Prefer the "Sign in with Google" button (the person's saved account). Social icons on login forms are often unlabeled — click the first one, then confirm from the next snapshot or the tab URL that it opened Google before continuing.
6. Before producing anything, check what the free tier actually allows (signup credits, watermarks, length limits) and state it.

## Pitfalls
- Do not recommend a tool from search results alone, because the free tier and rating only show on the tool's detail page (`mcp_taaft.get_tool`).
- Do the free-tier check before generating content, because some tools consume credits on the first generation.
- If the person takes control of the browser mid-flow, stop and wait instead of clicking through them; resume only when control is returned.

## Verification
The recommended tool's free tier and rating come from its TAAFT detail page, and the browser snapshot after the last action confirms the expected screen (logged in, credits visible).