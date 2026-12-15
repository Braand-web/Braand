---
name: deliobot-provider-config
description: Add provider instances and models to Deliobot config files.
---
# Deliobot Provider Config
Add a new provider instance and its model list to the person's Deliobot installation by editing its JSON config files, and wire a requested model through the vendor that actually hosts it. Also connects a service account into Delio when Delio has a secure key setting for it. Does not sign up for services, purchase credits, or store keys anywhere except the provider config file or the app's secure key setting.

## When to Use
- Requests to add a provider to Delio ("ajoute Mistral hosted de mon compte ... dans Delio").
- Requests to connect an account of a service into Delio ("connecte mon compte <service> pour que je puisse utiliser ses modèles ici").
- Requests to activate or switch a model on a connected provider ("active <model>", "au max").
- Requests to check which models a connected provider actually offers.
- Requests to find online providers similar to an existing one ("trouve des fournisseurs similaires à <url>").
- Trouble after a provider was added: the person reports errors or bots failing on it.
- Reports that providers show the same wrong or generic model names in the selector instead of their real models.

## Procedure
1. Explore `/c/Users/Braand/.opendeliobot/` before writing anything. `config.json` holds `instances` (one entry per provider: driver, display name, access flags); `providers/<slug>/config.json` holds the driver settings, base URL, and API key; `providers/engine-models/<InstanceName>.json` holds the model list (`default` plus an `options` array with id and name).
2. Verify the requested model against the provider's live catalog before wiring it. If the model belongs to a different vendor than the provider the person named, say so and wire it through the vendor that actually hosts it.
3. Verify the key works before wiring anything: first the catalog `curl -s -m 30 <base-url>/models -H "Authorization: Bearer <key>"`, then a real generation test `curl -s -m 60 <base-url>/chat/completions -H "Authorization: Bearer <key>" -H "Content-Type: application/json" -d '{"model":"<id>","messages":[{"role":"user","content":"OK"}]}'`. Set the engine-models `default` to a model that answered an actual completion, not merely one listed in the catalog.
4. When the URL the person gives is a console or dashboard page rather than an API base, do not wire it as the base URL: probe candidate bases live with the catalog curl from step 3, starting with `api.<domain>/v1`, `<domain>/api/v1` and `<domain>/v1`, and keep the first one whose catalog answers (for TokenRouter the working base is `https://api.tokenrouter.com/v1`). Confirm the winner with a real completion test, then tell the person which base you used and that the URL they gave was the console page.
5. Back up `config.json` before editing it (`cp config.json config.json.bak.<timestamp>`), so a botched read-modify-write is revertible.
6. Create `providers/<slug>/config.json` with the driver, base URL, and the API key the person supplied in this conversation.
7. Create `providers/engine-models/<InstanceName>.json` with `default` and the `options` array listing only models the catalog shows. A person's account can expose a single model — that is the catalog, not a failure; set it as `default` and say so.
8. Add the instance to `instances` in `config.json` by read-modify-write with a script (`node -e` with JSON.parse/JSON.stringify), not a large string replacement. Then `grep` the entry back from `config.json` to confirm it landed.
9. Validate every touched file parses: `node -e "const fs=require('fs'); JSON.parse(fs.readFileSync('config.json','utf8'))"` (repeat for each new file).
10. Tell the person to restart Deliobot for the provider to appear, and where to select it afterwards (bot model settings).
11. When generation fails after a working setup, separate a key/config failure from service saturation before touching the config: if the catalog still lists models and a direct completion call returns 5xx with a queue/admission error, the upstream service is saturated and the config is fine. Say so plainly, and do not edit or remove the provider.
12. Find bots that were switched onto the failing instance with `grep -o '"[^"]*"[^,}]*<slug>[^,}]*' /c/Users/Braand/.opendeliobot/bots.json`, then rebascule each one to the last working instance: check the current conversation's own model with `mcp_agents.list_models` first (skip `mcp_agents.propose_model` when it already runs a working model), and switch other bots with `mcp_agents.coordinate_bots` by bot_id, asking each to apply the model itself and confirm back. Keep the saturated provider configured for when its service recovers.

## Missing model list (generic placeholder names)
- When several providers all show the same generic entries in the model selector (e.g. "Llama 3.3 70B (<Provider>)"), the affected instances are registered with a key but have no `providers/engine-models/<InstanceName>.json` file, and the app displays its hardcoded fallback list. The config is not broken; find the affected instances by comparing `providers/engine-models/` contents against the `instances` in `config.json`.
- Fix without touching `config.json`: read the key from the instance's `providers/<slug>/config.json` env entry, fetch the real catalog to a temp file (`curl -s -m 30 <base>/models -H "Authorization: Bearer <key>" -o <tmp>.json`), run one real generation test on a model from it before trusting it, then write the engine-models file with `default` plus an `options` array — free models plus the main paid ones for a broad catalog, all catalog ids for a vendor-native one — and delete the temp files afterwards.
- Restarting Deliobot is still required for the new lists to appear in the bot model selector.

## Connecting a service account by secure key card
- When the person asks to connect an account of a service, check Delio's own settings first before exploring the filesystem or the web: call `app_settings` with `action: "find"` and a query naming the service (e.g. "IA fournisseurs Muse modèle"). Some services connect through a stored key setting rather than a `providers/<slug>/config.json` entry — Muse AI connects via a Meta/Muse API key held in the `keys.metaApiKey` setting.
- When such a key setting exists, connect by setting it: `app_settings` with `action: "set"`, the setting's `id`, and a `reason` naming the request. This opens the secure key card. Tell the person to save their key there and that you will resume to test a model once it is saved. Do not hunt for or echo the key yourself.
- Do not drive the browser through the service's login or developer portal to find the sign-in flow when a key setting exists, because the key has to be entered by the person in the secure card anyway; identifying the connection path is enough, then hand over the card.
- After the person saves the key, resume by running a real model call from that service before reporting the account connected.

## Discovering free providers online
- Source candidates from maintained GitHub lists (e.g. `github.com/nejib1/Free-LLM`, `github.com/mnfst/awesome-free-llm-apis`) rather than compiling scattered web results, because they are verified regularly; fetch one with `curl -s -m 60 <raw-readme-url> -o /tmp/list.md` and grep it for the provider type.
- Test each candidate base URL live before recommending it: `curl -s -m 30 <base>/models` without a key, then a real completion call. Some gateways (kilo.ai at `https://kilo.ai/api/gateway/v1`) answer completions with no account or key at all — those can be wired immediately; others (api.airforce, llm7.io) refuse anonymous access and need a free key the person must create — report which is which in a table with the live-test result, rather than wiring a provider that cannot complete.
- Only wire providers that passed a real generation test in this conversation; list the untested ones as options with their requirement (free key, account verification).
- Set expectations honestly: legitimate free providers serve only open models (Nemotron, GLM, GPT-OSS, Mistral). A provider giving away top-tier paid models (top GPT or Claude) for free is typically saturated and unstable — the situation covered in steps 11-12 — so present the stable open-model options as the reliable alternative.

## Vibe (Mistral Vibe) account work
- When the request targets Vibe itself rather than Deliobot's provider files (switch which Mistral account Vibe uses, activate a Mistral-hosted model in Vibe), the files live under `C:\Users\Braand\.vibe\`: `config.toml` for settings and `whoami_cache*.json` for the signed-in account. There is no `vibe` command on PATH; the binary Deliobot runs is the standalone `C:\Users\Braand\.opendeliobot\tools\standalone\vibe-acp\<version>\vibe-acp.exe` — start from its `--help` output instead of hunting for a CLI.
- When displaying any of these files, redact every property whose name matches `key|token|secret|password|auth` (including entries under `env`), because they hold live credentials.
- The provider's key itself stays in Deliobot's `providers/<slug>/config.json` under its env entry (e.g. `env.MISTRAL_API_KEY`); read it from there for live tests, never echo it.

## Pitfalls
- Never repeat an API key in a reply or summary once it is stored, because the chat transcript is not a secret store; refer to it by its file location only.
- Edit `config.json` by parsing and rewriting the JSON, because a long-config string replacement fails on a mismatched `old_string` and a partial one can corrupt the file.
- Do not list a model under a provider that does not host it, because the call fails at runtime even though the config parses.
- Do not set `default` to a model that only appears in the catalog without passing a generation test, because a cataloged model can still return a transient 503 under queueing; pick the model that actually answered and treat the others' 503 as temporary, not as an invalid key or a dead model.
- Ask for the API key when it is missing instead of searching for one, because provider keys belong to the person's account.
- When the person reports the new provider is bothering them ("tout dérange"), do not delete or revert the provider on that message — diagnose the real error and ask what exactly they see, because they usually want the problem fixed, not the change undone; remove the provider only on an explicit instruction.
- Do not blame the key or the config for 5xx queue errors on generation, because a free provider can be saturated for hours while the key and config are correct; rebascule the affected bots and leave the provider in place.
- When the completion test returns 400, read the response body before changing anything, because the body names the real cause (wrong model id, bad payload); with PowerShell's `Invoke-RestMethod` it is not in `$_.Exception.Message` — pull it from the exception's response stream: `$resp=$_.Exception.Response; $sr=New-Object IO.StreamReader($resp.GetResponseStream()); $txt=$sr.ReadToEnd()`.
- Do not start an account-connection request with filesystem exploration or a browser tour of the service's login pages, because `app_settings` with `action: "find"` on the service name shows in one call whether Delio has a secure key setting for it; the filesystem pass is only needed when no key setting exists.
- Do not wire the console or dashboard URL a person sends as the API base, because it is a web page, not an endpoint; probe candidate API bases with the catalog curl and wire the one that answers.
- Do not treat generic placeholder model names as a broken config or a wrong key, because they are the app's hardcoded fallback shown whenever an instance lacks an engine-models file; the fix is writing that file from the live catalog, not editing the instance entry.

## Verification
Both new JSON files parse, the new instance entry greps back from `config.json`, and after restart the provider appears in the bot model settings and a test call returns a completion. On a runtime failure, confirm no bot remains pointed at the failing instance and the provider entry itself was left intact. When fixing a missing model list, confirm each written engine-models file parses and was backed by a live catalog fetch plus one real generation test in this conversation. When recommending providers found online, confirm each recommended one is backed by a live catalog plus completion test from this conversation. When connecting an account by secure key card, confirm the key setting was set via `app_settings` and a real model call from that service succeeded after the person saved the key.
---