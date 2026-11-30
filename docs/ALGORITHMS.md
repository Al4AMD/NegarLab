# Algorithms

Each hand-implemented algorithm: formula/definition, reference, tests, and known limits. Keep entries short and current.

## Implemented (W0)

### Luma conversion — `packages/ip/src/luma.ts`

BT.601 luma: `Y = 0.299R + 0.587G + 0.114B`, alpha ignored, channels normalized to 0..1 (float32). Reference: ITU-R BT.601. Tests: unit vectors and NumPy golden fixture.

### Plane statistics — `packages/ip/src/stats.ts`

Mean, population variance, and Shannon entropy over 256 bins. Bin index is `min(255, floor(v * 255))` after casting to float32 so TS and NumPy agree; entropy is `-Σ p log2 p` over occupied bins. Tests: analytic cases and golden fixture.

### Ingest and EXIF — `apps/api/src/negarlab_api/imaging.py`

Header pixel check before decode (64 MP limit), canonical RGBA PNG, capped working copy (2048 px, LANCZOS), EXIF allowlist and GPS boolean. Tests: API ingest/storage suite.

### Job progress — `apps/api/src/negarlab_api/jobs.py`

Bounded async job pool, SSE progress events, cooperative cancel; terminal `done` event on every path. Tests: job suite including cancel of queued and finished jobs.

### Channels and histograms — `packages/ip/src/channels.ts`, `histogram.ts`

Per-channel Float32 planes normalized to 0..1; 256-bin histograms with `floor(v*255)`; CDF. Golden: `w1-fundamentals.json`. Tests: round-trip, bin counts.

### Point transforms — `packages/ip/src/pointOps.ts`

Negative `1-v`, log `log(1+255v)/log(256)`, gamma `v^γ` (γ>0), alpha preserved, bytes rounded half-up. Golden covers negative, log, gamma 0.5.

### Contrast stretch and equalization — `packages/ip/src/equalize.ts`

Stretch uses nearest-rank quantiles `floor(p*(n-1))` per channel. Equalization uses clipped-offset CDF: `lut[k] = round(((cdf[k]-cdfMin)/(1-cdfMin))*255)`; uniform images are identity. Golden covers 0.05/0.95 stretch and equalization.

### Otsu and threshold — `packages/ip/src/threshold.ts`

Otsu maximizes between-class variance over 256 luma bins; threshold keeps original alpha and emits only 0/255. Constant planes yield 0. Golden covers threshold on the test pattern.

### CLAHE — `packages/ip/src/clahe.ts`

Per-channel contrast-limited adaptive equalization with uniform tiles, clipped histogram redistribution (`excess/256`), cumulative lookup, and bilinear interpolation between tile LUTs. Defaults tiles 8, clip 2; invalid tiles/clip raise `RangeError`. Golden covers 2 tiles at clip 1.5 with a one-byte tolerance; tests cover flat-image identity and invalid options.

### Quantization, nearest resize, histogram matching — `packages/ip/src/sampling.ts`

Quantization to `2^bits` levels, integer bits 1..8; nearest-neighbor resize with clamped source indices; per-channel CDF matching to the reference image. Golden covers 3-bit, 8→4 resize, and matching.

### Spatial convolution and filters — `packages/ip/src/filters.ts`

Direct 2D convolution with clamped borders over `[-1,0,1]`-style kernels; mean, Gaussian, sharpen, unsharp mask, median, bilateral, Sobel/Prewitt/Laplacian/LoG, and Canny (gradient, non-maximum suppression, hysteresis). Alpha is preserved. Golden covers mean 3×3, Gaussian 5×5 σ=1, median radius 1, and Sobel magnitude; Canny and bilateral are unit/property tested.

### 2D FFT — `packages/ip/src/fft.ts`

Row-column iterative radix-2 FFT, zero-padding each dimension to the next power of two. Provides inverse, `fftShift`, log-normalized magnitude, and phase. Tests: known 2×2 DFT, FFT∘IFFT identity, Parseval, shift involution; golden covers log magnitude of the 8×8 luma pattern.

### Frequency filters — `packages/ip/src/frequencyFilters.ts`

Luma-driven frequency masks in shifted coordinates: ideal, Butterworth, and Gaussian low/high/band filters plus symmetric notch suppression; inverse FFT restores RGBA with alpha preserved. Golden covers Gaussian lowpass at cutoff 0.35.

## Implemented (W3)

### DCT and JPEG pipeline — `packages/ip/src/dct.ts`, `jpeg.ts`

Orthonormal 8×8 DCT-II with separable row/column passes, inverse transform, zigzag scan, and the Annex K luminance/chrominance quantization tables scaled by `q < 50 ? 5000/q : 200 − 2q`. JPEG converts RGB to BT.601 YCbCr (4:4:4, no chroma subsampling), edge-replicates partial blocks, subtracts 128, transforms, quantizes with `floor(x + 0.5)`, dequantizes, inverse-transforms, and clips. Entropy size is an estimate: DC differential and AC run/size symbols use separate canonical Huffman tables; headers are excluded. Alpha is preserved. Golden: `w3-compression-metrics.json` (DCT, tables, quality 50/90, 9×7 odd size); tests cover quality 1/100, odd sizes, and block stages.

### Lossless codecs and PNG filters — `packages/ip/src/huffman.ts`, `lossless.ts`

Byte-pair RLE, canonical Huffman, fixed 16-bit LZW (clear-free, dictionary grows to 65536), modulo-256 DPCM with the left predictor, and PNG None/Sub/Up/Average/Paeth filters. Adaptive filtering picks the row filter with the smallest sum of absolute signed residuals; PNG filtering always uses original bytes for left/up predictors. Huffman decode needs symbol lengths and the expected byte count because lengths are not serialized. Golden: DPCM, every PNG filter, and adaptive row choices; tests cover empty, single-byte, constant, and random round-trips plus Paeth edges.

### Quality metrics — `packages/ip/src/metrics.ts`

MSE over RGB (0..255), PSNR with Infinity for identical images, SSIM on luma with an 11×11 Gaussian window (σ=1.5), C1=(0.01·255)², C2=(0.03·255)², and clamped borders; MS-SSIM uses the standard five weights, 2×2 average pooling, and renormalizes when fewer scales exist. Error heatmap maps mean absolute RGB error through a black→red→yellow→white ramp with gain 4. Golden: MSE/PSNR/SSIM mean and map for the pattern vs JPEG quality 50; tests cover identical images, constant shifts, small images, and heatmap saturation.

## Implemented (W4)

### Color conversions and views — `packages/ip/src/color.ts`

sRGB↔linear transfer, XYZ with D65 white, CIE Lab, HSV, HSL, BT.601 YCbCr, CMYK, and gray. Channel views render one component as grayscale or reconstruct all components; alpha is preserved. Chroma subsampling averages Cb/Cr over 2×1 (4:2:2) or 2×2 (4:2:0) blocks, then converts back to RGB. Color-vision simulation applies the Machado protanopia/deuteranopia/tritanopia matrices in linear sRGB, interpolated by severity. Gray-world scales channels to the global mean; white-patch uses the 99th-percentile rank per channel and scales to the brightest channel. Reference: ITU-R BT.601/BT.709, CIE Lab, Machado et al. 2009. Golden: `w4-color-noise-morphology-geometry-halftone.json`; tests cover round-trips, alpha, and invalid inputs.

### Morphology — `packages/ip/src/morphology.ts`

Structuring elements of odd size 1..9 with rectangle, ellipse, or cross masks; arbitrary masks are accepted when their length matches. Binary mode thresholds luma at 0..255; grayscale mode runs each RGB channel. Erosion takes the neighborhood minimum over active cells, dilation the maximum; opening, closing, gradient, top-hat, and black-hat compose them. Borders clamp to the edge and alpha is preserved. Reference: Gonzalez & Woods, digital image processing. Golden covers 3×3 cross erosion, dilation, and opening; tests cover every op, masks, and border behavior.

### Geometry and pyramids — `packages/ip/src/geometry.ts`

Forward homography composes scale, center rotation, translation, shear, and perspective; output pixels are inverse-mapped and sampled with nearest, bilinear, bicubic, or Lanczos kernels. Pixels mapping outside the source get alpha 0; inside, all four channels are resampled. The Gaussian pyramid blurs with the separable `[1,4,6,4,1]/16` kernel and takes every second sample; the Laplacian pyramid stores `current − upsample(next) + 128`; the contact sheet tiles levels; multiscale blending mixes Laplacian levels and reconstructs. Golden covers a 30° bilinear rotation, 8→4→2 widths, and a 50/50 self-blend; tests cover identity, out-of-bounds alpha, interpolation, and invalid levels.

### Noise and restoration — `packages/ip/src/noise.ts`

Seeded mulberry32 PRNG with Box–Muller Gaussian samples. Gaussian noise adds `amount·255·N(0,1)` per channel, salt-and-pepper sets whole pixels to 0 or 255 with probability `amount`, speckle multiplies by `1+amount·N(0,1)`, and Poisson uses Knuth sampling with `λ = value/255·20` (the amount slider is ignored). Motion and defocus PSFs are normalized and convolved with clamp-to-edge borders. Inverse and Wiener deconvolution run an FFT with inverse epsilon `1e-3`; the local Wiener denoiser uses a 5×5 window and `gain = max(0, σ²−σn²)/σ²`. Alpha is preserved. Golden covers all four noise kinds and local Wiener; tests cover determinism, PSF energy, and finite deconvolution output.

### Halftone and palette reduction — `packages/ip/src/halftone.ts`

Floyd–Steinberg diffuses the luma quantization error with the 7/16, 3/16, 5/16, 1/16 weights; ordered dithering compares luma against recursive 2/4/8 Bayer thresholds `((M+0.5)/n²)·255`. Median cut repeatedly splits the color box with the widest channel range and averages each box. k-means starts from the median-cut palette and runs 12 Lloyd iterations. Both sample at most 20,000 pixels with an integer stride and map every pixel to the nearest palette color in RGB; optional error-diffusion dithering runs during mapping. Golden covers Floyd–Steinberg, Bayer 4×4, median cut, and k-means with four colors; tests cover determinism, sample caps, and palette bounds.

## Implemented (W5)

### Wavelets — `packages/ip/src/wavelets.ts`

Two analysis filters: Haar (`1/√2, 1/√2`) and Daubechies-2 (four taps). The high-pass filter is `g[k] = (−1)^k h[N−1−k]`. Each level runs 1D analysis on rows then columns with periodic boundaries, producing approximation (LL), horizontal (LH), vertical (HL), and diagonal (HH) bands at half size. Levels clamp to `1..min(6, floor(log2(min(width, height))))`; db2 pads planes to at least the filter length so tiny images stay invertible. Soft thresholding shrinks detail coefficients by the cutoff before synthesis. Reconstruction reverses the filter bank, crops back to the source size, and returns opaque grayscale RGB. Band views stretch the approximation by min/max and center details at 0.5 by max-abs. Reference: Mallat (1989), Daubechies (1988). Golden: `w5-codecs-wavelets-segmentation-security.json` bands and reconstruction within `1e-6`; tests cover invertibility, energy, and invalid input.

### Segmentation — `packages/ip/src/segmentation.ts`

k-means works in RGB with deterministic initial centers sampled by stride, at most 20,000 pixels, 1..10 Lloyd iterations, and first-center tie breaking; it returns labels, float centers, and a recolored image. Region growing uses a DFS stack, 4- or 8-connectivity, and RGB Euclidean distance to the seed scaled by 255; it returns the mask, area, and masked image. Connected components thresholds luma at 0..255 and labels bright regions with 4/8-connectivity; label colors are `(73l, 151l, 199l) mod 256`. Golden: k-means 3 clusters/4 iterations, region grow from `(0,0)` tolerance 0.1, components threshold 128; all byte-exact.

### Features — `packages/ip/src/features.ts`

Hough lines run Canny, accumulate 180 θ bins over `[0, π)`, keep local maxima above the vote threshold, measure each segment's extent, and drop lines shorter than the min-length fraction; the output draws accepted lines. Harris corners use Sobel gradients, a 3×3 or 5×5 Gaussian-weighted structure tensor, response `det − 0.04·trace²`, a response threshold, and 3×3 non-maximum suppression. Tests cover a synthetic straight line and an L-corner.

### Steganography, watermarking, ELA — `packages/ip/src/security.ts`

LSB writes a 32-bit big-endian length header followed by the UTF-8 payload, one bit per R/G/B channel in raster order; capacity is `floor(w·h·3/8) − 4` bytes. Extraction validates the header against capacity and total bits. LSB difference marks pixels whose channel LSB changed. The DCT watermark quantizes coefficient `(3,2)` in every 8×8 block with QIM (`round(c/Δ)`, parity = bit, adjust by ±1), repeats each bit three times across the three channels and three block positions, and takes a majority; capacity is `(blocks − 32·3)/(3·8)` bytes. ELA is `min(255, |f − J_Q(f)|·scale)`. Reference: Chen & Wornell QIM (2001); Krawetz ELA. Golden: LSB and ELA byte-exact, DCT within ±1 per channel; tests cover capacity, round-trips, and error cases.

### Real codecs — `apps/api/src/negarlab_api/codecs.py`

The prepared RGBA PNG is converted to RGB because codec comparisons ignore alpha. JPEG and WebP use Pillow at 1..100 quality. JPEG XL runs `cjxl`/`djxl`, HEIC runs `heif-enc` plus `heif-dec` (or `heif-convert`), and JPEG 2000 runs `opj_compress`/`opj_decompress` with compression ratio `max(1, round((100 − quality)/5 + 1))` and resolution count `1..min(6, floor(log2(min(width, height))) + 1)` so small images encode. Subprocesses use fixed argument lists, no shell, a temporary directory, a 30 s timeout, and a 50 MiB output cap. A missing binary returns `503 codec_unavailable`; a missing encoder or decoder plugin (for example HEVC) also returns `503`; any other non-zero exit returns `500 codec_failed` with the last stderr line. Decoded JXL/HEIC/J2K bytes are validated for 64 MP and 2048 px without calling `prepare_image`, because Pillow cannot open those containers. Tests: `apps/api/tests/test_codecs.py`, with codec cases skipped when the host tools are absent or unusable.

### Backend vision — `apps/api/src/negarlab_api/vision.py`

Watershed thresholds with Otsu, builds markers from the distance transform and dilated background, runs `cv2.watershed`, and paints boundaries red. Hough circles median-blur the gray image and run `HOUGH_GRADIENT`, drawing green circles and red centers. Template matching crops `size²` at `(x, y)`, runs `TM_CCOEFF_NORMED`, and draws the best rectangle. ORB detects and describes the source and a rotated/scaled copy, matches with `BFMatcher(NORM_HAMMING, crossCheck=True)`, and draws the top 50 matches on a side-by-side canvas. Tests assert PNG dimensions, parameter validation, and non-image rejection; exact detections are not asserted because OpenCV tuning varies by version.

## W6 — ML inference (I14)

All models are ONNX files pinned by revision and SHA-256 (see `docs/MODELS.md`), loaded lazily through ONNX Runtime with two intra-op threads, and run inside jobs. Source images come from `Storage` by `image_id`; results are PNGs saved back through `Storage`. Inference runs in `asyncio.to_thread`; handlers call `job.check_cancelled()` between phases.

### Super-resolution — `ml/tasks.py::MlService._superres_work`

The export has a fixed 128×128 input and 512×512 output. The source is capped at 512 px, split into 128×128 tiles, and the last row/column is edge-padded. Each tile is converted to float `[0,1]`, transposed to NCHW, and run; the 4× outputs are stitched at `(4·top, 4·left)`. Output pixels are clipped and rounded. The snapshot reports `scale: 4` and `scaled` when the source exceeded the cap.

### Learned denoising — `ml/tasks.py::MlService._denoise_work`

SCUNet needs H and W divisible by 64 because its encoder downsamples three times and reshapes 8×8 windows. The worker edge-pads to a multiple of 64, runs `[1,3,H,W]` in `[0,1]`, and crops the result back to the working size.

### Background removal — `ml/tasks.py::MlService._background_work`

U2Netp takes 320×320 ImageNet-normalized RGB and returns a sigmoid saliency map. The first output channel is clipped to `[0,1]`, resized bilinearly to the source, and used as the alpha channel of an RGBA PNG. Coverage is the fraction of alpha > 127.

### Interactive segmentation — `ml/tasks.py::MlService._sam_work`

The MobileSAM encoder takes NHWC float `0..255` and returns a `[1,256,64,64]` embedding. The decoder takes the embedding, point coordinates scaled from source pixels to the working image, labels (1 = object, 0 = background), a zero 256×256 mask input, `has_mask_input=[0]`, and `orig_im_size`. Mask = `masks[0,0] > 0`; the result overlays the mask at 45% alpha in safelight red and reports coverage and predicted IoU. Encoder embeddings are cached per `(image_id, width, height)` in an LRU of 8 behind a lock, so repeated clicks only run the decoder.

### Depth — `ml/tasks.py::MlService._depth_work`

Depth-Anything-V2-Small takes 518×518 (a multiple of 14) ImageNet-normalized input and returns a relative inverse-depth map. The map is min–max normalized, colored with a polynomial turbo approximation, resized bicubically to the source, and reported with `relative: true`.

### Classification — `ml/tasks.py::MlService._classify_work`

The image is center-fitted to 224×224, ImageNet-normalized, and run through MobileNetV4. Softmax over 1000 logits; the top five labels come from `config.json` `id2label`.

### Detection — `ml/tasks.py::MlService._detect_work`

DETR resizes the shortest side to 800 and caps the longest side at 1333, then applies ImageNet normalization. Softmax over 92 logits gives class scores; class 91 is “no object” and is filtered along with scores below the threshold. Boxes are center/size normalized coordinates, converted to `x1,y1,x2,y2` in source pixels, sorted by score, capped at 20, drawn with labels, and returned as JSON.

### OCR — `ml/ocr.py`

RapidOCR 3.10 lazily builds one engine with `Global.log_level=error` and two intra-op threads. It returns polygon boxes, texts, and scores; the worker scales boxes back from the 1600 px working image and draws the polygons and labels.

### Neural codec — `ml/neural_codec.py`

The image is edge-padded to a multiple of 64 and passed to the encoder, which emits `y` and `z`. `z_hat = round(z)`; the hyper decoder predicts Gaussian scales and means; `y_hat = round((y−μ)/s)·s + μ`, so symbols are quantized in the mean-shifted domain used by CompressAI. Rate is `Σ −log2(Φ((y_hat+s/2−μ)/σ) − Φ((y_hat−s/2−μ)/σ))` with `σ ≥ 0.11`, plus `8·|zlib(z_hat int16)|` bits, divided by the source pixel count. The decoder reconstructs from `y_hat`; the result is cropped and compared with the source by PSNR. The job evaluates steps 1, 2, 4, 8 (plus the requested step) and a JPEG curve at qualities 20, 35, 50, 65, 80, 95. The reported bpp is an estimate; there is no arithmetic coder.

### Tests

- `apps/api/tests/test_ml.py`: model status, submit-time `503 model_unavailable`, parameter validation, job result/failure, pure helpers (DETR sizing, softmax, resize, turbo, rate estimate), downloader hash check.
- Gated with `NEGARLAB_RUN_ML_TESTS=1` and model presence: every task end to end, 4× super-resolution dimensions, SAM coverage/IoU on a synthetic circle, OCR text, and codec rate/PSNR/curves.
- Web: `apps/web/e2e/smoke.spec.ts` mocks `/api/v1/ml/models`, opens the AI tab, checks the missing-model notice and the SAM canvas, and keeps the zero-console-error assertion.

## W7 — comparison, labs, reports, and pipelines

### Residual and split comparison — `apps/web/src/components/CompareStage.tsx`, `apps/web/src/workers/ip.worker.ts`

The residual is computed per RGB channel as `min(255, 4·|a−b|)`; alpha is set to 255. `mean` and `max` are reported over RGB samples after the same scaling. The split view always clips the processed image with `inset(0 0 0 split%)`: the divider coordinate is physical left, independent of RTL. Keyboard control on the divider is 2% per arrow, 10% with Shift, and Home/End. Tests: e2e split/residual flow; the worker residual is guarded by a size-mismatch error.

### Guided lab progress — `apps/web/src/lib/labProgress.ts`

Progress is `Record<moduleId, boolean[4]>` in `localStorage` under `negarlab-lab-progress`. Reads tolerate corrupt JSON and missing entries; toggles rewrite the full clamped array. Tests: toggle, persistence, and corrupt-value cases.

### Share codec — `apps/web/src/lib/urlState.ts`

State is compact JSON, base64url-encoded in `?s=`. Decoding validates version, language, theme, tab, module, demo id, compare mode, and parameter value types; a malformed link is ignored rather than partially applied. Tests: round-trip and rejection cases.

### Report export — `apps/web/src/lib/report.ts`

The report captures the active module, image label, source and result images, sorted parameter rows, and luma mean/variance/entropy from a one-shot worker `analyze` call. The PNG canvas is `min(1600, max(1000, result.width))` wide; images are letterboxed; text is truncated with an ellipsis by `measureText`. Print uses `@media print`, `@page A4`, hides `[data-app-shell]`, and forces exact colors. Tests: e2e asserts the sheet, the download filename, and the print button without invoking the print dialog.

### Pipeline — `packages/ip/src/pipeline.ts`

Stages run in order on the same RGBA image. Supported ops: `negative`, `equalize`, `otsu`, `gamma`, `stretch`, `quantize`, `threshold`, `mean`, `gaussian`, `median`, `sharpen`, `sobel`, `canny`, and `resize`. `otsu` thresholds luma after converting the Otsu level back to `0..1`. For each stage, PSNR and SSIM (mean) compare the output with the pipeline input only when width and height match; a resize therefore reports null. Raw bytes are `4·width·height`. The runner rejects more than 12 stages (`pipeline_too_long`) and an unknown runtime op (`pipeline_invalid`). The panel caps the working input at 1024 px with nearest resampling before calling the worker. Tests: two-stage chain, cap, resize nulls, alpha preservation, JSON round-trip, unknown keys, bad ranges.
