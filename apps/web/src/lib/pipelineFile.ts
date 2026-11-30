import { type PipelineStage, serializePipeline, validatePipelineJson } from "@negarlab/ip";

export function serializePipelineJson(stages: PipelineStage[]): string {
  return JSON.stringify(serializePipeline(stages), null, 2);
}

export function parsePipelineJson(text: string): PipelineStage[] {
  return validatePipelineJson(text);
}
