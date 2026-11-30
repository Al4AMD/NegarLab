# NegarLab report and slides

Build and verification notes for the Persian deliverable PDFs:

- `docs/deliverables/negarlab-report-fa.pdf`
- `docs/deliverables/negarlab-slides-fa.pdf`

## Build

Requirements: Node 22, pnpm, and the Playwright Chromium browser installed for
`apps/web`. The builder resolves Playwright from `apps/web`, serves the repo
through a local static HTTP server, and does not need the backend or models.

```sh
pnpm install
pnpm exec playwright install chromium
pnpm capture:docs   # rebuild the web app, then capture 12 screenshots
pnpm build:docs     # print both PDFs
```

`pnpm capture:docs` starts the built app on `:4174`, forces Persian/RTL and the
dark theme at 1440×900 with DPR 2, mocks `/api/v1/health` and
`/api/v1/ml/models`, and writes PNGs to `docs/report/assets/`. It fails on
console errors, page errors, failed requests, or a missing UI element.

`pnpm build:docs` runs `docs/build-pdfs.mjs`. It loads
`docs/report/index.html` and `docs/slides/index.html` at a fixed Persian/RTL
viewport, waits for `document.fonts.ready` and every image, rejects console
errors, page errors, failed requests, missing fonts, horizontal overflow, and
clipped slides, then writes both PDFs with `page.pdf()`.

Last build (2026-11-30):

```text
report: 14 pages, 5910021 bytes -> docs/deliverables/negarlab-report-fa.pdf
slides: 12 pages, 1867331 bytes -> docs/deliverables/negarlab-slides-fa.pdf
built report 14 pages / slides 12 pages in 4135 ms
```

The report target is at least 10 A4 pages; the slide target is exactly 12
16:9 pages. Builds are deterministic for the same Chromium/font/image inputs;
wall-clock time and PDF byte sizes can vary slightly across Chromium versions.

## Sources

- `docs/report/index.html`, `docs/report/report.css` — A4 report, 12 sections.
- `docs/slides/index.html`, `docs/slides/slides.css` — 12 slides, 16:9.
- `docs/report/assets/*.png` — application screenshots at 1440×900, DPR 2
  (2880×1800): shell, inspector, spatial, frequency, compression, metrics,
  segmentation, security, AI panel, lab sheet, pipeline, report.
- `docs/report/fonts/*.woff2` — Vazirmatn Arabic/Latin subsets (OFL-1.1),
  copied from `@fontsource/vazirmatn`; no CDN.
- `apps/web/public/demo/` — bundled synthetic demo images. Provenance is in
  `docs/THIRD_PARTY.md`.

Recapture screenshots only when a view's visible UI changes; rebuild the PDFs
afterwards.

## Verification

Checked with pypdf on the build machine:

- report 14 pages, A4 594.96×841.92 pt;
- slides 12 pages, 960×540 pt (16:9);
- extracted report and slide text contains Persian characters and the measured
  values (for example `25 MiB`, `64 MP`, `2048 px`, `165`, `42`);
- no horizontal overflow in either document; no clipped slide;
- all fonts and images resolve through the local static server.

Open both PDFs before publishing and check the cover, every screenshot page,
the pipeline/report page, and the closing slide.

## Caveats

- The report is machine-drafted Persian with a scripted review
  (`docs/I18N_REVIEW.md`); the owner's native review is still required.
- Screenshots show the application with mocked model availability; no ML
  inference is run during capture. Measured ML results are quoted from the
  Docker verification recorded in `docs/PROGRESS.md`.
- The report states only measured numbers from the repository: test counts,
  bundle sizes, model bytes, and Docker results.
