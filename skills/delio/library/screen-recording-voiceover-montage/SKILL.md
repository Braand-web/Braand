---
name: screen-recording-voiceover-montage
description: Edit screen recordings to a voiceover with variable speed.
---

# Screen Recording Voiceover Montage

Builds a finished explainer video from a screen recording and a voiceover audio file: the screen is sped up in segments so it fits the narration, the narration is the only audio, and fades open and close the video. It does not write the script or generate the voice, and it burns no subtitles unless the person asks for them.

## When to Use
- 'monte ma video avec la voix off', 'fais le montage de l'enregistrement ecran'
- 'rends le montage plus dynamique', 'synchronise la voix sur ma video'
- Any request to combine a narration audio file with a screen capture video.

## Procedure
1. Get both inputs: the voiceover audio (mp3 from ElevenLabs) and the screen recording (mp4). Note their attachment paths, or ask for the paths.
2. Measure both durations with `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1 <file>` on each file.
3. Copy both files into the task workspace folder with Bash `cp`, and run every ffmpeg command from that folder.
4. Find the static stretches with ffmpeg's `freezedetect` filter, for example `ffmpeg -i screen_recording.mp4 -vf freezedetect=n=-60dB:d=1 -f null -`, and read the freeze start and end times from its stderr log. Treat every other stretch as active (typing, clicks, results appearing).
5. Write a small Python script with the Write tool that builds the segment list and speeds, run it with Bash, and read its output. Keep active stretches at about 1.2x. Solve the static speed so the output equals the voiceover: static_speed = static_total / (voice_duration - active_total / 1.2). Each segment gets `setpts=PTS/<speed>`.
6. Cut each segment with Bash `ffmpeg -ss <start> -to <end> -i screen_recording.mp4 -an -vf setpts=PTS/<speed> seg_<n>.mp4`. List the segments in `concat_list.txt` as `file 'seg_<n>.mp4'` lines, then join them with `ffmpeg -f concat -safe 0 -i concat_list.txt -c copy concat_video.mp4`. Keep the cuts hard, with no crossfade between segments.
7. Mux the voiceover and add fades in one command: `ffmpeg -y -i concat_video.mp4 -i voice.mp3 -map 0:v -map 1:a -vf 'fade=t=in:st=0:d=1,fade=t=out:st=<voice_duration-1>:d=1,scale=1920:1080' -af 'afade=t=in:st=0:d=1,afade=t=out:st=<voice_duration-1>:d=1' -c:v libx264 -c:a aac -shortest explainer_dynamic.mp4`.
8. Check that the output file exists and is not empty, then run ffprobe on it for its duration. Extract a frame at 2 s and one mid-video with `ffmpeg -ss <t> -i explainer_dynamic.mp4 -frames:v 1 <preview>.jpg`, then read both previews with the Read tool.
9. Send the file with `mcp__agents__attach_file`, then reply with the final duration, resolution, the speed range used, and the list of changes.

### Subtitles (only when the person asks)
1. Copy the voiceover into the workspace (see Pitfalls), then transcribe it with `mcp__agents__transcribe_audio` and read the segments it reports.
2. Write a Python script with the Write tool that converts the segments into an `.srt` file, run it with Bash, and read the SRT before rendering.
3. In the step 7 render, append `,subtitles=<name>.srt` to the video filter chain, passing the file by its relative name.

## Pitfalls
- The voiceover sets the final length. Speed the screen recording to match it rather than trimming the narration, because the narration carries the explanation.
- Do not speed the whole recording by one uniform factor. It moves dead time and real action at the same pace; the static/active split keeps the action readable and skips waiting. Use a uniform factor only when freezedetect finds no static stretch.
- Do not burn subtitles unless the person asks for them. They cover the on-screen text. To remove subtitles already burned, re-run only the step 7 render without the `subtitles=` entry; the segments and concat video stay as they are.
- If the solved static speed comes out below 1x, the voiceover is longer than the recording can fill: set the active speed to 1x and recompute. If the static speed is still below 1x, slow the whole recording uniformly to the voiceover length.
- Transcription mishears brand and product names. Check the SRT for the product name and fix misheard words before burning subtitles.
- Transcribing an attachment path directly can fail. Copy the file into the task workspace first, as in step 3.
- Drop the recording's own audio (clicks, typing) so only the narration is heard, unless the person asks to keep it.
- On Windows, run ffmpeg from the workspace folder and pass the SRT by relative filename, so the drive colon does not break the `subtitles=` filter.

## Verification
The output duration equals the voiceover duration within about one second, the segment lengths divided by their speeds add up to the voiceover length, and the preview frames show readable on-screen content with no subtitles.
