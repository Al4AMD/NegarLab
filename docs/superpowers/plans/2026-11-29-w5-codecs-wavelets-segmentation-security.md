# W5 — Real Codecs, Wavelets, Segmentation, and Security

> Implementation plan for the full spec W5 row: I09 (real codecs + wavelets), I12
> (segmentation and features), I13 (multimedia security). Written 2026-11-29.
> Execute in order; each task ends with a commit.

## Goal

Close the remaining I09 scope and deliver I12/I13 end to end:

- **I09 codecs**: JPEG XL, HEIC, and JPEG 2000 through real backend encoders;
  controlled JPEG/WebP sweeps through Pillow; encode/decode, size, bpp, PSNR,
  and SSIM in the compression lab.
- **I09 wavelets**: Haar and Daubechies-2 (4-tap) 2D DWT, multi-level
  decomposition/reconstruction, soft thresholding, band inspection.
- **I12 segmentation/features**: k-means, region growing, connected components,
  Hough lines, and Harris corners in TypeScript; watershed, Hough circles,
  template matching, and ORB matching on the backend with OpenCV.
- **I13 security**: LSB steganography, DCT watermarking, Error Level Analysis,
  and EXIF display.

## Non-goals

- No SIFT (ORB is the spec's primary option and is in OpenCV).
- No db4/db8 wavelets; Haar + Daubechies-2 satisfy "Haar and Daubechies".
- No new Python packages. OpenCV is already installed; codecs are system
  binaries.
- No job registry work. Backend I12 and codec calls are synchronous, bounded by
  the 2048 px working cap (D15). This mirrors D13 for NLM.
- No upload of a second template image; template matching crops from the current
  image.

## Baseline

- `dev` is at `c771e5c` (W4 merged to `main`, `dev` synced).
- `pnpm check`: 117 ip tests, 3 web tests, 246 i18n keys.
- `pnpm test:api`: 18 tests. `ruff`, `mypy`, golden pytest (7) green.
- Docker build and runtime verified on `NEGARLAB_HTTP_PORT=8081`.
- pnpm 12.23.0 on darwin-x64 cannot honor the pinned `@pnpm/exe@11.21.0`; prefix
  pnpm commands with `PNPM_CONFIG_PM_ON_FAIL=ignore`.
- `gh` is not installed; use the GitHub REST API with the keychain credential.
- Host port 8080 is occupied; use `NEGARLAB_HTTP_PORT=8081` for Docker.

## Architecture decisions to record

| ID | Decision |
|---|---|
| D15 | I12 backend ops (watershed, Hough circles, template matching, ORB) and codec encode/decode are synchronous multipart PNG endpoints. No job registry or SSE progress. Bounded by the 25 MiB / 64 MP / 2048 px limits. |
| D16 | Wavelets are Haar and Daubechies-2 (4 taps), periodic boundary, multi-level 2D DWT. No db4/db8. |
| D17 | Real codecs run as fixed-array subprocesses (`cjxl`/`djxl`, `heif-enc`/`heif-dec`, `opj_compress`/`opj_decompress`); JPEG/WebP use Pillow. Missing binaries return `503 codec_unavailable`. J2K quality maps to compression ratio `max(1, round((100 - quality) / 5 + 1))`. |
| D18 | DCT watermark uses quantization index modulation on coefficient (3,2) of every 8×8 block in R, G, and B. Header bits repeat 3×, payload bits 3×; detection uses majority vote over 3 channels × 3 repetitions. |

## Files

Create:

```
packages/ip/src/wavelets.ts
packages/ip/src/segmentation.ts
packages/ip/src/features.ts
packages/ip/src/security.ts
packages/ip/test/wavelets.test.ts
packages/ip/test/segmentation.test.ts
packages/ip/test/features.test.ts
packages/ip/test/security.test.ts
packages/ip/test/w5-golden.test.ts
packages/ip/test-data/golden/w5-codecs-wavelets-segmentation-security.json
apps/api/src/negarlab_api/codecs.py
apps/api/src/negarlab_api/vision.py
apps/api/src/negarlab_api/api/routes/codecs.py
apps/api/src/negarlab_api/api/routes/vision.py
apps/api/tests/test_codecs.py
apps/api/tests/test_vision.py
apps/web/src/lib/codec.ts
apps/web/src/lib/vision.ts
apps/web/src/lib/ela.ts
apps/web/src/components/WaveletPanel.tsx
apps/web/src/components/SegmentationPanel.tsx
apps/web/src/components/SecurityPanel.tsx
apps/web/src/components/CodecSection.tsx
```

Modify:

```
packages/ip/src/index.ts
apps/web/src/workers/ip.worker.ts
apps/web/src/lib/png.ts
apps/web/src/lib/denoise.ts
apps/web/src/lib/imageStore.ts
apps/web/src/components/ParameterDock.tsx
apps/web/src/components/CompressionPanel.tsx
apps/web/src/components/TheoryPanel.tsx
apps/web/src/i18n/locales/en/common.json
apps/web/src/i18n/locales/fa/common.json
apps/web/e2e/smoke.spec.ts
apps/api/src/negarlab_api/main.py
docker/api.Dockerfile
.github/workflows/ci.yml
tools/golden/negarlab_golden/generate.py
docs/ALGORITHMS.md
docs/DECISIONS.md
docs/THIRD_PARTY.md
docs/PROGRESS.md
docs/plans/README.md
```

## Task 0: Baseline and plan bookkeeping

**Files:** `docs/PROGRESS.md`, `docs/plans/README.md`, this plan.

- [x] **Step 1: Verify baseline**

```sh
git pull
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm install
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm check
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm test:api
```

Expected: 117 ip tests, 3 web tests, 246 i18n keys, 18 API tests.

- [x] **Step 2: Correct the W5 row**

In `docs/PROGRESS.md` replace:

```md
| W5 | I12 segmentation, I13 security | Next |
```

with:

```md
| W5 | I09 real codecs + wavelets, I12 segmentation/features, I13 security | Next |
```

Change the "Start here" text to W5 and list I09/I12/I13. Keep the environment
notes.

- [x] **Step 3: Link the plan**

Add to `docs/plans/README.md`:

```md
- [W5 — Real codecs, wavelets, segmentation, security](2026-11-29-w5-codecs-wavelets-segmentation-security.md)
```

and set `Next: W6 — I14 AI tools.`

- [x] **Step 4: Commit**

```sh
git add docs
git commit -m "docs: plan wave 5"
```

---

## Task 1: Wavelets

**Files:** `packages/ip/src/wavelets.ts`, `packages/ip/test/wavelets.test.ts`.

**Interfaces:**

```ts
export type WaveletName = "haar" | "db2";
export type WaveletBandName = "approximation" | "horizontal" | "vertical" | "diagonal";

export interface WaveletLevel {
  readonly width: number;
  readonly height: number;
  readonly approximation: Float64Array;
  readonly horizontal: Float64Array;
  readonly vertical: Float64Array;
  readonly diagonal: Float64Array;
}

export interface WaveletDecomposition {
  readonly width: number;
  readonly height: number;
  readonly wavelet: WaveletName;
  readonly levels: WaveletLevel[];
}

export function waveletDecompose(
  image: RgbaImage,
  wavelet: WaveletName,
  levels: number,
): WaveletDecomposition;

export function waveletReconstruct(
  decomposition: WaveletDecomposition,
  threshold?: number,
): RgbaImage;

export function waveletBandView(
  decomposition: WaveletDecomposition,
  level: number,
  band: WaveletBandName,
): RgbaImage;
```

**Algorithm:**

- Convert to luma in `0..1` (BT.601, reuse `rgbaToLuma` values).
- Filters (orthonormal):
  - Haar: `h = [1/√2, 1/√2]`, `g[k] = (-1)^k h[L-1-k]`.
  - db2: `h = [(1+√3)/(4√2), (3+√3)/(4√2), (3-√3)/(4√2), (1-√3)/(4√2)]`,
    same `g` rule.
- Analysis 1D with periodic wrap:
  `lo[i] = Σ_k h[k]·x[(2i+k) mod N]`,
  `hi[i] = Σ_k g[k]·x[(2i+k) mod N]`.
- Synthesis 1D:
  `y[n] = Σ_i lo[i]·h[(n-2i) mod N] + hi[i]·g[(n-2i) mod N]`.
- 2D level: filter rows, then columns. Outputs are the four quadrant bands,
  each `ceil(N/2)` in each dimension.
- Pad odd dimensions to even by repeating the last row/column; crop on
  reconstruction to the stored width/height.
- `levels` is clamped to `1..min(6, floor(log2(min(width, height))))`.
- `waveletReconstruct` applies soft thresholding to all detail coefficients:
  `sign(c)·max(0, |c| - threshold)`. Approximation is never thresholded.
- `waveletBandView` takes a 1-based level. It normalizes by the maximum
  absolute value in the band, maps `0.5 + 0.5·v` to bytes, and returns an opaque
  grayscale RGBA image. For the approximation use its own min/max stretch
  instead.

**Tests (`wavelets.test.ts`):**

- Haar 2-level round-trip on an 8×8 pattern is within `1e-4` per channel.
- db2 1..3 levels round-trip within `1e-4`.
- Odd 7×5 image round-trips.
- Thresholding lowers detail energy and changes the reconstruction.
- `waveletBandView` returns the expected half-size dimensions and alpha 255.
- Invalid wavelet name, levels `0`, and levels above the cap are handled
  (clamp or `RangeError` as documented).

**Commit:** `feat(ip): add wavelet transform`

---

## Task 2: Segmentation

**Files:** `packages/ip/src/segmentation.ts`, `packages/ip/test/segmentation.test.ts`.

**Interfaces:**

```ts
export interface KMeansSegmentation {
  readonly image: RgbaImage;
  readonly labels: Uint8Array;
  readonly centers: Array<readonly [number, number, number]>;
}

export function kMeansSegment(
  image: RgbaImage,
  clusters: number,
  iterations: number,
): KMeansSegmentation;

export interface RegionGrowResult {
  readonly image: RgbaImage;
  readonly mask: Uint8Array;
  readonly area: number;
}

export function regionGrow(
  image: RgbaImage,
  seedX: number,
  seedY: number,
  tolerance: number,
  connectivity: 4 | 8,
): RegionGrowResult;

export interface ComponentsResult {
  readonly image: RgbaImage;
  readonly labels: Uint32Array;
  readonly count: number;
  readonly largest: number;
}

export function connectedComponents(
  image: RgbaImage,
  threshold: number,
  connectivity: 4 | 8,
): ComponentsResult;
```

**Algorithm:**

- `kMeansSegment`:
  - Clamp clusters `2..16`, iterations `1..20`.
  - Sample at most 20,000 pixels with an integer stride, same cap as the
    palette lab.
  - Initialize centers from evenly spaced samples (deterministic, no seed).
  - Assign by squared RGB distance; recompute means; keep a previous center if
    a cluster becomes empty.
  - Map every pixel to its nearest final center. `image` uses the rounded
    centers and preserves alpha.
- `regionGrow`:
  - Clamp the seed to the image and tolerance to `0..1`.
  - Compare neighbors against the **seed color**, not the running mean.
  - Euclidean RGB distance `<= tolerance * 255`.
  - BFS with 4 or 8 connectivity. Outside the region: grayscale at 35%
    brightness. Inside: original color. Alpha preserved.
  - `mask` is 1 for the region.
- `connectedComponents`:
  - Foreground is luma `>= threshold` (`0..255`).
  - BFS labels with 4 or 8 connectivity; background label 0.
  - `count` excludes background; `largest` is the largest component size.
  - `image` uses a deterministic palette
    `[(label·73) % 256, (label·151) % 256, (label·199) % 256]`; background is
    black. Alpha 255.

**Tests:**

- k-means on a two-color synthetic image separates the colors; labels length is
  `w*h`; alpha preserved; deterministic across runs.
- Region growing fills a connected block, stops at a hard edge, and respects
  tolerance and connectivity.
- Connected components finds two separated squares, ignores background, and
  reports `count = 2` and the correct `largest`.
- 4-connectivity splits a diagonal bridge that 8-connectivity joins.
- Empty image and out-of-range parameters are handled.

**Commit:** `feat(ip): add segmentation`

---

## Task 3: Features

**Files:** `packages/ip/src/features.ts`, `packages/ip/test/features.test.ts`.

**Interfaces:**

```ts
export interface HoughLine {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly votes: number;
}

export interface LineDetection {
  readonly image: RgbaImage;
  readonly lines: HoughLine[];
}

export function houghLines(
  image: RgbaImage,
  threshold: number,
  minLength: number,
): LineDetection;

export interface Corner {
  readonly x: number;
  readonly y: number;
  readonly response: number;
}

export interface CornerDetection {
  readonly image: RgbaImage;
  readonly corners: Corner[];
}

export function harrisCorners(
  image: RgbaImage,
  threshold: number,
  window: 3 | 5,
): CornerDetection;
```

**Algorithm:**

- `houghLines`:
  - Reuse `cannyEdges(image, 0.1, 0.3, 1)`; an edge is a pixel with luma > 0.5.
  - Theta: 180 bins of 1°. Rho: 1 px bins, offset by the image diagonal.
  - Accumulate `rho = x·cosθ + y·sinθ`.
  - `threshold` is the minimum vote count (`10..200`).
  - Take local maxima in a 5×5 accumulator neighborhood, sort by votes, keep at
    most 20 lines.
  - Convert each `(rho, theta)` to a line clipped to the image rectangle;
    discard lines shorter than `minLength * diagonal`.
  - Overlay 1 px red lines on the original. Return votes.
- `harrisCorners`:
  - Luma in `0..1`. Gradients with central differences.
  - Products `Ixx, Iyy, Ixy`, box-summed over a 3×3 or 5×5 window.
  - Response `R = Ixx·Iyy - Ixy² - 0.04·(Ixx+Iyy)²`.
  - Threshold is a fraction of the maximum response (`0.01..0.2`).
  - 3×3 non-maximum suppression; keep at most 500 corners sorted by response.
  - Overlay a 3×3 red square at each corner. Return responses.

**Tests:**

- Hough finds a horizontal and a vertical white line on a black 64×64 image
  within a few pixels; votes are positive; overlay differs from the source.
- Harris finds the four inner corners of a white square on black; no corners on
  a flat image.
- Invalid threshold/window values are clamped or rejected consistently.

**Commit:** `feat(ip): add Hough lines and Harris corners`

---

## Task 4: Security primitives

**Files:** `packages/ip/src/security.ts`, `packages/ip/test/security.test.ts`.

**Interfaces:**

```ts
export function lsbCapacity(image: RgbaImage): number;
export function lsbEmbed(image: RgbaImage, text: string): RgbaImage;
export function lsbExtract(image: RgbaImage): string;
export function lsbDifference(original: RgbaImage, embedded: RgbaImage): RgbaImage;

export function dctWatermarkCapacity(image: RgbaImage): number;
export function dctWatermarkEmbed(image: RgbaImage, text: string, strength: number): RgbaImage;
export function dctWatermarkDetect(image: RgbaImage, strength: number): string;

export function elaDifference(
  original: RgbaImage,
  recompressed: RgbaImage,
  scale: number,
): RgbaImage;
```

**LSB:**

- Capacity: `floor(w·h·3/8) - 4` bytes, minimum 0.
- Bit stream: 32-bit big-endian byte length, then UTF-8 bytes MSB-first.
- Write bits into the LSB of R, G, B in raster order; skip alpha.
- `lsbExtract` reads the length; throw `Error("no_payload")` when the length is
  invalid or exceeds capacity.
- `lsbDifference` sets a channel to 255 when its LSB changed, else 0; alpha 255.
- Throw `RangeError("payload_too_large")` on overflow.

**DCT watermark:**

- Blocks: `floor(w/8) · floor(h/8)`. Coefficient index 26 = row 3, column 2.
- Capacity bytes:
  `floor((blocks - 32·3) / (3·8))`, minimum 0.
- Bit stream: 32-bit length + UTF-8 payload. Header bits repeat 3×, payload
  bits 3×. Each repetition consumes one block and writes the same bit into the
  R, G, and B coefficient.
- Embed with quantization index modulation:
  `q = round(c/strength)`; if `(q & 1) !== bit`, move `q` away from zero by 1;
  `c' = q·strength`; inverse DCT, clamp, write back.
- Detection: read `q = round(c/strength)`, bit `= q & 1` (works for negative
  odd values in JS), majority over 3 channels × repetitions.
- Strength is `5..50`; clamp.
- Alpha preserved.
- Throw `RangeError("payload_too_large")` on overflow.

**ELA:**

- `abs(original - recompressed) · scale`, clamped to 255, alpha 255.
- Scale is `1..50`.

**Tests:**

- LSB round-trips ASCII and Persian UTF-8 text; capacity boundary; overflow
  throws; alpha untouched; difference image marks changed channels.
- DCT watermark round-trips text on a 96×96 pattern at strength 20; capacity
  boundary; alpha preserved; detection after `jpegReconstruct(quality=95)`
  returns the same text (raise strength or repetition only if this fails; do not
  weaken the test to a no-op).
- ELA difference is zero for identical images and grows with scale.

**Commit:** `feat(ip): add steganography, watermarking, and ELA`

---

## Task 5: W5 golden vectors

**Files:** `tools/golden/negarlab_golden/generate.py`,
`packages/ip/test-data/golden/w5-codecs-wavelets-segmentation-security.json`,
`packages/ip/test/w5-golden.test.ts`.

- [x] **Step 1: Add `build_w5_vectors()`**

Use the existing 8×8 `pattern_rgba()` for wavelets, segmentation, and LSB. Add
a deterministic 96×96 pattern for the DCT watermark (144 blocks = 2 payload
bytes at 3× repetition):

```python
def pattern96_rgba() -> np.ndarray:
    xs = np.arange(96)
    ys = np.arange(96)[:, None]
    r = (xs * 37 + ys * 11) % 256
    g = (xs * 17 + ys * 53) % 256
    b = (xs * 97 + ys * 7) % 256
    a = np.full((96, 96), 255)
    return np.stack([r, g, b, a], axis=-1).astype(np.uint8)
```

Mirror the TS algorithms in NumPy:

- Haar and db2 2-level bands and reconstruction.
- k-means 3 clusters, 4 iterations on the 8×8 input (sample all 64 pixels).
- Region grow from `(0, 0)`, tolerance `0.1`, 4-connectivity.
- Connected components at threshold `128`, 8-connectivity.
- LSB embed of `"abc"` into the 8×8 input.
- DCT watermark embed of `"hi"` at strength 20 into the 96×96 input.
- ELA difference of the 8×8 input against a 3×3 box-blurred copy, scale 4.

Expected keys:

```json
{
  "input8": {"width": 8, "height": 8, "rgba": []},
  "input96": {"width": 96, "height": 96, "rgba": []},
  "expected": {
    "wavelet": {"haar": {...}, "db2": {...}},
    "kmeans": {"labels": [], "centers": [], "image": []},
    "regionGrow": {"mask": [], "area": 0, "image": []},
    "components": {"labels": [], "count": 0, "largest": 0, "image": []},
    "lsb": {"embedded": [], "text": "abc"},
    "dct": {"watermarked": [], "text": "hi"},
    "ela": {"image": []}
  },
  "tolerance": 1e-6,
  "source": "tools/golden/negarlab_golden/generate.py"
}
```

- [x] **Step 2: Wire the generator**

Add `W5_OUT`, call `write_w5_vectors(W5_OUT)` in `main()`, and add
`test_w5_vectors_are_deterministic` next to the existing determinism tests.

- [x] **Step 3: Add the TS golden test**

`w5-golden.test.ts` reconstructs `input8`/`input96`, runs the TS functions, and
asserts byte-exact LSB/segmentation images and labels, wavelet floats within
`1e-6`, and the DCT watermarked image within ±1 per channel (floating DCT
rounding can flip a boundary byte). In the NumPy mirror use
`np.floor(x + 0.5)` for `Math.round` and keep the first-center tie break.

- [x] **Step 4: Verify**

```sh
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm gen:golden
git diff --exit-code -- packages/ip/test-data/golden
cd tools/golden && uv run pytest -q
```

Expected: no diff; 8 golden tests pass.

**Commit:** `test(ip): add w5 golden vectors`

---

## Task 6: Exports and worker RPC

**Files:** `packages/ip/src/index.ts`, `apps/web/src/workers/ip.worker.ts`.

- [x] **Step 1: Export the new API**

Add type and value exports for wavelets, segmentation, features, and security.
Keep the file alphabetical within each block.

- [x] **Step 2: Add worker requests**

```ts
export type WaveletRequest =
  | { kind: "decompose"; wavelet: WaveletName; levels: number }
  | { kind: "reconstruct"; decomposition: WaveletDecomposition; threshold: number }
  | { kind: "band"; decomposition: WaveletDecomposition; level: number; band: WaveletBandName };

export type SegmentRequest =
  | { kind: "kmeans"; clusters: number; iterations: number }
  | { kind: "region"; seedX: number; seedY: number; tolerance: number; connectivity: 4 | 8 }
  | { kind: "components"; threshold: number; connectivity: 4 | 8 }
  | { kind: "hough"; threshold: number; minLength: number }
  | { kind: "harris"; threshold: number; window: 3 | 5 };

export type SecurityRequest =
  | { kind: "lsb-embed"; text: string }
  | { kind: "lsb-extract" }
  | { kind: "lsb-difference"; embedded: RgbaImage }
  | { kind: "dct-embed"; text: string; strength: number }
  | { kind: "dct-detect"; strength: number };
```

Add to `WorkerApi`:

```ts
wavelet(image: RgbaImage, request: WaveletRequest): RgbaImage | WaveletDecomposition;
segment(image: RgbaImage, request: SegmentRequest): RgbaImage | KMeansSegmentation | RegionGrowResult | ComponentsResult | LineDetection | CornerDetection;
security(image: RgbaImage, request: SecurityRequest): RgbaImage | string;
```

The worker returns the raw result object. Panels narrow by request kind:
`"levels" in` for a decomposition, `"centers" in` for k-means, `"mask" in` for
region growing, `"count" in` for components, `"lines" in` for Hough, and
`"corners" in` for Harris. `security` returns a string only for extract/detect;
otherwise it returns an image.

- [x] **Step 3: Verify**

```sh
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm --filter @negarlab/ip test
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm --filter @negarlab/web typecheck
```

**Commit:** `feat(ip): expose w5 operations to the worker`

---

## Task 7: Backend real codecs

**Files:** `apps/api/src/negarlab_api/codecs.py`,
`apps/api/src/negarlab_api/api/routes/codecs.py`,
`apps/api/tests/test_codecs.py`, `apps/api/src/negarlab_api/main.py`,
`docker/api.Dockerfile`, `.github/workflows/ci.yml`, `docs/THIRD_PARTY.md`.

**Interfaces:**

```python
# codecs.py
FORMATS = {"jpeg", "webp", "jxl", "heic", "j2k"}
MEDIA_TYPES = {
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "jxl": "image/jxl",
    "heic": "image/heic",
    "j2k": "image/jp2",
}

def encode_image(png: bytes, fmt: str, quality: int) -> bytes: ...
def decode_image(raw: bytes, fmt: str) -> bytes: ...  # returns PNG
```

**Implementation:**

- Convert the prepared RGBA PNG to RGB with Pillow before encoding. Codec
  comparisons ignore alpha; document this.
- JPEG/WebP: Pillow `save(format="JPEG"|"WEBP", quality=quality)`.
- JXL:
  - encode `cjxl in.png out.jxl -q {quality} --effort 7`
  - decode `djxl in.jxl out.png`
- HEIC:
  - encode `heif-enc in.png -q {quality} -o out.heic`
  - decode `heif-dec in.heic out.png`
- J2K:
  - ratio `max(1, round((100 - quality) / 5 + 1))`
  - encode `opj_compress -i in.png -o out.j2k -r {ratio} -I`
  - decode `opj_decompress -i in.j2k -o out.png`
- Use `tempfile.TemporaryDirectory`, fixed argument lists, no shell,
  `subprocess.run(..., capture_output=True, timeout=30, check=False)`.
- Missing binary (`shutil.which` is `None`) raises
  `ApiError("codec_unavailable", 503, ...)`.
- Non-zero exit raises `ApiError("codec_failed", 500, ...)`; include the last
  stderr line, capped at 200 chars.
- Output larger than 50 MiB raises `ApiError("codec_too_large", 413, ...)`.

**Routes:**

```python
@router.post("/codecs/encode")
def encode(
    file: UploadFile = File(...),
    format: str = Form(...),
    quality: int = Form(90),
    settings: Settings = Depends(get_app_settings),
) -> Response: ...

@router.post("/codecs/decode")
def decode(
    file: UploadFile = File(...),
    format: str = Form(...),
    settings: Settings = Depends(get_app_settings),
) -> Response: ...
```

- Validate `format in FORMATS` and `1 <= quality <= 100`, else 422
  `invalid_format` / `invalid_quality`.
- Reuse the upload limit check from `denoise.py`; call `prepare_image` on
  encode input.
- Encode returns `media_type=MEDIA_TYPES[format]` and
  `X-Encoded-Bytes: str(len(encoded))`.
- Decode reads the encoded bytes with the upload limit, calls `decode_image`,
  and returns `image/png`. Do **not** call `prepare_image` on encoded JXL/HEIC/J2K
  bytes; Pillow cannot open them. Validate the decoded PNG dimensions against
  `image_max_pixels` and `working_cap_px` after decoding.
- Register both routers in `main.py`.

**Docker:**

```dockerfile
USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libjxl-tools libheif-examples libopenjp2-tools \
    && rm -rf /var/lib/apt/lists/*
USER 1000
```

Place after `uv sync` and before `COPY apps/api/src`.

**CI:** add the same `apt-get` step to the `api` job before `uv sync`.

**THIRD_PARTY:** add rows for `libjxl-tools` (BSD-3-Clause), `libheif-examples`
(LGPL-3.0), `libopenjp2-tools` (BSD-2-Clause); remove the "added in the
compression wave" placeholder sentence.

**Tests (`test_codecs.py`):**

- JPEG and WebP: encode returns the declared media type and non-empty bytes;
  decode returns an 8×8 RGBA PNG; alpha is opaque after RGB round-trip.
- JXL/HEIC/J2K: `pytest.mark.skipif(shutil.which(...) is None)`; encode/decode
  round-trip.
- Invalid format 422, quality 0/101 422, non-image 415.
- `codec_unavailable`: monkeypatch `shutil.which` to return `None`, expect 503.
- Encode response `X-Encoded-Bytes` matches the body length.

**Commit:** `feat(api): add real codec endpoints`

---

## Task 8: Backend segmentation and features

**Files:** `apps/api/src/negarlab_api/vision.py`,
`apps/api/src/negarlab_api/api/routes/vision.py`, `apps/api/tests/test_vision.py`,
`apps/api/src/negarlab_api/main.py`.

**Interfaces:**

```python
def watershed(png: bytes, min_distance: int, threshold_scale: float) -> bytes: ...
def hough_circles(png: bytes, min_dist: int, param2: int, min_radius: int, max_radius: int) -> bytes: ...
def template_match(png: bytes, x: int, y: int, size: int) -> bytes: ...
def orb_matches(png: bytes, nfeatures: int, rotate: float, scale: float) -> bytes: ...
```

All return annotated PNG bytes. Decode with `cv2.imdecode`, preserve alpha only
where the annotation allows (opaque output is fine).

**Routes:**

- `POST /segment/watershed` — `min_distance` 1..50, `threshold_scale` 0.1..3.
- `POST /features/hough-circles` — `min_dist` 1..200, `param2` 1..100,
  `min_radius` 1..500, `max_radius` >= min.
- `POST /features/template-match` — `x`, `y`, `size` 8..256; clamp the crop to
  the image; reject a template smaller than 8×8.
- `POST /features/orb` — `nfeatures` 50..2000, `rotate` -45..45, `scale`
  0.5..1.5.
- All reuse the upload limit and `prepare_image`; return `image/png`.

**Implementation:**

- Watershed:
  - Gray → Otsu → distance transform → normalize.
  - Sure foreground: distance `> threshold_scale * 0.5 * max(distance)`.
  - Sure background: dilated Otsu mask.
  - Markers: `connectedComponents(sure_fg) + 1`; unknown 0.
  - `cv2.watershed(bgr, markers)`; draw `markers == -1` in red.
- Hough circles:
  - Gray → median blur 5 → `cv2.HoughCircles` with `HOUGH_GRADIENT`, `dp=1`,
    `param1=100`, `param2`, radius bounds.
  - Draw circles green, centers red.
- Template matching:
  - Crop `size × size` at `(x, y)`; `cv2.matchTemplate` with
    `TM_CCOEFF_NORMED`; `minMaxLoc`; draw the best rectangle.
- ORB:
  - `cv2.ORB_create(nfeatures)`.
  - Transform a copy: rotate around the center by `rotate`, scale by `scale`.
  - Detect/describe both; `BFMatcher(NORM_HAMMING, crossCheck=True)`; sort by
    distance; draw the top 50 matches on a side-by-side canvas.

**Tests (`test_vision.py`):**

- Each endpoint returns 200 `image/png` with the input dimensions (ORB returns
  double width).
- Parameter validation returns 422.
- Non-image returns 415.
- A synthetic white circle on black returns a PNG (do not assert exact detections;
  OpenCV tuning is version-dependent).

**Commit:** `feat(api): add segmentation and feature endpoints`

---

## Task 9: Web clients and metadata

**Files:** `apps/web/src/lib/png.ts`, `apps/web/src/lib/denoise.ts`,
`apps/web/src/lib/codec.ts`, `apps/web/src/lib/vision.ts`,
`apps/web/src/lib/ela.ts`, `apps/web/src/lib/imageStore.ts`.

- [x] **Step 1: Extend PNG helper**

Add:

```ts
export async function encodeJpeg(image: RgbaImage, quality: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas_unavailable");
  context.putImageData(
    new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
    0,
    0,
  );
  return canvas.convertToBlob({ type: "image/jpeg", quality: quality / 100 });
}
```

- [x] **Step 2: Codec client**

```ts
export type CodecFormat = "jpeg" | "webp" | "jxl" | "heic" | "j2k";

export interface EncodedImage {
  format: CodecFormat;
  bytes: Uint8Array;
  size: number;
}

export async function encodeCodec(
  image: RgbaImage,
  format: CodecFormat,
  quality: number,
): Promise<EncodedImage> {
  const form = new FormData();
  form.append("file", await encodePng(image), "image.png");
  form.append("format", format);
  form.append("quality", String(quality));
  const response = await fetch("/api/v1/codecs/encode", { method: "POST", body: form });
  if (!response.ok) throw new Error(`codec_failed_${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return { format, bytes, size: bytes.byteLength };
}

export async function decodeCodec(encoded: EncodedImage): Promise<RgbaImage> {
  const form = new FormData();
  form.append("file", new Blob([encoded.bytes]), `image.${encoded.format}`);
  form.append("format", encoded.format);
  const response = await fetch("/api/v1/codecs/decode", { method: "POST", body: form });
  if (!response.ok) throw new Error(`codec_decode_failed_${response.status}`);
  return decodeImageBlob(await response.blob());
}
```

- [x] **Step 3: Vision client**

```ts
export type VisionRequest =
  | { kind: "watershed"; minDistance: number; thresholdScale: number }
  | { kind: "circles"; minDist: number; param2: number; minRadius: number; maxRadius: number }
  | { kind: "template"; x: number; y: number; size: number }
  | { kind: "orb"; nfeatures: number; rotate: number; scale: number };

export async function runVision(image: RgbaImage, request: VisionRequest): Promise<RgbaImage> {
  const path =
    request.kind === "watershed"
      ? "/api/v1/segment/watershed"
      : `/api/v1/features/${request.kind === "circles" ? "hough-circles" : request.kind === "template" ? "template-match" : "orb"}`;
  const form = new FormData();
  form.append("file", await encodePng(image), "image.png");
  for (const [key, value] of Object.entries(request)) {
    if (key !== "kind") form.append(key, String(value));
  }
  const response = await fetch(path, { method: "POST", body: form });
  if (!response.ok) throw new Error(`vision_failed_${response.status}`);
  return decodeImageBlob(await response.blob());
}
```

- [x] **Step 4: ELA client**

```ts
export async function errorLevelAnalysis(
  image: RgbaImage,
  quality: number,
  scale: number,
): Promise<RgbaImage> {
  const recompressed = await decodeImageBlob(await encodeJpeg(image, quality));
  return elaDifference(image, recompressed, scale);
}
```

- [x] **Step 5: Store EXIF**

Change `ingestFile` to return `{ imageId, exif }` from the ingest JSON. Add
`metadata: Record<string, unknown> | null` to `ImageState`; set it in
`loadFile`, clear it in `loadDemo`/`clear`. `SecurityPanel` reads
`metadata?.exif`.

- [x] **Step 6: Verify**

```sh
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm --filter @negarlab/web typecheck
```

**Commit:** `feat(web): add codec, vision, ELA, and metadata clients`

---

## Task 10: Codec and wavelet UI

**Files:** `apps/web/src/components/CodecSection.tsx`,
`apps/web/src/components/WaveletPanel.tsx`,
`apps/web/src/components/CompressionPanel.tsx`.

**CodecSection:**

- Format buttons: JPEG, WebP, JXL, HEIC, J2K (`data-testid="codec-jxl"` etc.).
- Quality slider 1..100.
- Encode button (`data-testid="codec-encode"`), busy state.
- On success: decode the bytes and compute `metricsCompare(image, decoded)` in
  the worker; show size, bpp `size*8/(w*h)`, PSNR, SSIM, and set the preview to
  the decoded image.
- On `503`, show `dock.codec.unavailable`; on other failures `dock.codec.failed`.
- Reset restores the preview to `null`.
- Render inside `CompressionPanel` below the lossless table, wrapped in a
  `<details open>` with the `dock.codec.title` summary.

**WaveletPanel:**

- Wavelet buttons: Haar, db2 (`data-testid="wavelet-db2"`).
- Levels 1..4; threshold 0..0.2 step 0.005.
- View buttons: reconstructed, approximation, horizontal, vertical, diagonal.
- Debounced 200 ms: decompose once per wavelet/levels; reconstruct with the
  threshold; band view for the selected band.
- Preview: reconstruction or the selected band.
- Show the number of coefficients and the detail energy after thresholding.
- Reset.
- `TheoryPanel topic="wavelet"`.

**Tests:** web unit tests are not required for canvas-free panels; e2e covers
the flow.

**Commit:** `feat(web): add codec and wavelet labs`

---

## Task 11: Segmentation and security UI

**Files:** `apps/web/src/components/SegmentationPanel.tsx`,
`apps/web/src/components/SecurityPanel.tsx`.

**SegmentationPanel:**

- Mode buttons: k-means, region, components, Hough lines, Harris, watershed,
  circles, template, ORB (`data-testid="segment-kmeans"`, etc.).
- TS modes run through the worker with a 200 ms debounce. Backend modes run on a
  "Run" button with a busy state, because each call is a round trip.
- Controls:
  - k-means: clusters 2..8, iterations 1..10.
  - region: seed X/Y numeric, tolerance 0..0.5, 4/8 connectivity.
  - components: threshold 0..255, 4/8 connectivity.
  - Hough lines: threshold 10..200, min length 0..0.8.
  - Harris: threshold 0.01..0.2, window 3/5.
  - watershed: min distance 1..50, threshold scale 0.1..3.
  - circles: min distance, accumulator threshold, radius range.
  - template: x, y, size 8..256.
  - ORB: features 50..2000, rotate -45..45, scale 0.5..1.5.
- Stats: cluster count, region area, component count/largest, line count, corner
  count, or "done" for backend modes.
- Reset.

**SecurityPanel:**

- Mode buttons: LSB, DCT, ELA, EXIF (`data-testid="security-lsb"` etc.).
- LSB:
  - Text area, capacity readout, Embed, Extract, Difference toggle.
  - Embed stores the embedded image and sets the preview. Extract reads from the
    **embedded** image and shows the text. Difference previews
    `lsbDifference(source, embedded)`.
- DCT:
  - Text, strength 5..50, capacity, Embed, Detect, Difference.
  - Detect reads from the **embedded** image and shows the text.
- ELA:
  - Quality 50..95, scale 1..50, Analyze button; calls `errorLevelAnalysis`
    (canvas JPEG recompression) and sets the preview.
- EXIF:
  - Table of the stored summary: make, model, datetime, exposure, f-number, ISO,
    focal length, `gps_present`. Show `dock.security.noExif` when absent.
  - Never render GPS coordinates; the API never sends them.
- Reset.

**Commit:** `feat(web): add segmentation and security labs`

---

## Task 12: Tabs, theory, and i18n

**Files:** `apps/web/src/components/ParameterDock.tsx`,
`apps/web/src/components/TheoryPanel.tsx`,
`apps/web/src/i18n/locales/en/common.json`,
`apps/web/src/i18n/locales/fa/common.json`.

- Add tabs `wavelet`, `segment`, `security` (after `noise`). Do not add a
  separate codec tab; it lives inside Compression.
- Add `TheoryTopic` values and formulas:
  - `wavelet`: DWT filter bank
    `c_j[k] = Σ_n h[n-2k] c_{j-1}[n]`,
    `d_j[k] = Σ_n g[n-2k] c_{j-1}[n]`.
  - `segment`: `argmin_S Σ_{i=1}^K Σ_{x∈S_i} ||x - μ_i||²`.
  - `security`: `c' = Q(c/Δ)·Δ`, `e(x,y) = |f(x,y) - J_Q(f)(x,y)|`.
- Add bilingual `dock.codec`, `dock.wavelet`, `dock.segment`, `dock.security`,
  `dock.tabs.*`, and `theory.*` keys. Keep en/fa in sync.
- Reuse existing slider/button styles; add `data-testid` attributes used by
  e2e.

**Verify:**

```sh
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm check
```

Expected: all typechecks and i18n key parity pass.

**Commit:** `feat(web): add w5 tabs and theory`

---

## Task 13: E2E and close-out

**Files:** `apps/web/e2e/smoke.spec.ts`, `docs/ALGORITHMS.md`,
`docs/DECISIONS.md`, `docs/PROGRESS.md`, `docs/plans/README.md`, this plan.

- [x] **Step 1: Extend e2e (browser-only paths)**

After the noise block:

```ts
await page.getByTestId("tab-wavelet").click();
await page.getByTestId("wavelet-db2").click();
await expect(page.getByTestId("stage-preview")).toBeVisible();
await page.getByTestId("wavelet-reset").click();

await page.getByTestId("tab-segment").click();
await page.getByTestId("segment-kmeans").click();
await expect(page.getByTestId("stage-preview")).toBeVisible();
await page.getByTestId("segment-reset").click();

await page.getByTestId("tab-security").click();
await page.getByTestId("security-lsb").click();
await page.getByTestId("security-payload").fill("negarlab");
await page.getByTestId("security-embed").click();
await expect(page.getByTestId("stage-preview")).toBeVisible();
await page.getByTestId("security-extract").click();
await expect(page.getByTestId("security-extracted")).toContainText("negarlab");
await page.getByTestId("security-reset").click();
```

Do not click codec or backend vision modes; the e2e preview has no API server.

- [x] **Step 2: Docs**

`ALGORITHMS.md` — add:

- Wavelets: filters, periodic analysis/synthesis, thresholding, test locations.
- Segmentation: k-means sampling cap, region growing, connected components.
- Features: Hough accumulator, Harris response/NMS.
- Security: LSB header, DCT QIM, ELA definition and forensic limits.
- Codecs: subprocess formats, quality mapping, missing-binary behavior.

`DECISIONS.md` — append D15–D18.

`THIRD_PARTY.md` — codec binary rows (if not already in Task 7).

`PROGRESS.md` — set W5 to Done, W6 to Next, add the W5 log entry with the full
verification evidence.

`plans/README.md` — mark W5, set Next W6.

This plan — tick all boxes and append Completion Notes.

- [x] **Step 3: Full verification**

```sh
./node_modules/.bin/biome check --write .
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm check
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm test:api
uv run --directory apps/api ruff check .
uv run --directory apps/api mypy src
cd tools/golden && uv run pytest -q
cd ../..
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm gen:golden
git diff --exit-code -- packages/ip/test-data/golden
PNPM_CONFIG_PM_ON_FAIL=ignore pnpm e2e
```

Expected: all green, no golden diff, e2e zero console errors.

- [x] **Step 4: Docker smoke**

```sh
NEGARLAB_HTTP_PORT=8081 docker compose build
NEGARLAB_HTTP_PORT=8081 docker compose up -d
curl -fsS http://127.0.0.1:8081/api/v1/health
curl -s -o /tmp/w5.jxl -w "%{http_code} %{size_download}\n" \
  -F "file=@apps/web/public/demo/color-checker.png;type=image/png" \
  -F "format=jxl" -F "quality=90" \
  http://127.0.0.1:8081/api/v1/codecs/encode
curl -s -o /tmp/w5-decoded.png -w "%{http_code} %{content_type}\n" \
  -F "file=@/tmp/w5.jxl;type=image/jxl" -F "format=jxl" \
  http://127.0.0.1:8081/api/v1/codecs/decode
curl -s -o /tmp/w5-watershed.png -w "%{http_code} %{content_type}\n" \
  -F "file=@apps/web/public/demo/color-checker.png;type=image/png" \
  -F "min_distance=5" -F "threshold_scale=1" \
  http://127.0.0.1:8081/api/v1/segment/watershed
docker compose down
```

Expected: health 200; JXL encode/decode 200; watershed 200 `image/png`.

- [x] **Step 5: Commit and PR**

```sh
git add apps/web/e2e docs
git commit -m "test(web): cover w5 browser labs in e2e"
git add docs
git commit -m "docs: close out wave 5"
git push origin dev
```

Open the phase PR with the REST API (no `gh`), body listing I09/I12/I13,
D15–D18, and the verification evidence. Merge only when all checks are green.

---

## Verification matrix

| Check | Command | Expected |
|---|---|---|
| Format/lint/types | `pnpm check` | green |
| IP unit + golden | included in `pnpm check` | all new tests pass |
| API | `pnpm test:api` | 30+ tests |
| Python lint/types | `ruff check .`, `mypy src` | clean |
| Golden generator | `uv run pytest -q` in `tools/golden` | 8 passed |
| Golden reproducibility | `pnpm gen:golden` + diff | no diff |
| E2E | `pnpm e2e` | 1 passed, zero console errors |
| Docker | build + codec/vision smoke | 200s |

## Risks and mitigations

- **Codec binaries absent on macOS dev.** Unit tests skip; Docker and CI install
  them. The UI shows `codec_unavailable`.
- **HEIC encoder quality/arg differences.** Verify `heif-enc --help` in the
  Docker image during Task 7; adjust flags once and record the exact command in
  `ALGORITHMS.md`.
- **DCT watermark fragility.** Start at strength 20 and 3× repetition; test
  JPEG 95. If it fails, raise strength or repetition, not the test threshold.
- **Watershed marker tuning.** Tests assert only status/shape; visual tuning is
  manual. Keep parameters exposed.
- **E2E has no backend.** Only TS paths are clicked; backend modes are covered by
  API tests and Docker smoke.
- **Wavelet boundary errors.** Round-trip tests on even and odd sizes catch
  filter/synthesis mistakes before golden vectors.

## Review focus

- Wavelet synthesis uses the same filters as analysis and reconstructs exactly.
- k-means is deterministic and bounded; no full-resolution O(N·K·I) loop.
- LSB and DCT never touch alpha; capacity checks happen before writing.
- DCT detection works for negative odd quantized values.
- Codec subprocesses use fixed argument arrays, timeouts, temp dirs, and no shell.
- No GPS coordinates in the EXIF UI.
- Every new backend endpoint reuses the upload/pixel limits.

## Completion Notes

- All 22 steps completed; W5 shipped on `dev` with one phase PR to `main`.
- `@negarlab/ip` gained `wavelets.ts`, `segmentation.ts`, `features.ts`, and
  `security.ts`, plus the W5 golden fixture. Tests: 159 ip tests green.
- API gained synchronous codec endpoints (`/codecs/encode|decode`) and vision
  endpoints (`/segment/watershed`, `/features/hough-circles`,
  `/features/template-match`, `/features/orb`). Tests: 29 passed, 3 skipped on
  the macOS host because the codec tools are absent.
- Web gained codec/vision/ELA/EXIF clients, a codec comparison inside
  Compression, and Wavelet/Segment/Security tabs with bilingual theory.
- Deviations:
  - HEIC decode tries `heif-dec` then `heif-convert`, because Debian bookworm
    ships the latter name. The API image uses Ubuntu 24.04 with the
    `libheif-plugin-x265` and `libheif-plugin-libde265` plugins; trixie's
    libheif has no HEVC encoder.
  - The DCT "Difference" view uses the generic absolute ELA diff at scale 8
    because no separate DCT difference function was specified.
- Verification evidence: `pnpm check` green (159 ip + 3 web tests, i18n 341
  keys), API pytest 29 passed/3 skipped, ruff/mypy clean, golden pytest 8
  passed, `pnpm gen:golden` produced no diff, Playwright e2e passed with zero
  console errors, Docker smoke returned 200 for health, JXL/HEIC/J2K
  encode/decode, and watershed PNG.
