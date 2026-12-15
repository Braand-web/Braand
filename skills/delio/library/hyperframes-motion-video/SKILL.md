---
name: hyperframes-motion-video
description: Create motion design presentation videos with HyperFrames.
---

# HyperFrames Motion Video Production

Produces high-end motion design presentation videos using the HyperFrames framework, importing real UI captures and brand assets from source repositories. Does NOT handle stick-blanc style videos (see stick-blanc-video-workflow).

## When to Use

- « crée une vidéo de présentation en motion design »
- « importe et crée une vraie video de presentation haut de gamme »
- Requests for product presentation videos with animations and real UI elements

## Procedure

1. Clone the source repository to access official brand assets (logos, mascots, 3D renders, UI screenshots) and product information from README.
2. Verify prerequisites: `node --version 2>&1; npx --version 2>&1; ffmpeg -version 2>&1 | head -1`
3. Set HyperFrames path: `SKILLS="/c/Users/Braand/AppData/Local/Programs/opendeliobot/resources/skills/hyperframes"`
4. Initialize project and copy real assets (mascots, icons, UI captures) into the workspace.
5. Select compelling real UI captures for proof points (automation lines, agent profiles, model selectors).
6. Write storyline focusing on real product features and create HTML scene compositions.
7. Generate background music:
   - Attempt: music generation service
   - Fallback: use ffmpeg to create a simple professional track (soft pulses at 105 BPM, minor key progression, fade-out)
8. Verify project: `SKILLS="/c/Users/Braand/AppData/Local/Programs/opendeliobot/resources/skills/hyperframes" && node /c/Users/Braand/AppData/Local/Programs/opendeliobot/resources/skills/hyperframes/hyperframes/scripts/plugin-cli.mjs check`
9. Fix all warnings (text alignment, framing, duplicates) by editing HTML compositions.
10. Render in background: `SKILLS="/c/Users/Braand/AppData/Local/Programs/opendeliobot/resources/skills/hyperframes" && node /c/Users/Braand/AppData/Local/Programs/opendeliobot/resources/skills/hyperframes/hyperframes/scripts/plugin-cli.mjs render --quality delivery -o out/output.mp4`
11. Verify output: `ffprobe -v error -show_entries format=duration,size -of json`

## Pitfalls

- Music generation services may refuse requests (403 errors) — always implement an ffmpeg fallback with a simple professional soundtrack.
- Real UI captures must be accurately positioned — verify each capture's coordinates before final render.
- Run full project check before rendering — text alignment and duplicate elements are common issues that waste render time.
- Start long renders in background with `tools.process.start` and monitor with `tools.process.output`.
- Check free disk space before rendering (`df -h /c`) — a multi-minute render fails at the end if space is insufficient.
- After failed renders, clean up partial output files in the out/ directory before retrying.

## Verification

Project check returns 0 errors and 0 warnings, ffprobe confirms correct duration and file size, and the final MP4 contains both video and audio tracks without artifacts.