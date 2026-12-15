---
name: screen-recording-tutorial-video
description: Builds a dynamic YouTube tutorial video from a screen recording.
---
# Screen Recording Tutorial Video

Turns a screen recording of a session into a dynamic 16:9 YouTube tutorial video with voice-over, subtitles and background pad, styled on a reference video the user supplies. It does not make Stick Blanc shorts (see stick-blanc-video-production) and does not publish; the user posts the result themselves.

## When to Use
- "je veux créer une vidéo pour ma chaîne YouTube" with a screen recording attached or in Downloads/Videos.
- "une seule vidéo", "montage dynamique", "voix off", "une vidéo tuto au format YouTube pas un short".

## Procedure
1. Confirm the brief in the user's language before building: one single final video, 16:9 YouTube format (never a Short unless said), dynamic montage, voice-over (they may send an ElevenLabs key and name a voice), and a script written on what their capture actually shows. Ask one question per turn.
2. Analyze the reference video: extract a frame sheet with ffmpeg and read it, and get its script from YouTube's "Show transcript" button via the browser tools (mcp_browser open/snapshot/click/get_text). Do not rely on transcription services or local Whisper; try them only if the browser route fails.
3. Locate the user's recording (Downloads, Videos/Captures, Videos/Enregistrements d'écran) and check duration and resolution with `ffprobe -v error -show_entries format=duration -of default=nw=1`. Confirm with the user that it is the right recording before building on it, and skim its frames first: a wrong or outdated recording is a common mistake.
4. Watch the recording yourself: extract one frame every ~20 s into contact sheets and read all of them, plus the result videos shown in it. Never write the script from the user's summary or ask them to describe the capture; they expect you to view it and derive the script.
5. Write the script following the recording minute by minute and the reference video's structure (hook with numbers, steps in capture order, result early, CTA). Attach it with `mcp_agents.attach_file` and get approval before voice and montage.
6. Generate the voice with ElevenLabs, one request per script section. On a free-plan account: default voices work via the API; library voices return 402 even after being added to "My voices". Pick the closest default voice and tell the user they can upgrade to get the requested one, then only the voice track would be regenerated. Keep section timing (including pauses) as the target durations for the montage.
7. Background music: the music-generation tool can 403 and ElevenLabs music is paywalled. Fallback: synthesize a discrete dark pad with ffmpeg and mix it under the voice, or ask the user for a royalty-free file and mix it in without redoing the edit.
8. Build the montage with a Python script driving ffmpeg in the task workspace: cut segments, speed up filler parts, zooms on key moments, concat, then mix voice + pad, burn subtitles (ASS via the subtitles filter) and step titles. If no assembly skill exists in the library, keep segments and audio as separate stages so failures do not force a full rebuild.
9. Verify the render: ffprobe duration/resolution/streams, a contact-sheet read, black-frame and silence detection. Fix and re-run only the failing stage, then attach the final mp4 with `mcp_agents.attach_file` and give a publication package (title, description, hashtags).

## Pitfalls
- Screen-capture clips may have no audio stream; inject `anullsrc` silence as their audio before any audio filter or mix, or the filtergraph fails.
- `atempo` accepts at most 2.0 per stage; for 3x speed chain two atempo stages.
- A voice stream consumed by two filters (compressor and mix) fails the graph; duplicate it with `asplit` and feed each consumer its own branch.
- If the assembled video is shorter than the voice, the inter-section pauses were left out of the segment durations; include each section's pause in its target duration.
- ASS color tags that wrap across a line in cue text render as raw text on screen; strip tags with a multiline regex and ship clean white subtitles.
- Never render an API key from the chat into a file the user did not ask for or quote it back; use it in the request only.

## Verification
Final mp4 passes ffprobe (expected duration and 1920x1080), black-frame and silence checks return nothing, the contact sheet shows clean subtitles and step titles, and the mp4 is attached to the chat.