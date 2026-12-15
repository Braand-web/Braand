---
name: pdf-deliverables
description: Generate and verify downloadable PDF documents.
---
# PDF Deliverables
Produce an actual PDF with readable layout and a concise attachment handoff. Distinguish structural and text checks from visual inspection rather than treating them as equivalent.

## When to Use
- Requests to create a PDF guide, workbook, or other downloadable document.
- Tasks requiring verification and attachment of a generated PDF.

## Procedure
1. Check available Python tooling and document libraries before building the document. Use `python -c "import importlib.util; print({name: importlib.util.find_spec(name) is not None for name in ['reportlab','pypdf','fitz']})"` when Python is available.
2. If dependencies are needed, create an isolated environment with `uv venv .venv`, then install generation and text-verification libraries with `uv pip install --python .venv\Scripts\python.exe reportlab pypdf` on Windows.
3. Write a reusable generation script using ReportLab's `SimpleDocTemplate`, `Paragraph`, `ParagraphStyle`, and `PageBreak`. Set document metadata, page size, margins, readable line spacing, and page numbering; use intentional page breaks for major sections.
4. Run the script with `.venv\Scripts\python.exe <script.py>` and retain the resulting PDF path for verification and attachment.
5. Open the result with `pypdf.PdfReader`, count pages, and extract text from each page. Check the intended page count and that every expected content page contains meaningful text; use text-length thresholds only as smoke checks, not proof of completeness.
6. If rendering is available, render pages with PyMuPDF and inspect the images for clipping, awkward breaks, and character rendering. If only text and structure were checked, describe verification that way rather than claiming visual quality was inspected.
7. Deliver the PDF using `attach_file` with its actual path. State its title and verified page count, with a short summary rather than reproducing the document in chat.

## Pitfalls
- Install dependencies into the isolated environment rather than a managed base interpreter, because the document task should not require modifying the shared Python installation.
- Use `pypdf` for text and structural checks when rendering is unavailable, because inability to render need not block meaningful artifact verification.
- Keep content stable while resolving file-writing or quoting problems, because shortening the document does not repair a transport failure.
- Inspect accented text and punctuation in the generated artifact, because successful script execution alone does not establish correct character rendering.

## Verification
Confirm that the PDF opens, has the intended pages and extracted content, and is attached successfully; report visual inspection only if it actually occurred.
