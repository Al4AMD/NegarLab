# Decisions

Architecture decision records. Append new decisions; do not rewrite history. Any deviation from the spec belongs here.

## D1 — Mirror the AvaLab stack

Use the proven AvaLab architecture: pnpm monorepo, React/Vite shell, TS `packages/ip` in Web Workers, Python FastAPI + uv backend, NumPy golden vectors. Rationale: one maintainer, known tooling, students can run it offline. Consequence: image-processing algorithms are split between TS (interactive) and Python (codecs, ML).

## D2 — Rust rejected

A Rust core was evaluated and rejected. Rationale: WASM build/toolchain cost, duplicate implementations, no clear teaching benefit for this course. Consequence: stay with TypeScript + Python.

## D3 — No OpenCV.js

Do not ship OpenCV.js. Rationale: 8–10 MB WASM bundle, opaque errors, duplicated API surface. Use hand-written TS for pedagogy and Python OpenCV/scikit-image on the backend when needed.

## D4 — Hybrid codec strategy

Browser-native JPEG/PNG/WebP/AVIF via canvas; backend subprocesses for JPEG XL, HEIC, JPEG 2000. Rationale: browsers cannot encode those formats, but native codecs avoid unnecessary round-trips.

## D5 — GPL-3.0

Project license is GPL-3.0, matching AvaLab. Third-party licenses must be compatible and recorded in `docs/THIRD_PARTY.md`.

## D6 — Canonical ingest form

Every upload is decoded on the backend to RGBA PNG, working copy capped at 2048 px longest side (notice returned), original dimensions preserved in metadata. EXIF is summarized from an allowlist and stripped; GPS only as a boolean. Rationale: one predictable format for all browser tools, privacy by default.

## D7 — Synthetic/CC0 demo images only

Never commit Lena or other copyrighted test images. Generate deterministic synthetic images with `pnpm gen:demo`; any third-party image must be CC0 and documented.

## D8 — Tailwind CSS v4

Use Tailwind v4 with the Vite plugin and CSS-first theme tokens. Rationale: current stable, smaller config surface.

## D9 — Comlink for workers

Use Comlink to expose `packages/ip` from a module worker. Rationale: typed RPC with minimal boilerplate; replaceable later if transfer-heavy streaming needs a custom protocol.

## D10 — Model policy deferred to W6

No ML model ships before W6. Then: prefer ONNX/CPU, ≤400 MB per model, ≤2 GB total, licenses verified (code and weights), offline prefetch, lazy load, progress/cancel jobs, tests gated by `NEGARLAB_RUN_ML_TESTS=1`.

## D11 — JPEG teaching pipeline is 4:4:4 with estimated entropy

The W3 JPEG lab converts to BT.601 YCbCr at full resolution (4:4:4), pads partial 8×8 blocks by edge replication, and reports an entropy estimate (DC differential and AC run/size symbols, separate canonical Huffman tables, no headers) rather than a standards-compliant bitstream. Rationale: keeps the DCT/quantization lesson exact and testable without shipping an encoder; chroma subsampling belongs with color spaces (I02/W4). Consequence: `encodedBytes`, `bpp`, and `ratio` are comparative estimates; the compression theory note says the entropy size excludes headers.

## D12 — LZW uses fixed 16-bit codes

The lossless comparison LZW encoder emits 16-bit big-endian codes, starts at 256, and never emits a clear code. Rationale: simple deterministic teaching implementation with a bounded dictionary. Consequence: compressed size is worse than GIF/TIFF LZW on long inputs; replace only if a real LZW codec is required.

## D13 — NLM runs synchronously on the backend; k-means samples pixels

`POST /api/v1/denoise` accepts multipart RGBA PNG plus `strength` in 1..30, runs OpenCV `fastNlMeansDenoisingColored`, preserves alpha, and returns PNG in the same request. It does not use the job registry or SSE progress. Rationale: full-image NLM is too slow in JavaScript, and a single short request keeps the UI simple; the existing 25 MiB, 64 MP, and 2048 px limits bound the work. Consequence: the request blocks until OpenCV finishes and the panel shows a busy state; move it to a job only if large images or cancellation become requirements.

The TS k-means palette starts from median-cut centroids, runs 12 Lloyd iterations, and samples at most 20,000 pixels with an integer stride. The seed parameter is accepted for API symmetry but is unused because initialization is deterministic. Rationale: bounded CPU time and reproducible golden vectors. Consequence: palettes on very large images come from a subsample; increase the cap only if palette fidelity becomes a teaching issue.

## D14 — Color-vision simulation uses Machado matrices

Colorblind simulation applies the Machado 2009 protanopia, deuteranopia, and tritanopia matrices in linear sRGB and interpolates toward the identity by severity. Rationale: small, deterministic, and close enough for demonstration. Consequence: it is not a full spectral or physiological model, so severity values are illustrative rather than clinical.

## D15 — W5 backend work is synchronous multipart PNG

I12 backend operations (watershed, Hough circles, template matching, ORB) and codec encode/decode are single multipart requests that return PNG (or encoded bytes) in the same response. They do not use the job registry or SSE. Rationale: each call is short and bounded by the existing 25 MiB upload, 64 MP, and 2048 px limits; a job adds UI and API surface without a teaching benefit. Consequence: a request blocks until the operation finishes and the UI shows a busy state; move to a job only if cancellation or long-running models become requirements.

## D16 — Wavelets are Haar and Daubechies-2

Only Haar (2 taps) and Daubechies-2 (4 taps) ship, with periodic boundaries and a multi-level 2D DWT. Rationale: both fit the lecture progression from the simplest orthogonal filter to a smooth compact-support filter, and both are small enough to hand-write and verify. Consequence: db4/db8 and lifting schemes are out of scope; add them only if the syllabus requires longer filters.

## D17 — Codec subprocesses and failure behavior

JXL uses `cjxl`/`djxl`, HEIC uses `heif-enc` plus `heif-dec` (fallback `heif-convert`), and J2K uses `opj_compress`/`opj_decompress`. JPEG and WebP use Pillow. Commands are fixed argument lists in a temporary directory with no shell, a 30 s timeout, and a 50 MiB output cap. J2K quality maps to ratio `max(1, round((100 − quality)/5 + 1))`, and the resolution count is capped by image size so small images encode. A missing binary returns `503 codec_unavailable`; a missing codec plugin (HEVC encoder or decoder) also returns `503`; any other non-zero exit returns `500 codec_failed`. Rationale: real encoders without reimplementing them, and a clear UI message when a deployment lacks a tool. Consequence: HEIC needs an HEVC encoder and decoder; the Docker image uses Ubuntu 24.04's libheif with the x265 and libde265 plugins, and CI installs `libheif-plugin-x265` and `libheif-plugin-libde265`.

## D18 — DCT watermark uses QIM on one coefficient

The DCT watermark quantizes coefficient `(3,2)` in every 8×8 RGB block with `Δ = strength`, sets parity to the payload bit, and repeats each bit three times across channels and three block positions with majority voting. The payload is a 32-bit length header plus UTF-8 text. Rationale: simple to explain, deterministic to test, and robust enough to survive byte rounding. Consequence: capacity is small and the mark is not resistant to cropping or strong recompression; the theory note states this limit.

## D19 — W6 runs ONNX Runtime only, with pinned files and SHA-256

Every I14 model is an ONNX file loaded through `onnxruntime` on CPU with two intra-op threads and a cached session. Models are pinned by repository revision and SHA-256, stored under `NEGARLAB_MODEL_DIR`, and downloaded by `apps/api/scripts/download_models.py` (`pnpm models`). A missing file returns `503 model_unavailable` at job submit time. OCR uses `rapidocr==3.10.0` (PP-OCRv6 small, ONNX Runtime), not PyTorch. Rationale: one runtime, reproducible files, no training, no GPU requirement, and a clear deployment story. Consequence: no CompressAI/PyTorch path; the model set and sizes are recorded in `docs/MODELS.md`.

## D20 — ML work uses the job registry and stores PNG results

Every ML tool is a job (`ml-*`) submitted through `POST /api/v1/jobs` with `image_id` and task parameters. The registry gained handlers, validators, a result payload, an error code, and `check_cancelled`; handlers run inference in `asyncio.to_thread`. Results are PNGs saved through `Storage`; the snapshot returns `image_id`, dimensions, and task JSON. Progress and cancel use the existing polling/SSE endpoints. Working caps: 512 px for super-resolution, denoise, and the neural codec; 1024 px for SAM; 1600 px for OCR; 800/1333 for DETR. Rationale: one job path already covered by tests and UI. Consequence: the in-process registry still assumes one API process (see `compose.yaml`).

## D21 — OCR is RapidOCR 3.10 with PP-OCRv6 small

OCR uses the `rapidocr` wheel (Apache-2.0), which bundles PP-OCRv6 small detection, recognition, and classification ONNX models and runs them through ONNX Runtime. The engine is a lazy singleton with `Global.log_level=error`. The default models target Latin and Chinese; Persian OCR is not claimed. Rationale: no separate model download, a maintained pipeline, and no OpenCV GUI dependency. Consequence: `rapidocr` adds roughly 31.7 MB of models to the API image; replacing the models means re-verifying licenses and sizes.

## D22 — Neural codec reports an estimated rate

The LatentMux mbt2018-mean ONNX export provides encoder, hyper decoder, and decoder, but no entropy coder. `y` is quantized around the predicted mean with step `s`; the hyper decoder predicts Gaussian means and scales; the rate is the sum of `-log2 P(y_hat)` under that Gaussian (integrated over ±s/2, scales floored at 0.11) plus 8× the zlib-compressed size of `round(z)`. The decoded image is real; the rate is labelled estimated bpp. The panel compares steps 1, 2, 4, 8 against JPEG qualities 20–95. Rationale: a real decoder with an honest, explainable rate estimate without shipping an arithmetic coder. Consequence: the bpp is not a byte-exact bitstream size; a rANS coder is deferred.

## D27 — Heavy dock panels and theory notes load lazily

`AiPanel`, `SegmentationPanel`, `NoisePanel`, `CompressionPanel`, `WaveletPanel`, `PipelinePanel`, and the KaTeX theory notes are split with `React.lazy` behind a `Suspense` status fallback. Rationale: KaTeX and the ML/compression panels dominated the initial bundle but are not needed to load an image. Measured after the split: initial JS fell from 748.8 kB (218.3 kB gzip) to 368.6 kB (110.0 kB gzip), and the build no longer warns about a chunk over 500 kB. Consequence: the first open of a heavy tab fetches one extra chunk; a cold offline open without that chunk shows the loading status until the network returns.

## D23 — Share links carry demo state and parameters only

`copyShareLink` encodes `v`, language, theme, active tab, module, demo id, compare mode, and dock parameters in the URL. Uploaded images and ingested image ids never enter the link. Decoding rejects a link whose encoded state or payload exceeds 12,000 characters, and sanitizes depth, array length, key count, and blocked prototype keys; it never partially applies a malformed link. Rationale: a share link must be safe to paste and must not leak a user's upload or a TTL-bound server id. Consequence: a recipient gets the same demo and controls, not the sender's uploaded pixels; they must load their own image.

## D24 — Reports are rendered locally in the browser

The report sheet is HTML; the PNG is composed with a canvas at 1000–1600 px and downloaded as `negarlab-report.png`; print uses the browser print pipeline with `@page A4`. Nothing is uploaded. Rationale: no server storage, no report service, and the result matches the on-screen state. Consequence: PNG text uses browser fonts, and print output depends on the browser's PDF engine; both are acceptable for a course report.

## D25 — Guided labs are static bilingual content with local progress

Every I01–I14 module has one lab sheet: objective, four steps, and a takeaway, stored in the locale catalogs. Step completion is a `boolean[4]` per module in `localStorage` under `negarlab-lab-progress`. Rationale: content is reviewable in the same files as the UI, and progress survives reloads without an account. Consequence: progress is per browser and is not shared by share links; clearing site data clears it.

## D26 — Pipelines are a typed JSON union with a 12-stage cap

`PipelineStage` is a discriminated union; `validatePipelineJson` accepts only `{version: 1, stages}` with exact keys and finite in-range numbers, and both validator and runner reject more than 12 stages. The panel runs at most a 1024 px working copy and reports the scale. Metrics compare each stage with the pipeline input and are null after a resize. Rationale: importable, testable, and bounded CPU work. Consequence: arbitrary plugins and branching graphs are out of scope.

## D28 — Deployment is local-only and binds loopback

The compose web port publishes `${NEGARLAB_BIND_ADDRESS:-127.0.0.1}:${NEGARLAB_HTTP_PORT:-8080}:80`. Rationale: the course runs the whole stack on the owner's machine; there is no public host, DNS, or TLS in the release. Consequence: the app is unreachable from the network by default. Setting `NEGARLAB_BIND_ADDRESS=0.0.0.0` opens LAN access, but the app has no accounts and serves plain HTTP, so that is limited to a trusted classroom network.
