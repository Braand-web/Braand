---
name: local-llm-installation
description: Install and recommend free local AI models via Ollama on Windows.
---
# Local LLM Installation
Install free local AI models on the person's Windows machine through Ollama, and recommend a model by checking its real download size on Ollama's library pages first. Does not set up API-based providers (that is ai-provider-setup) and does not claim to know the person's hardware specs.

## When to Use
- "installe <modèle> gratuitement sur mon ordi", "un modèle IA gratuit qui tourne en local".
- Requests for a lighter or alternative local model ("moins lourd", "il rame").
- Requests for stronger local models or alternatives outside the model family already discussed ("encore plus puissant", "d'autres gratuits").
- Questions about local model sizes, memory needs, data usage of a download, or open licenses.

## Procedure
1. Verify the model exists before recommending it: search `site:ollama.com/library <name>`, then read `https://ollama.com/library/<name>` with `agents_read_public_url` to confirm the name and the download size. Never give an `ollama run` command for a page that did not load.
2. Give the install path: [Ollama for Windows](https://ollama.com/download/windows), then in PowerShell `ollama run <model>`. Say the first run downloads the model (state the size from the library page), that this download consumes roughly that amount of internet data once and never again afterwards, and that `/bye` quits the chat.
3. When the person asks for something lighter, something stronger, or alternatives outside the family already discussed, compare candidate tiers on their official library pages and report the download sizes side by side before recommending one; a small table (model, download size, best for) with one `ollama run` command for the pick works well.
4. Recommend the smallest tier that fits the task, and always name the fallback for a low-memory PC (for example a 9B tier around 7 GB, with a 4B tier around 4 GB as the fallback) rather than a single answer.
5. Caveat that the downloaded file size is not the RAM needed to run the model, and that speed depends on their memory and GPU — without claiming to have checked their hardware.

## Pitfalls
- Do not pass the person's model name through untouched when the library page fails, because model versioning moves fast; search `site:ollama.com/library` for the current name first.
- Do not recommend by reputation alone, because sizes and availability change; quote the size read on the official library page the same day.
- Do not answer a "less heavy" request with only one model, because the person's memory headroom is unknown; give the tier ladder and the trade-off in one line each.
- When the person names a proprietary online model (Claude, Gemini, ...) as a "gratuit" option, say clearly it cannot be installed locally and pivot to open-weight models of a similar level; bring up online free tiers only if they drop the local requirement.

## Verification
Reopen the recommended model's Ollama library page and confirm the quoted size and command match what the page shows.
