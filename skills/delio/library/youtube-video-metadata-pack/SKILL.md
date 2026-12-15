---
name: youtube-video-metadata-pack
description: Writes YouTube title, description, chapters, tags and hashtags.
---
# YouTube Video Metadata Pack

Produces the full publication pack for a finished video — recommended title plus alternatives, description with chapter timestamps, tags, hashtags and upload settings — as copy-paste blocks. It does not upload the video and does not design the thumbnail (see youtube-thumbnail-composition).

## When to Use
- « donne moi tout : titre, description, tags… », « le pack de publication », « la description et les chapitres ».
- Right after delivering a finished video or a thumbnail, before the person publishes.

## Procedure
1. Read the delivered cut's real structure first: the script file and the subtitle/timing file of the current version. Chapter timings come from the version actually delivered, not from memory or from an earlier version.
2. Extract the section start times from the subtitle or timing file with a small script/grep, convert them to `m:ss`, and keep them in playback order.
3. Write the title: one recommended title with its character count (keep it ≤60 so it is not truncated on mobile) followed by 6-8 alternatives, each with its own count. Build it around the strongest concrete number or promise that is actually shown in the video.
4. Write the description as copy-paste text: a 2-3 sentence hook with the real figures from the video, a call-to-action line with the link, the chapter list, an « au programme » bullet list, a one-line teaser of the next episode, and 3 closing hashtags. The first two lines must stand on their own — they are all that shows before « plus ».
5. Chapters: first entry at `0:00`, at least three entries, chronological, each one landing on the scene it names (a 5-10 s teaser at the head of the video gets its own chapter).
6. Tags: one comma-separated list, counted and kept ≤500 characters, mixing the exact topic keywords, the product/tool names and the niche audience terms.
7. Hashtags: state the 3 that display above the title and give 2-3 alternatives.
8. List the upload settings: category, audience (not made for kids), language, visibility, playlist, end screen, and which file is the thumbnail (1280×720).
9. Deliver each field in its own code block with its character count, in the user's language.

## Pitfalls
- Reusing chapter timings from an earlier cut misplaces every chapter: a tightened montage shifts the whole timeline, so recompute from the delivered file each time.
- A title over ~60 characters is cut off on mobile — give the count next to each option and keep the recommended one inside the limit.
- Tags over 500 characters are rejected by YouTube: count them before delivering.
- Chapters must start at 0:00 and be in ascending order or YouTube ignores the whole block.
- If the person also asks to publish and the YouTube API answers 403 quotaExceeded, the daily quota is spent; do not retry the same call — deliver the pack for manual upload or continue in YouTube Studio in the integrated browser, and say which one you are doing.
- Before any publishing step, confirm which channel is active in Studio: several Google accounts can be connected, and a video sent to the wrong channel has to be deleted rather than edited.

## Verification
The recommended title is ≤60 characters and the tag list ≤500, every chapter timestamp falls inside the delivered video's duration in ascending order, and each field is pasted-ready in its own block.
