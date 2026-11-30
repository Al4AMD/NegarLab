import type {
  ChromaMode,
  ColorBlindness,
  ColorSpace,
  ComponentsResult,
  CornerDetection,
  DeconvolutionOptions,
  FrequencyFilterOptions,
  GeometryOptions,
  HalftoneMethod,
  ImageStats,
  JpegBlockStages,
  JpegChannel,
  JpegResult,
  KMeansSegmentation,
  LineDetection,
  LosslessReport,
  MetricsResult,
  MorphologyOp,
  NoiseKind,
  PaletteMethod,
  PaletteResult,
  PipelineResult,
  PipelineStage,
  RegionGrowResult,
  RgbaImage,
  StructuringShape,
  WaveletBandName,
  WaveletDecomposition,
  WaveletName,
  WhiteBalanceMethod,
} from "@negarlab/ip";
import {
  addNoise,
  applyFrequencyFilter,
  applyMorphology,
  balanceWhite,
  bilateralFilter,
  byteHistogram,
  cannyEdges,
  clahe,
  colorSpaceView,
  compareMetrics,
  connectedComponents,
  contrastStretch,
  dctWatermarkDetect,
  dctWatermarkEmbed,
  deconvolve,
  defocusBlur,
  equalize,
  errorHeatmap,
  fft2,
  fftMagnitude,
  fftPhase,
  fftShift,
  gammaCorrect,
  gaussianFilter,
  gaussianPyramid,
  halftone,
  harrisCorners,
  houghLines,
  jpegBlock as jpegBlockStages,
  jpegReconstruct,
  kMeansSegment,
  laplacianImage,
  laplacianPyramid,
  logImage,
  logTransform,
  losslessReport,
  lsbDifference,
  lsbEmbed,
  lsbExtract,
  lumaHistogram,
  meanFilter,
  medianFilter,
  motionBlur,
  multiscaleBlend,
  negative,
  otsuThreshold,
  planeStats,
  prewittMagnitude,
  psnr,
  pyramidContactSheet,
  quantizeBits,
  reducePalette,
  regionGrow,
  resizeNearest,
  rgbaToLuma,
  runPipeline,
  sharpenFilter,
  simulateColorBlindness,
  sobelMagnitude,
  ssim,
  structuringElement,
  subsampleChroma,
  threshold,
  transformImage,
  unsharpMask,
  waveletBandView,
  waveletDecompose,
  waveletReconstruct,
  wienerDenoise,
} from "@negarlab/ip";
import * as Comlink from "comlink";

export interface ImageAnalysis {
  stats: ImageStats;
  lumaHistogram: Uint32Array;
  channels: [Uint32Array, Uint32Array, Uint32Array];
}

export type OpRequest =
  | { kind: "negative" }
  | { kind: "log" }
  | { kind: "gamma"; gamma: number }
  | { kind: "equalize" }
  | { kind: "stretch"; low: number; high: number }
  | { kind: "otsu" }
  | { kind: "threshold"; cutoff: number }
  | { kind: "clahe"; tiles: number; clipLimit: number }
  | { kind: "quantize"; bits: number }
  | { kind: "resize"; factor: number };

export type SpatialRequest =
  | { kind: "mean"; size: number }
  | { kind: "gaussian"; size: number; sigma: number }
  | { kind: "median"; radius: number }
  | { kind: "bilateral"; radius: number; sigmaSpace: number; sigmaRange: number }
  | { kind: "sharpen" }
  | { kind: "unsharp"; sigma: number; amount: number }
  | { kind: "sobel" }
  | { kind: "prewitt" }
  | { kind: "laplacian" }
  | { kind: "log"; sigma: number }
  | { kind: "canny"; low: number; high: number; sigma: number };

export interface SpectrumAnalysis {
  width: number;
  height: number;
  magnitude: Float32Array;
  phase: Float32Array;
}

export interface MetricsComparison {
  metrics: MetricsResult;
  heatmap: RgbaImage;
  ssimMap: Float32Array;
  width: number;
  height: number;
}

export type ColorRequest =
  | { kind: "space"; space: ColorSpace; channel: number }
  | { kind: "subsample"; mode: ChromaMode }
  | { kind: "colorblind"; deficiency: ColorBlindness; severity: number }
  | { kind: "balance"; method: WhiteBalanceMethod };

export type MorphologyRequest = {
  kind: MorphologyOp;
  size: number;
  shape: StructuringShape;
  mask?: number[];
  binaryThreshold?: number;
};

export type GeometryRequest =
  | { kind: "transform"; options: GeometryOptions }
  | { kind: "pyramid"; levels: number; laplacian: boolean }
  | { kind: "blend"; levels: number; mix: number };

export type NoiseRequest = { kind: NoiseKind; amount: number; seed: number };

export type RestoreRequest =
  | { kind: "median"; radius: number }
  | { kind: "bilateral"; radius: number; sigmaSpace: number; sigmaRange: number }
  | { kind: "wiener-denoise"; strength: number }
  | {
      kind: "inverse" | "wiener";
      blur: "motion" | "defocus";
      length: number;
      angle: number;
      radius: number;
      strength: number;
    };

export type HalftoneRequest =
  | { kind: "halftone"; method: HalftoneMethod; matrixSize: number }
  | { kind: "palette"; colors: number; method: PaletteMethod; dither: boolean; seed: number };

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

export interface RateDistortionPoint {
  quality: number;
  bpp: number;
  psnr: number;
  ssim: number;
}

export interface WorkerApi {
  analyze(image: RgbaImage): ImageAnalysis;
  residual(a: RgbaImage, b: RgbaImage): { image: RgbaImage; mean: number; max: number };
  pipeline(image: RgbaImage, stages: PipelineStage[]): PipelineResult;
  applyOps(image: RgbaImage, ops: OpRequest[]): RgbaImage;
  applySpatial(image: RgbaImage, request: SpatialRequest): RgbaImage;
  spectrum(image: RgbaImage): SpectrumAnalysis;
  applyFrequency(image: RgbaImage, options: FrequencyFilterOptions): RgbaImage;
  compressJpeg(image: RgbaImage, quality: number): JpegResult;
  jpegBlock(
    image: RgbaImage,
    blockX: number,
    blockY: number,
    quality: number,
    channel: JpegChannel,
  ): JpegBlockStages;
  lossless(image: RgbaImage): LosslessReport;
  metricsCompare(a: RgbaImage, b: RgbaImage): MetricsComparison;
  rateDistortion(image: RgbaImage, qualities: number[]): RateDistortionPoint[];
  applyColor(image: RgbaImage, request: ColorRequest): RgbaImage;
  applyMorphology(image: RgbaImage, request: MorphologyRequest): RgbaImage;
  applyGeometry(image: RgbaImage, request: GeometryRequest): RgbaImage;
  applyNoise(image: RgbaImage, request: NoiseRequest): RgbaImage;
  blur(
    image: RgbaImage,
    kind: "motion" | "defocus",
    length: number,
    angle: number,
    radius: number,
  ): RgbaImage;
  restore(image: RgbaImage, request: RestoreRequest): RgbaImage;
  applyHalftone(image: RgbaImage, request: HalftoneRequest): RgbaImage | PaletteResult;
  wavelet(image: RgbaImage, request: WaveletRequest): RgbaImage | WaveletDecomposition;
  segment(
    image: RgbaImage,
    request: SegmentRequest,
  ):
    | RgbaImage
    | KMeansSegmentation
    | RegionGrowResult
    | ComponentsResult
    | LineDetection
    | CornerDetection;
  security(image: RgbaImage, request: SecurityRequest): RgbaImage | string;
}

function applySpatialOp(image: RgbaImage, request: SpatialRequest): RgbaImage {
  switch (request.kind) {
    case "mean":
      return meanFilter(image, request.size);
    case "gaussian":
      return gaussianFilter(image, request.size, request.sigma);
    case "median":
      return medianFilter(image, request.radius);
    case "bilateral":
      return bilateralFilter(image, request.radius, request.sigmaSpace, request.sigmaRange);
    case "sharpen":
      return sharpenFilter(image);
    case "unsharp":
      return unsharpMask(image, request.sigma, request.amount);
    case "sobel":
      return sobelMagnitude(image);
    case "prewitt":
      return prewittMagnitude(image);
    case "laplacian":
      return laplacianImage(image);
    case "log":
      return logImage(image, request.sigma);
    case "canny":
      return cannyEdges(image, request.low, request.high, request.sigma);
  }
}

function applyOp(image: RgbaImage, op: OpRequest): RgbaImage {
  switch (op.kind) {
    case "negative":
      return negative(image);
    case "log":
      return logTransform(image);
    case "gamma":
      return gammaCorrect(image, op.gamma);
    case "equalize":
      return equalize(image);
    case "stretch":
      return contrastStretch(image, op.low, op.high);
    case "otsu":
      return threshold(image, otsuThreshold(rgbaToLuma(image)));
    case "threshold":
      return threshold(image, op.cutoff);
    case "clahe":
      return clahe(image, { tiles: op.tiles, clipLimit: op.clipLimit });
    case "quantize":
      return quantizeBits(image, op.bits);
    case "resize": {
      const width = Math.max(1, Math.round(image.width / op.factor));
      const height = Math.max(1, Math.round(image.height / op.factor));
      return resizeNearest(image, width, height);
    }
  }
}

const api: WorkerApi = {
  pipeline(image, stages) {
    return runPipeline(image, stages);
  },
  residual(a, b) {
    if (a.width !== b.width || a.height !== b.height) {
      throw new Error("residual_size_mismatch");
    }
    const data = new Uint8ClampedArray(a.data.length);
    let total = 0;
    let max = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      for (let channel = 0; channel < 3; channel += 1) {
        const diff = Math.min(
          255,
          Math.abs((a.data[i + channel] ?? 0) - (b.data[i + channel] ?? 0)) * 4,
        );
        data[i + channel] = diff;
        total += diff;
        if (diff > max) max = diff;
      }
      data[i + 3] = 255;
    }
    const mean = total / Math.max(1, a.width * a.height * 3);
    return { image: { width: a.width, height: a.height, data }, mean, max };
  },
  analyze(image) {
    return {
      stats: planeStats(rgbaToLuma(image)),
      lumaHistogram: lumaHistogram(image),
      channels: [
        byteHistogram(image.data, 0),
        byteHistogram(image.data, 1),
        byteHistogram(image.data, 2),
      ],
    };
  },
  applyOps(image, ops) {
    return ops.reduce(applyOp, image);
  },
  applySpatial(image, request) {
    return applySpatialOp(image, request);
  },
  spectrum(image) {
    const shifted = fftShift(fft2(rgbaToLuma(image)));
    return {
      width: shifted.width,
      height: shifted.height,
      magnitude: fftMagnitude(shifted).data,
      phase: fftPhase(shifted).data,
    };
  },
  applyFrequency(image, options) {
    return applyFrequencyFilter(image, options);
  },
  compressJpeg(image, quality) {
    return jpegReconstruct(image, quality);
  },
  jpegBlock(image, blockX, blockY, quality, channel) {
    return jpegBlockStages(image, blockX, blockY, quality, channel);
  },
  lossless(image) {
    return losslessReport(image);
  },
  metricsCompare(a, b) {
    const ssimResult = ssim(a, b);
    return {
      metrics: compareMetrics(a, b),
      heatmap: errorHeatmap(a, b),
      ssimMap: ssimResult.map,
      width: a.width,
      height: a.height,
    };
  },
  applyColor(image, request) {
    switch (request.kind) {
      case "space":
        return colorSpaceView(image, request.space, request.channel);
      case "subsample":
        return subsampleChroma(image, request.mode);
      case "colorblind":
        return simulateColorBlindness(image, request.deficiency, request.severity);
      case "balance":
        return balanceWhite(image, request.method);
    }
  },
  applyMorphology(image, request) {
    const se = request.mask
      ? {
          size: request.size,
          mask: Uint8Array.from(request.mask),
        }
      : structuringElement(request.size, request.shape);
    return applyMorphology(image, request.kind, se, request.binaryThreshold);
  },
  applyGeometry(image, request) {
    if (request.kind === "transform") return transformImage(image, request.options);
    if (request.kind === "pyramid") {
      return pyramidContactSheet(
        request.laplacian
          ? laplacianPyramid(image, request.levels)
          : gaussianPyramid(image, request.levels),
      );
    }
    return multiscaleBlend(
      image,
      transformImage(image, {
        scaleX: 1,
        scaleY: 1,
        rotate: 180,
        translateX: 0,
        translateY: 0,
        shearX: 0,
        shearY: 0,
        perspectiveX: 0,
        perspectiveY: 0,
        interpolation: "bilinear",
      }),
      request.levels,
      request.mix,
    );
  },
  applyNoise(image, request) {
    return addNoise(image, request);
  },
  blur(image, kind, length, angle, radius) {
    return kind === "motion" ? motionBlur(image, length, angle) : defocusBlur(image, radius);
  },
  restore(image, request) {
    switch (request.kind) {
      case "median":
        return medianFilter(image, request.radius);
      case "bilateral":
        return bilateralFilter(image, request.radius, request.sigmaSpace, request.sigmaRange);
      case "wiener-denoise":
        return wienerDenoise(image, request.strength);
      case "inverse":
      case "wiener": {
        const options: DeconvolutionOptions = {
          method: request.kind,
          blur: request.blur,
          length: request.length,
          angle: request.angle,
          radius: request.radius,
          strength: request.strength,
        };
        return deconvolve(image, options);
      }
    }
  },
  applyHalftone(image, request) {
    if (request.kind === "palette") {
      return reducePalette(image, request.colors, request.method, request.dither, request.seed);
    }
    return halftone(image, request.method, request.matrixSize);
  },
  wavelet(image, request) {
    if (request.kind === "decompose") {
      return waveletDecompose(image, request.wavelet, request.levels);
    }
    if (request.kind === "reconstruct") {
      return waveletReconstruct(request.decomposition, request.threshold);
    }
    return waveletBandView(request.decomposition, request.level, request.band);
  },
  segment(image, request) {
    switch (request.kind) {
      case "kmeans":
        return kMeansSegment(image, request.clusters, request.iterations);
      case "region":
        return regionGrow(
          image,
          request.seedX,
          request.seedY,
          request.tolerance,
          request.connectivity,
        );
      case "components":
        return connectedComponents(image, request.threshold, request.connectivity);
      case "hough":
        return houghLines(image, request.threshold, request.minLength);
      case "harris":
        return harrisCorners(image, request.threshold, request.window);
    }
  },
  security(image, request) {
    switch (request.kind) {
      case "lsb-embed":
        return lsbEmbed(image, request.text);
      case "lsb-extract":
        return lsbExtract(image);
      case "lsb-difference":
        return lsbDifference(image, request.embedded);
      case "dct-embed":
        return dctWatermarkEmbed(image, request.text, request.strength);
      case "dct-detect":
        return dctWatermarkDetect(image, request.strength);
    }
  },
  rateDistortion(image, qualities) {
    return qualities.slice(0, 10).map((quality) => {
      const result = jpegReconstruct(image, quality);
      return {
        quality,
        bpp: result.bpp,
        psnr: psnr(image, result.image),
        ssim: ssim(image, result.image).mean,
      };
    });
  },
};

Comlink.expose(api);
