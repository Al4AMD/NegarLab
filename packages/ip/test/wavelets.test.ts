import { describe, expect, it } from "vitest";
import { rgbaToLuma } from "../src/luma";
import type { RgbaImage } from "../src/types";
import {
  type WaveletName,
  waveletBandView,
  waveletDecompose,
  waveletReconstruct,
} from "../src/wavelets";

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

function compareToLuma(image: RgbaImage, reconstructed: RgbaImage, tolerance = 1): void {
  const luma = rgbaToLuma(image);
  for (let i = 0; i < luma.data.length; i += 1) {
    expect(
      Math.abs((reconstructed.data[i * 4] ?? 0) - Math.round((luma.data[i] ?? 0) * 255)),
    ).toBeLessThanOrEqual(tolerance);
  }
}

describe("wavelets", () => {
  const gradient = makeImage(8, 8, (x, y) => (x * 31 + y * 17) % 256);

  it("round-trips Haar at two levels", () => {
    const decomposition = waveletDecompose(gradient, "haar", 2);
    expect(decomposition.levels).toHaveLength(2);
    compareToLuma(gradient, waveletReconstruct(decomposition));
  });

  it.each<WaveletName>(["haar", "db2"])("round-trips %s at one to three levels", (wavelet) => {
    for (const levels of [1, 2, 3]) {
      const decomposition = waveletDecompose(gradient, wavelet, levels);
      compareToLuma(gradient, waveletReconstruct(decomposition));
    }
  });

  it("round-trips odd dimensions", () => {
    const odd = makeImage(7, 5, (x, y) => (x * 19 + y * 43) % 256);
    const decomposition = waveletDecompose(odd, "db2", 2);
    compareToLuma(odd, waveletReconstruct(decomposition));
  });

  it("returns an opaque image", () => {
    const input = makeImage(8, 8, () => 100);
    input.data[3] = 64;
    const decomposition = waveletDecompose(input, "haar", 2);
    const reconstructed = waveletReconstruct(decomposition);
    expect(reconstructed.data[3]).toBe(255);
    expect(reconstructed.data[7]).toBe(255);
  });

  it("soft thresholds detail coefficients", () => {
    const decomposition = waveletDecompose(gradient, "haar", 2);
    const plain = waveletReconstruct(decomposition);
    const thresholded = waveletReconstruct(decomposition, 0.2);
    expect(thresholded.data).not.toEqual(plain.data);
    expect(Array.from(thresholded.data).every((value) => Number.isFinite(value))).toBe(true);
  });

  it("renders a band at the expected size", () => {
    const decomposition = waveletDecompose(gradient, "haar", 2);
    const view = waveletBandView(decomposition, 1, "horizontal");
    expect(view.width).toBe(4);
    expect(view.height).toBe(4);
    expect(view.data[3]).toBe(255);
  });

  it("rejects unknown wavelets", () => {
    expect(() => waveletDecompose(gradient, "db4" as WaveletName, 1)).toThrow(RangeError);
  });

  it("clamps levels", () => {
    expect(waveletDecompose(gradient, "haar", 0).levels).toHaveLength(1);
    expect(waveletDecompose(gradient, "haar", 99).levels.length).toBeLessThanOrEqual(3);
  });
});
