import { rgbaToLuma } from "./luma";
import type { RgbaImage } from "./types";

export interface KMeansSegmentation {
  readonly image: RgbaImage;
  readonly labels: Uint8Array;
  readonly centers: Array<readonly [number, number, number]>;
}

export interface RegionGrowResult {
  readonly image: RgbaImage;
  readonly mask: Uint8Array;
  readonly area: number;
}

export interface ComponentsResult {
  readonly image: RgbaImage;
  readonly labels: Uint32Array;
  readonly count: number;
  readonly largest: number;
}

const MAX_SAMPLES = 20_000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function nearestCenter(
  r: number,
  g: number,
  b: number,
  centers: Array<readonly [number, number, number]>,
): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < centers.length; index += 1) {
    const center = centers[index];
    if (!center) continue;
    const dr = r - center[0];
    const dg = g - center[1];
    const db = b - center[2];
    const distance = dr * dr + dg * dg + db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

function samplePixels(image: RgbaImage): Array<[number, number, number]> {
  const total = image.width * image.height;
  const stride = Math.max(1, Math.floor(Math.sqrt(total / MAX_SAMPLES)));
  const samples: Array<[number, number, number]> = [];
  for (let y = 0; y < image.height; y += stride) {
    for (let x = 0; x < image.width; x += stride) {
      const offset = (y * image.width + x) * 4;
      samples.push([
        image.data[offset] ?? 0,
        image.data[offset + 1] ?? 0,
        image.data[offset + 2] ?? 0,
      ]);
    }
  }
  return samples;
}

export function kMeansSegment(
  image: RgbaImage,
  clusters: number,
  iterations: number,
): KMeansSegmentation {
  const count = clamp(Math.floor(clusters), 2, 16);
  const rounds = clamp(Math.floor(iterations), 1, 20);
  const samples = samplePixels(image);
  if (samples.length === 0) {
    return {
      image: { width: image.width, height: image.height, data: new Uint8ClampedArray(0) },
      labels: new Uint8Array(0),
      centers: [],
    };
  }
  const centers: Array<[number, number, number]> = [];
  for (let index = 0; index < count; index += 1) {
    const sample =
      samples[Math.min(samples.length - 1, Math.floor((index * samples.length) / count))];
    centers.push([sample?.[0] ?? 0, sample?.[1] ?? 0, sample?.[2] ?? 0]);
  }
  for (let round = 0; round < rounds; round += 1) {
    const sums = Array.from({ length: count }, () => [0, 0, 0, 0]);
    for (const sample of samples) {
      const label = nearestCenter(sample[0], sample[1], sample[2], centers);
      const sum = sums[label];
      if (!sum) continue;
      sum[0] = (sum[0] ?? 0) + sample[0];
      sum[1] = (sum[1] ?? 0) + sample[1];
      sum[2] = (sum[2] ?? 0) + sample[2];
      sum[3] = (sum[3] ?? 0) + 1;
    }
    for (let index = 0; index < count; index += 1) {
      const sum = sums[index];
      if (!sum || (sum[3] ?? 0) === 0) continue;
      centers[index] = [
        (sum[0] ?? 0) / (sum[3] ?? 1),
        (sum[1] ?? 0) / (sum[3] ?? 1),
        (sum[2] ?? 0) / (sum[3] ?? 1),
      ];
    }
  }
  const total = image.width * image.height;
  const labels = new Uint8Array(total);
  const data = new Uint8ClampedArray(total * 4);
  for (let index = 0; index < total; index += 1) {
    const offset = index * 4;
    const label = nearestCenter(
      image.data[offset] ?? 0,
      image.data[offset + 1] ?? 0,
      image.data[offset + 2] ?? 0,
      centers,
    );
    labels[index] = label;
    const center = centers[label];
    data[offset] = Math.round(center?.[0] ?? 0);
    data[offset + 1] = Math.round(center?.[1] ?? 0);
    data[offset + 2] = Math.round(center?.[2] ?? 0);
    data[offset + 3] = image.data[offset + 3] ?? 255;
  }
  return { image: { width: image.width, height: image.height, data }, labels, centers };
}

export function regionGrow(
  image: RgbaImage,
  seedX: number,
  seedY: number,
  tolerance: number,
  connectivity: 4 | 8,
): RegionGrowResult {
  const width = image.width;
  const height = image.height;
  const total = width * height;
  const mask = new Uint8Array(total);
  const data = new Uint8ClampedArray(total * 4);
  const luma = rgbaToLuma(image);
  const outside = (index: number): void => {
    const gray = Math.round((luma.data[index] ?? 0) * 255 * 0.35);
    data[index * 4] = gray;
    data[index * 4 + 1] = gray;
    data[index * 4 + 2] = gray;
    data[index * 4 + 3] = image.data[index * 4 + 3] ?? 255;
  };
  if (total === 0) {
    return { image: { width, height, data }, mask, area: 0 };
  }
  for (let index = 0; index < total; index += 1) outside(index);
  const x0 = clamp(Math.floor(seedX), 0, width - 1);
  const y0 = clamp(Math.floor(seedY), 0, height - 1);
  const limit = clamp(tolerance, 0, 1) * 255;
  const limitSquared = limit * limit;
  const seedOffset = (y0 * width + x0) * 4;
  const seedR = image.data[seedOffset] ?? 0;
  const seedG = image.data[seedOffset + 1] ?? 0;
  const seedB = image.data[seedOffset + 2] ?? 0;
  const stack = [y0 * width + x0];
  mask[stack[0] as number] = 1;
  let area = 0;
  while (stack.length > 0) {
    const index = stack.pop() as number;
    area += 1;
    const x = index % width;
    const y = Math.floor(index / width);
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        if (connectivity === 4 && dx !== 0 && dy !== 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (mask[next] === 1) continue;
        const offset = next * 4;
        const dr = (image.data[offset] ?? 0) - seedR;
        const dg = (image.data[offset + 1] ?? 0) - seedG;
        const db = (image.data[offset + 2] ?? 0) - seedB;
        if (dr * dr + dg * dg + db * db > limitSquared) continue;
        mask[next] = 1;
        stack.push(next);
      }
    }
  }
  for (let index = 0; index < total; index += 1) {
    if (mask[index] !== 1) continue;
    const offset = index * 4;
    data[offset] = image.data[offset] ?? 0;
    data[offset + 1] = image.data[offset + 1] ?? 0;
    data[offset + 2] = image.data[offset + 2] ?? 0;
  }
  return { image: { width, height, data }, mask, area };
}

export function connectedComponents(
  image: RgbaImage,
  threshold: number,
  connectivity: 4 | 8,
): ComponentsResult {
  const width = image.width;
  const height = image.height;
  const total = width * height;
  const labels = new Uint32Array(total);
  const data = new Uint8ClampedArray(total * 4);
  for (let index = 0; index < total; index += 1) data[index * 4 + 3] = 255;
  const luma = rgbaToLuma(image);
  const cutoff = clamp(threshold, 0, 255);
  let count = 0;
  let largest = 0;
  for (let start = 0; start < total; start += 1) {
    if (labels[start] !== 0) continue;
    if ((luma.data[start] ?? 0) * 255 < cutoff) continue;
    count += 1;
    labels[start] = count;
    const stack = [start];
    let size = 0;
    while (stack.length > 0) {
      const index = stack.pop() as number;
      size += 1;
      const x = index % width;
      const y = Math.floor(index / width);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          if (connectivity === 4 && dx !== 0 && dy !== 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (labels[next] !== 0) continue;
          if ((luma.data[next] ?? 0) * 255 < cutoff) continue;
          labels[next] = count;
          stack.push(next);
        }
      }
    }
    if (size > largest) largest = size;
  }
  for (let index = 0; index < total; index += 1) {
    const label = labels[index] ?? 0;
    if (label === 0) continue;
    data[index * 4] = (label * 73) % 256;
    data[index * 4 + 1] = (label * 151) % 256;
    data[index * 4 + 2] = (label * 199) % 256;
  }
  return { image: { width, height, data }, labels, count, largest };
}
