---
name: browser-ai-image-generation
description: Generate images in web AI tools or from a reference photo.
---

# Browser AI Image Generation

Generates an image in a web-based AI image tool (such as Google Flow) by driving the browser, then confirms the result in the project gallery and can deliver the image files into the chat. When the person supplies a photo of a face that must appear in the image, it uses the image edit tool instead (see Reference Face). It signs in only with the login saved in the vault, or leaves sign-in to the person in the opened browser. It never creates accounts and never accepts a password typed in the chat.

## When to Use
- 'lance la génération d'une image', 'génère une image test', 'generate an image in Google Flow'
- 'télécharge ces images et envoie-les ici', 'send me the generated images here'
- 'fais 3 miniatures pour la vidéo', 'make thumbnails with my face'
- Any request to produce an image in a web AI tool the person already has an account on.

## Procedure
1. Open the tool's home URL with `mcp__browser__agent_browser_open` (for Google Flow: https://flow.google.com/), then take `mcp__browser__agent_browser_snapshot`.
2. If a sign-in page appears, call `mcp__agents__fill_login` with the account username and `submit: true` to use the saved vault login. Try this first even when the person has not mentioned the vault. Only if the vault has no login for that account, call `mcp__agents__request_sign_in` and wait for the person to sign in within the browser. Take a new snapshot once signed in.
3. Open an existing project from the list instead of creating one. Click its element, then snapshot. Note the project URL shown in the address bar.
4. Find the prompt field in the snapshot and fill it with `mcp__browser__agent_browser_fill` using its element ref. If the person gave no prompt, use a simple concrete subject (for example, a lion in a savanna at sunset, realistic photo style). For a video thumbnail, set the format to 16:9 before typing the prompt.
5. Confirm the generate button is enabled in a fresh snapshot, then click it with `mcp__browser__agent_browser_click`.
6. Wait with `mcp__browser__agent_browser_wait_for_text` on a result word, then take `mcp__browser__agent_browser_screenshot`.
7. Return to the project URL with `mcp__browser__agent_browser_open` and check the gallery for the new image(s).
8. To deliver the image files to the person:
   a. Make one attempt at the original (a direct URL fetch or the browser's download control). If it fails or the browser restarts, go to 8b at once; do not retry by slicing data through eval.
   b. Take `mcp__browser__agent_browser_screenshot` with the image in view, then crop each image out with Pillow (command in Pitfalls). Check each crop with the Read tool before sending.
   c. Copy each final file into the task workspace folder, then send it with `mcp__agents__attach_file`, one call per file.
   d. Tell the person whether each file is the original or a screenshot crop, and that a crop is lower resolution.

## Reference Face
Use this when the person sends a photo of a face and wants that face in the image, for example in thumbnails. The face is the requirement, so do not deliver images without it.
1. Copy the attachment into the task workspace folder with Bash, for example `cp '<attachment path>' ./visage.png`. Passing the attachments folder path directly to the image edit tool failed; the copied file worked.
2. For each concept, call `mcp__agents__edit_image` with the copied photo as the input image and a prompt that starts with 'Keep this exact person: same face, bone structure, eyes, nose, lips, skin tone and hair.' Then describe the scene, expression, framing and any object or arrow. Give each concept a different scene.
3. Open each result with the Read tool and check that the face matches the reference photo.
4. Attach each file with `mcp__agents__attach_file`, one call per file, and reply with one line per concept.

## Pitfalls
- Element refs such as @e38 go stale after a reload or browser restart. Take a fresh snapshot before each fill or click.
- New projects can open a changelog pop-up that blocks the editor. Close it before interacting with the editor.
- Navigating by clicks into the editor can land on a not-found page. Open the project URL directly instead.
- The browser can restart in the middle of a generation and drop the session. After a restart, reopen the project URL and check the gallery before resubmitting, because resubmitting creates duplicate or failed items.
- In Google Flow, clicking the 'Importer un élément multimédia' (Import Media) button opens a native file dialog that crashes the browser session. Avoid this button; use `mcp__browser__agent_browser_upload` to target the hidden file input directly, or switch to the Reference Face method using `mcp__agents__edit_image` which bypasses the browser entirely.
- Google Flow is unstable in the integrated browser and often crashes or returns to the home page during navigation or generation. After any failed attempt with Flow, abandon the browser and switch to the Reference Face method with `mcp__agents__edit_image` immediately; do not retry.
- A 'Daemon version mismatch detected, restarting' error indicates an infrastructure-level browser problem. After two restarts with this error, stop using the browser and switch to the Reference Face method with `mcp__agents__edit_image`, because continuing will waste steps.
- After two browser restarts in one task, stop repeating the same click. Tell the person where the project stands and offer to switch to another computer surface with `mcp__agents__select_computer`, because each retry on a crashing browser wastes steps and can duplicate items. If a face must be placed, use the Reference Face section, which does not need the browser to finish.
- Do not offer to deliver images without a face the person asked for. Use the Reference Face section instead, because a face-less version does not meet the request.
- `mcp__agents__edit_image` selects the best available model automatically (such as FLUX.2 via fal.ai) and cannot force a specific model; OpenAI GPT Image requires a separate OpenAI key via `mcp__agents__request_credential`. Check `mcp__agents__list_models` before promising a model, and share ready-to-paste prompts with reference-photo instructions if the person prefers to generate externally.
- If the person types or pastes a password in the chat, do not enter it. Use `mcp__agents__fill_login` with the vault login, or ask them to type it on the sign-in screen, because a password in the chat log is exposed.
- Do not click repeatedly while a generation runs; wait for the result instead.
- Large base64 payloads pulled through `mcp__browser__agent_browser_eval` (chunked slices of `window` variables) fail or get lost when the browser restarts. Use a screenshot to get image content instead of extracting data through eval.
- Pillow may be missing and `pip install` may fail. Run it through uvx, which needs no install: `uvx --from pillow python -c 'from PIL import Image; im = Image.open("shot.jpg"); im.crop((left, top, right, bottom)).save("out.jpg")'`.
- Check any downloaded file with `file <path>` before attaching it; delete it if it is not an image.
- Reply to the person in the language they wrote in.

## Verification
The project gallery shows the new image(s) with a title matching the prompt's subject, confirmed by a screenshot. When files were requested, each attached file opens as an image of that subject. When a reference face was supplied, each file, checked with the Read tool, shows that same face.