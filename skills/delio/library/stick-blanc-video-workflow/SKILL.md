---
name: stick-blanc-video-workflow
description: Produces a new stick-blanc video for an existing channel, from status check to script approval, then voice and render.
---

# Stick Blanc Video Workflow

Drives one video production for the person's existing stick-blanc channel end to end: verify the channel, pick a topic, create the video entry, write the script, wait for approval before drawing, then generate the voice and render after the planche is approved. It complements the imported `stick-blanc` skill (read-only) with the concrete runtime commands and this person's channel conventions.

## When to Use

- « fais une vidéo », « nouvelle vidéo », « reprends », « suite de la vidéo », « nouvelle chaîne »
- A `stick-blanc-*.zip` attachment is provided with the request

## Procedure

1. Load the imported `stick-blanc` skill first. If a zip was attached, list its contents before touching the installed setup.
2. Confirm the runtime exists before anything else: venv python at `/c/Users/Braand/.stick-blanc/venv/Scripts/python.exe` and channel scripts at `/c/Users/Braand/.agents/skills/stick-blanc/scripts/`.
3. Read channel state with:
   `PYTHONIOENCODING=utf-8 "/c/Users/Braand/.stick-blanc/venv/Scripts/python.exe" "/c/Users/Braand/.agents/skills/stick-blanc/scripts/chaine.py" statut`
   Prefix EVERY python call in this workflow with `PYTHONIOENCODING=utf-8`; the scripts print accented French that garbles without it.
4. If the channel exists, reuse its stored settings from `C:\Users\Braand\StickBlanc\ma-chaine.json` (format 9:16, duration, voice, hero, niche) instead of re-asking. Only proceed to a new video if `statut` shows no video in progress.
5. The only blocking question is the topic. Offer: (1) five ideas, (2) the person's own topic, (3) a script they already have. If the answer is just « vas-y », default to option 1.
6. For option 1, read `guides/QUESTIONS.md` and `guides/SCRIPTS-VIRAUX.md` first, then propose 5 ideas using the channel's proven templates (Ce qui arrive si…, Types de personnes, Pourquoi personne ne te dit, Avant/après, Classement), excluding topics of videos already listed by `statut`. Number the ideas and ask for a single number back.
7. Create the video entry: `chaine.py nouvelle "<titre>"`. Then immediately check the folder created under `C:\Users\Braand\StickBlanc\videos/` — the title becomes the folder slug, so fix any spelling error right away with `mv` and re-read `etape.json` to confirm the rename took.
8. Write the full script sized to the channel duration (about 260 words for 80 s), using the chosen template's structure and hook. Name the characters (hero plus recurring side characters, with how they appear) and the décors per segment.
9. Present the script and ask « ok » or corrections. Do NOT start drawings before an explicit « ok ».
10. After script approval, draw the plans into `video.json`, run the automatic plan check, generate the planche of key images, and attach the planche image to the conversation for approval. Wait for an explicit « ok » before voice and render.
11. After planche approval, generate the voice, then render, both from the video folder with the venv python and `PYTHONIOENCODING=utf-8` (the render takes several minutes — start it in the background with `tools.process.start` and follow it with `tools.process.output`).
12. Check free disk space BEFORE starting the render: `df -h /c`. If free space is small, clean first (see Pitfalls) instead of discovering it at the end of a several-minute render.

## Pitfalls

- Always set `PYTHONIOENCODING=utf-8` on every python invocation, including inline `-c` scripts; French output is unreadable otherwise.
- Proofread the title BEFORE `chaine.py nouvelle`: a typo is baked into the video folder's slug and forces a `mv` rename plus an `etape.json` re-check afterwards.
- Do not propose ideas from memory — read the guides first so every proposal maps to a template the channel already uses, and skip topics already covered by earlier videos.
- Never re-ask format, voice, hero or niche once `ma-chaine.json` exists; reuse them.
- Render with enough free space on C: — a render that runs out of disk fails only at the very end, after the full wait, and leaves a partial `video.mp4` (tens of MB) in the video folder that eats the very space you need for the retry.
- After a failed or interrupted render, delete the partial `video.mp4` in the video folder before retrying, and clear stale `*.tmp` files in `/c/Users/Braand/AppData/Local/Temp` (old cached screenshots) — but only ones from before today.

## Verification

`chaine.py statut` lists the new video with the correctly spelled slug, the output is free of encoding artifacts, the conversation stops at each approval point (script, then planche), and the render finishes without « espace disque insuffisant ».
