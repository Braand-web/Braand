---
name: motion-design-promo-video
description: Builds high-end motion design promo videos with voice-over and subtitles.
---
# Motion Design Promo Video

Produces a polished product presentation video (16:9, ~25 s to 1+ min) from a code-written motion composition rendered with HyperFrames: exact brand copy, real product captures, voice-over, subtitles synced to the voice and sound effects. It does not use AI image/video generation for the product visuals and does not publish the video to YouTube. Use the user's ElevenLabs key for the voice when they provide it; local TTS is only the fallback.

## When to Use
- « crée une vidéo de présentation haut de gamme pour X en motion design »
- « make a promo / product presentation video » — any short branded motion-design video with voice-over.
- « je veux une vidéo au moins 1 min / plus longue » — longer presentation videos; scale scenes and effects to the duration.
- « la voix n'est pas bonne, utilise ma clé ElevenLabs », « dynamise encore la vidéo » — rework the voice and add motion.
- When exact copy, prices and logo must match the real product rather than an improvised script.

## Procedure
1. State the format in one line (16:9, target duration, motion design, exact text/colours/logo, voice-over if tools allow), then read the codebase and design guides for the exact copy, prices, palette and logo asset before writing anything. Honor a requested minimum duration (e.g. ≥ 1 min) by planning enough scenes.
2. Choose the CODE route: scaffold a HyperFrames project in the task workspace and write the composition (config + scene files) instead of using an AI video generator, so text, price and logo are exact.
3. Generate voice-over and music first. Prefer the user's ElevenLabs key, read from saved local config, for a natural French voice — never echo the key into chat or files. If the audio generation service rejects the request (e.g. 403), retry once with different settings, then fall back to local Windows TTS — a French voice such as Hortense — plus animated subtitles and built-in sound effects instead of music.
4. Get real product visuals: briefly recreate a real payment link/checkout in the live app, capture the page image, then delete the test account afterwards so no test data is left behind.
5. Synthesise the voice-over, measure its exact duration and timings, and size the composition to the voice (e.g. 26.5 s of voice → 27 s of video; a full script → a 64 s video). Place subtitles and scene changes on the spoken words using those timings.
6. Build the composition in short scenes: the hook, the pain removed, the real checkout capture, the exact fee calculation, the reach figures, and an end card with the logo and URL. Leave each subtitle on screen long enough to read. For longer videos, plan more scenes (e.g. 9) and sustain motion with a progress bar, animated counters (reach figures, fee math), camera drift on the real capture, and sound effects on highlights.
7. Run the project's check/validate command before rendering; fix every error and quality warning — title visible from the first frame, readable text sizes, enough display time for the price — and inspect keyframe images after each fix.
8. Render in 1080p. If the renderer cannot find Chrome on PATH, locate the installed browser and pass its explicit path, then rerun.
9. Verify the output: duration, 1920×1080/30, audio present, no black frames, audio peak level. Attach the file with mcp_agents.attach_file and give the editable project path. If the attach is refused on the workspace storage limit, deliver the absolute path instead (see Pitfalls).

## Pitfalls
- Use the code route for exact copy, prices and logo: an AI video generator cannot guarantee the product's real figures and will invent text.
- Prefer the user's ElevenLabs key for the voice when they have one — it sounds more natural than local TTS; do not default to the local voice when a key is available, and never print the key in chat or files.
- If a voice or music service refuses the request, do not block — retry once, then fall back to local Windows TTS with animated subtitles and sound effects, and tell the user there is no background music.
- Write amounts in the voice-over script as full words with the currency name spelled out ("mille cinq cents francs", not "1 500 FCFA"): TTS spells abbreviations like FCFA letter by letter, which ruins the spoken line.
- Sync subtitles to measured voice timings, not guessed durations: late subtitle entries and a too-short price display are the quality warnings a validator flags.
- A longer video must stay dynamic: add a progress bar, animated counters and camera movement across scenes rather than padding a short composition to reach the duration.
- Capture real product screens through a temporary real link and delete the test account afterwards: a fabricated checkout looks wrong and leftover test data pollutes production.
- A renderer that cannot find Chrome is a PATH problem, not a broken renderer: find the installed browser and pass its path explicitly instead of abandoning the render.
- Inspect keyframes before the final render: a composition that validates clean can still have late text entries or an undersized end logo.
- When the file attachment is refused on the workspace storage limit, do not retry the attach: give the absolute file path and name the one place to free space (Settings → General), then continue the work.
- Treat YouTube channel setup, SEO and publishing as a separate downstream task: hand off to the YouTube channel/metadata/thumbnail skills rather than assuming video production covers publication, because the user commonly requests it as the next step.

## Verification
The rendered file plays without black frames, has audio, matches the intended duration (including a requested minimum) and 1080p resolution, and its copy matches the brand's exact text and prices; if the attach is refused, the absolute path is delivered with the storage-fix instruction.
