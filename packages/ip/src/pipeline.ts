import { contrastStretch, equalize } from "./equalize";
import {
  cannyEdges,
  gaussianFilter,
  meanFilter,
  medianFilter,
  sharpenFilter,
  sobelMagnitude,
} from "./filters";
import { rgbaToLuma } from "./luma";
import { psnr, ssim } from "./metrics";
import { gammaCorrect, negative } from "./pointOps";
import { quantizeBits, resizeNearest } from "./sampling";
import { otsuThreshold, threshold } from "./threshold";
import type { RgbaImage } from "./types";

export type PipelineStage =
  | { op: "negative" }
  | { op: "equalize" }
  | { op: "otsu" }
  | { op: "sharpen" }
  | { op: "sobel" }
  | { op: "gamma"; value: number }
  | { op: "stretch"; low: number; high: number }
  | { op: "quantize"; bits: number }
  | { op: "threshold"; cutoff: number }
  | { op: "mean"; size: number }
  | { op: "gaussian"; size: number; sigma: number }
  | { op: "median"; radius: number }
  | { op: "canny"; low: number; high: number; sigma: number }
  | { op: "resize"; factor: number };

export interface PipelineStageResult {
  stage: PipelineStage;
  image: RgbaImage;
  psnr: number | null;
  ssim: number | null;
  bytes: number;
}

export interface PipelineResult {
  final: RgbaImage;
  stages: PipelineStageResult[];
}

export interface PipelineFile {
  version: 1;
  stages: PipelineStage[];
}

export const PIPELINE_LIMIT = 12;

const PARAM_KEYS: Record<PipelineStage["op"], string[]> = {
  negative: [],
  equalize: [],
  otsu: [],
  sharpen: [],
  sobel: [],
  gamma: ["value"],
  stretch: ["low", "high"],
  quantize: ["bits"],
  threshold: ["cutoff"],
  mean: ["size"],
  gaussian: ["size", "sigma"],
  median: ["radius"],
  canny: ["low", "high", "sigma"],
  resize: ["factor"],
};

function applyStage(image: RgbaImage, stage: PipelineStage): RgbaImage {
  switch (stage.op) {
    case "negative":
      return negative(image);
    case "equalize":
      return equalize(image);
    case "otsu":
      return threshold(image, otsuThreshold(rgbaToLuma(image)) / 255);
    case "gamma":
      return gammaCorrect(image, stage.value);
    case "stretch":
      return contrastStretch(image, stage.low, stage.high);
    case "quantize":
      return quantizeBits(image, stage.bits);
    case "threshold":
      return threshold(image, stage.cutoff);
    case "mean":
      return meanFilter(image, stage.size);
    case "gaussian":
      return gaussianFilter(image, stage.size, stage.sigma);
    case "median":
      return medianFilter(image, stage.radius);
    case "sharpen":
      return sharpenFilter(image);
    case "sobel":
      return sobelMagnitude(image);
    case "canny":
      return cannyEdges(image, stage.low, stage.high, stage.sigma);
    case "resize":
      return resizeNearest(
        image,
        Math.max(1, Math.round(image.width * stage.factor)),
        Math.max(1, Math.round(image.height * stage.factor)),
      );
    default:
      throw new Error("pipeline_invalid");
  }
}

export function runPipeline(image: RgbaImage, stages: PipelineStage[]): PipelineResult {
  if (stages.length > PIPELINE_LIMIT) throw new Error("pipeline_too_long");
  const results: PipelineStageResult[] = [];
  let current = image;
  for (const stage of stages) {
    current = applyStage(current, stage);
    const comparable = current.width === image.width && current.height === image.height;
    results.push({
      stage,
      image: current,
      psnr: comparable ? psnr(image, current) : null,
      ssim: comparable ? ssim(image, current).mean : null,
      bytes: current.width * current.height * 4,
    });
  }
  return { final: current, stages: results };
}

export function serializePipeline(stages: PipelineStage[]): PipelineFile {
  return { version: 1, stages };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function number(
  stage: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
  integer = false,
): number {
  const value = stage[key];
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("pipeline_invalid");
  if (value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error("pipeline_invalid");
  }
  return value;
}

function parseStage(value: unknown): PipelineStage {
  if (!isRecord(value) || typeof value.op !== "string") throw new Error("pipeline_invalid");
  const op = value.op as PipelineStage["op"];
  const allowed = PARAM_KEYS[op];
  if (!allowed) throw new Error("pipeline_invalid");
  for (const key of Object.keys(value)) {
    if (key !== "op" && !allowed.includes(key)) throw new Error("pipeline_invalid");
  }
  if (Object.keys(value).length !== allowed.length + 1) throw new Error("pipeline_invalid");

  switch (op) {
    case "gamma":
      return { op, value: number(value, "value", 0.1, 5) };
    case "stretch": {
      const low = number(value, "low", 0, 1);
      const high = number(value, "high", 0, 1);
      if (low >= high) throw new Error("pipeline_invalid");
      return { op, low, high };
    }
    case "quantize":
      return { op, bits: number(value, "bits", 1, 8, true) };
    case "threshold":
      return { op, cutoff: number(value, "cutoff", 0, 1) };
    case "mean": {
      const size = number(value, "size", 3, 15, true);
      if (size % 2 === 0) throw new Error("pipeline_invalid");
      return { op, size };
    }
    case "gaussian": {
      const size = number(value, "size", 3, 15, true);
      if (size % 2 === 0) throw new Error("pipeline_invalid");
      return { op, size, sigma: number(value, "sigma", 0.1, 5) };
    }
    case "median":
      return { op, radius: number(value, "radius", 1, 5, true) };
    case "canny": {
      const low = number(value, "low", 0, 1);
      const high = number(value, "high", 0, 1);
      if (low >= high) throw new Error("pipeline_invalid");
      return { op, low, high, sigma: number(value, "sigma", 0.1, 5) };
    }
    case "resize":
      return { op, factor: number(value, "factor", 0.1, 8) };
    default:
      return { op } as PipelineStage;
  }
}

export function validatePipelineJson(text: string): PipelineStage[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("pipeline_invalid");
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.stages)) {
    throw new Error("pipeline_invalid");
  }
  if (parsed.stages.length > PIPELINE_LIMIT) throw new Error("pipeline_too_long");
  return parsed.stages.map(parseStage);
}
