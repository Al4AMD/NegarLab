import { describe, expect, it } from "vitest";
import { harrisCorners, houghLines } from "../src/features";
import type { RgbaImage } from "../src/types";

function makeImage(
  width: number,
  height: number,
  value: (x: number, y: number) => number,
): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const byte = value(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = byte;
      data[offset + 1] = byte;
      data[offset + 2] = byte;
      data[offset + 3] = 255;
    }
  }
  return { width, height, data };
}

describe("Hough lines", () => {
  const crossed = makeImage(64, 64, (x, y) =>
    (y >= 31 && y <= 33 && x >= 8 && x <= 55) || (x >= 31 && x <= 33 && y >= 8 && y <= 55)
      ? 255
      : 0,
  );

  it("finds horizontal and vertical lines", () => {
    const result = houghLines(crossed, 20, 0.3);
    expect(result.lines.length).toBeGreaterThan(0);
    expect(result.lines.every((line) => line.votes > 0)).toBe(true);
    const horizontal = result.lines.some(
      (line) => Math.abs(line.y1 - line.y2) < 2 && Math.abs((line.y1 + line.y2) / 2 - 32) < 4,
    );
    const vertical = result.lines.some(
      (line) => Math.abs(line.x1 - line.x2) < 2 && Math.abs((line.x1 + line.x2) / 2 - 32) < 4,
    );
    expect(horizontal).toBe(true);
    expect(vertical).toBe(true);
    expect(result.image.data).not.toEqual(crossed.data);
  });

  it("clamps the threshold and minimum length", () => {
    expect(houghLines(crossed, 0, 0).lines.length).toBeGreaterThan(0);
    expect(houghLines(crossed, 500, 5).lines).toHaveLength(0);
  });
});

describe("Harris corners", () => {
  const square = makeImage(32, 32, (x, y) => (x >= 8 && x <= 23 && y >= 8 && y <= 23 ? 255 : 0));

  it("finds the corners of a square", () => {
    const result = harrisCorners(square, 0.05, 3);
    expect(result.corners.length).toBeGreaterThanOrEqual(4);
    const expected: Array<[number, number]> = [
      [8, 8],
      [23, 8],
      [8, 23],
      [23, 23],
    ];
    for (const [x, y] of expected) {
      const near = result.corners.some(
        (corner) => Math.abs(corner.x - x) <= 2 && Math.abs(corner.y - y) <= 2,
      );
      expect(near).toBe(true);
    }
    expect(result.image.data).not.toEqual(square.data);
  });

  it("finds nothing on a flat image", () => {
    const flat = makeImage(16, 16, () => 128);
    expect(harrisCorners(flat, 0.05, 3).corners).toHaveLength(0);
    expect(harrisCorners(flat, 0.05, 5).corners).toHaveLength(0);
  });

  it("clamps the threshold and window", () => {
    expect(harrisCorners(square, 0, 3).corners.length).toBeGreaterThan(0);
    expect(harrisCorners(square, 1, 7 as 3).corners.length).toBeLessThanOrEqual(500);
  });
});
