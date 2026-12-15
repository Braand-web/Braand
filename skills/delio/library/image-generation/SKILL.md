---
name: image-generation
description: Generate images from text prompts using connected services.
---
# Image Generation
Produce image files from a text description, preferring a connected image-generation service and falling back to code-drawn illustration only when no service is available or the person declines one. Does not conclude that no generator exists without searching the connected tools, and does not present code-drawn art as a photograph.

## When to Use
- Requests to create, draw, or render an image of a subject ("crée une image de ...", "dessine ...").
- Requests for a realistic or photographic image, which requires a generation service.
- Requests naming a model family ("le dernier modèle GPT", "avec le plus récent"), which require a service that hosts that family.
- Requests to animate an existing image are video tasks; follow the video-generation skill instead.

## Procedure
1. Search for a connected image-generation tool before answering. Run `ToolSearch` with query `image generation`, then `mcp__composio__COMPOSIO_SEARCH_TOOLS` with a `use_case` such as `generate a realistic image from a text prompt using fal.ai`. If a returned tool is deferred, load its schema first with `ToolSearch` using the `select:` form.
2. If a generation service is available, write the prompt with subject, style (photorealistic when requested), lighting, and framing. If the person names a model family, query the catalog with `mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL` calling `FAL_AI_GET_MODELS` with `q` set to the family name (for example `gpt-image`), choose the newest version listed, and name that model in the reply.
3. Generate the image with `FAL_AI_RUN_MODEL_SYNC` through `mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL`, passing `model_id` and `input` (with `prompt`). Read the image URL from the response.
4. Download the URL into the task workspace with `curl -sL -o <name>.<ext> "<url>"`, using the file's real extension.
5. If the search found a matching toolkit that is not connected, call `mcp__composio__COMPOSIO_MANAGE_CONNECTIONS` with `toolkits` set to that toolkit (for example `["fal_ai"]`) to show the connection card. Tell the person the image follows once they validate the connection, then run step 2 on the same request when they confirm. When the person says the service is already connected, still try the step 3 call first and open the card only if it reports the toolkit is not connected.
6. Fall back to code only when no generation service is connected or the person declines one. Draw the image with Python in the task workspace using `uv run --with pillow python <script>.py`, and state in the reply that the result is an illustration.
7. Attach the final file with `mcp__agents__attach_file` using its actual path, then give that path in the reply.

## Pitfalls
- Do not state that no image generator is connected before running step 1, because a connected service may already exist and the claim will be wrong.
- Try the generation call before opening a connection card, even when the person says the service is connected, because a connected service runs at once and the card only stalls the request; the call's result, not the claim, shows whether the connection exists.
- Use a generation service for requests that ask for realism or a photo, because code-drawn illustrations cannot meet a photorealism request.
- Pick the newest model version when the person asks for the latest, because an older version answers a different request.
- Present a pending connection as the next step rather than a permanent limit, because the person can complete it in the application.
- View every generated image before using or delivering it, because image models frequently clip or garble text rendered inside the scene (text on phone screens, covers, labels); when the on-image text is mangled, regenerate with a simpler composition, prompt without readable text, or overlay the text locally instead of burning credits on retries.

## Verification
Confirm the file exists at the reported path, is attached with `mcp__agents__attach_file`, and is photorealistic only when it was produced by a generation service.
---