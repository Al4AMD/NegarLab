# Third-party

Record direct dependencies and their licenses. Verify before adding; update this file in the same commit.

## Frontend

| Package | License | Use |
|---|---|---|
| react, react-dom | MIT | UI |
| zustand | MIT | State |
| i18next, react-i18next | MIT | Bilingual UI |
| comlink | Apache-2.0 | Worker RPC |
| tailwindcss, @tailwindcss/vite | MIT | Styling |
| vite | MIT | Build/dev server |
| typescript | Apache-2.0 | Types |
| vitest | MIT | Unit tests |
| @playwright/test | Apache-2.0 | E2E smoke |
| @fontsource/space-grotesk, ibm-plex-sans, ibm-plex-mono, vazirmatn | OFL-1.1 | Fonts |
| @biomejs/biome | MIT | Lint/format |
| katex, @types/katex | MIT | Math typesetting in theory panels |

The report/slides PDF build reuses `@playwright/test` (Apache-2.0) from the web
workspace. `docs/report/fonts/` holds the Arabic and Latin subsets of
Vazirmatn Regular/Bold copied from `@fontsource/vazirmatn` (OFL-1.1) so the
static documents render without a CDN or a dev server.

## Backend and tools

| Package | License | Use |
|---|---|---|
| fastapi | MIT | API |
| uvicorn | BSD-3-Clause | ASGI server |
| pydantic, pydantic-settings | MIT | Validation/settings |
| pillow | HPND | Image decoding |
| numpy | BSD-3-Clause | Numeric work, golden vectors |
| python-multipart | Apache-2.0 | Uploads |
| opencv-python-headless | Apache-2.0 | NLM denoise, OCR preprocessing |
| onnxruntime | MIT | ML inference (CPU) |
| rapidocr | Apache-2.0 | OCR pipeline (PP-OCRv6 small models) |
| pyclipper | MIT | OCR polygon offset |
| shapely | BSD-3-Clause | OCR geometry |
| pytest, pytest-asyncio, httpx | MIT | API tests |
| ruff | MIT | Python lint |
| mypy | MIT | Python types |

## Codec binaries

| Package | License | Use |
|---|---|---|
| libjxl-tools (cjxl, djxl) | BSD-3-Clause | JPEG XL encode/decode |
| libheif-examples (heif-enc, heif-dec) | LGPL-3.0 | HEIC encode/decode |
| x265 (HEVC encoder linked by libheif) | GPL-2.0 | HEIC encoding |
| libopenjp2-tools (opj_compress, opj_decompress) | BSD-2-Clause | JPEG 2000 encode/decode |

## Runtime images

| Image | License | Use |
|---|---|---|
| ubuntu:24.04 | Ubuntu licenses | API runtime with codec binaries |
| node:22-slim | MIT / Debian | Web build |
| caddy:2-alpine | Apache-2.0 | Static + reverse proxy |

## ML models

Weights are downloaded at deploy time, never committed. Every file is pinned by
revision and SHA-256 in `docs/MODELS.md`.

| Model | License | Use |
|---|---|---|
| Real-ESRGAN x4 ONNX (`TheGuy444/Real-ESRGAN-ONNX`) | BSD-3-Clause | Super-resolution |
| SCUNet color real PSNR (`Heliosoph/scunet-onnx`, upstream `cszn/SCUNet`) | Apache-2.0 | Learned denoising |
| U2Netp (`Heliosoph/u2net-onnx`, upstream U-2-Net) | Apache-2.0 | Background removal |
| MobileSAM (`Acly/MobileSAM`, upstream MobileSAM) | MIT | Interactive segmentation |
| Depth-Anything-V2-Small (`onnx-community/depth-anything-v2-small`) | Apache-2.0 | Relative depth |
| MobileNetV4 conv small (`onnx-community/...`, timm base) | Apache-2.0 | Classification |
| DETR ResNet-50 (`onnx-community/detr-resnet-50-ONNX`, base `facebook/detr-resnet-50`) | Apache-2.0 | Object detection |
| mbt2018-mean ONNX (`ai-inspire/latentmux-mbt2018-mean-onnx`) | BSD-3-Clause-Clear | Neural codec |
| PP-OCRv6 small (bundled in `rapidocr`) | Apache-2.0 | OCR |
