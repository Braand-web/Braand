---
name: media-file-organization
description: Sort movies and episodes on a drive so alphabetical order matches watch order, and report missing episodes.
---
# Media File Organization
Organize movie and episode files on a drive (USB or internal) by renaming them in place with zero-padded season/episode numbers, and compare what is on the drive against real series episode counts to list what is missing. Does not move files into new folders when the person asked for in-place ordering, and does not download or delete media.

## When to Use
- "range les films et épisodes sur le lecteur D:", "mets les épisodes en ordre sur ma clé USB".
- Requests to rename media files so they sort in watch order.
- Requests to check which episodes of a series are missing from the drive ("en sachant les différents épisodes d'une série").

## Procedure
1. List the drive contents first: `ls -la /d/` (Git Bash maps `D:` to `/d/`), filtering out `System Volume Information`. Count media files with `ls -1 /d/*.mp4 /d/*.mkv /d/*.avi 2>/dev/null | wc -l` so the person sees how many files are affected before anything is renamed.
2. Rename in place, creating no folders — when the person asks for ordering "sans créer de nouveau dossier", a flat sorted listing is the deliverable.
3. Use a Python script (`python - <<'EOF'`) that walks the drive and rewrites only the season/episode number and a duplicate suffix, leaving the rest of the filename untouched. Zero-pad both season and episode to 2 digits (`S02E01`, `S10`) so alphabetical order equals watch order; check the series' real season/episode totals first (web search) to confirm 2 digits suffices before applying.
4. Verify with a final `ls -1 /d/ | grep -iv "system volume"` and report per series: what was renamed, what was left unchanged (movies), and that the listing now sorts in watch order.
5. For a missing-episode check, web search the total episode count of each series/season on the drive, compare against the files present, and report a table (Série, Saison, Épisodes au total, Sur D:, Il manque) with the count of episodes held vs. total.

## Pitfalls
- Do not renumber with chained `sed -E` pipelines, because zero-padding breaks across expressions (S10 becomes S010, and S2E10 still sorts before S2E2); one Python script with targeted `re.sub` on only the S/E number is reliable.
- Do not remove a ` (1)` suffix from a filename before checking no other file is the true duplicate, because the suffix can be the only marker of an episode that exists once.
- Do not renumber after learning the real episode totals when 2 digits already covers every season and episode count, because the existing scheme still sorts correctly.
- Filter out `System Volume Information` from listings and counts, because the drive's system folder is not a media file.

## Verification
The final listing shows episodes sorted in watch order (E01 before E10, earlier seasons before later ones), the file count matches the starting count, and the missing-episode table's totals match the web-checked episode counts.
