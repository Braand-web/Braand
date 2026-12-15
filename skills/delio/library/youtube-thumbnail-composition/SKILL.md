---
name: youtube-thumbnail-composition
description: Builds YouTube thumbnails from real video frames.
---
# YouTube Thumbnail Composition

Builds a 1280×720 YouTube thumbnail from a generated image or a strong frame of the finished video, with text overlaid in Pillow. It does not publish the video or handle the upload.

## When to Use
- "cree une miniature", "nouvelle miniature", "refais la miniature en mieux", "miniature plus percutante" — any thumbnail request, especially once a video is finished.
- Iterate on an existing thumbnail the user liked when they ask for a better one: keep what worked (subject, focal point) and sharpen the hook rather than restarting from scratch.

## Procedure
1. Try image generation before composing: `mcp_agents.generate_image` first, then `experimental_image_generate` if the first refuses on all routes/models (403). Only when every generator refuses, fall back to composing from real frames of the finished video — no blocking, no asking the user. If a generator succeeds but its baked-in text is imperfect, refine the text over the generated image in Pillow rather than regenerating from scratch.
2. When composing from video, read several candidate frames from the video's analysis folder (`analyse-v*/frame-*.jpg`). Pick the one with clear intrigue, vivid colors, and empty space where the title can sit. Re-extract the chosen frame at full resolution before composing.
3. Compose in Pillow at 1280×720: a dark, high-contrast background (e.g. night blue), the chosen subject in a panel with a colored edge/halo on one side, one short hook headline and minimal supporting text on the other.
4. For gradient text, draw the stroke and the fill in SEPARATE masks. A wide stroke drawn into the same mask as the fill makes letters merge into one block: render the gradient onto the fill mask only, then composite a dark stroke underneath.
5. Keep a single focal point: one big headline, at most one small line under it, and small social-proof text at the bottom. A striking metric from the video (views, subscribers) in oversized high-contrast type makes the strongest hook. Avoid several equal-weight text lines that compete for attention.
6. Verify by reading the full-resolution PNG, then a 320px downscaled check (`check-320.png`) — the thumbnail must stay readable at small size.
7. Attach with `mcp_agents.attach_file` and state the file path. When the person asks for the video and the thumbnail together, send both in the same answer.

## Pitfalls
- Do not stack multiple equal-weight text lines: at small size they compete and the hook is lost. One dominant headline wins.
- A stroke drawn into the same mask as a gradient fill fuses the letters at widths around 12px — separate the masks or the word renders as a solid blob.
- Do not treat a refused image generator as a dead end: try the other generator, then compose from real frames — composing also guarantees the thumbnail matches the video's actual content.
- Verify the final PNG visually; a gradient-text bug can look fine in code but render as a merged block.
- A thumbnail cut from a frame of an earlier version can show a scene the delivered video no longer contains: re-check it against the current cut after every re-render, and re-send the pair.
- When the file attachment is refused on the workspace storage limit, do not retry the attach: give the absolute file path and name the one place to free space (Paramètres → Général), then continue the work.

## Verification
The 1280×720 PNG is read back at full resolution and at 320px: the hook is legible, letters are distinct, there is one focal point, and the file is delivered to the chat or its path given.
