import type { ImageStats, RgbaImage } from "@negarlab/ip";
import i18n from "../i18n";
import { useImageStore } from "./imageStore";
import { createIpWorker } from "./ipClient";
import { useLabStore } from "./labStore";

export interface ReportData {
  moduleTitle: string;
  imageLabel: string;
  source: RgbaImage | null;
  result: RgbaImage;
  params: [string, string][];
  stats: ImageStats;
  createdAt: Date;
  labels: {
    title: string;
    result: string;
    original: string;
    params: string;
    none: string;
    mean: string;
    variance: string;
    entropy: string;
    generated: string;
  };
}

function formatParam(value: unknown): string {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 77)}…` : text;
}

export async function buildReportData(): Promise<ReportData> {
  const lab = useLabStore.getState();
  const imageState = useImageStore.getState();
  const result = imageState.preview ?? imageState.image;
  if (!result) throw new Error("report_no_image");

  const worker = createIpWorker();
  let stats: ImageStats;
  try {
    stats = (await worker.api.analyze(result)).stats;
  } finally {
    worker.terminate();
  }

  const params = Object.entries(lab.params[lab.tab] ?? {})
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => [key, formatParam(value)] as [string, string]);

  return {
    moduleTitle: i18n.t(`modules.${lab.moduleId}.title`),
    imageLabel: imageState.label ?? i18n.t("stage.demos.zone-plate"),
    source: imageState.preview ? imageState.image : null,
    result,
    params,
    stats,
    createdAt: new Date(),
    labels: {
      title: i18n.t("report.title"),
      result: i18n.t("report.result"),
      original: i18n.t("report.original"),
      params: i18n.t("report.params"),
      none: i18n.t("report.noParams"),
      mean: i18n.t("report.mean"),
      variance: i18n.t("report.variance"),
      entropy: i18n.t("report.entropy"),
      generated: i18n.t("report.generated"),
    },
  };
}

function toCanvas(image: RgbaImage): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (context) {
    const pixels = new Uint8ClampedArray(image.data.length);
    pixels.set(image.data);
    context.putImageData(new ImageData(pixels, image.width, image.height), 0, 0);
  }
  return canvas;
}

function truncate(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let output = text;
  while (output.length > 1 && context.measureText(`${output}…`).width > maxWidth) {
    output = output.slice(0, -1);
  }
  return `${output}…`;
}

function contain(
  image: RgbaImage,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
  return {
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(image.height * scale)),
  };
}

export async function renderReportPng(data: ReportData): Promise<Blob> {
  const width = Math.min(1600, Math.max(1000, data.result.width));
  const margin = 64;
  const contentWidth = width - margin * 2;
  const headerHeight = 132;
  const resultSize = contain(data.result, contentWidth, 700);
  const sourceSize = data.source ? contain(data.source, 360, 360) : null;
  const rows = Math.max(1, data.params.length);
  const height =
    headerHeight +
    56 +
    16 +
    resultSize.height +
    40 +
    (sourceSize ? 16 + sourceSize.height + 40 : 0) +
    30 +
    rows * 30 +
    20 +
    30 +
    60;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("report_canvas_unavailable");

  context.fillStyle = "#F1EBDD";
  context.fillRect(0, 0, width, height);

  context.fillStyle = "#1E2227";
  context.fillRect(0, 0, width, headerHeight);
  context.fillStyle = "#E8E5DE";
  context.font = "600 40px ui-sans-serif, system-ui, sans-serif";
  context.textBaseline = "alphabetic";
  context.direction = "ltr";
  context.textAlign = "left";
  context.fillText("NegarLab / نگارلب", margin, 74);
  context.fillStyle = "#9AA0A6";
  context.font = "400 20px ui-sans-serif, system-ui, sans-serif";
  context.fillText(truncate(context, data.moduleTitle, contentWidth - 220), margin, 106);
  context.textAlign = "right";
  context.fillText(data.createdAt.toISOString().slice(0, 10), width - margin, 74);

  context.textAlign = "left";
  context.textBaseline = "top";
  let y = headerHeight + 56;

  context.fillStyle = "#5D646C";
  context.font = "600 16px ui-monospace, monospace";
  context.fillText(data.labels.result.toUpperCase(), margin, y);
  y += 16;

  context.drawImage(toCanvas(data.result), margin, y, resultSize.width, resultSize.height);
  y += resultSize.height + 40;

  if (data.source && sourceSize) {
    context.fillStyle = "#5D646C";
    context.font = "600 16px ui-monospace, monospace";
    context.fillText(data.labels.original.toUpperCase(), margin, y);
    y += 16;
    context.drawImage(toCanvas(data.source), margin, y, sourceSize.width, sourceSize.height);
    y += sourceSize.height + 40;
  }

  context.fillStyle = "#5D646C";
  context.font = "600 16px ui-monospace, monospace";
  context.fillText(data.labels.params.toUpperCase(), margin, y);
  y += 30;

  context.font = "400 18px ui-monospace, monospace";
  if (data.params.length === 0) {
    context.fillStyle = "#5D646C";
    context.fillText(data.labels.none, margin, y);
    y += 30;
  } else {
    for (const [key, value] of data.params) {
      context.fillStyle = "#5D646C";
      context.fillText(truncate(context, key, 300), margin, y);
      context.fillStyle = "#1A1C20";
      context.fillText(truncate(context, value, contentWidth - 320), margin + 320, y);
      y += 30;
    }
  }

  y += 20;
  context.fillStyle = "#1A1C20";
  context.font = "400 18px ui-monospace, monospace";
  context.fillText(
    `${data.labels.mean} ${data.stats.mean.toFixed(2)}   ${data.labels.variance} ${data.stats.variance.toFixed(2)}   ${data.labels.entropy} ${data.stats.entropyBits.toFixed(3)}`,
    margin,
    y,
  );

  context.fillStyle = "#5D646C";
  context.font = "400 16px ui-sans-serif, system-ui, sans-serif";
  context.fillText(`${data.imageLabel} · ${data.labels.generated}`, margin, height - 40);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((value) => resolve(value), "image/png");
  });
  if (!blob) throw new Error("report_encode_failed");
  return blob;
}

export function downloadReport(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "negarlab-report.png";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function printReport(): void {
  document.documentElement.dataset.print = "report";
  const clear = () => {
    delete document.documentElement.dataset.print;
    window.removeEventListener("afterprint", clear);
  };
  window.addEventListener("afterprint", clear);
  window.print();
}
