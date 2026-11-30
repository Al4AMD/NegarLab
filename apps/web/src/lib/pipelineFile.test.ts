import { describe, expect, it } from "vitest";
import { parsePipelineJson, serializePipelineJson } from "./pipelineFile";

describe("pipeline file", () => {
  it("round-trips stages through pretty JSON", () => {
    const stages = [{ op: "median" as const, radius: 2 }];
    const text = serializePipelineJson(stages);
    expect(text).toContain('"version": 1');
    expect(parsePipelineJson(text)).toEqual(stages);
  });

  it("rejects unknown operations", () => {
    expect(() => parsePipelineJson('{"version":1,"stages":[{"op":"blur"}]}')).toThrow(
      "pipeline_invalid",
    );
  });
});
