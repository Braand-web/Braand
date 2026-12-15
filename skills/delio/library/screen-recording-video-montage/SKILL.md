---
name: screen-recording-video-montage
description: Turn screen recordings into a polished short montage.
---

# Screen Recording Video Montage

Assembles several screen recordings into one short, professional-looking montage with cuts, speed changes, music, sound effects and light motion design. It does not add voiceover unless asked, and it removes unwanted on-screen UI (such as a CMD/terminal window) rather than leaving it in.

## When to Use

- "montage pro de ces enregistrements" / "fais un montage propre avec effets sonores"
- "accélère légèrement les enregistrements sauf la vidéo verticale"
- "supprime toute partie où apparaît la fenêtre CMD"
- Any request to edit, trim, speed up or polish screen recordings into a single short video.

## Procedure

1. **Inventory inputs.** Use shell to list the files and get each clip's duration and orientation (ffmpeg/ffprobe). Record the length of every clip and whether it is horizontal or vertical.
2. **Locate unwanted segments.** Extract representative frames from each clip and view them with read. Note the exact timestamps where unwanted UI (e.g. a CMD window) appears, plus the in/out points of the useful scenes.
3. **Plan the cut list.** Write cut points per clip and keep the assembled result under the requested target length. Apply speed changes only to the clips the person designated; leave the others at normal speed.
4. **Write the assembly script.** Use write/edit to build the media-processing script (cut, concat, speed, audio). Iterate on the script with edit rather than retyping it.
5. **Add polish.** Add a subtle music bed, sound effects on transitions, and animated title cards / motion design. Keep it clean and professional, with no voiceover by default.
6. **Render and review.** Run the script via shell, then inspect the output — frames and total duration — before declaring the job done.

## Pitfalls

- Apply speed changes only to the clips explicitly designated; do not apply them globally, because clips of different orientations/roles must keep their own timing.
- Verify every cut boundary against the extracted frames so unwanted UI is fully removed, not merely trimmed at the edges.
- Keep the music bed subtle under a "pro" montage so it does not overpower the content.
- Do not add voiceover unless the person asks for it.

## Verification

- Final duration is within the requested target, and spot-checked frames at every cut boundary show no unwanted UI.
