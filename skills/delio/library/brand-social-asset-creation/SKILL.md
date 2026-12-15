---
name: brand-social-asset-creation
description: Builds social-media cover and profile images from real brand assets.
---
# Social Media Brand Assets

Creates platform cover and profile images (Facebook, and same pattern for other networks) from a project's real logo, colors and slogan, and delivers the files in chat. It does not create or manage the social account itself.

## When to Use
- "donne moi le logo de relayit" — extract or copy the official logo files from the repo.
- "genere une couverture facebook", "genere une photo de profil pour la page" — cover/banner/profile image for a social page.

## Procedure
1. Locate the real brand files in the repo (grep for `logo`, `og`, `favicon` image files), then read the logo and OG image to extract the brand style: background color, mark, slogan text, accent color. Compose from these, never from an invented palette.
2. Use the platform's real specs: Facebook cover 1640×624 px (the 820×312 recommended size at 2x), all text inside the central safe zone visible on both desktop and mobile crops; profile picture 800×800 with the mark alone, designed for a round crop.
3. For a generated background, try `mcp_agents.generate_image`; on refusals, list the usable models with `mcp_agents.media_models` and retry once with an explicit model name.
4. If generation keeps refusing or failing, do not block delivery: compose the asset in code with a PIL script from the true logo and exact brand colors — this is more faithful to the brand anyway. Say in one line why you switched.
5. In the composition script, pick a system font that exists: check `/c/Windows/Fonts` (e.g. Segoe UI variants) before referencing a font file in PIL.
6. Use proper French typography in brand text: typographic apostrophe (') and non-breaking spaces inside formatted numbers.
7. Read the produced PNG back (read_file on the image) to check layout, legibility and dimensions before delivering.
8. Copy deliverables to a simple path, then attach each with `mcp_agents.attach_file` and describe each file's dimensions, content and intended use.

## Pitfalls
- Repeated image-generation failures (routing refusals, exhausted service credits) are not a reason to ship nothing or keep retrying: fall back to code composition in the same turn.
- Cover text outside the central safe zone gets cropped on one of the two Facebook layouts: keep logo, slogan and badges centered.
- A straight apostrophe in a slogan is a brand typo: replace it with the typographic one and regenerate the image.

## Verification
The produced image(s) render correctly (read back), match the platform's dimensions and safe zones, use the real logo and brand colors, and are attached in chat with their specs described.
---
