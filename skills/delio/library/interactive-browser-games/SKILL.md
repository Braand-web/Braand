---
name: interactive-browser-games
description: Build and preview playable HTML5 and WebGL games.
---
# Interactive Browser Games
Build self-contained, immediately playable 2D and 3D web games with interactive inline preview and downloadable source packaging. Does not build native desktop binaries or multiplayer games requiring dedicated backends.

## When to Use
- Requests to create a game ("crée un jeu vidéo", "fais un jeu").
- Requests for 2D arcade games, runners, or top-down demakes.
- Requests for real-time 3D browser games ("en 3D", racing games, simulations).

## Procedure
1. Select the rendering approach based on requirements: HTML5 2D Canvas for retro and arcade games, or WebGL with Three.js loaded via CDN (`https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js`) for 3D experiences.
2. Write a single self-contained HTML file containing HTML structure, embedded CSS styling, canvas/WebGL container, and game loop script.
3. Implement procedural graphics, textures, and sounds: generate game geometry and particle effects procedurally, and use the Web Audio API for sound effects and music so no external media assets are required.
4. Map dual control schemes for keyboard navigation: support both `ZQSD` (AZERTY) and arrow keys (or `WASD`), along with mouse or touch support where appropriate.
5. Check available disk space if needed before generating files, then write the game file to the workspace.
6. Display the game directly in the chat interface using `agents_show_html` with an explicit pixel height (e.g. 480 to 540).
7. Archive the game for distribution using `Compress-Archive -Path "<path-to-html>" -DestinationPath "<path-to-zip>"` and attach the archive with `agents_attach_file`.
8. Provide a concise summary of game controls, features, and clickable file links.

## Pitfalls
- Bind both ZQSD and arrow keys rather than WASD alone, because AZERTY keyboard users cannot use standard WASD bindings comfortably.
- Synthesize audio via the Web Audio API upon the first user interaction, because browsers block unprompted audio autoplay.
- Avoid external asset dependencies like local images or sound files, because missing paths will prevent the standalone HTML file from rendering.
- Keep all scripts and dependencies self-contained or pinned to reliable CDNs, because missing scripts prevent the game loop from starting.

## Verification
Confirm that the HTML file is successfully written, displays in the embedded view via `agents_show_html` without console errors, and produces a valid downloadable archive.