---
name: motion-design-explainer-video
description: Create motion design explainer videos using hyperframes.
---

# Motion Design Explainer Video

Creates a motion design explainer video (animated text, graphics, voiceover, music) using the hyperframes tool. It assumes a script already exists (use youtube-explainer-script to write one) and focuses on assembling visual scenes, integrating audio, and rendering the final MP4. It does not generate images (use browser-ai-image-generation for that) or publish the video (use youtube-video-publishing).

## When to Use
- 'create a motion design video', 'fais une vidéo motion design'
- 'animated explainer video', 'vidéo explainer animée'
- Any request for a motion graphics video with voiceover and background music.

## Procedure
1. Create a project directory in the task workspace for all assets.
2. Build scenes as individual components with text, logos, and graphics. Organize them in the order they should appear.
3. Prepare a voiceover audio file (MP3) that matches the script and timing. Use youtube-explainer-script to create the script first.
4. Add background music that fits the video's mood and length.
5. Place all assets (scene files, voiceover.mp3, music.mp3) in the project directory.
6. From the project directory, run: `npx --yes hyperframes@0.9.102 render --quality looks -o output.mp4`. This triggers the render with good quality at reasonable file size.
7. Check free disk space before rendering. Hyperframes needs at least 1-2 GB for temporary files. Use `df -h` (Linux/macOS) or `Get-PSDrive C | Select-Object Free` (Windows) to verify, and free up space if needed.
8. To free space quickly on Windows, run: `npm cache clean --force 2>&1 | tail -1` for npm cache, `python3 -m pip cache purge 2>&1 | tail -1` for pip cache, and remove old Playwright browser runtimes with `rm -rf "$HOME/AppData/Local/ms-playwright/chromium-<version>"` for versions not in use.
9. Monitor the render. If it fails, check the error output. Disk space issues typically fail early.
10. Verify the output file: confirm it exists and is not empty, check duration with `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1 output.mp4`, and extract preview frames at key timestamps with `ffmpeg -ss <seconds> -i output.mp4 -frames:v 1 preview_<t>.jpg`.
11. Send the final MP4 with `mcp__agents__attach_file` and report duration, resolution, and size.

## Pitfalls
- Hyperframes rendering requires substantial free disk space for temporary files. A render with less than 1 GB free will likely fail. Free up space by removing old caches (npm, pip), temporary files, or unused browser runtimes (Playwright) before retrying.
- Spot-check scenes before full rendering. Once rendering begins, any changes to scenes require a complete re-render.
- Use `--quality looks` for a good balance of quality and file size. A 2-minute 1080p video typically produces a ~10 MB file.
- If the render hangs or fails silently, it may be waiting for disk space to free up. Check disk space and clean up before retrying.

## Verification
The output MP4 has the expected duration, plays correctly, shows all scenes with readable text and graphics, includes the voiceover and music synchronized properly, and meets the requested resolution (typically 1920x1080). Preview frames at multiple timestamps confirm visual quality and synchronization.