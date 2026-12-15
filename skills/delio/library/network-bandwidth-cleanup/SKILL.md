---
name: network-bandwidth-cleanup
description: Stop bandwidth-hogging apps on Windows, keeping Delio.
---
# Network Bandwidth Cleanup
Free network bandwidth on the person's Windows computer by finding the apps with active connections and stopping every non-essential one while preserving Delio. Does not close Delio or its browser and engine, does not touch open documents, and does not disable Windows services or the antivirus.

## When to Use
- "ma connexion internet se termine vite", "arrête tout ce qui bouffe le réseau sauf Delio".
- Requests to find what is consuming bandwidth or slowing the connection on the PC.
- Requests to stop background apps that eat data (browsers, chat, meeting, AI clients, cloud sync).

## Procedure
1. Switch to the person's computer context with `mcp_agents.select_computer` before inspecting or stopping anything on their machine.
2. Before stopping anything, list programs with active network connections and identify which are non-essential versus Delio or the system. Note connection counts (for example a personal browser with dozens of active connections) to target the real consumers.
3. Stop only the non-Delio connected apps: personal browsers (Chrome, Edge), AI clients (ChatGPT/Codex), chat apps (Telegram, WhatsApp), meeting apps (Teams), assistant apps (Opera assistant), and cloud sync (WPS). Use `shell` to terminate their processes, for example `taskkill //F //IM <process>.exe`.
4. Keep Delio, its integrated browser, its engine and related tools, plus Windows services and the antivirus; cutting the latter removes protection without a useful bandwidth gain.
5. Do not touch open documents (for example open WPS documents); close only the browser tabs or windows of the apps being stopped.
6. Re-list active connections and confirm none of the stopped apps still appears and only Delio and system connections remain.
7. Report briefly in the person's language with three groups: what was stopped, what was deliberately kept and why, and what verification showed. State that Delio still uses a little data but is now the only app doing so.

## Pitfalls
- Do not stop Delio, its browser, or its engine, because the person's explicit goal is to keep Delio running.
- Do not close open documents or unsaved work when stopping an app, because only its network-consuming processes should be stopped, not the person's work.
- Do not disable Windows services or the antivirus to save bandwidth, because that removes protection without meaningful gain.
- Do not terminate processes before listing active connections, because you must target the actual consumers and avoid stopping harmless ones.
- Do not declare the task done without a fresh connection listing, because apps can reconnect and only a new listing proves they are stopped.
- Do not claim the connection is completely unused, because Delio and the system still use some data; say Delio is now the only app doing so.

## Verification
Run a fresh connection listing on the person's computer and confirm no personal browser, chat, meeting, AI client, or cloud-sync app has active connections, with only Delio and system connections remaining.