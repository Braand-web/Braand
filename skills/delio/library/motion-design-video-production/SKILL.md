---
name: motion-design-video-production
description: Produces a motion design video matching a supplied reference clip.
---

# Produce a Motion Design Video From a Reference

Analyzes a reference MP4 (duration, resolution, extracted frames), rebuilds an equivalent produced film — interface demo, text card with colored keywords, final logo card — with an original soundtrack and sound effects synced to the animations. It does not copy the reference's audio track, copy or logos.

## When to Use

- 'je veux une video en motion design comme la référence', or a VIDEO REFERENCE folder containing an MP4
- 'utilise ma voix' — the person supplies a voice track (MP3) and wants the film synchronized to it
- 'ajoute du son / des effets sonores' on an already rendered video

## Procedure

1. Find the reference (search Downloads, Desktop, Documents and the task workspace), then measure it: `ffprobe -v error -show_entries format=duration,size` for duration and size, plus stream info for resolution and fps.
2. Check earlier task workspaces for reusable work before redoing any of it: reference analysis, extracted frames, prepared Python environments (Whisper, render dependencies), and previous audio beds (ffprobe their duration first — a short bed does not cover a longer film).
3. Extract frames spread over the timeline (`ffmpeg -i ref.mp4 ref_frames/f_%02d.jpg`) and read several of them to map the film's beats and the visual style: gradient background, animated UI list, text card with keywords in the accent color, final logo card.
4. Build the project in the task workspace, keeping the reference's duration, structure and rhythm as the target. The person's format request overrides the reference's dimensions: 'la video doit etre au format short' means vertical 1080×1920, not the reference's 16:9 — only the duration, rhythm and style carry over from the reference.
5. Audio: do not reuse the reference's music or voice track — it is another product's soundtrack. Generate an original music bed in the same spirit. Online music generation services may refuse the request; fall back to local synthetic generation (music bed plus clicks, whooshes, notifications, and an impact hit on the logo reveal) instead of retrying the online service.
6. Content corrections from the person (remove or change on-screen text) are made in the editable project, then the video is re-rendered — never patched in the exported MP4 only.
7. Mix to stereo and verify the export with ffprobe before delivering: resolution, fps and duration unchanged from the target, an AAC 48 kHz stereo track, no silence and no black frames, and measured levels near a −15 dB average with peaks under −1 dB.
8. Deliver the MP4 and keep the editable project alongside it so later edits (audio, text, effects) do not require a rebuild from scratch.

## Voice Track (supplied voice)

When the film must follow the person's own voice instead of the reference's timeline:

1. Measure the voice with `ffprobe` — its duration becomes the film's duration, and scene beats are keyed to the voice, not to the reference's timeline.
2. Transcribe with word-level timings before mapping scenes (a small transcribe script in the project folder). Prefer the built-in transcription tool; if the service refuses the request (403), run faster-whisper locally in the project's Python env with `HF_HUB_OFFLINE=1`.
3. If faster-whisper fails to decode the audio (PyAV version mismatch — `pip install -U av` can pull a major version whose API no longer matches), do not fight the package: decode the audio to WAV with ffmpeg yourself and pass the samples directly to the model.
4. Model acquisition, in order: check `~/.cache/huggingface/hub` for an already-downloaded model; download into a project-local folder (e.g. `model_small/`) rather than the shared cache when other sessions may run at the same time — concurrent downloads into the shared cache corrupt the snapshot, and a corrupted snapshot must be deleted and re-fetched once, cleanly; run the download as a background process with resume-on-interrupt (retry loop resuming partial files), since it can exceed a single command timeout; resume an incomplete snapshot with `curl -sL -C -` instead of restarting; when the Hugging Face CDN does not resolve while other network calls pass, fetch the model files from the hf-mirror.com mirror into the snapshot folder; if the download is very slow, switch to a lighter model (base instead of small) rather than blocking production.
5. Map the film's scenes onto the transcribed beats following the reference's structure (hook → limits → reveal → capabilities → offer → countdown → CTA), stretching each scene to its voice window.

## Pitfalls

- Never ship the reference video's audio track. Why: it belongs to another product; an original bed in the same spirit is expected, and this was the stated reason when questioned.
- When the person asks for an edit after delivery, change the project and re-render. Why: edits made only on the exported file diverge from the editable source.
- Do not block on a refused online service request (audio generation, transcription). Why: each has a local fallback that produces the complete result without waiting on a third-party service — retrying the service costs turns for nothing.
- A reused audio bed from a previous project may be far shorter than the new film; ffprobe it before deciding to reuse.
- Write multi-line Python as a script file in the project, not as inline `python -c`. Why: on the Windows console, quoting and encoding of long inline code break easily and cost a retry each time; a script file runs identically on every relaunch.
- Render speed (frame-by-frame PIL compositing) can be slow (~0.2 s/frame); plan to run the final render as a background process once scenes are confirmed, and validate style on a few test frames first rather than a full render.

## Verification

- ffprobe on the delivered MP4 shows the target resolution/fps/duration and a stereo AAC track, and the measured audio levels are in the expected range with no silent stretches.
