/**
 * Deterministic report/slide screenshots for NegarLab W7.
 *
 * Starts the built web app on :4174, forces the Persian dark UI at 1440x900
 * with DPR 2, mocks the health and model endpoints, and writes PNGs to
 * docs/report/assets/. Fails on console errors, page errors, failed requests,
 * and missing UI. The PDF build never calls this script.
 */

import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const requireFromWeb = createRequire(join(repoRoot, "apps/web/package.json"));
const { chromium } = requireFromWeb("@playwright/test");

const BASE_URL = process.env.NEGARLAB_CAPTURE_BASE_URL ?? "http://127.0.0.1:4174";
const assetsDir = join(repoRoot, "docs/report/assets");

const MODELS = [
  ["ml-superres", "Real-ESRGAN x4", "BSD-3-Clause"],
  ["ml-denoise", "SCUNet color", "Apache-2.0"],
  ["ml-background", "u2net human seg", "Apache-2.0"],
  ["ml-sam", "MobileSAM", "Apache-2.0"],
  ["ml-depth", "MiDaS small", "MIT"],
  ["ml-classify", "MobileNetV2", "Apache-2.0"],
  ["ml-detect", "DETR ResNet-50", "Apache-2.0"],
  ["ml-ocr", "RapidOCR", "Apache-2.0"],
  ["ml-neural-codec", "ELIC", "Apache-2.0"],
].map(([task, name, license]) => ({
  task,
  name,
  ready: true,
  bytes: 1,
  license,
  source: "pinned revision",
  missing: [],
  note: "",
}));

let server = null;

async function waitForHttp(url, timeoutMs = 40_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`${url} did not respond`);
}

async function startWebServer() {
  if (process.env.NEGARLAB_CAPTURE_BASE_URL !== undefined) return;
  server = spawn(
    "pnpm",
    ["--filter", "@negarlab/web", "preview", "--host", "127.0.0.1", "--port", "4174", "--strictPort"],
    { cwd: repoRoot, detached: true, stdio: "ignore" },
  );
  await waitForHttp(BASE_URL);
}

function stopWebServer() {
  if (server === null) return;
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {
    // already gone
  }
  server = null;
}

function watchErrors(page, label) {
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${label} console: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${label} pageerror: ${error.message}`));
  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText ?? "failed";
    if (!failure.includes("ERR_ABORTED")) {
      errors.push(`${label} request: ${request.url()} ${failure}`);
    }
  });
  return errors;
}

async function open(page) {
  await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("stage").waitFor({ state: "visible", timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
}

async function loadDemo(page, name = "color-checker") {
  const button = page.getByTestId(`demo-${name}`);
  if ((await button.count()) > 0) {
    await button.click();
  }
  await page.getByTestId("stage-image").waitFor({ state: "visible", timeout: 20_000 });
}

async function capture(context, file, ready) {
  const page = await context.newPage();
  const errors = watchErrors(page, file);
  try {
    await open(page);
    await ready(page);
    await page.waitForTimeout(500);
    for (const spinner of await page.locator(".animate-spin").all()) {
      if (await spinner.isVisible()) throw new Error(`${file}: spinner still visible`);
    }
    await page.screenshot({ path: join(assetsDir, file), fullPage: false });
    if (errors.length > 0) throw new Error(errors.join("\n"));
    console.log(`captured ${file}`);
  } catch (error) {
    console.error(`${file}: url=${page.url()}`);
    throw error;
  } finally {
    await page.close();
  }
}

async function main() {
  await mkdir(assetsDir, { recursive: true });
  await startWebServer();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    await context.addInitScript(() => {
      localStorage.setItem("negarlab-lang", "fa");
      localStorage.setItem("negarlab-theme", "dark");
    });
    await context.route("**/api/v1/health", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "ok" }),
      }),
    );
    await context.route("**/api/v1/ml/models", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ models: MODELS }),
      }),
    );

    await capture(context, "shell.png", async (page) => {
      await page.getByTestId("module-rail").waitFor();
    });

    await capture(context, "inspector.png", async (page) => {
      await loadDemo(page);
      await page.getByTestId("stage-image").click({ position: { x: 240, y: 160 } });
      await page.getByTestId("inspector-matrix").waitFor();
    });

    await capture(context, "spatial.png", async (page) => {
      await loadDemo(page, "zone-plate");
      await page.getByTestId("tab-spatial").click();
      await page.getByTestId("spatial-gaussian").click();
      await page.getByTestId("stage-preview").waitFor({ timeout: 20_000 });
    });

    await capture(context, "frequency.png", async (page) => {
      await loadDemo(page, "zone-plate");
      await page.getByTestId("tab-frequency").click();
      await page.getByTestId("frequency-apply").click();
      await page.getByTestId("stage-preview").waitFor({ timeout: 20_000 });
      await page.getByTestId("spectrum-view").waitFor();
    });

    await capture(context, "compression.png", async (page) => {
      await loadDemo(page);
      await page.getByTestId("tab-compression").click();
      await page.getByTestId("jpeg-block").waitFor({ timeout: 20_000 });
      await page.getByTestId("jpeg-block").scrollIntoViewIfNeeded();
    });

    await capture(context, "metrics.png", async (page) => {
      await loadDemo(page);
      await page.getByTestId("tab-metrics").click();
      await page.getByTestId("metrics-values").waitFor({ timeout: 20_000 });
    });

    await capture(context, "segmentation.png", async (page) => {
      await loadDemo(page);
      await page.getByTestId("tab-segment").click();
      await page.getByTestId("segment-kmeans").click();
      await page.getByTestId("stage-preview").waitFor({ timeout: 20_000 });
    });

    await capture(context, "security.png", async (page) => {
      await loadDemo(page);
      await page.getByTestId("tab-security").click();
      await page.getByTestId("security-payload").waitFor({ timeout: 20_000 });
    });

    await capture(context, "ai.png", async (page) => {
      await loadDemo(page);
      await page.getByTestId("tab-ai").click();
      await page.getByTestId("ai-panel").waitFor({ timeout: 20_000 });
      await page.getByTestId("ai-run").waitFor();
    });

    await capture(context, "lab.png", async (page) => {
      await loadDemo(page);
      await page.getByTestId("lab-open").click();
      await page.getByTestId("lab-sheet").waitFor();
    });

    await capture(context, "pipeline.png", async (page) => {
      await loadDemo(page, "resolution-wedge");
      await page.getByTestId("tab-pipeline").click();
      await page.getByTestId("pipeline-panel").waitFor({ timeout: 20_000 });
      await page.getByTestId("pipeline-add").click();
      await page.getByTestId("pipeline-op").selectOption("gaussian");
      await page.getByTestId("pipeline-add").click();
      await page.getByTestId("pipeline-op").selectOption("canny");
      await page.getByTestId("pipeline-add").click();
      await page.getByTestId("pipeline-run").click();
      await page.getByTestId("pipeline-metrics").waitFor({ timeout: 30_000 });
    });

    await capture(context, "report.png", async (page) => {
      await loadDemo(page);
      await page.getByTestId("tab-point").click();
      await page.getByTestId("op-equalize").click();
      await page.getByTestId("stage-preview").waitFor({ timeout: 20_000 });
      await page.getByTestId("report-open").click();
      await page.getByTestId("report-sheet").waitFor();
      await page.getByTestId("report-download").waitFor();
    });

    await context.close();
  } finally {
    await browser.close();
    stopWebServer();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
