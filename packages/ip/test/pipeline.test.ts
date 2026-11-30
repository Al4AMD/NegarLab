import { describe, expect, it } from "vitest";
import { runPipeline, serializePipeline, validatePipelineJson } from "../src/pipeline";
import type { RgbaImage } from "../src/types";

function flat(width: number, height: number, value: number): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = value;
    data[i * 4 + 1] = value;
    data[i * 4 + 2] = value;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

describe("pipeline", () => {
  it("runs a two-stage chain and reports metrics", () => {
    const image = flat(2, 2, 0);
    const result = runPipeline(image, [{ op: "negative" }, { op: "threshold", cutoff: 0.5 }]);
    expect(result.stages).toHaveLength(2);
    expect(result.final.data[0]).toBe(255);
    expect(result.stages[0]?.psnr).toBe(0);
    expect(result.stages[1]?.psnr).toBe(0);
    expect(result.stages[1]?.bytes).toBe(2 * 2 * 4);
  });

  it("rejects more than twelve stages", () => {
    const image = flat(2, 2, 0);
    expect(() =>
      runPipeline(
        image,
        Array.from({ length: 13 }, () => ({ op: "negative" as const })),
      ),
    ).toThrow("pipeline_too_long");
  });

  it("clears metrics when resize changes dimensions", () => {
    const result = runPipeline(flat(4, 4, 10), [{ op: "resize", factor: 2 }]);
    expect(result.final.width).toBe(8);
    expect(result.final.height).toBe(8);
    expect(result.stages[0]?.psnr).toBeNull();
    expect(result.stages[0]?.ssim).toBeNull();
  });

  it("preserves alpha", () => {
    const image = flat(2, 2, 30);
    image.data[3] = 128;
    const result = runPipeline(image, [{ op: "negative" }]);
    expect(result.final.data[3]).toBe(128);
  });
});

describe("pipeline file", () => {
  it("round-trips serialized stages", () => {
    const stages = [{ op: "gamma" as const, value: 2 }];
    expect(validatePipelineJson(JSON.stringify(serializePipeline(stages)))).toEqual(stages);
  });

  it("rejects unknown keys, bad numbers, and long chains", () => {
    expect(() => validatePipelineJson('{"version":1,"stages":[{"op":"negative","x":1}]}')).toThrow(
      "pipeline_invalid",
    );
    expect(() => validatePipelineJson('{"version":1,"stages":[{"op":"gamma","value":0}]}')).toThrow(
      "pipeline_invalid",
    );
    expect(() =>
      validatePipelineJson(
        JSON.stringify({
          version: 1,
          stages: Array.from({ length: 13 }, () => ({ op: "negative" })),
        }),
      ),
    ).toThrow("pipeline_too_long");
    expect(() => validatePipelineJson("{nope")).toThrow("pipeline_invalid");
  });
});
