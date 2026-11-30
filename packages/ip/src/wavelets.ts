import { rgbaToLuma } from "./luma";
import type { RgbaImage } from "./types";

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

const SQRT2 = Math.SQRT2;
const FILTERS: Record<WaveletName, readonly number[]> = {
  haar: [1 / SQRT2, 1 / SQRT2],
  db2: [
    (1 + Math.sqrt(3)) / (4 * SQRT2),
    (3 + Math.sqrt(3)) / (4 * SQRT2),
    (3 - Math.sqrt(3)) / (4 * SQRT2),
    (1 - Math.sqrt(3)) / (4 * SQRT2),
  ],
};

function highPass(filter: readonly number[]): Float64Array {
  const out = new Float64Array(filter.length);
  for (let k = 0; k < filter.length; k += 1) {
    out[k] = (k % 2 === 0 ? 1 : -1) * (filter[filter.length - 1 - k] ?? 0);
  }
  return out;
}

function analysis1d(values: Float64Array, filter: readonly number[]): [Float64Array, Float64Array] {
  const n = values.length;
  const half = n / 2;
  const low = new Float64Array(half);
  const high = new Float64Array(half);
  const highFilter = highPass(filter);
  for (let i = 0; i < half; i += 1) {
    let lo = 0;
    let hi = 0;
    for (let k = 0; k < filter.length; k += 1) {
      const value = values[(2 * i + k) % n] ?? 0;
      lo += (filter[k] ?? 0) * value;
      hi += (highFilter[k] ?? 0) * value;
    }
    low[i] = lo;
    high[i] = hi;
  }
  return [low, high];
}

function synthesis1d(
  low: Float64Array,
  high: Float64Array,
  filter: readonly number[],
): Float64Array {
  const n = low.length;
  const size = n * 2;
  const out = new Float64Array(size);
  const highFilter = highPass(filter);
  for (let i = 0; i < n; i += 1) {
    const lowValue = low[i] ?? 0;
    const highValue = high[i] ?? 0;
    for (let k = 0; k < filter.length; k += 1) {
      const index = (2 * i + k) % size;
      out[index] =
        (out[index] ?? 0) + lowValue * (filter[k] ?? 0) + highValue * (highFilter[k] ?? 0);
    }
  }
  return out;
}

function padPlane(
  values: Float64Array,
  width: number,
  height: number,
  paddedWidth: number,
  paddedHeight: number,
): Float64Array {
  if (width === paddedWidth && height === paddedHeight) return values;
  const out = new Float64Array(paddedWidth * paddedHeight);
  for (let y = 0; y < paddedHeight; y += 1) {
    for (let x = 0; x < paddedWidth; x += 1) {
      out[y * paddedWidth + x] =
        values[Math.min(height - 1, y) * width + Math.min(width - 1, x)] ?? 0;
    }
  }
  return out;
}

function cropPlane(
  values: Float64Array,
  width: number,
  height: number,
  targetWidth: number,
  targetHeight: number,
): Float64Array {
  if (width === targetWidth && height === targetHeight) return values;
  const out = new Float64Array(targetWidth * targetHeight);
  for (let y = 0; y < targetHeight; y += 1) {
    for (let x = 0; x < targetWidth; x += 1) {
      out[y * targetWidth + x] = values[y * width + x] ?? 0;
    }
  }
  return out;
}

function decomposeLevel(
  approximation: Float64Array,
  width: number,
  height: number,
  filter: readonly number[],
): { level: WaveletLevel; approximation: Float64Array } {
  // A periodic filter longer than the signal folds onto itself, so keep the
  // padded plane at least as long as the filter.
  const minSize = filter.length + (filter.length % 2);
  const paddedWidth = Math.max(minSize, width + (width % 2));
  const paddedHeight = Math.max(minSize, height + (height % 2));
  const padded = padPlane(approximation, width, height, paddedWidth, paddedHeight);
  const bandWidth = paddedWidth / 2;
  const bandHeight = paddedHeight / 2;
  const lowRows = new Float64Array(bandWidth * paddedHeight);
  const highRows = new Float64Array(bandWidth * paddedHeight);
  for (let y = 0; y < paddedHeight; y += 1) {
    const row = padded.subarray(y * paddedWidth, (y + 1) * paddedWidth);
    const [low, high] = analysis1d(row, filter);
    lowRows.set(low, y * bandWidth);
    highRows.set(high, y * bandWidth);
  }
  const lowLow = new Float64Array(bandWidth * bandHeight);
  const lowHigh = new Float64Array(bandWidth * bandHeight);
  const highLow = new Float64Array(bandWidth * bandHeight);
  const highHigh = new Float64Array(bandWidth * bandHeight);
  for (let x = 0; x < bandWidth; x += 1) {
    const lowColumn = new Float64Array(paddedHeight);
    const highColumn = new Float64Array(paddedHeight);
    for (let y = 0; y < paddedHeight; y += 1) {
      lowColumn[y] = lowRows[y * bandWidth + x] ?? 0;
      highColumn[y] = highRows[y * bandWidth + x] ?? 0;
    }
    const [ll, lh] = analysis1d(lowColumn, filter);
    const [hl, hh] = analysis1d(highColumn, filter);
    for (let y = 0; y < bandHeight; y += 1) {
      const index = y * bandWidth + x;
      lowLow[index] = ll[y] ?? 0;
      lowHigh[index] = lh[y] ?? 0;
      highLow[index] = hl[y] ?? 0;
      highHigh[index] = hh[y] ?? 0;
    }
  }
  return {
    level: {
      width: bandWidth,
      height: bandHeight,
      approximation: lowLow,
      horizontal: lowHigh,
      vertical: highLow,
      diagonal: highHigh,
    },
    approximation: lowLow,
  };
}

function reconstructLevel(
  approximation: Float64Array,
  level: WaveletLevel,
  filter: readonly number[],
): { values: Float64Array; width: number; height: number } {
  const width = level.width;
  const height = level.height;
  const lowRows = new Float64Array(width * height * 2);
  const highRows = new Float64Array(width * height * 2);
  for (let x = 0; x < width; x += 1) {
    const lowColumn = new Float64Array(height);
    const horizontalColumn = new Float64Array(height);
    const verticalColumn = new Float64Array(height);
    const diagonalColumn = new Float64Array(height);
    for (let y = 0; y < height; y += 1) {
      const index = y * width + x;
      lowColumn[y] = approximation[index] ?? 0;
      horizontalColumn[y] = level.horizontal[index] ?? 0;
      verticalColumn[y] = level.vertical[index] ?? 0;
      diagonalColumn[y] = level.diagonal[index] ?? 0;
    }
    const low = synthesis1d(lowColumn, horizontalColumn, filter);
    const high = synthesis1d(verticalColumn, diagonalColumn, filter);
    for (let y = 0; y < low.length; y += 1) {
      lowRows[y * width + x] = low[y] ?? 0;
      highRows[y * width + x] = high[y] ?? 0;
    }
  }
  const out = new Float64Array(width * 2 * height * 2);
  const rowLength = width * 2;
  for (let y = 0; y < height * 2; y += 1) {
    const low = lowRows.subarray(y * width, (y + 1) * width);
    const high = highRows.subarray(y * width, (y + 1) * width);
    const row = synthesis1d(low, high, filter);
    out.set(row, y * rowLength);
  }
  return { values: out, width: width * 2, height: height * 2 };
}

function softThreshold(values: Float64Array, threshold: number): Float64Array {
  if (threshold <= 0) return values;
  const out = new Float64Array(values.length);
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i] ?? 0;
    out[i] = Math.sign(value) * Math.max(0, Math.abs(value) - threshold);
  }
  return out;
}

export function waveletDecompose(
  image: RgbaImage,
  wavelet: WaveletName,
  levels: number,
): WaveletDecomposition {
  const filter = FILTERS[wavelet];
  if (!filter) throw new RangeError("unknown wavelet");
  if (!Number.isFinite(levels)) throw new RangeError("levels must be finite");
  const limit = Math.max(
    1,
    Math.min(6, Math.floor(Math.log2(Math.max(1, Math.min(image.width, image.height))))),
  );
  const count = Math.max(1, Math.min(limit, Math.floor(levels)));
  const luma = rgbaToLuma(image);
  let approximation: Float64Array = Float64Array.from(luma.data);
  let width = image.width;
  let height = image.height;
  const out: WaveletLevel[] = [];
  for (let level = 0; level < count; level += 1) {
    const result = decomposeLevel(approximation, width, height, filter);
    out.push(result.level);
    approximation = result.approximation;
    width = result.level.width;
    height = result.level.height;
  }
  return {
    width: image.width,
    height: image.height,
    wavelet,
    levels: out,
  };
}

export function waveletReconstruct(decomposition: WaveletDecomposition, threshold = 0): RgbaImage {
  const filter = FILTERS[decomposition.wavelet];
  if (!filter) throw new RangeError("unknown wavelet");
  if (decomposition.levels.length === 0) throw new RangeError("empty decomposition");
  const cutoff = Math.max(0, threshold);
  let approximation = decomposition.levels[decomposition.levels.length - 1]?.approximation;
  if (!approximation) throw new RangeError("empty decomposition");
  for (let index = decomposition.levels.length - 1; index >= 0; index -= 1) {
    const level = decomposition.levels[index];
    if (!level) throw new RangeError("empty decomposition");
    const result = reconstructLevel(
      approximation,
      {
        ...level,
        horizontal: softThreshold(level.horizontal, cutoff),
        vertical: softThreshold(level.vertical, cutoff),
        diagonal: softThreshold(level.diagonal, cutoff),
      },
      filter,
    );
    if (index === 0) {
      approximation = cropPlane(
        result.values,
        result.width,
        result.height,
        decomposition.width,
        decomposition.height,
      );
    } else {
      const previous = decomposition.levels[index - 1];
      if (!previous) throw new RangeError("empty decomposition");
      approximation = cropPlane(
        result.values,
        result.width,
        result.height,
        previous.width,
        previous.height,
      );
    }
  }
  const data = new Uint8ClampedArray(decomposition.width * decomposition.height * 4);
  for (let i = 0; i < decomposition.width * decomposition.height; i += 1) {
    const value = Math.max(0, Math.min(1, approximation[i] ?? 0));
    const byte = Math.round(value * 255);
    data[i * 4] = byte;
    data[i * 4 + 1] = byte;
    data[i * 4 + 2] = byte;
    data[i * 4 + 3] = 255;
  }
  return { width: decomposition.width, height: decomposition.height, data };
}

export function waveletBandView(
  decomposition: WaveletDecomposition,
  level: number,
  band: WaveletBandName,
): RgbaImage {
  const entry =
    decomposition.levels[Math.max(1, Math.min(decomposition.levels.length, Math.floor(level))) - 1];
  if (!entry) throw new RangeError("unknown level");
  const values = entry[band];
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let maxAbs = 0;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
    if (Math.abs(value) > maxAbs) maxAbs = Math.abs(value);
  }
  const span = max - min;
  const data = new Uint8ClampedArray(entry.width * entry.height * 4);
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i] ?? 0;
    const normalized =
      band === "approximation"
        ? span === 0
          ? 0
          : (value - min) / span
        : maxAbs === 0
          ? 0.5
          : 0.5 + (0.5 * value) / maxAbs;
    const byte = Math.round(normalized * 255);
    data[i * 4] = byte;
    data[i * 4 + 1] = byte;
    data[i * 4 + 2] = byte;
    data[i * 4 + 3] = 255;
  }
  return { width: entry.width, height: entry.height, data };
}
