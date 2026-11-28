import { cannyEdges } from "./filters";
import { rgbaToLuma } from "./luma";
import type { RgbaImage } from "./types";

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

export interface Corner {
  readonly x: number;
  readonly y: number;
  readonly response: number;
}

export interface CornerDetection {
  readonly image: RgbaImage;
  readonly corners: Corner[];
}

const THETA_BINS = 180;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function drawLine(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: readonly [number, number, number],
): void {
  let x = Math.round(x1);
  let y = Math.round(y1);
  const endX = Math.round(x2);
  const endY = Math.round(y2);
  const dx = Math.abs(endX - x);
  const dy = Math.abs(endY - y);
  const stepX = x < endX ? 1 : -1;
  const stepY = y < endY ? 1 : -1;
  let error = dx - dy;
  for (;;) {
    if (x >= 0 && y >= 0 && x < width && y < height) {
      const offset = (y * width + x) * 4;
      data[offset] = color[0];
      data[offset + 1] = color[1];
      data[offset + 2] = color[2];
    }
    if (x === endX && y === endY) break;
    const twice = 2 * error;
    if (twice > -dy) {
      error -= dy;
      x += stepX;
    }
    if (twice < dx) {
      error += dx;
      y += stepY;
    }
  }
}

function clipLine(
  rho: number,
  theta: number,
  width: number,
  height: number,
): [number, number, number, number] | null {
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const x0 = rho * cos;
  const y0 = rho * sin;
  const dx = -sin;
  const dy = cos;
  let tMin = Number.NEGATIVE_INFINITY;
  let tMax = Number.POSITIVE_INFINITY;
  const clip = (p: number, d: number, low: number, high: number): boolean => {
    if (Math.abs(d) < 1e-9) return p >= low && p <= high;
    const first = (low - p) / d;
    const second = (high - p) / d;
    tMin = Math.max(tMin, Math.min(first, second));
    tMax = Math.min(tMax, Math.max(first, second));
    return true;
  };
  if (!clip(x0, dx, 0, width - 1) || !clip(y0, dy, 0, height - 1)) return null;
  if (tMin > tMax) return null;
  return [x0 + dx * tMin, y0 + dy * tMin, x0 + dx * tMax, y0 + dy * tMax];
}

export function houghLines(image: RgbaImage, threshold: number, minLength: number): LineDetection {
  const width = image.width;
  const height = image.height;
  const data = new Uint8ClampedArray(image.data);
  const edges = cannyEdges(image, 0.1, 0.3, 1);
  const luma = rgbaToLuma(edges);
  const diagonal = Math.hypot(width, height);
  const offset = Math.ceil(diagonal);
  const rhoBins = 2 * offset + 1;
  const accumulator = new Uint32Array(THETA_BINS * rhoBins);
  const cosines = new Float64Array(THETA_BINS);
  const sines = new Float64Array(THETA_BINS);
  for (let theta = 0; theta < THETA_BINS; theta += 1) {
    const angle = (theta * Math.PI) / 180;
    cosines[theta] = Math.cos(angle);
    sines[theta] = Math.sin(angle);
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((luma.data[y * width + x] ?? 0) <= 0.5) continue;
      for (let theta = 0; theta < THETA_BINS; theta += 1) {
        const rho = x * (cosines[theta] ?? 0) + y * (sines[theta] ?? 0);
        const bin = Math.round(rho) + offset;
        if (bin < 0 || bin >= rhoBins) continue;
        const index = theta * rhoBins + bin;
        accumulator[index] = (accumulator[index] ?? 0) + 1;
      }
    }
  }
  const votesNeeded = clamp(Math.floor(threshold), 10, 200);
  const candidates: Array<{ theta: number; rho: number; votes: number }> = [];
  for (let theta = 0; theta < THETA_BINS; theta += 1) {
    for (let bin = 0; bin < rhoBins; bin += 1) {
      const votes = accumulator[theta * rhoBins + bin] ?? 0;
      if (votes < votesNeeded) continue;
      let isPeak = true;
      for (let dTheta = -2; dTheta <= 2 && isPeak; dTheta += 1) {
        for (let dRho = -2; dRho <= 2; dRho += 1) {
          if (dTheta === 0 && dRho === 0) continue;
          const nextTheta = (theta + dTheta + THETA_BINS) % THETA_BINS;
          const nextBin = bin + dRho;
          if (nextBin < 0 || nextBin >= rhoBins) continue;
          const neighbor = accumulator[nextTheta * rhoBins + nextBin] ?? 0;
          if (neighbor > votes) {
            isPeak = false;
            break;
          }
        }
      }
      if (isPeak) candidates.push({ theta, rho: bin - offset, votes });
    }
  }
  candidates.sort((a, b) => b.votes - a.votes || a.theta - b.theta || a.rho - b.rho);
  const minimum = clamp(minLength, 0, 0.8) * diagonal;
  const lines: HoughLine[] = [];
  for (const candidate of candidates) {
    if (lines.length >= 20) break;
    const angle = (candidate.theta * Math.PI) / 180;
    const segment = clipLine(candidate.rho, angle, width, height);
    if (!segment) continue;
    const [x1, y1, x2, y2] = segment;
    if (Math.hypot(x2 - x1, y2 - y1) < minimum) continue;
    lines.push({ x1, y1, x2, y2, votes: candidate.votes });
  }
  for (const line of lines) {
    drawLine(data, width, height, line.x1, line.y1, line.x2, line.y2, [255, 0, 0]);
  }
  return { image: { width, height, data }, lines };
}

function boxSum(values: Float64Array, width: number, height: number, radius: number): Float64Array {
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let row = 0;
    for (let x = 0; x < width; x += 1) {
      row += values[y * width + x] ?? 0;
      integral[(y + 1) * (width + 1) + x + 1] = (integral[y * (width + 1) + x + 1] ?? 0) + row;
    }
  }
  const out = new Float64Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const top = Math.max(0, y - radius);
    const bottom = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x += 1) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius + 1);
      out[y * width + x] =
        (integral[bottom * (width + 1) + right] ?? 0) -
        (integral[top * (width + 1) + right] ?? 0) -
        (integral[bottom * (width + 1) + left] ?? 0) +
        (integral[top * (width + 1) + left] ?? 0);
    }
  }
  return out;
}

export function harrisCorners(image: RgbaImage, threshold: number, window: 3 | 5): CornerDetection {
  const width = image.width;
  const height = image.height;
  const data = new Uint8ClampedArray(image.data);
  const luma = rgbaToLuma(image);
  const gradientX = new Float64Array(width * height);
  const gradientY = new Float64Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const left = luma.data[y * width + Math.max(0, x - 1)] ?? 0;
      const right = luma.data[y * width + Math.min(width - 1, x + 1)] ?? 0;
      const top = luma.data[Math.max(0, y - 1) * width + x] ?? 0;
      const bottom = luma.data[Math.min(height - 1, y + 1) * width + x] ?? 0;
      gradientX[y * width + x] = (right - left) / 2;
      gradientY[y * width + x] = (bottom - top) / 2;
    }
  }
  const products = [
    new Float64Array(width * height),
    new Float64Array(width * height),
    new Float64Array(width * height),
  ];
  for (let index = 0; index < width * height; index += 1) {
    const gx = gradientX[index] ?? 0;
    const gy = gradientY[index] ?? 0;
    (products[0] as Float64Array)[index] = gx * gx;
    (products[1] as Float64Array)[index] = gy * gy;
    (products[2] as Float64Array)[index] = gx * gy;
  }
  const radius = (window === 5 ? 5 : 3) >> 1;
  const summedX = boxSum(products[0] as Float64Array, width, height, radius);
  const summedY = boxSum(products[1] as Float64Array, width, height, radius);
  const summedXY = boxSum(products[2] as Float64Array, width, height, radius);
  const response = new Float64Array(width * height);
  let maximum = 0;
  for (let index = 0; index < width * height; index += 1) {
    const xx = summedX[index] ?? 0;
    const yy = summedY[index] ?? 0;
    const xy = summedXY[index] ?? 0;
    const value = xx * yy - xy * xy - 0.04 * (xx + yy) * (xx + yy);
    response[index] = value;
    if (value > maximum) maximum = value;
  }
  const corners: Corner[] = [];
  if (maximum > 0) {
    const cutoff = clamp(threshold, 0.01, 0.2) * maximum;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const value = response[y * width + x] ?? 0;
        if (value < cutoff) continue;
        let isPeak = true;
        for (let dy = -1; dy <= 1 && isPeak; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dy === 0) continue;
            if ((response[(y + dy) * width + x + dx] ?? 0) > value) {
              isPeak = false;
              break;
            }
          }
        }
        if (isPeak) corners.push({ x, y, response: value });
      }
    }
  }
  corners.sort((a, b) => b.response - a.response || a.y - b.y || a.x - b.x);
  const kept = corners.slice(0, 500);
  for (const corner of kept) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = corner.x + dx;
        const y = corner.y + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const offset = (y * width + x) * 4;
        data[offset] = 255;
        data[offset + 1] = 0;
        data[offset + 2] = 0;
      }
    }
  }
  return { image: { width, height, data }, corners: kept };
}
