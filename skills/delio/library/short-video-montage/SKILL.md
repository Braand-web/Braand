---
name: short-video-montage
description: Create short video edits: motion design and sound effects.
---

# Short Video Montage

Produces quick, short edits from an attached source clip: no voiceover, smooth transitions, motion design on selected elements, and a sound-effects bed. Does NOT produce voice-driven stick-blanc videos (see stick-blanc-video-workflow) or long product presentation videos built from source repos and UI captures (see hyperframes-motion-video).

## When to Use

- « fais un petit montage vidéo », « montage vidéo sans voix off »
- « ajoute du motion design pour certains éléments, tout fluide et avec des effets sonores »
- « fais cela rapidement » together with an attached mp4 source clip

## Procedure

1. Inspect the attached clip first: use `ffprobe` for duration, resolution, aspect ratio, and whether an audio track exists. Pick the segments to keep.
2. Fix the deliverable shape from the request: short length, 9:16 for short-form, no voiceover, motion design on selected elements only, sound effects on top.
3. Assemble the edit in code: cut to the chosen highlights, join shots with smooth crossfades so there are no hard cuts or black frames, and animate text and bars over selected segments.
4. Build the sound-effects bed. Try the audio generation service first; if it refuses, synthesize the effects locally with ffmpeg (whooshes, clicks, a soft continuous pulse) and lay them under the whole edit so the audio stays continuous.
5. Keep scope tight and production fast — « petit » and « rapidement » mean a clean short cut beats an elaborate multi-scene build.
6. Verify the result (see Verification), then attach the finished MP4 with its full path.

## Pitfalls

- Always plan a local sound-effects fallback: audio generation services may refuse, so synthesize the bed locally instead of delivering silence.
- Avoid black frames at shot boundaries — crossfade the joins and check the transition frames.
- Keep one continuous audio bed across the whole edit, not just isolated effects.
- Keep closing text (phone numbers, handles) large and readable through the final frame.
- Do not expand a « petit montage » into a long production; speed is part of the request.

## Verification

`ffprobe` confirms the requested short duration and 9:16 frame; scrubbing the edit shows no black frames, continuous audio, and readable end text.
