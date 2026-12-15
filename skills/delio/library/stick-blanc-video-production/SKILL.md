---
name: stick-blanc-video-production
description: Plans and starts new videos for an existing Stick Blanc channel.
---
# Stick Blanc Video Production

Drives the Stick Blanc pipeline for a channel that already exists: reads its state, offers the next step, and hands each rendering step to the pack. It complements the imported stick-blanc pack SKILL.md (installed at $USERPROFILE/.agents/skills/stick-blanc), which stays the reference for pipeline steps, and it does not create channels.

## When to Use
- "fais moi une video", "nouvelle vidéo", "reprendre la vidéo", or any request to make a video for the Stick Blanc channel.

## Procedure
1. Set the paths. Interpreter: `$USERPROFILE/.stick-blanc/venv/Scripts/python.exe`. Pack folder: `$USERPROFILE/.agents/skills/stick-blanc`, script `scripts/chaine.py`. If either is missing, tell the user the pack must be installed and stop; do not guess an install.
2. Check channel state with:
   `PYTHONUTF8=1 PYTHONIOENCODING=utf-8 "$PY" "$SB/scripts/chaine.py" statut`
   Run it at the start of every session; never reuse an earlier result.
3. Read the saved defaults: `cat "$USERPROFILE/StickBlanc/ma-chaine.json"` (format, duration, voice, niche).
4. Ask the user what to do, as a short plain-text numbered list: resume a video that statut reports as unfinished, make a new video with the channel's hero, or create a new channel. Ask one question per turn.
5. For a new video, propose the saved defaults in one line and ask whether to keep them. Then ask for the topic: the user gives one, gives a finished script, or asks for 5 ideas in the channel's niche. Once the title is set, ask about the characters (the channel's recurring ones, or a new one with its role and whether it recurs) and the setting (one of the channel's usual settings, or another), one question per turn.
6. Create the video folder `$USERPROFILE/StickBlanc/videos/<NN>-<slug>/`, then write `script.md` (title and spoken text) and `video.json`. Build `video.json` from the pack's `modeles/video.exemple.json`, using the pack guides `PLANS.md`, `DECORS.md` and `PERSONNAGES.md`.
7. Verify the script with the pack's check command, and confirm the plan count, word count and duration match the script. A script of about 240 words runs about 70 s.
8. Generate the key-frame preview (planche) with the pack's command, then send it to the user with `mcp__agents__attach_file`. Ask whether to go on to the voice and final render.
9. Run the remaining steps as the stick-blanc pack SKILL.md describes: generate the voice, then the final render. After the render, mark the video terminée on the channel with the pack's chaine.py command, then attach the final mp4 to the chat with `mcp__agents__attach_file` and say in which folder it was saved (e.g. Téléchargements).
10. Finish with a publication package in the user's language: a video title matching the channel's hook template, a short description with a call to subscribe, and 4-5 hashtags in the channel's niche.
11. Answer the user in their own language.

## Pitfalls
- A bare `chaine.py` call failed in this environment while the call with `PYTHONUTF8=1 PYTHONIOENCODING=utf-8` returned the status. Always use the prefix on Windows, because the default encoding breaks the script's output.
- Offer to resume only the videos statut reports as unfinished, not ones inferred from earlier turns. Why: channel state changes between sessions.
- Do not state hero names, video counts or other channel facts from memory. Why: statut is the source of truth.
- Build the folder slug from the title without trailing hyphens. Why: a slug cut mid-word leaves a dangling `-` in the folder name.
- Tell the user to take the final mp4 from the folder it was rendered to, never via the chat preview's save button. Why: the preview's save does not give them the file.

## Verification
`statut` runs without error and lists the channel's hero and videos, the chosen next step matches an entry in that list, and a finished video shows as terminée with its mp4 attached to the chat.
