# W7 — Education, Quality of Life, Pipeline, and Release

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete I15 education content, I17 quality of life, I18 pipeline builder, and the W7 release deliverables (Persian review, accessibility/performance pass, report, slides, deployment).

**Architecture:** One shared lab store holds the active tab, module, shared parameters, comparison mode, and demo selection. The URL is a versioned, validated projection of that store, so a share link restores the lab without uploading user images. New surfaces are self-contained: a comparison stage, a guided lab dialog, a printable report dialog, and a pipeline tab that executes a typed chain in the existing IP worker. Report and slides are static RTL documents built to PDF with Playwright, following the AvaLab pattern.

**Tech Stack:** React 19, TypeScript strict, Zustand, Vite, Tailwind v4, i18next, Comlink worker, KaTeX, Playwright, Vitest, `@negarlab/ip`.

**Spec:** `docs/superpowers/specs/2026-11-23-negarlab-design.md` (§5 I15/I17/I18, §7, §8, §9, §11, §12 W7)

## Global Constraints

- Persian is the default language and direction; every new string exists in both `apps/web/src/i18n/locales/fa/common.json` and `.../en/common.json`.
- Technical readouts stay LTR with Latin digits via the existing `numeric` class.
- No new production dependency for PDF, URL state, or pipeline execution. Use the browser print pipeline, `URL`/`history`, and the existing worker.
- No DSP on the main thread. All image work goes through `packages/ip` in `apps/web/src/workers/ip.worker.ts`.
- Uploaded images are never encoded into a share URL. Share links carry demo names and parameters only.
- Working image cap stays 2048 px; the pipeline additionally caps its input at 1024 px and 12 stages.
- Every new interactive surface is keyboard operable, has a visible focus state, a translated accessible name, and respects `prefers-reduced-motion`.
- Every task ends with `pnpm check` for touched TypeScript and the relevant e2e assertion; do not claim green without running it.
- Conventional Commits with feature IDs: `feat(I15): ...`, `feat(I17): ...`, `feat(I18): ...`, `docs: ...`.

---

## File Structure

**Create**

- `apps/web/src/lib/labStore.ts` — tab/module/parameters/compare state and `useLabParam`.
- `apps/web/src/lib/urlState.ts` — versioned share-state codec, validation, URL sync.
- `apps/web/src/lib/urlState.test.ts` — codec round-trip and hostile input tests.
- `apps/web/src/lib/labProgress.ts` — localStorage progress for guided lab steps.
- `apps/web/src/lib/labProgress.test.ts` — progress read/write tests.
- `apps/web/src/components/CompareStage.tsx` — split divider and residual canvas.
- `apps/web/src/components/HelpDialog.tsx` — shortcuts reference.
- `apps/web/src/components/Dialog.tsx` — shared modal with focus trap and Escape.
- `apps/web/src/components/LabSheet.tsx` — guided lab sheet dialog.
- `apps/web/src/components/ReportDialog.tsx` — report preview, PNG export, print.
- `apps/web/src/components/PipelinePanel.tsx` — pipeline builder tab.
- `apps/web/src/components/StageThumb.tsx` — small RGBA canvas preview for pipeline stages.
- `apps/web/src/lib/report.ts` — report data model and PNG composition.
- `apps/web/src/lib/pipelineFile.ts` — pipeline JSON validation, save/load.
- `apps/web/src/lib/pipelineFile.test.ts` — JSON schema tests.
- `packages/ip/src/pipeline.ts` — typed pipeline execution and per-stage metrics.
- `packages/ip/src/pipeline.test.ts` — pipeline chain tests.
- `docs/I18N_REVIEW.md` — Persian review checklist and open items.
- `docs/report/index.html`, `docs/report/report.css`, `docs/report/assets/*.png`.
- `docs/slides/index.html`, `docs/slides/slides.css`.
- `docs/build-pdfs.mjs`, `docs/capture-report-assets.mjs`, `docs/REPORT.md`.
- `docs/deliverables/negarlab-report-fa.pdf`, `docs/deliverables/negarlab-slides-fa.pdf`.
- `docs/superpowers/plans/2026-11-30-w7-education-qol-pipeline-release.md` (this file).

**Modify**

- `apps/web/src/App.tsx`, `main.tsx`, `components/AppShell.tsx`, `Header.tsx`, `ModuleRail.tsx`, `ParameterDock.tsx`, `Stage.tsx`, `TheoryPanel.tsx`.
- All dock panels for `useLabParam`: `PointOpsPanel`, `SamplingPanel`, `SpatialPanel`, `FrequencyPanel`, `CompressionPanel`, `MetricsPanel`, `ColorPanel`, `MorphologyPanel`, `GeometryPanel`, `HalftonePanel`, `NoisePanel`, `WaveletPanel`, `SegmentationPanel`, `SecurityPanel`, `AiPanel`.
- `apps/web/src/workers/ip.worker.ts`, `packages/ip/src/index.ts`, `apps/web/src/styles/globals.css`.
- Bilingual locale files, `apps/web/e2e/smoke.spec.ts`, `package.json`, `docs/DECISIONS.md`, `docs/ALGORITHMS.md`, `docs/PROGRESS.md`, `docs/plans/README.md`, `docs/DEPLOYMENT.md`, `README.md`.

---

## Task 1: Shared lab state, URL share codec, tab/module wiring

**Files:**
- Create: `apps/web/src/lib/labStore.ts`, `apps/web/src/lib/urlState.ts`, `apps/web/src/lib/urlState.test.ts`
- Modify: `apps/web/src/main.tsx`, `apps/web/src/App.tsx`, `apps/web/src/components/ParameterDock.tsx`, `apps/web/src/components/ModuleRail.tsx`, `apps/web/src/components/Header.tsx`, locale files, `apps/web/e2e/smoke.spec.ts`

**Interfaces:**
- `TABS` is the single source of tab order; `Tab` includes `pipeline`.
- `MODULE_TABS: Record<ModuleId, Tab>` maps I01–I14 to the existing panels.
- `useLabStore` exposes `tab`, `moduleId`, `demo`, `compare`, `params`, `setTab`, `setModule`, `setDemo`, `setCompare`, `setParam`, `clearParams`, `hydrate`.
- `useLabParam<T>(tab, key, fallback)` returns `[value, setValue]`; it reads defaults when absent.
- `encodeShareState(state): string` returns base64url; `decodeShareState(search): SharedState | null` validates.
- `shareUrl(state): string` builds an absolute URL; `syncUrl(state)` calls `history.replaceState`.
- `readShareState(): SharedState | null` reads `window.location.search`.

- [ ] **Step 1: Write codec tests first**

```ts
// apps/web/src/lib/urlState.test.ts
import { describe, expect, it } from "vitest";
import { decodeShareState, encodeShareState, type SharedState } from "./urlState";

const state: SharedState = {
  v: 1,
  lang: "fa",
  theme: "dark",
  tab: "spatial",
  module: "I04",
  demo: "zone-plate",
  compare: "split",
  params: { spatial: { op: "gaussian", size: 5, sigma: 1.4, note: "σ فیلتر" } },
};

describe("share state", () => {
  it("round-trips parameters and Unicode", () => {
    expect(decodeShareState(`?s=${encodeShareState(state)}`)).toEqual(state);
  });

  it("rejects malformed, unknown, and oversized state", () => {
    expect(decodeShareState("?s=%%%")).toBeNull();
    expect(decodeShareState("?s=eyJ2IjoyfQ")).toBeNull();
    expect(decodeShareState(`?s=${"A".repeat(20000)}`)).toBeNull();
  });

  it("drops dangerous parameter keys", () => {
    const encoded = encodeShareState({
      ...state,
      params: { spatial: { __proto__: 1, constructor: 2, safe: 3 } } as never,
    });
    expect(decodeShareState(`?s=${encoded}`)?.params.spatial).toEqual({ safe: 3 });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd apps/web && pnpm vitest run src/lib/urlState.test.ts`
Expected: FAIL because `urlState.ts` does not exist.

- [ ] **Step 3: Implement the store and codec**

`labStore.ts` uses `create<LabState>()` and a generic parameter hook. Keep only JSON-safe values.

```ts
export const TABS = [
  "inspect", "point", "sampling", "spatial", "frequency", "compression",
  "metrics", "color", "morphology", "geometry", "halftone", "noise",
  "wavelet", "segment", "security", "ai", "pipeline",
] as const;
export type Tab = (typeof TABS)[number];

export const MODULE_IDS = ["I01", "I02", "I03", "I04", "I05", "I06", "I07", "I08", "I09", "I10", "I11", "I12", "I13", "I14"] as const;
export type ModuleId = (typeof MODULE_IDS)[number];
export const MODULE_TABS: Record<ModuleId, Tab> = {
  I01: "inspect", I02: "color", I03: "point", I04: "spatial",
  I05: "frequency", I06: "noise", I07: "morphology", I08: "geometry",
  I09: "compression", I10: "metrics", I11: "halftone", I12: "segment",
  I13: "security", I14: "ai",
};
export type CompareMode = "off" | "split" | "residual";
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type ToolParams = Record<string, JsonValue>;
```

`setModule(id)` also sets `tab` to `MODULE_TABS[id]`. `setTab(tab)` leaves the module unchanged unless a module maps to that tab, in which case set that module. `clearParams(tab)` removes one tab's entries. `hydrate` accepts the validated state only.

`urlState.ts` encodes `SharedState` as `btoa` of UTF-8 JSON with `+`/`/` replaced and padding removed. Limits: URL payload ≤ 12,000 characters, object depth ≤ 4, keys `__proto__`, `constructor`, `prototype` dropped. Reject `v !== 1`, unknown tab/module/demo/compare, non-JSON values. `syncUrl` preserves unrelated query parameters but replaces `s`.

- [ ] **Step 4: Hydrate before render and wire module/tab state**

In `main.tsx`, after `initI18n()`, read the share state, call `useLabStore.getState().hydrate(shared)` and apply `shared.lang` through `applyLanguage` plus `i18n.changeLanguage` before `createRoot`. In `App.tsx`, initialize theme from `readShareState()?.theme ?? getInitialTheme()` and load the shared demo once after mount:

```ts
const [initial] = useState(() => readShareState());
useEffect(() => {
  const demo = useLabStore.getState().demo;
  if (demo && !useImageStore.getState().image) void useImageStore.getState().loadDemo(demo);
}, []);
```

`ParameterDock` reads `tab` from `useLabStore` instead of local `useState`. `ModuleRail` reads `moduleId` and calls `setModule`; remove its local active state and its duplicate `MODULE_IDS` export. Add a share button to `Header` with `data-testid="share-button"`, calling `shareUrl(buildShareState())`, `navigator.clipboard.writeText`, and a 2 s bilingual "Link copied" status. On failure, select the URL text or show `header.shareFailed`.

Add locale keys: `header.share`, `header.shareCopied`, `header.shareFailed`, `dock.tabs.pipeline`, `modules.*` unchanged.

- [ ] **Step 5: Add URL sync**

Add `UrlSync` inside `AppShell`:

```tsx
function UrlSync({ theme }: { theme: Theme }) {
  const tab = useLabStore((s) => s.tab);
  const moduleId = useLabStore((s) => s.moduleId);
  const demo = useLabStore((s) => s.demo);
  const compare = useLabStore((s) => s.compare);
  const params = useLabStore((s) => s.params);
  const { i18n } = useTranslation();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      syncUrl({
        v: 1,
        lang: i18n.resolvedLanguage === "en" ? "en" : "fa",
        theme,
        tab,
        module: moduleId,
        demo,
        compare,
        params,
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [tab, moduleId, demo, compare, params, theme, i18n.resolvedLanguage]);
  return null;
}
```

`setDemo` is called by `imageStore.loadDemo` and cleared by `loadFile`/`clear`; pass a callback into the store or subscribe from `Main`. Keep image bytes out of state.

- [ ] **Step 6: Add the e2e assertion**

After the existing language/theme assertions in `apps/web/e2e/smoke.spec.ts`:

```ts
await page.getByTestId("module-I04").click();
await expect(page.getByTestId("tab-spatial")).toHaveAttribute("aria-pressed", "true");
await expect(page).toHaveURL(/s=/);
const shared = page.url();
await page.reload();
await expect(page.getByTestId("tab-spatial")).toHaveAttribute("aria-pressed", "true");
await page.goto(shared);
await expect(page.getByTestId("stage-image")).toBeVisible();
```

- [ ] **Step 7: Run checks and commit**

Run: `pnpm check && pnpm e2e`
Expected: all green, zero console errors.

```bash
git add apps/web/src/lib/labStore.ts apps/web/src/lib/urlState.ts apps/web/src/lib/urlState.test.ts apps/web/src/main.tsx apps/web/src/App.tsx apps/web/src/components apps/web/src/i18n apps/web/e2e/smoke.spec.ts
git commit -m "feat(I15): add shareable lab state and module tabs"
```

---

## Task 2: URL-synced panel parameters and keyboard shortcuts

**Files:**
- Modify: every dock panel listed in File Structure, `apps/web/src/components/HelpDialog.tsx` (new), `AppShell.tsx`, `Header.tsx`, locale files, e2e.

**Interfaces:**
- Each panel replaces local control state with `useLabParam`; transient state (`failed`, `busy`, loaded results) stays local.
- `HelpDialog` reads no props and lists the shortcuts from translations.
- Shortcut behavior: `?` opens help, `Escape` closes the top dialog, `[`/`]` previous/next tab, `r` clears the active tab's params and preview, `l` opens the lab sheet, `s` copies the share link. Ignore when `event.target` is an input, textarea, select, or contenteditable.
- `?` requires Shift on most layouts; use `event.key === "?"`.

- [ ] **Step 1: Refactor one panel and prove persistence**

Start with `SpatialPanel`. Replace each `useState` with the hook, keeping defaults outside the component:

```ts
const [op, setOp] = useLabParam<Tab>("spatial", "op", "none");
const [size, setSize] = useLabParam("spatial", "size", 5);
const [sigma, setSigma] = useLabParam("spatial", "sigma", 1);
```

Run the e2e manually: change Gaussian σ, copy the URL, open it in a new context, assert the slider value. Then apply the same pattern to every panel. Parameter names must match the existing control semantics; use this table:

| Panel | Keys |
|---|---|
| PointOps | `op,gamma,low,high,tiles,clipLimit` |
| Sampling | `factor,bits` |
| Spatial | `op,size,sigma,radius,sigmaSpace,sigmaRange,amount,low,high` |
| Frequency | `mode,kind,family,cutoff,bandWidth,order,notchX,notchY,notchRadius,applied` |
| Compression | `quality,channel,blockX,blockY,showBasis` (add `showBasis` only if currently local) |
| Metrics | `quality` |
| Color | `mode,space,channel,chroma,deficiency,severity,balance` |
| Morphology | `op,shape,size,mask,binary,threshold` |
| Geometry | `mode,interpolation,scaleX,scaleY,rotate,translateX,translateY,shearX,shearY,perspectiveX,perspectiveY,levels,laplacian,mix` |
| Halftone | `mode,method,matrixSize,colors,paletteMethod,dither,seed` |
| Noise | `noiseKind,amount,seed,blurKind,length,angle,radius,view,restore,sigmaSpace,sigmaRange,denoiseStrength,deconvStrength,nlmStrength` |
| Wavelet | `wavelet,levels,threshold,view` |
| Segmentation | `mode,clusters,iterations,seedX,seedY,tolerance,threshold,connectivity,houghThreshold,minLength,harrisThreshold,harrisWindow,minDistance,thresholdScale,minDist,param2,minRadius,maxRadius,templateX,templateY,templateSize,nfeatures,rotate,scale` |
| Security | `mode,text,strength,quality,scale` |
| AI | `tool,step,threshold,pointLabel` |

- [ ] **Step 2: Add shortcuts and help dialog**

Create `useShortcuts` in `AppShell` with one `keydown` listener on `window`. Use `useLabStore.getState()` inside the handler. For share, reuse `buildShareState()` and a small `copyShareLink()` helper exported from `urlState.ts`. On `r`, call `clearParams(tab)`, `useImageStore.getState().setPreview(null)`, and close dialogs. `[`/`]` wrap around `TABS`.

`HelpDialog` uses `role="dialog" aria-modal="true" aria-labelledby="help-title"`, lists each shortcut with `<kbd>`, and closes on Escape or the close button. Add `header.help` button with `data-testid="help-open"`.

- [ ] **Step 3: Add locale keys**

Add `shortcuts.title`, `shortcuts.close`, and one key per action (`help`, `prevTab`, `nextTab`, `reset`, `lab`, `share`) in both languages. Add `header.help`.

- [ ] **Step 4: Add e2e coverage**

```ts
await page.getByTestId("tab-spatial").click();
await page.getByTestId("spatial-gaussian").click();
const range = page.locator('input[type="range"]').first();
await range.fill("2");
const url = page.url();
await page.reload();
await expect(page.getByTestId("spatial-gaussian")).toHaveAttribute("aria-pressed", "true");
await page.keyboard.press("]");
await expect(page.getByTestId("tab-frequency")).toHaveAttribute("aria-pressed", "true");
await page.keyboard.press("?");
await expect(page.getByTestId("help-dialog")).toBeVisible();
await page.keyboard.press("Escape");
await expect(page.getByTestId("help-dialog")).toBeHidden();
```

- [ ] **Step 5: Run checks and commit**

Run: `pnpm check && pnpm e2e`
Expected: green.

```bash
git add apps/web
git commit -m "feat(I17): sync panel parameters and add keyboard shortcuts"
```

---

## Task 3: A/B split and residual stage

**Files:**
- Create: `apps/web/src/components/CompareStage.tsx`
- Modify: `apps/web/src/components/Stage.tsx`, `apps/web/src/workers/ip.worker.ts`, `apps/web/src/lib/labStore.ts`, locale files, e2e

**Interfaces:**
- `CompareStage({ source, preview, mode }: { source: RgbaImage; preview: RgbaImage; mode: "split" | "residual" })`.
- Split mode: original on the physical left of the divider, preview on the right; divider is `role="slider"` with `aria-valuemin=0`, `aria-valuemax=100`, `aria-valuenow`, and arrow-key support.
- Residual mode: worker returns `{ image: RgbaImage; mean: number; max: number }`; image is `min(255, 4·|source−preview|)` per RGB channel, alpha 255.
- Stage toolbar buttons: Off, Split, Residual; disabled when no preview. Split is available only when source and preview dimensions match; otherwise the button is disabled with a translated hint.

- [ ] **Step 1: Add the residual worker method**

```ts
residual(a: RgbaImage, b: RgbaImage): { image: RgbaImage; mean: number; max: number }
```

Reject mismatched dimensions by throwing. Use `Uint8ClampedArray`; do not mutate inputs. Mean/max are computed over RGB channels in `[0,255]`.

- [ ] **Step 2: Implement `CompareStage`**

Render two absolutely positioned canvases in one relatively positioned box with the same display size. Apply `clipPath: inset(0 ${100 - split}% 0 0)` to the preview canvas (physical left, not logical start). Draw the divider line and a round handle. Pointer drag uses `setPointerCapture`; clamp 0–100. Keyboard arrows change by 2, Shift+Arrow by 10, Home/End to 0/100. Add `dir="ltr"` to the numeric readout only.

- [ ] **Step 3: Wire stage toolbar**

In `Stage.tsx`, if preview exists, render `CompareStage` when `compare !== "off"`, otherwise the existing `ImageCanvas`. Add a toolbar above the image with buttons `stage-compare-off`, `stage-compare-split`, `stage-compare-residual`. Residual summary uses `t("stage.residual", { mean, max })`.

- [ ] **Step 4: Add e2e**

```ts
await page.getByTestId("tab-point").click();
await page.getByTestId("op-equalize").click();
await expect(page.getByTestId("stage-preview")).toBeVisible();
await page.getByTestId("stage-compare-split").click();
await expect(page.getByTestId("compare-divider")).toBeVisible();
await page.getByTestId("compare-divider").press("ArrowLeft");
await page.getByTestId("stage-compare-residual").click();
await expect(page.getByTestId("stage-residual")).toBeVisible();
await page.getByTestId("stage-compare-off").click();
```

- [ ] **Step 5: Run checks and commit**

Run: `pnpm check && pnpm e2e`

```bash
git add apps/web
git commit -m "feat(I17): add split and residual comparison stage"
```

---

## Task 4: Guided lab sheets and progress

**Files:**
- Create: `apps/web/src/lib/labProgress.ts`, `apps/web/src/lib/labProgress.test.ts`, `apps/web/src/components/LabSheet.tsx`, `apps/web/src/components/Dialog.tsx`
- Modify: `Header.tsx`, locale files, e2e

**Interfaces:**
- `LabSheet({ moduleId, onClose }: { moduleId: ModuleId; onClose: () => void })`.
- `readLabProgress(): Record<string, boolean[]>`; `writeLabProgress(value)`; `toggleLabStep(moduleId, index, total)`.
- Each module has exactly four steps and one takeaway under `labs.modules.<id>`.
- Dialog shows the module title, objective, four checkboxes, takeaway, progress bar, and "Open the tool" button that calls `setModule(moduleId)` and closes.

- [ ] **Step 1: Write progress tests**

```ts
it("toggles and persists steps", () => {
  localStorage.clear();
  expect(readLabProgress()).toEqual({});
  toggleLabStep("I04", 1, 4);
  toggleLabStep("I04", 1, 4);
  expect(readLabProgress().I04).toEqual([false, false, false, false]);
});
```

- [ ] **Step 2: Implement progress storage**

Use key `negarlab-lab-progress`; tolerate corrupt JSON by returning `{}`; clamp arrays to `total` booleans.

- [ ] **Step 3: Write all lab content**

Add `labs` to both locale files. For every I01–I14 module provide `objective`, `steps.1`–`steps.4`, and `takeaway`. Steps must reference controls that exist in this repository and a demo image:

| Module | Demo | Required experiment |
|---|---|---|
| I01 | resolution-wedge | view pixel matrix, read stats, lower bit depth |
| I02 | color-checker | inspect HSV/Lab, subsample 4:2:0, colorblind simulation |
| I03 | gray-ramp | histogram, equalize, compare stretch vs equalize |
| I04 | zone-plate | mean vs Gaussian, median on salt noise, Sobel |
| I05 | zone-plate | magnitude/phase, low-pass ring, notch |
| I06 | color-checker | add Gaussian noise, median/bilateral, Wiener |
| I07 | resolution-wedge | erode/dilate, open/close, structuring element |
| I08 | color-checker | rotate with three interpolations, pyramid |
| I09 | color-checker | JPEG quality sweep, block DCT, lossless sizes |
| I10 | color-checker | MSE/PSNR/SSIM, heatmap, RD curve |
| I11 | color-checker | Floyd–Steinberg vs Bayer, palette size |
| I12 | zone-plate | k-means, connected components, Hough/Harris |
| I13 | color-checker | LSB embed/extract, DCT watermark, ELA |
| I14 | color-checker | super-resolution vs interpolation, codec RD |

Persian copy uses standard academic Persian; first use of a technical term is «فارسی (English)». Keep each step to one action and one expected observation.

- [ ] **Step 4: Build the dialog**

`Dialog` renders a backdrop, a panel with `role="dialog"`, `aria-modal`, labelled title, close button, Escape handling, and a focus trap that cycles Tab within the panel. Restore focus to the opener on close. Use the same component for help, lab, and report.

`LabSheet` uses `useLabStore` for the module, `readLabProgress`, and local state refreshed after toggles. `header.lab` button opens it with `data-testid="lab-open"`. The dialog root is `data-testid="lab-sheet"`.

- [ ] **Step 5: Add e2e**

Open the lab, assert the objective and four steps, toggle one, reload, reopen, assert it is still checked, click "Open the tool", and assert the mapped tab is active. Cover at least I01 and I04.

- [ ] **Step 6: Run checks and commit**

Run: `pnpm check && pnpm e2e`

```bash
git add apps/web
git commit -m "feat(I15): add guided lab sheets with saved progress"
```

---

## Task 5: PNG and print report export

**Files:**
- Create: `apps/web/src/lib/report.ts`, `apps/web/src/components/ReportDialog.tsx`
- Modify: `Header.tsx`, `Stage.tsx`, `globals.css`, locale files, e2e

**Interfaces:**
- `ReportData` holds `title`, `moduleTitle`, `imageLabel`, `source`, `result`, `params`, `stats`, `createdAt`.
- `buildReportData(): Promise<ReportData>` reads the active tab, image, preview, and params; stats come from a one-shot worker `analyze` call.
- `renderReportPng(data): Promise<Blob>` composes a 1600 px-wide white sheet with the result image, title, metadata, parameter table, and stats.
- `printReport()` sets `document.documentElement.dataset.print = "report"`, calls `window.print()`, and clears the attribute on `afterprint`.
- `ReportDialog` shows an HTML preview with `data-testid="report-sheet"`, buttons `report-download` and `report-print`.

- [ ] **Step 1: Implement report data**

Build parameter rows from `Object.entries(params[tab])`, sorted by key, formatting JSON values compactly. Use the module title from i18n. Do not include EXIF or file bytes. For a demo, `imageLabel` is the demo filename; for uploads, use the user-visible label only.

- [ ] **Step 2: Implement PNG composition**

Create an offscreen canvas at `min(1600, max(1000, result.width))` width and a computed height. Fill `#F1EBDD`; draw a dark header band with "NegarLab / نگارلب"; draw the result at up to 1200×700 letterboxed; draw the original at 360 px wide when a preview exists; draw the metadata and parameter table in 20 px mono text; footer includes the date and "Generated locally in the browser". Use `canvas.toBlob("image/png")` and trigger a download named `negarlab-report.png`. All text is drawn LTR for technical values; Persian labels are acceptable on canvas but must not overflow: measure and truncate with an ellipsis.

- [ ] **Step 3: Build the dialog and print CSS**

`ReportDialog` renders a printable sheet. Add `@media print` rules: hide `[data-app-shell]`, show `[data-report-sheet]` at full width, remove shadows and borders, set `@page { size: A4; margin: 14mm; }`, and force `print-color-adjust: exact`. Ensure the sheet is visible only while the dialog is open.

- [ ] **Step 4: Add e2e**

```ts
await page.getByTestId("tab-point").click();
await page.getByTestId("op-negative").click();
await page.getByTestId("report-open").click();
await expect(page.getByTestId("report-sheet")).toContainText("NegarLab");
const download = page.waitForEvent("download");
await page.getByTestId("report-download").click();
expect((await download).suggestedFilename()).toBe("negarlab-report.png");
await page.getByTestId("report-close").click();
```

Do not trigger `window.print()` in e2e; assert the button exists.

- [ ] **Step 5: Run checks and commit**

Run: `pnpm check && pnpm e2e`

```bash
git add apps/web
git commit -m "feat(I15): add png and print report export"
```

---

## Task 6: Pipeline builder (I18)

**Files:**
- Create: `packages/ip/src/pipeline.ts`, `packages/ip/src/pipeline.test.ts`, `apps/web/src/lib/pipelineFile.ts`, `apps/web/src/lib/pipelineFile.test.ts`, `apps/web/src/components/PipelinePanel.tsx`, `apps/web/src/components/StageThumb.tsx`
- Modify: `packages/ip/src/index.ts`, `apps/web/src/workers/ip.worker.ts`, `ParameterDock.tsx`, locale files, e2e

**Interfaces:**
- `PipelineStage` is a discriminated union: `negative`, `equalize`, `otsu`, `gamma {value}`, `stretch {low,high}`, `quantize {bits}`, `threshold {cutoff}`, `mean {size}`, `gaussian {size,sigma}`, `median {radius}`, `sharpen`, `sobel`, `canny {low,high,sigma}`, `resize {factor}`.
- `runPipeline(image, stages): PipelineResult`; `PipelineResult = { final: RgbaImage; stages: PipelineStageResult[] }`; `PipelineStageResult = { stage: PipelineStage; image: RgbaImage; psnr: number | null; ssim: number | null; bytes: number }`.
- Reject `stages.length > 12` with `Error("pipeline_too_long")`; reject unknown ops at runtime with `Error("pipeline_invalid")`.
- `validatePipelineJson(text: string): PipelineStage[]` accepts `{ version: 1, stages: [...] }`, rejects unknown keys, bad numbers, and more than 12 stages.
- Worker method `pipeline(image, stages)` returns the same shape.

- [ ] **Step 1: Write pipeline tests**

```ts
it("runs a two-stage chain and reports metrics", () => {
  const result = runPipeline(grayImage, [
    { op: "negative" },
    { op: "threshold", cutoff: 128 },
  ]);
  expect(result.stages).toHaveLength(2);
  expect(result.final.data[0]).toBe(255);
  expect(result.stages[1].psnr).toBeNull();
  expect(result.stages[1].bytes).toBe(grayImage.width * grayImage.height * 4);
});

it("rejects more than 12 stages", () => {
  expect(() => runPipeline(grayImage, Array.from({ length: 13 }, () => ({ op: "negative" as const })))).toThrow("pipeline_too_long");
});
```

Use a 2×2 RGBA fixture with known values. Add a resize test asserting dimensions and `psnr === null`. Test alpha preservation for a stage that only changes RGB.

- [ ] **Step 2: Implement `pipeline.ts`**

Reuse the exported functions from `@negarlab/ip`; do not duplicate pixel math. For each stage, compute a new image, keep it in `stages`, and compute metrics against the original only when dimensions match. `bytes = 4·width·height`. Export from `index.ts`.

- [ ] **Step 3: Implement JSON validation**

Allowed keys per op are fixed. Coerce no values. Numbers must be finite and inside the same ranges as the UI. Return a new array; never mutate input. `serializePipeline(stages)` returns `{ version: 1, stages }`.

- [ ] **Step 4: Build the panel**

Add tab `pipeline` to `TABS` and `ParameterDock`. The panel has:
- an op `<select>` with translated labels;
- an "Add stage" button (`pipeline-add`);
- stage cards with up/down/remove buttons, parameter controls, and a `StageThumb` canvas;
- "Run pipeline" (`pipeline-run`), "Save JSON" (`pipeline-save`), "Load JSON" (`pipeline-load`), and "Clear" (`pipeline-clear`);
- a metrics table per stage: PSNR, SSIM, raw bytes;
- an error/status line with `role="alert"`.

Execution calls the worker with the current active image (preview if present, else source). Cap the input to 1024 px with `resizeNearest` before running and report `pipeline.scaled` when capped. Show a busy state; ignore stale results with a run counter. Store stages via `useLabParam("pipeline", "stages", [])` so the URL and report include them.

`StageThumb` draws an `RgbaImage` into a canvas with `max-width: 120px`, preserving aspect ratio; revoke no URLs because it draws directly.

- [ ] **Step 5: Add e2e**

```ts
await page.getByTestId("tab-pipeline").click();
await page.getByTestId("pipeline-add").click();
await page.getByTestId("pipeline-add").click();
await page.getByTestId("pipeline-run").click();
await expect(page.getByTestId("pipeline-stage")).toHaveCount(2);
await expect(page.getByTestId("pipeline-metrics").first()).toBeVisible();
await page.getByTestId("pipeline-remove").last().click();
await expect(page.getByTestId("pipeline-stage")).toHaveCount(1);
```

- [ ] **Step 6: Run checks and commit**

Run: `pnpm --filter @negarlab/ip test && pnpm check && pnpm e2e`

```bash
git add packages/ip apps/web
git commit -m "feat(I18): add pipeline builder with saved stages"
```

---

## Task 7: Accessibility and performance hardening

**Files:**
- Modify: `AppShell.tsx`, `Header.tsx`, `ParameterDock.tsx`, `Stage.tsx`, `Dialog.tsx`, `globals.css`, `e2e/smoke.spec.ts`

- [ ] **Step 1: Keyboard and focus audit**

Add a skip link as the first focusable element: `<a href="#stage" className="sr-only focus:not-sr-only ...">`. Give `<main id="stage">` a tab index of `-1`. Confirm every dialog uses `Dialog` with focus trap and restore. Add `aria-live="polite"` status for preview changes and job completion. Ensure all icon-only buttons have translated `aria-label`s.

- [ ] **Step 2: Lazy-load heavy panels**

Use `React.lazy` for `AiPanel`, `SegmentationPanel`, `NoisePanel`, `CompressionPanel`, `WaveletPanel`, and `PipelinePanel`, wrapped in a `Suspense` fallback with `role="status"`. Keep the existing panels eager. Record the decision in `docs/DECISIONS.md` as D27.

- [ ] **Step 3: Performance checks**

Run `pnpm --filter @negarlab/web build` and compare the initial JS chunk before/after. Target: initial JS under 500 kB gzip-equivalent and no chunk warning. Record the numbers in the plan completion notes. Do not add a chart library or PDF library.

- [ ] **Step 4: Verify reduced motion and contrast**

Test with Playwright `reducedMotion: "reduce"`: the page renders, no animation longer than one frame, and the compare divider still works by keyboard. Check focus rings on panel buttons and dialogs. Fix any contrast issue found in the new surfaces (minimum 4.5:1 for body text, 3:1 for borders/focus).

- [ ] **Step 5: Add e2e assertions**

Assert the skip link focuses `#stage`, `Escape` closes each dialog, and the pipeline tab loads lazily with a status element that disappears once mounted.

- [ ] **Step 6: Run checks and commit**

Run: `pnpm check && pnpm e2e`

```bash
git add apps/web docs/DECISIONS.md
git commit -m "perf(web): split heavy panels and harden keyboard access"
```

---

## Task 8: Persian review and documentation

**Files:**
- Create: `docs/I18N_REVIEW.md`
- Modify: locale files, `docs/DECISIONS.md`, `docs/ALGORITHMS.md`, `README.md`, `docs/PROGRESS.md`

- [ ] **Step 1: Audit Persian copy**

Run `node scripts/i18n-check.mjs`. Then review every fa value for: untranslated English, broken ZWNJ, reversed punctuation, Latin digits in prose (allowed only in units/technical values), inconsistent terms, and truncated sentences. Keep a table in `docs/I18N_REVIEW.md` with module, issue, fix, and status. Record "owner native review required" at the top; do not claim native review.

- [ ] **Step 2: Fix the copy**

Apply fixes to `fa/common.json` and any hard-coded UI strings. Add missing keys to both languages. Re-run parity. Do not change technical terms that the course expects in English without adding the Persian equivalent on first use.

- [ ] **Step 3: Record decisions**

Append to `docs/DECISIONS.md`:
- D23 — share links carry demo state and parameters only; uploads are never encoded.
- D24 — reports are generated locally as PNG and PDF through the browser print pipeline; no server upload.
- D25 — guided lab sheets are static bilingual content with localStorage progress.
- D26 — pipeline stages are a typed JSON union, capped at 12 stages and a 1024 px working image.
- D27 — heavy dock panels are lazy-loaded.

- [ ] **Step 4: Document algorithms**

Add a pipeline section to `docs/ALGORITHMS.md`: stage order, dimensions, PSNR/SSIM calculation, raw-byte metric, resize behavior (null metrics), and the cap. Add a comparison/residual section: residual formula `min(255, 4·|a−b|)` and the split-divider coordinate rule (physical left, independent of RTL).

- [ ] **Step 5: Update README and progress**

Add shortcuts, share links, report export, lab sheets, pipeline, `pnpm build:docs`, and the report/slides paths. Update `docs/PROGRESS.md` W7 row to "In progress" until Task 10, then "Done".

- [ ] **Step 6: Run checks and commit**

Run: `pnpm check`

```bash
git add apps/web/src/i18n docs README.md
git commit -m "docs(I15): review persian copy and document w7 behavior"
```

---

## Task 9: Report and slides deliverables

**Files:**
- Create: `docs/report/index.html`, `docs/report/report.css`, `docs/slides/index.html`, `docs/slides/slides.css`, `docs/build-pdfs.mjs`, `docs/capture-report-assets.mjs`, `docs/REPORT.md`
- Modify: `package.json`, `docs/THIRD_PARTY.md`, `docs/PROGRESS.md`

**Interfaces:**
- `pnpm capture:docs` starts the built web app on a free port, mocks `/api/v1/health` and `/api/v1/ml/models`, captures Persian dark-theme screenshots at 1440×900 DPR 2, and fails on console errors, page errors, failed requests, or missing elements.
- `pnpm build:docs` serves the repo over local HTTP, loads the report and slides, waits for fonts/images, rejects console errors, failed requests, overflow, and clipped pages, then writes both PDFs.
- Report: A4, RTL, Persian, 12 sections, at least 10 pages.
- Slides: 16:9, RTL, Persian, 12 slides.

- [x] **Step 1: Write the capture script**

Mirror `AvaLab/docs/capture-report-assets.mjs`: `createRequire` from `apps/web/package.json`, use `@playwright/test` Chromium, start `pnpm --filter @negarlab/web preview --host 127.0.0.1 --port 4174 --strictPort`, wait for HTTP, set viewport 1440×900 and `deviceScaleFactor: 2`, force `lang=fa`, `dir=rtl`, dark theme, route mocks for health and models. Capture: shell/empty, I01 inspector, I04 Gaussian, I05 spectrum, I09 JPEG blocks, I10 metrics, I12 segmentation, I13 security, I14 AI panel with ready models (do not run inference), lab sheet, pipeline, report. Write PNGs to `docs/report/assets/`.

- [x] **Step 2: Write the report**

Use the spec and verified results, not invented numbers. Sections:
1. Cover and abstract.
2. Course context and goals.
3. Architecture and browser/backend split.
4. Ingest, privacy, EXIF, limits.
5. Fundamentals and point operations.
6. Spatial and frequency processing.
7. Compression and quality metrics.
8. Color, noise, morphology, geometry, halftone.
9. Real codecs, wavelets, segmentation, security.
10. AI tools and model policy.
11. Education, QoL, pipeline, testing, deployment.
12. Limitations and future work, references.

Include the captured screenshots with captions and measured test counts from `docs/PROGRESS.md`. Use self-hosted Vazirmatn via the repo-relative `node_modules` path; use `direction: rtl`, Latin digits for formulas and measurements, and a print stylesheet with `@page`.

- [x] **Step 3: Write the slides**

Twelve slides: title, problem, architecture, ingest/privacy, algorithms overview, compression, quality metrics, AI tools, education/QoL/pipeline, testing evidence, deployment, closing. Keep one idea per slide and at least 28 pt body text at 1280×720. Use the same screenshots.

- [x] **Step 4: Write the PDF builder**

Port the AvaLab builder: static server rooted at the repo, MIME map, `page.pdf({ printBackground: true, preferCSSPageSize: true })`, report A4 and slides 1280×720. Assert expected page counts (`report >= 10`, `slides === 12`), no horizontal overflow (`scrollWidth <= clientWidth + 1`), no clipped elements, and non-zero file sizes. Write to `docs/deliverables/`.

- [x] **Step 5: Build and verify**

Run: `pnpm capture:docs && pnpm build:docs`
Expected: both PDFs written; log shows page counts and sizes; zero console errors.

Verify the PDFs open and have RTL text by extracting text with the available tool:

```sh
python3 - <<'PY'
import sys
try:
    import fitz
except ImportError:
    print("PyMuPDF unavailable; verify manually")
    sys.exit(0)
for path in ("docs/deliverables/negarlab-report-fa.pdf", "docs/deliverables/negarlab-slides-fa.pdf"):
    doc = fitz.open(path)
    print(path, doc.page_count, "pages", doc.metadata.get("format"))
PY
```

Record results in `docs/REPORT.md` and `docs/PROGRESS.md`.

- [x] **Step 6: Commit**

```bash
git add docs package.json
git commit -m "docs: add persian report and slides"
```

---

## Task 10: Deployment, close-out, and phase PR

**Files:**
- Modify: `docs/DEPLOYMENT.md`, `.env.example` (create if missing), `docs/PROGRESS.md`, `docs/plans/README.md`, this plan, `README.md`

- [x] **Step 1: Update deployment documentation**

Document:
- model prefetch `docker compose run --rm api python scripts/download_models.py --all`;
- first-run readiness check `curl /api/v1/ml/models`;
- volumes `negarlab-data` and `negarlab-models`;
- CPU-only sizing (2 vCPU / 4 GB minimum, 8 GB recommended for ML), single instance because jobs and image index are in-process;
- TLS termination and reverse-proxy requirements, including SSE (`flush_interval -1`);
- TTL and upload limits;
- backup/retention policy for `/data`;
- exact public-host steps. If no host is provided, state that the deployment is verified locally and the remaining action is DNS/TLS on the owner's host.

- [x] **Step 2: Run the full verification matrix**

```sh
pnpm check
pnpm test:api
pnpm e2e
pnpm gen:golden && git status --short packages/ip/test-data
uv run --directory apps/api ruff check .
uv run --directory apps/api mypy src
uv run --directory apps/api pytest -q
NEGARLAB_RUN_ML_TESTS=1 NEGARLAB_MODEL_DIR=/tmp/negarlab-models uv run --directory apps/api pytest -q tests/test_ml.py
pnpm build:docs
```

Expected: all green; golden has no diff; ML tests pass with models present. Report any skipped check and why.

- [x] **Step 3: Docker verification**

```sh
NEGARLAB_HTTP_PORT=8081 docker compose up -d --build
docker compose exec -T api python scripts/download_models.py --all
curl -sf http://localhost:8081/api/v1/health
curl -sf http://localhost:8081/api/v1/ml/models
docker compose down
```

Expected: health `ok`; every model ready after download; web serves the app. Keep the model volume.

- [x] **Step 4: Update status and plan checkboxes**

Set W7 to Done in `docs/PROGRESS.md` only after the matrix is green. Add a dated log entry with test counts, build sizes, PDF page counts, and deviations. Mark every task here `[x]` and add completion notes. Update `docs/plans/README.md` with the W7 link and status.

- [x] **Step 5: Commit and open the phase PR**

```bash
git add -A
git commit -m "docs: close w7 education and release"
git push origin dev
```

Open a PR to `main` titled `W7 — Education, quality of life, pipeline, and release`. Body must include: scope (I15/I17/I18), completeness/deviations table, verification evidence, known issues (Persian copy owner review; remote host pending), and next steps. Do not merge until checks are green and the owner approves.

---

## Self-Review

- **Spec coverage:** I15 theory content (existing panels plus labs/share/report), I17 compare/residual/theme/shortcuts/URL, I18 pipeline, Persian review, a11y/perf, report/slides, deploy.
- **No placeholders:** each task names files, interfaces, tests, exact commands, and commit messages. Content authoring in Task 4/9 is bounded by tables and acceptance criteria rather than TBDs.
- **Type consistency:** `Tab`, `ModuleId`, `SharedState`, `CompareMode`, `PipelineStage`, `PipelineResult` are defined once and reused. `useLabParam` is the only parameter API. `pipeline` is a tab, not a module.
- **Known risk:** Task 2 touches every panel; execute it in two commits (point/spatial/frequency; remaining) if the diff becomes hard to review.

---

## Completion notes

- Task 7 bundle: initial JS `748.8 kB (218.3 kB gzip)` → `368.6 kB (110.0 kB gzip)`; KaTeX moved to `TheoryPanel 261.7 kB`; no chunk-size warning. E2E runs 2 specs (main smoke + reduced-motion keyboard spec).
- Task 9 deliverables: report 14 A4 pages (594.96×841.92 pt), slides 12 pages (960×540 pt); both built by `pnpm build:docs` after `pnpm capture:docs`. Rendering stops on console/page/request errors, missing fonts or images, horizontal overflow, or clipped slides. Text extraction with pypdf confirms Persian content and measured values; PDF page counts are asserted in the builder.
- Task 10 matrix: `pnpm check` (165 ip, 10 web, 2 node, 549 keys), API 42 passed + 4 skipped, ruff/mypy clean, golden no diff, gated ML 12 passed with models copied from the Docker volume, Playwright 2 specs, docs build green. Docker Compose on port 8081 built, prepared 9/9 models, and served the SPA with health `ok`; stack stopped and `negarlab-models` kept.
- Deviation: no public hostname was supplied, so the deployment was verified locally and `docs/DEPLOYMENT.md` records DNS/TLS as the owner's remaining step. A4 report came out at 14 pages, above the 10-page minimum.
- Phase PR #8 opened (`dev` → `main`); CI web checks and e2e green. Merge is intentionally left to the owner. Model weights were removed from the close-out commit before the PR and `apps/api/models/` was added to `.gitignore`.
