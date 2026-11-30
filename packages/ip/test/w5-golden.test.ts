import { describe, expect, it } from "vitest";
import {
  dctWatermarkDetect,
  dctWatermarkEmbed,
  elaDifference,
  lsbEmbed,
  lsbExtract,
} from "../src/security";
import { connectedComponents, kMeansSegment, regionGrow } from "../src/segmentation";
import type { RgbaImage } from "../src/types";
import {
  type WaveletDecomposition,
  type WaveletLevel,
  type WaveletName,
  waveletDecompose,
  waveletReconstruct,
} from "../src/wavelets";
import fixture from "../test-data/golden/w5-codecs-wavelets-segmentation-security.json";

const input8: RgbaImage = {
  width: fixture.input8.width,
  height: fixture.input8.height,
  data: Uint8ClampedArray.from(fixture.input8.rgba),
};

const input96: RgbaImage = {
  width: fixture.input96.width,
  height: fixture.input96.height,
  data: Uint8ClampedArray.from(fixture.input96.rgba),
};

function close(actual: ArrayLike<number>, expected: readonly number[], tolerance = 1e-6): void {
  expect(actual.length).toBe(expected.length);
  for (let index = 0; index < expected.length; index += 1) {
    expect(Math.abs((actual[index] ?? 0) - (expected[index] ?? 0))).toBeLessThanOrEqual(tolerance);
  }
}

describe("W5 golden vectors", () => {
  it.each<WaveletName>(["haar", "db2"])("matches %s wavelet bands", (name) => {
    const expected = fixture.expected.wavelet[name];
    const decomposition = waveletDecompose(input8, name, 2);
    expect(decomposition.levels).toHaveLength(expected.levels.length);
    for (let index = 0; index < expected.levels.length; index += 1) {
      const level = decomposition.levels[index] as WaveletLevel;
      const reference = expected.levels[index];
      if (!reference) throw new Error("missing golden level");
      expect(level.width).toBe(reference.width);
      expect(level.height).toBe(reference.height);
      close(level.approximation, reference.approximation);
      close(level.horizontal, reference.horizontal);
      close(level.vertical, reference.vertical);
      close(level.diagonal, reference.diagonal);
    }
    const levels = expected.levels.map((level) => ({
      width: level.width,
      height: level.height,
      approximation: Float64Array.from(level.approximation),
      horizontal: Float64Array.from(level.horizontal),
      vertical: Float64Array.from(level.vertical),
      diagonal: Float64Array.from(level.diagonal),
    }));
    const reference: WaveletDecomposition = {
      width: input8.width,
      height: input8.height,
      wavelet: name,
      levels,
    };
    close(waveletReconstruct(reference).data, expected.reconstruction, 1);
  });

  it("matches k-means", () => {
    const result = kMeansSegment(input8, 3, 4);
    expect(Array.from(result.labels)).toEqual(fixture.expected.kmeans.labels);
    for (let index = 0; index < fixture.expected.kmeans.centers.length; index += 1) {
      close(result.centers[index] ?? [], fixture.expected.kmeans.centers[index] ?? []);
    }
    expect(Array.from(result.image.data)).toEqual(fixture.expected.kmeans.image);
  });

  it("matches region growing", () => {
    const result = regionGrow(input8, 0, 0, 0.1, 4);
    expect(Array.from(result.mask)).toEqual(fixture.expected.regionGrow.mask);
    expect(result.area).toBe(fixture.expected.regionGrow.area);
    expect(Array.from(result.image.data)).toEqual(fixture.expected.regionGrow.image);
  });

  it("matches connected components", () => {
    const result = connectedComponents(input8, 128, 8);
    expect(Array.from(result.labels)).toEqual(fixture.expected.components.labels);
    expect(result.count).toBe(fixture.expected.components.count);
    expect(result.largest).toBe(fixture.expected.components.largest);
    expect(Array.from(result.image.data)).toEqual(fixture.expected.components.image);
  });

  it("matches LSB embedding", () => {
    const embedded = lsbEmbed(input8, fixture.expected.lsb.text);
    expect(Array.from(embedded.data)).toEqual(fixture.expected.lsb.embedded);
    expect(lsbExtract(embedded)).toBe(fixture.expected.lsb.text);
  });

  it("matches the DCT watermark within one byte", () => {
    const watermarked = dctWatermarkEmbed(input96, fixture.expected.dct.text, 20);
    close(watermarked.data, fixture.expected.dct.watermarked, 1);
    expect(dctWatermarkDetect(watermarked, 20)).toBe(fixture.expected.dct.text);
  });

  it("matches ELA", () => {
    const recompressed: RgbaImage = {
      width: input8.width,
      height: input8.height,
      data: Uint8ClampedArray.from(fixture.expected.ela.recompressed),
    };
    const difference = elaDifference(input8, recompressed, 4);
    expect(Array.from(difference.data)).toEqual(fixture.expected.ela.image);
  });
});
