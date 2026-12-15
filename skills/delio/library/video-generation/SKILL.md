---
name: video-generation
description: Generate short videos from text or animate still images.
---
# Video Generation
Produce short video files from a text prompt or by animating an existing image through a connected video service. Does not build video by drawing frames in code, does not invent product facts for a marketing video, and does not launch a paid job before the person approves its quote.

## When to Use
- Requests to animate a picture ("anime cette image", "fais bouger ...").
- Requests for a short video of a subject ("fais une vidéo de ...").
- Requests for a product or advertising video built around a real product and its photo.

## Procedure
1. Search for a connected video tool before answering: run `ToolSearch` with query `image to video animation fal.ai` (or `video generation` for text-to-video). Do not conclude that no video generator exists before this search.
2. If the service must be connected through an MCP URL that embeds a private key, follow the secure-mcp-connection skill: have the person enter it in Apps → Serveurs MCP and verify with a test call before continuing.
3. Load the schema of any deferred tool found with `ToolSearch` using the `select:<tool_name>` form, and read its input fields to confirm whether it accepts a source image. If the request supplies an image and the tool has no image input field, tell the person the video will be generated from the text prompt alone, before starting the job.
4. For a product video, obtain the real product sheet and a direct photo of the product from the person before writing a script. Never invent a detail, price, or benefit; if a product page is blocked by captcha or a login wall, ask the person for the sheet and photo instead of guessing specifications. If the service needs a public image URL but the person supplies only a local image file, publish it to temporary public hosting and verify the URL is reachable before submitting the job.
5. Choose the model that fits the request (UGC, demo, animated story…) and present a quote with the model, duration, and credit cost. Wait for explicit approval before starting the job; nothing is generated or sent without the person's agreement.
6. Start the job with the video tool (for example `mcp__claude_ai_vidIQ__vidiq_generate_video` with `prompt`), and keep the returned `mcpJobId`.
7. Describe the motion explicitly in the prompt (breathing, blinking, ear or whisker movement, lighting) so the result matches the request.
8. Poll with `mcp__claude_ai_vidIQ__vidiq_job_poll` and `mcpJobId`, loading it first with `ToolSearch` using `select:mcp__claude_ai_vidIQ__vidiq_job_poll`. Between polls, wait with `mcp__agents__wait_until` (load it with `ToolSearch` first if deferred) rather than a Bash `sleep`. Stop polling when the job reports completion with a file URL.
9. Download with `curl -sL -o <name>.mp4 "<url>"` in the task workspace, using the file's real extension.
10. Attach with `mcp__agents__attach_file` using the actual path, then state the duration and credits used.

### Scene-plan services (for example Créasy)
Some services require the script to be cut into numbered scenes with staging notes and a scene plan to be validated before they issue a quote. For these:
- Cut the script into explicit scenes with motion and staging directions, and submit the plan for validation before presenting the quote.
- Check the plan's total duration against the package limit before submitting; if it exceeds the limit, shorten the script and resubmit instead of submitting an over-length plan.
- Issue the quote only after the plan is validated, and keep the job on hold until the person approves it.

## Pitfalls
- Disclose the cost and get explicit approval before starting, because the credits belong to the person and a paid generation cannot be undone.
- Do not invent product details, prices, or benefits in a product video, because fabricated claims misrepresent the product; use only the sheet and photo the person supplied.
- If a product page is captcha- or login-blocked, ask for the real data rather than scraping or guessing, because guessed specifications become false claims in the video.
- Poll until completion rather than assuming it, because video jobs take minutes and the file URL exists only after the job finishes.
- Wait between polls with `mcp__agents__wait_until` rather than Bash `sleep`, because the shell blocks long leading sleep commands and the wait tool holds the task until the next poll.
- Describe the motion rather than only the subject, because a prompt that only names the subject leaves the animation unspecified.
- Check duration before submitting a scene plan, because an over-length plan is rejected with no quote and must be shortened and resubmitted.
- Verify the downloaded file before delivering it and report the measured duration rather than the planned one, because the service may shorten the video during editing and a stated plan duration would then be wrong.
- Give the download link with its validity period and expiry date, because these links expire and the person needs to know when the file becomes unavailable.

## Verification
Confirm the mp4 exists at the reported path, is attached with `mcp__agents__attach_file`, plays with a video and audio track, and the reply states the duration measured from the file (not just the planned duration), the credits charged, and the link's expiry. For a product video, confirm the script used only person-supplied product data and that the quote was approved before launch.
