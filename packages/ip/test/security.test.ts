import { describe, expect, it } from "vitest";
import { jpegReconstruct } from "../src/jpeg";
import {
  dctWatermarkCapacity,
  dctWatermarkDetect,
  dctWatermarkEmbed,
  elaDifference,
  lsbCapacity,
  lsbDifference,
  lsbEmbed,
  lsbExtract,
} from "../src/security";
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

const pattern8 = makeImage(8, 8, (x, y) => [
  (x * 37 + y * 11) % 256,
  (x * 17 + y * 53) % 256,
  (x * 97 + y * 7) % 256,
]);

const pattern96 = makeImage(96, 96, (x, y) => [
  (x * 37 + y * 11) % 256,
  (x * 17 + y * 53) % 256,
  (x * 97 + y * 7) % 256,
]);

describe("LSB steganography", () => {
  it("round-trips ASCII and Persian text", () => {
    for (const text of ["hello", "سلام دنیا"]) {
      const embedded = lsbEmbed(pattern8, text);
      expect(lsbExtract(embedded)).toBe(text);
    }
  });

  it("respects capacity", () => {
    expect(lsbCapacity(pattern8)).toBe(20);
    expect(() => lsbEmbed(pattern8, "a".repeat(20))).not.toThrow();
    expect(() => lsbEmbed(pattern8, "a".repeat(21))).toThrow(RangeError);
  });

  it("preserves alpha and marks changed channels", () => {
    const input = makeImage(8, 8, () => [100, 100, 100]);
    input.data[3] = 77;
    const embedded = lsbEmbed(input, "abc");
    expect(embedded.data[3]).toBe(77);
    const difference = lsbDifference(input, embedded);
    expect(difference.data[3]).toBe(255);
    let changed = 0;
    for (let index = 0; index < 64; index += 1) {
      if (difference.data[index * 4] === 255) changed += 1;
    }
    expect(changed).toBeGreaterThan(0);
  });

  it("rejects images without a payload", () => {
    expect(() => lsbExtract(makeImage(2, 2, () => [0, 0, 0]))).toThrow("no_payload");
  });
});

describe("DCT watermark", () => {
  it("round-trips text on a 96x96 image", () => {
    expect(dctWatermarkCapacity(pattern96)).toBe(2);
    const watermarked = dctWatermarkEmbed(pattern96, "hi", 20);
    expect(dctWatermarkDetect(watermarked, 20)).toBe("hi");
  });

  it("respects capacity", () => {
    expect(() => dctWatermarkEmbed(pattern96, "hi", 20)).not.toThrow();
    expect(() => dctWatermarkEmbed(pattern96, "abc", 20)).toThrow(RangeError);
  });

  it("preserves alpha", () => {
    const input = makeImage(96, 96, (x, y) => [x % 256, y % 256, (x + y) % 256]);
    input.data[3] = 42;
    const watermarked = dctWatermarkEmbed(input, "hi", 20);
    expect(watermarked.data[3]).toBe(42);
  });

  it("survives JPEG reconstruction at quality 95", () => {
    const watermarked = dctWatermarkEmbed(pattern96, "hi", 20);
    const recompressed = jpegReconstruct(watermarked, 95).image;
    expect(dctWatermarkDetect(recompressed, 20)).toBe("hi");
  });
});

describe("ELA", () => {
  it("is zero for identical images and grows with scale", () => {
    const recompressed = makeImage(8, 8, (x, y) => [
      Math.min(255, ((x * 37 + y * 11) % 256) + 4),
      (x * 17 + y * 53) % 256,
      (x * 97 + y * 7) % 256,
    ]);
    expect(elaDifference(pattern8, pattern8, 4).data[0]).toBe(0);
    const low = elaDifference(pattern8, recompressed, 2);
    const high = elaDifference(pattern8, recompressed, 10);
    expect(high.data[0]).toBeGreaterThan(low.data[0] as number);
    expect(low.data[3]).toBe(255);
  });
});
