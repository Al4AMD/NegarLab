export type MlTask =
  | "ml-superres"
  | "ml-denoise"
  | "ml-background"
  | "ml-sam"
  | "ml-depth"
  | "ml-classify"
  | "ml-detect"
  | "ml-ocr"
  | "ml-neural-codec";

export interface MlModelStatus {
  task: string;
  name: string;
  ready: boolean;
  bytes: number;
  license: string;
  source: string;
  missing: string[];
  note: string;
}

export interface Detection {
  label: string;
  score: number;
  box: [number, number, number, number];
}

export interface OcrItem {
  box: number[][];
  text: string;
  score: number;
}

export interface CodecPoint {
  step?: number;
  quality?: number;
  bpp: number;
  psnr: number;
}

export interface MlData {
  coverage?: number;
  iou?: number;
  scaled?: boolean;
  bpp?: number;
  psnr?: number;
  step?: number;
  detections?: Detection[];
  items?: OcrItem[];
  neural_curve?: CodecPoint[];
  jpeg_curve?: CodecPoint[];
}

export type MlResult =
  | {
      kind: "image";
      image_id: string;
      width: number;
      height: number;
      data: MlData;
    }
  | { kind: "labels"; labels: { label: string; score: number }[] };

export interface JobSnapshot {
  job_id: string;
  task: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  progress: number;
  message: string | null;
  result?: MlResult;
  error?: string;
}

const TERMINAL = new Set(["done", "failed", "cancelled"]);

async function errorCode(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { code?: string } };
    return body.error?.code ?? `http_${response.status}`;
  } catch {
    return `http_${response.status}`;
  }
}

export async function fetchModels(): Promise<MlModelStatus[]> {
  const response = await fetch("/api/v1/ml/models");
  if (!response.ok) throw new Error(await errorCode(response));
  const body = (await response.json()) as { models: MlModelStatus[] };
  return body.models;
}

export async function runJob(
  task: MlTask,
  params: Record<string, unknown>,
  callbacks: {
    onJob?: (jobId: string) => void;
    onProgress?: (snapshot: JobSnapshot) => void;
  } = {},
): Promise<JobSnapshot> {
  const response = await fetch("/api/v1/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task, params }),
  });
  if (!response.ok) throw new Error(await errorCode(response));
  const { job_id: jobId } = (await response.json()) as { job_id: string };
  callbacks.onJob?.(jobId);

  for (;;) {
    const poll = await fetch(`/api/v1/jobs/${jobId}`);
    if (!poll.ok) throw new Error(await errorCode(poll));
    const snapshot = (await poll.json()) as JobSnapshot;
    callbacks.onProgress?.(snapshot);
    if (TERMINAL.has(snapshot.status)) return snapshot;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

export async function cancelJob(jobId: string): Promise<void> {
  await fetch(`/api/v1/jobs/${jobId}`, { method: "DELETE" });
}

export async function fetchResultImage(imageId: string): Promise<Blob> {
  const response = await fetch(`/api/v1/images/${imageId}`);
  if (!response.ok) throw new Error(await errorCode(response));
  return response.blob();
}
