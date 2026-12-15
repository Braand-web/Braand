---
name: supabase-product-pdf-update
description: Regenerates and republishes a product's downloadable PDF.
---

# Update a Product's Downloadable PDF

Regenerates a product PDF the person wants changed (add an advantage, a section, a card), republishes it to the site's private Supabase storage, updates the product record, verifies the buyer download end to end, and attaches the new file in chat. It does not change product pages, pricing or checkout logic.

## When to Use

- 'dans le pdf ajoute...', 'mets a jour le pdf', 'ajoute X au pdf et mets le sur le site'
- Any change to a downloadable file attached to a product, plus the request to send the file back so the person can download it

## Procedure

1. Locate the existing generation script in the workspace (for example `claude_pro_pdf/make_pdf_v*.py`) before writing anything new: reuse it so the design, fonts and layout stay consistent across versions. If no script exists, download the current PDF from the product's storage path and rebuild a generator from it.
2. Write or extend the Python script (`pypdf` to read the old file, `reportlab` to generate) inside the workspace folder. Install with `python -m pip install --user pypdf --quiet` if missing.
3. Generate the new version, then render every page to PNG and visually inspect each one before uploading. Fix overflow (text escaping a banner or card) and regenerate until both pages are clean.
4. Upload to the private product-storage bucket. The bucket's RLS can refuse the anon key outright, and its policies can also require the first path folder to be the uploader's user ID. When that is the case, upload and sign with the admin/service key server-side (exactly what the site's backend does) instead of creating a temporary upload account or bending the path. Never upload with the anon key.
5. Update the product's file path (and file size) in the products table so the record points at the new version. The old file can stay in storage — it becomes unreachable once nothing references it.
6. Verify the buyer download: create a signed URL, `curl` it, confirm HTTP 200 and that the bytes match the local generated file exactly (hash or size comparison).
7. Clean up the temporary test account, update the project memory note with the new script version, and attach the final PDF to the chat message with `mcp_agents.attach_file` — the person expects the file handed over, not just published.

## Pitfalls

- Write scripts and outputs in the workspace folder, never `/tmp`. Why: native Windows Python does not see Git Bash `/tmp` paths and the run fails at file access.
- A buyer-read storage policy that queries `auth.users` directly returns 403 even for authenticated uploads. Why: the authenticated role cannot read `auth.users`; rewrite the policy to check the buyer through public tables instead.
- Signed URLs must be requested on the `/storage/v1` endpoint. Why: signing against the REST path fails and looks like a permission problem when it is a URL bug.
- Check the product row actually updated (query it back) before testing the download. Why: an update that matches no row silently leaves the old path live and the buyer still downloads the old file.
- Upload without visual page checks and a layout defect ships to every buyer. Why: generated PDFs overflow their frames in ways the script cannot see; only the rendered PNG shows it.

## Verification

- A signed-URL download returns HTTP 200 and bytes identical to the locally generated file, and the product record's path points at the new version.
