---
name: react-site-speed-optimization
description: Diagnoses and fixes slow loading of a deployed React site.
---

# Optimize the Loading Speed of a React/Vite Site

Finds what makes a deployed app slow on first load and fixes it: oversized chunks loaded on the entry page, and heavy images. It does not change features, design or backend code.

## When to Use

- 'optimise la vitesse', 'le site est lent', 'améliore les performances', or after a bundle grows
- Before answering 'est-ce que tout est fluide' with a guess — measure instead

## Procedure

1. Build the app and read the chunk report: list the heaviest chunks and, from the entry HTML, which of them are preloaded or loaded on the first page. This separates a real first-load problem from lazy admin-only code.
2. For a heavy library loaded at startup, trace the import path in the source first. If no source file imports it statically, check `vite.config.ts`: a `manualChunks` rule can force a lazy library into a chunk the entry preloads on every page. Remove or narrow that rule so the library loads only on pages that use it.
3. Check what is already optimized before adding more: preload links, image dimensions, connection hints. Only fix what is actually missing.
4. Images: list assets by size (`ls -lS` under the image folders). Convert the heavy PNG/JPGs (hundreds of KB to MBs) to WebP with Python PIL, update the imports that reference them, delete the originals, and report the before/after total weight.
5. Build again and confirm the heavy chunk is no longer requested on first load (its chunk file is no longer referenced by the entry), then deploy the way the project deploys.
6. Verify live: measure a few pages in the browser (response time, first content, console errors, broken images), re-testing a slow first hit to rule out a cold start. Report a small table of pages measured rather than a vague 'it is faster'.
7. Commit the changes.

## Pitfalls

- Do not hunt for static import chains when none exist: the manualChunks config can pull a lazily-used library into the entry graph. Why: the source imports are clean while every page still downloads the library.
- Measure before optimizing: check asset sizes and the chunk report first. Why: guessing wastes a build-deploy cycle on the wrong lever.
- A slow first measurement is often a cold start; re-test before diagnosing. Why: reporting a cold-start number sends the work in the wrong direction.

## Verification

- The build output no longer references the heavy chunk from the entry, the deployed home page loads without it, and a live multi-page measurement shows fast first content with zero errors and zero broken images.
