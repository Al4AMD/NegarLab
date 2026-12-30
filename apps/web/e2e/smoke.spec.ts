import { expect, test } from "@playwright/test";

test("bilingual shell, theme toggle, and worker system check", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.route("**/api/v1/health", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok" }),
    }),
  );
  await page.route("**/api/v1/ml/models", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        models: [
          {
            task: "ml-superres",
            name: "Real-ESRGAN x4",
            ready: false,
            bytes: 1,
            license: "BSD-3-Clause",
            source: "test",
            missing: ["model.onnx"],
            note: "",
          },
        ],
      }),
    }),
  );

  await page.goto("/");
  const sharedState = () =>
    JSON.parse(
      Buffer.from(new URL(page.url()).searchParams.get("s") ?? "", "base64url").toString("utf8"),
    ) as { tab: string; module: string; params?: Record<string, Record<string, unknown>> };
  const html = page.locator("html");
  await expect(html).toHaveAttribute("lang", "fa");
  await expect(html).toHaveAttribute("dir", "rtl");
  await expect(html).toHaveAttribute("data-theme", /(dark|light)/);
  await expect(page.getByTestId("module-I01")).toBeVisible();

  await page.getByTestId("language-toggle").click();
  await expect(html).toHaveAttribute("lang", "en");
  await expect(html).toHaveAttribute("dir", "ltr");

  const before = await html.getAttribute("data-theme");
  await page.getByTestId("theme-toggle").click();
  await expect(html).not.toHaveAttribute("data-theme", before ?? "dark");

  await page.getByTestId("demo-zone-plate").click();
  await expect(page.getByTestId("stage-image")).toBeVisible();
  await expect(page.getByTestId("histogram-view")).toBeVisible();
  const histogramBars = page.getByTestId("histogram-view").locator("svg rect");
  await expect(histogramBars).toHaveCount(256);
  await expect
    .poll(() =>
      histogramBars.evaluateAll((bars) =>
        Math.max(...bars.map((bar) => bar.getBoundingClientRect().width)),
      ),
    )
    .toBeGreaterThan(0.5);
  const entropy = page.getByTestId("parameter-dock").locator("dl").first().locator("dd").nth(2);
  await expect(entropy).toHaveText(/^\d+\.\d{4}$/);
  const initialEntropy = await entropy.textContent();
  await page.getByTestId("stage-image").click({ position: { x: 120, y: 90 } });
  await expect(page.getByTestId("inspector-matrix")).toBeVisible();

  await page.getByTestId("tab-point").click();
  await page.getByTestId("op-equalize").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("reset-preview").click();
  await expect(page.getByTestId("stage-preview")).toHaveCount(0);

  await page.getByTestId("tab-sampling").click();
  await page.getByTestId("bits-slider").fill("2");
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await expect(entropy).not.toHaveText(initialEntropy ?? "");
  expect(Number(await entropy.textContent())).toBeLessThanOrEqual(2);
  await page.getByTestId("sampling-reset").click();

  await page.getByTestId("tab-spatial").click();
  await page.getByTestId("spatial-mean").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("spatial-reset").click();
  await expect(page.getByTestId("stage-preview")).toHaveCount(0);

  await page.getByTestId("tab-frequency").click();
  await expect(page.getByTestId("spectrum-view")).toBeVisible();
  await page.getByTestId("frequency-apply").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("frequency-reset").click();
  await expect(page.getByTestId("stage-preview")).toHaveCount(0);

  await page.getByTestId("tab-compression").click();
  await expect(page.getByTestId("compression-stats")).toBeVisible();
  await expect(page.getByTestId("lossless-table")).toBeVisible();
  await expect(page.getByTestId("jpeg-block")).toBeVisible();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("compression-quality").fill("20");
  await expect(page.getByTestId("compression-stats")).toContainText("Bits / pixel");

  await page.getByTestId("tab-metrics").click();
  await expect(page.getByTestId("metrics-values")).toBeVisible();
  await expect(page.getByTestId("ssim-map")).toBeVisible();
  await expect(page.getByTestId("metrics-heatmap")).toBeVisible();
  await page.getByTestId("metrics-quality").fill("30");
  await page.getByTestId("metrics-rd").click();
  await expect(page.getByTestId("rd-chart")).toBeVisible();

  await page.getByTestId("tab-color").click();
  await page.getByTestId("color-subsample").click();
  await page.getByTestId("color-subsample-420").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("color-reset").click();

  await page.getByTestId("tab-morphology").click();
  await page.getByTestId("morphology-erode").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("morphology-reset").click();

  await page.getByTestId("tab-geometry").click();
  await page.getByTestId("geometry-transform").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("geometry-reset").click();

  await page.getByTestId("tab-halftone").click();
  await page.getByTestId("halftone-floyd").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("halftone-reset").click();

  await page.getByTestId("tab-noise").click();
  await page.getByTestId("noise-gaussian").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("noise-reset").click();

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

  await page.getByTestId("tab-ai").click();
  await expect(page.getByTestId("ai-panel")).toBeVisible();
  await expect(page.getByTestId("ai-model-missing")).toBeVisible();
  await page.getByTestId("ai-sam").click();
  await expect(page.getByTestId("ai-sam-canvas")).toBeVisible();
  await page.getByTestId("ai-superres").click();
  await expect(page.getByTestId("ai-run")).toBeDisabled();

  await page.getByRole("button", { name: "System check" }).click();
  const readout = page.getByTestId("stats-readout");
  await expect(readout).toBeVisible();
  await expect(readout).toContainText("Mean");
  await expect(readout).toContainText(/\d+\.\d{4}/);

  await page.getByTestId("module-I04").click();
  await expect(page.getByTestId("tab-spatial")).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/s=/);
  await expect.poll(() => sharedState().tab).toBe("spatial");
  const shared = page.url();
  await page.reload();
  await expect(page.getByTestId("tab-spatial")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("stage-image")).toBeVisible();
  await page.goto(shared);
  await expect(page.getByTestId("stage-image")).toBeVisible();

  await page.getByTestId("tab-spatial").click();
  await page.getByTestId("spatial-gaussian").click();
  const sigma = page.getByTestId("parameter-dock").locator('input[type="range"]').first();
  await sigma.fill("2");
  await expect.poll(() => sharedState().params?.spatial?.sigma).toBe(2);
  await page.reload();
  await expect(page.getByTestId("spatial-gaussian")).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByTestId("parameter-dock").locator('input[type="range"]').first(),
  ).toHaveValue("2");
  await page.keyboard.press("]");
  await expect(page.getByTestId("tab-frequency")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("?");
  await expect(page.getByTestId("help-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("help-dialog")).toBeHidden();

  await page.getByTestId("module-I01").click();
  await expect.poll(() => sharedState().module).toBe("I01");
  await page.getByTestId("lab-open").click();
  await expect(page.getByTestId("lab-sheet")).toBeVisible();
  await expect(page.getByTestId("lab-sheet")).toContainText("Resolution wedge");
  await expect(page.getByTestId("lab-step-4")).toBeVisible();
  await page.getByTestId("lab-step-2").check();
  await page.reload();
  await page.getByTestId("lab-open").click();
  await expect(page.getByTestId("lab-step-2")).toBeChecked();
  await page.getByTestId("lab-open-tool").click();
  await expect(page.getByTestId("tab-inspect")).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("module-I04").click();
  await page.getByTestId("lab-open").click();
  await expect(page.getByTestId("lab-sheet")).toContainText("Zone plate");
  await page.getByTestId("lab-open-tool").click();
  await expect(page.getByTestId("tab-spatial")).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("tab-point").click();
  await page.getByTestId("op-equalize").click();
  await expect(page.getByTestId("stage-preview")).toBeVisible();
  await page.getByTestId("stage-compare-split").click();
  await expect(page.getByTestId("compare-divider")).toBeVisible();
  await page.getByTestId("compare-divider").press("ArrowLeft");
  await expect(page.getByTestId("compare-divider")).toHaveAttribute("aria-valuenow", "48");
  await page.getByTestId("stage-compare-residual").click();
  await expect(page.getByTestId("stage-residual")).toBeVisible();
  await page.getByTestId("stage-compare-off").click();
  await expect(page.getByTestId("stage-residual")).toHaveCount(0);

  await page.getByTestId("tab-pipeline").click();
  await page.getByTestId("pipeline-add").click();
  await page.getByTestId("pipeline-add").click();
  await expect(page.getByTestId("pipeline-stage")).toHaveCount(2);
  await page.getByTestId("pipeline-run").click();
  await expect(page.getByTestId("pipeline-metrics")).toBeVisible();
  await expect(page.getByTestId("pipeline-metrics")).toContainText("PSNR");
  await page.getByTestId("pipeline-remove").last().click();
  await expect(page.getByTestId("pipeline-stage")).toHaveCount(1);

  await page.getByTestId("report-open").click();
  await expect(page.getByTestId("report-sheet")).toBeVisible();
  await expect(page.getByTestId("report-sheet")).toContainText("Lab report");
  await expect(page.getByTestId("report-sheet")).toContainText("NegarLab");
  const download = page.waitForEvent("download");
  await page.getByTestId("report-download").click();
  expect((await download).suggestedFilename()).toBe("negarlab-report.png");
  await expect(page.getByTestId("report-print")).toBeVisible();
  await page.getByTestId("report-close").click();
  await expect(page.getByTestId("report-sheet")).toHaveCount(0);

  expect(errors).toEqual([]);
});
