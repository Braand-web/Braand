---
name: youtube-explainer-script
description: Write timed voiceover scripts for YouTube explainer videos.
---

# YouTube Explainer Script

Writes a timed voiceover script for an explainer video that follows a screen recording, in the language the person writes in. It does not record audio, generate the voice, or edit the video. The voiceover it produces is edited into the video by the screen-recording-voiceover-montage skill.

## When to Use
- "donne-moi le script pour la voix off", "script d'explainer YouTube", "script pour ElevenLabs"
- "récupère le script de cette vidéo", "adapte cette vidéo pour notre produit"
- Any request for narration text for a screen recording, demo video, or reference video adaptation.

## Procedure
1. Measure the recording first: run `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1 <file>` on it, or ask the person for its length. Size the script from this number, not from a default length.
2. Set the word budget as duration in seconds x about 4 words per second for a French ElevenLabs voice. Step 4 replaces this guess with the measured rate of the chosen voice.
3. Plan timed blocks that follow the recording's moments in order. Label each block `**[m:ss - m:ss] Title**` and follow it with one paragraph to read aloud.
4. After the voice is generated, measure its length with ffprobe and compute the measured rate (words in the script / voice seconds). If it differs clearly from the budget, tell the person, since the voice length sets the final video length, and use the measured rate for the next script with that voice.
5. Output the full script as one block, then one line with the word count and estimated length.

### Adapting a Reference Video Script
1. When given a reference YouTube URL, download its audio with `uvx yt-dlp -x --audio-format mp3 -o "<id>.%(ext)s" "<url>"` and transcribe it with `mcp__agents__transcribe_audio` rather than relying only on YouTube's transcript UI.
2. Present the original timestamped script (and a translation if the person works in another language) so the pacing and beats are visible.
3. Before adapting the script to the person's product, check real product details via `mcp__agents__read_public_url` and workspace memory so every feature mentioned is factual.
4. Preserve the reference video's timed block pacing (`**[m:ss - m:ss] Title**`), then include a clean, unformatted text block ready to paste into ElevenLabs.

## Pitfalls
- Do not use a short default script for a long recording. A script far shorter than the recording leaves most of the video unexplained, so the narration must cover what is on screen.
- Do not size a French ElevenLabs script at 2.5 words per second: that voice runs about 4 words per second, so 2.5 leaves the narration about 40% short of the target. Measure the voice with ffprobe and resize the script when the measured rate differs.
- When the explainer covers work the assistant carried out, name Deliobot as the one doing it. The person wants Deliobot featured in their videos.
- Describe generated images only from a screenshot or file that was actually viewed. Descriptions of output not seen are invented.
- Write in the language the person writes in, and claim only what the recording shows. The script is read aloud as narration, so any unsupported claim goes on air.

## Verification
The word count divided by the measured speaking rate (or about 4 words per second for a French ElevenLabs voice before measuring) is close to the target duration, and any generated voice duration has been measured with ffprobe and reported.
