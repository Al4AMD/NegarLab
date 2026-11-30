import { describe, expect, it } from "vitest";
import { connectedComponents, kMeansSegment, regionGrow } from "../src/segmentation";
import type { RgbaImage } from "../src/types";

function makeImage(
  width: number,
  height: number,
  value: (x: number, y: number) => [number, number, number],
): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = value(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = 255;
    }
  }
  return { width, height, data };
}

function empty(width = 0, height = 0): RgbaImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

describe("k-means segmentation", () => {
  it("separates two colors", () => {
    const input = makeImage(8, 8, (x) => (x < 4 ? [255, 0, 0] : [0, 0, 255]));
    input.data[3] = 200;
    const result = kMeansSegment(input, 2, 4);
    expect(result.labels).toHaveLength(64);
    expect(result.centers).toHaveLength(2);
    expect(result.labels[0]).not.toBe(result.labels[63]);
    expect(result.image.data[3]).toBe(200);
    expect(result.image.data[0]).toBeGreaterThan(200);
  });

  it("is deterministic", () => {
    const input = makeImage(8, 8, (x, y) => [(x * 31 + y * 7) % 256, (x * 11 + y * 53) % 256, 90]);
    const first = kMeansSegment(input, 3, 5);
    const second = kMeansSegment(input, 3, 5);
    expect(first.centers).toEqual(second.centers);
    expect(first.labels).toEqual(second.labels);
  });

  it("clamps parameters and handles empty images", () => {
    const input = makeImage(4, 4, () => [10, 20, 30]);
    const result = kMeansSegment(input, 1, 0);
    expect(result.centers.length).toBe(2);
    expect(kMeansSegment(empty(), 3, 4)).toEqual({
      image: { width: 0, height: 0, data: new Uint8ClampedArray(0) },
      labels: new Uint8Array(0),
      centers: [],
    });
  });
});

describe("region growing", () => {
  const block = makeImage(5, 5, (x, y) =>
    x >= 1 && x <= 3 && y >= 1 && y <= 3 ? [255, 255, 255] : [0, 0, 0],
  );

  it("fills a connected block", () => {
    const result = regionGrow(block, 2, 2, 0.1, 4);
    expect(result.area).toBe(9);
    expect(result.mask[2 * 5 + 2]).toBe(1);
    expect(result.mask[0]).toBe(0);
    expect(result.image.data[0]).toBe(0);
    expect(result.image.data[(2 * 5 + 2) * 4]).toBe(255);
  });

  it("stops at a hard edge", () => {
    const edge = makeImage(3, 1, (x) => (x === 0 ? [0, 0, 0] : [255, 255, 255]));
    expect(regionGrow(edge, 0, 0, 0.1, 4).area).toBe(1);
  });

  it("respects tolerance", () => {
    const ramp = makeImage(2, 1, (x) => (x === 0 ? [0, 0, 0] : [80, 80, 80]));
    expect(regionGrow(ramp, 0, 0, 0.1, 4).area).toBe(1);
    expect(regionGrow(ramp, 0, 0, 0.6, 4).area).toBe(2);
  });

  it("respects connectivity", () => {
    const diagonal = makeImage(3, 3, (x, y) => (x === y ? [255, 255, 255] : [0, 0, 0]));
    expect(regionGrow(diagonal, 0, 0, 0, 4).area).toBe(1);
    expect(regionGrow(diagonal, 0, 0, 0, 8).area).toBe(3);
  });

  it("clamps the seed and handles empty images", () => {
    expect(regionGrow(block, 99, -5, 0.1, 4).area).toBe(16);
    expect(regionGrow(empty(), 0, 0, 0.1, 4).area).toBe(0);
  });
});

describe("connected components", () => {
  it("finds two separated squares", () => {
    const input = makeImage(5, 5, (x, y) => {
      const first = x <= 1 && y <= 1;
      const second = x >= 3 && y >= 3;
      return first || second ? [255, 255, 255] : [0, 0, 0];
    });
    const result = connectedComponents(input, 128, 8);
    expect(result.count).toBe(2);
    expect(result.largest).toBe(4);
    expect(result.labels[0]).toBe(1);
    expect(result.labels[2]).toBe(0);
    expect(result.image.data[2 * 4]).toBe(0);
    expect(result.image.data[3]).toBe(255);
  });

  it("splits a diagonal bridge with 4-connectivity", () => {
    const input = makeImage(3, 3, (x, y) => (x === y ? [255, 255, 255] : [0, 0, 0]));
    expect(connectedComponents(input, 128, 4).count).toBe(3);
    expect(connectedComponents(input, 128, 8).count).toBe(1);
  });

  it("handles empty images and thresholds", () => {
    expect(connectedComponents(empty(), 128, 8)).toEqual({
      image: { width: 0, height: 0, data: new Uint8ClampedArray(0) },
      labels: new Uint32Array(0),
      count: 0,
      largest: 0,
    });
    const black = makeImage(2, 2, () => [0, 0, 0]);
    expect(connectedComponents(black, 0, 4).count).toBe(1);
  });
});
