# Progress

Living status log. Update after every task; keep claims verified.

| Wave | Scope | Status |
|---|---|---|
| W0 | Foundation: monorepo, shell, ingest, jobs, golden vectors, Docker, docs | Done |
| W1 | I01 fundamentals, I03 histogram/point ops | Done |
| W2 | I04 spatial filters, I05 frequency domain | Done |
| W3 | I09 compression, I10 quality metrics | Done |
| W4 | I02 color spaces, I06 restoration, I07 morphology, I08 geometry, I11 color reduction/halftone | Done |
| W5 | I09 real codecs + wavelets, I12 segmentation/features, I13 security | Done |
| W6 | I14 AI tools | Done |
| W7 | I15 education layer, I17 quality of life, I18 pipeline, polish and release | Done |

## Next session

W7 is complete. Deployment target is local-only on the owner's machine
(`docs/DEPLOYMENT.md`). Remaining owner action: native Persian review of the
full catalog (`docs/I18N_REVIEW.md`). Do not start W8 work without the owner's
direction.


## Log

### 2026-12-30 — Fix inspect histogram rendering

- The inspect histogram rendered 256 `flex-1` bars with `gap-px` inside a ~255 px dock; the 255 gaps consumed the full row, so every bar had 0 px width.
- `HistogramView` now renders 256 SVG bars in a `256×64` viewBox with `preserveAspectRatio="none"`; empty bins have zero height.
- Entropy was verified against `planeStats` and updates on preview operations; no entropy defect was reproduced. E2E now asserts nonzero histogram bar width and that entropy changes after 2-bit quantization.
- Verification: `pnpm check` (165 ip, 10 web, 2 node tests; 549 i18n keys), API 42 passed + 4 skipped, Playwright 2 specs, Docker rebuilt on `NEGARLAB_HTTP_PORT=8081`; live color-checker shows 256 bars (0.957 px each) with entropy 3.8195, updating to 4.1405 after equalization.

### 2026-11-30 — W7 (done)

- Share links, module/tab wiring, URL-synced panel parameters, keyboard shortcuts and help dialog.
- Split and residual comparison stage; guided lab sheets for I01–I14 with localStorage progress.
- Local PNG report and A4 print export; typed 12-stage pipeline builder with JSON save/load and a 1024 px working cap.
- Lazy-loaded heavy panels and KaTeX: initial JS 748.8 kB (218.3 gzip) → 368.6 kB (110.0 gzip), no chunk warning. Skip link, focus trap, live preview status, reduced-motion e2e.
- Persian copy audit in `docs/I18N_REVIEW.md`; selected fixes applied. Native owner review still required.
- Deliverables: 12 Persian dark-theme screenshots (`docs/report/assets`), a 14-page A4 report and 12 slides (`docs/deliverables`), built by `pnpm capture:docs && pnpm build:docs`. Sources and caveats in `docs/REPORT.md`.
- Final matrix: `pnpm check` (165 ip, 10 web, 2 node tests; 549 i18n keys), API 42 passed + 4 skipped (missing `libOpenEXR` on macOS), ruff/mypy clean, golden regenerated with no diff, ML 12 passed with models copied from the Docker volume, Playwright 2 specs green, docs build reproducible.
- Docker on `NEGARLAB_HTTP_PORT=8081`: image build, 9/9 models ready, health `ok`, SPA served. Stack stopped; `negarlab-models` volume kept.
- Close-out: `docs/DEPLOYMENT.md` documents prefetch, volumes, sizing, SSE proxy rules, retention, and the local-only target. Compose now publishes the web port on `127.0.0.1` by default (D28).
- Phase PR #8 (`dev` → `main`) open; CI web checks and e2e green, API/golden jobs skipped by the path filter. Merge waits for owner approval.
- Fix during close-out: model weights copied for the ML test run were staged by `git add -A`; they were removed from the commit before the PR and `apps/api/models/` is now ignored. Weights are never committed.

### 2026-11-30 — W6

- W6 plan committed (`docs/superpowers/plans/2026-11-30-w6-ai-tools.md`); scope is I14 AI tools on CPU.
- Nine models verified, pinned by revision and SHA-256, and recorded in `docs/MODELS.md`; total 253 MiB including the OCR wheel models.
- API: ONNX Runtime model registry with size checks and a session cache; `GET /api/v1/ml/models`; stdlib downloader (`pnpm models`); job registry extended with handlers, validators, result payloads, error codes, and cancellation checks; nine ML jobs (super-resolution, denoise, background, MobileSAM, depth, classify, DETR, OCR, neural codec); submit-time `503 model_unavailable`; results stored as PNGs. 42 API tests passed, 4 skipped; 12 ML tests passed with the gate.
- Web: `imageId` retention and upload-on-demand; typed job/model client; AI dock tab with nine tools, model status, progress/cancel, SAM click prompts, label/detection/OCR tables, codec metrics and rate–distortion chart, bilingual theory; e2e opens the tab with a mocked missing-model state.
- Close-out: `pnpm check` (159 ip + 3 web tests, 378 i18n keys), API pytest, ruff/mypy, gated ML pytest, golden reproducibility, web build, Playwright e2e, Docker build and a Docker super-resolution job (2048×2048 PNG) green on `NEGARLAB_HTTP_PORT=8081`.
- Decisions D19–D22 recorded. Deferred: colorization, inpainting, LPIPS, CompressAI/PyTorch, a real entropy coder, Persian OCR.

### 2026-11-29 — W5

- W5 plan committed (`docs/superpowers/plans/2026-11-29-w5-codecs-wavelets-segmentation-security.md`); scope is the full spec set I09 real codecs + wavelets, I12, I13.
- `@negarlab/ip`: Haar and Daubechies-2 2D DWT with multi-level bands, soft thresholding, reconstruction, and band views; k-means, region growing, connected components; Hough lines and Harris corners; LSB steganography, DCT QIM watermarking, ELA diff; NumPy golden fixture `w5-codecs-wavelets-segmentation-security.json`; 159 ip tests green.
- API: real codec endpoints `POST /api/v1/codecs/encode|decode` for JPEG, WebP, JXL, HEIC, J2K with 503 on missing binaries; synchronous vision endpoints for watershed, Hough circles, template matching, and ORB; 29 API tests green (3 codec cases skipped on the host because its tools are absent).
- Web: worker RPC and clients for codecs, vision, ELA, and EXIF metadata; codec comparison inside Compression; Wavelet, Segment, and Security dock tabs with live previews, backend busy states, EXIF table, and bilingual theory; e2e exercises the browser-only paths with zero console errors.
- Close-out: `pnpm check` (159 ip + 3 web tests, i18n 341 keys), API pytest (29 passed, 3 skipped), ruff/mypy, golden reproducibility, golden generator pytest (8), web build, Playwright e2e green. Docker build and runtime smoke green on `NEGARLAB_HTTP_PORT=8081` (health 200; JXL, HEIC, and J2K encode/decode 200; watershed 200 `image/png`). API image moved to `python:3.12-slim-bookworm` because trixie's libheif has no HEVC encoder; CI installs `libheif-plugin-x265`.
- Decisions D15–D18 recorded.
- Follow-up: HEIC decode on Ubuntu 26.04 needs `libheif-plugin-libde265` (CI now installs it); J2K encode caps the resolution count for small images; a missing codec plugin returns `503 codec_unavailable`. API tests now 31 passed, 3 skipped. The API image moved to Ubuntu 24.04 so the HEVC encoder and decoder plugins are explicit dependencies instead of relying on a base image's built-in libde265.

### 2026-11-28 — W4

- W4 plan committed (`docs/superpowers/plans/2026-11-28-w4-color-noise-morphology-geometry-halftone.md`); scope is the full spec set I02/I06/I07/I08/I11, wider than the earlier table row.
- `@negarlab/ip`: color conversions/views, chroma subsampling, Machado colorblind simulation, gray-world/white-patch balance; morphology with custom SE masks and binary mode; inverse-mapped homography with four interpolation kernels, Gaussian/Laplacian pyramids, contact sheet, multiscale blend; seeded Gaussian/salt-pepper/speckle/Poisson noise, motion/defocus PSFs, local Wiener, FFT inverse/Wiener deconvolution; Floyd–Steinberg/Bayer halftone, median cut, sampled k-means, palette mapping and dithering; NumPy golden fixture `w4-color-noise-morphology-geometry-halftone.json`; 117 ip tests green.
- API: synchronous OpenCV NLM endpoint `POST /api/v1/denoise` with strength 1..30, RGBA PNG in/out, alpha preserved, upload and pixel limits reused; 18 API tests green.
- Web: worker RPC for all W4 operations; Color, Morphology, Geometry, Halftone, and Noise dock tabs with live previews, palette swatches, NLM busy state, bilingual theory; e2e exercises all five tabs with zero console errors.
- Close-out: `pnpm check` (117 ip + 3 web tests, i18n 246 keys), API pytest (18), ruff/mypy, golden reproducibility, golden generator pytest (7), web build, Playwright e2e green. Docker build and runtime smoke green on `NEGARLAB_HTTP_PORT=8081` (health 200; NLM returned a 512×512 RGBA PNG; strength 99 returned 422).

### 2026-11-23 — W3

- W3 plan committed (`docs/superpowers/plans/2026-11-23-w3-compression-metrics.md`).
- `@negarlab/ip`: separable DCT/IDCT, zigzag, Annex K JPEG tables, 4:4:4 JPEG reconstruct with edge padding and Huffman entropy estimate, block stages; RLE, canonical Huffman, fixed 16-bit LZW, DPCM, PNG filters with adaptive choice; MSE/PSNR/SSIM map/MS-SSIM/error heatmap/compare; NumPy golden fixture; 90 tests green.
- Web: worker compression/metrics RPC; compression dock tab with quality slider, lossless table, quantization table, stage matrices, 64 basis images; metrics tab with quality slider, metrics readout, SSIM map, error heatmap, RD chart; bilingual theory; e2e exercises both tabs with zero console errors.
- Close-out: `pnpm check` (90 ip + 3 web tests, i18n 150 keys), API pytest (15), ruff/mypy, golden reproducibility, web build, Playwright e2e, `docker compose build` green.

### 2026-11-23 — W2 merged

- PR #3 merged to `main` (`65657c6`); `dev` fast-forwarded and pushed.
- W0–W2 done; all documented checks green at merge (44 ip + 3 web tests, 15 API tests, e2e, build, Docker).
- No W3 plan or code started.

### 2026-11-23 — W2

- W2 plan committed (`docs/superpowers/plans/2026-11-23-w2-spatial-frequency.md`).
- `@negarlab/ip`: convolution kernels, mean/Gaussian/sharpen/unsharp, median, bilateral, Sobel/Prewitt/Laplacian/LoG/Canny, 2D radix-2 FFT, magnitude/phase, low/high/band/notch filters; NumPy golden fixture; 44 tests green.
- Web: spatial and frequency dock tabs with live previews, spectrum view, filter controls, bilingual theory; e2e exercises spatial and frequency previews.
- Close-out: `pnpm check`, API pytest (15), ruff/mypy, web build, Playwright e2e, golden reproducibility, `docker compose build` green.

### 2026-11-23 — W1

- W1 plan committed (`docs/superpowers/plans/2026-11-23-w1-fundamentals.md`).
- `@negarlab/ip`: channels/histograms, negative/log/gamma, stretch/equalize, Otsu/threshold, quantization, nearest resize, histogram matching, CLAHE; NumPy golden fixture; 27 tests green.
- Web: demo and upload loading, canonical RGBA decode, stage canvas, bilingual errors.
- Web: worker-side stats and channel histograms; pixel inspector with clamped 8×8 matrix.
- Web: point-op and sampling panels with live worker previews, CLAHE controls, KaTeX theory panels; e2e exercises preview and reset.
- Close-out: `pnpm check` (27 ip, 3 web tests, i18n), API pytest (15), ruff/mypy, web build, Playwright e2e, golden reproducibility, `docker compose build` green.

### 2026-11-23 — W0

- Workspace, Biome, i18n key check.
- `@negarlab/ip` luma/stats with golden vectors from NumPy.
- FastAPI skeleton, health, ingest/storage/TTL/EXIF, job registry with SSE and cancel.
- Web shell: bilingual RTL/LTR, light/dark tokens, health badge, worker system check, Playwright smoke.
- Docker: API + Caddy web + compose.
- Docs, license, demo image generator.
- Close-out: `pnpm check`, API pytest (15), golden reproducibility, web build, Playwright e2e, Docker build all green.
