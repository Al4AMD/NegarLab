import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { decodeImageBlob } from "../lib/decodeImage";
import { useImageStore } from "../lib/imageStore";
import { useLabParam } from "../lib/labStore";
import {
  type CodecPoint,
  cancelJob,
  fetchModels,
  fetchResultImage,
  type JobSnapshot,
  type MlModelStatus,
  type MlTask,
  runJob,
} from "../lib/ml";
import { TheoryPanel } from "./TheoryPanel";

const TOOLS: { task: MlTask; key: string }[] = [
  { task: "ml-superres", key: "superres" },
  { task: "ml-denoise", key: "denoise" },
  { task: "ml-background", key: "background" },
  { task: "ml-sam", key: "sam" },
  { task: "ml-depth", key: "depth" },
  { task: "ml-classify", key: "classify" },
  { task: "ml-detect", key: "detect" },
  { task: "ml-ocr", key: "ocr" },
  { task: "ml-neural-codec", key: "codec" },
];

interface PromptPoint {
  x: number;
  y: number;
  label: 0 | 1;
}

function RdChart({ neural, jpeg }: { neural: CodecPoint[]; jpeg: CodecPoint[] }) {
  const { t } = useTranslation();
  const all = [...neural, ...jpeg];
  if (all.length === 0) return null;
  const maxBpp = Math.max(...all.map((point) => point.bpp), 0.05);
  const minPsnr = Math.min(...all.map((point) => point.psnr)) - 2;
  const maxPsnr = Math.max(...all.map((point) => point.psnr)) + 2;
  const span = Math.max(maxPsnr - minPsnr, 1);
  const x = (bpp: number) => 4 + (bpp / maxBpp) * 92;
  const y = (psnr: number) => 96 - ((psnr - minPsnr) / span) * 88;
  const path = (points: CodecPoint[]) =>
    [...points]
      .sort((a, b) => a.bpp - b.bpp)
      .map(
        (point, index) =>
          `${index === 0 ? "M" : "L"}${x(point.bpp).toFixed(1)} ${y(point.psnr).toFixed(1)}`,
      )
      .join(" ");

  return (
    <div>
      <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-slate">{t("dock.ai.rd")}</p>
      <svg viewBox="0 0 100 100" className="w-full border border-edge" role="img">
        <title>{t("dock.ai.rd")}</title>
        <line x1="4" y1="96" x2="96" y2="96" stroke="currentColor" opacity="0.3" />
        <line x1="4" y1="8" x2="4" y2="96" stroke="currentColor" opacity="0.3" />
        <path d={path(neural)} fill="none" stroke="var(--color-safelight)" strokeWidth="1.5" />
        <path d={path(jpeg)} fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
      </svg>
      <p className="mt-1 text-[9px] text-slate">
        {t("dock.ai.curve.neural")} · {t("dock.ai.curve.jpeg")}
      </p>
    </div>
  );
}

export function AiPanel() {
  const { t } = useTranslation();
  const image = useImageStore((state) => state.image);
  const ensureImageId = useImageStore((state) => state.ensureImageId);
  const setPreview = useImageStore((state) => state.setPreview);
  const [tool, setTool] = useLabParam("ai", "tool", "ml-superres" as MlTask);
  const [models, setModels] = useState<MlModelStatus[] | null>(null);
  const [snapshot, setSnapshot] = useState<JobSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [points, setPoints] = useState<PromptPoint[]>([]);
  const [pointLabel, setPointLabel] = useLabParam<0 | 1>("ai", "pointLabel", 1);
  const [step, setStep] = useLabParam("ai", "step", 1);
  const [threshold, setThreshold] = useLabParam("ai", "threshold", 0.5);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    fetchModels()
      .then(setModels)
      .catch(() => setModels([]));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image || tool !== "ml-sam") return;
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.putImageData(
      new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
      0,
      0,
    );
    const radius = Math.max(4, Math.min(image.width, image.height) * 0.012);
    for (const point of points) {
      context.beginPath();
      context.arc(point.x, point.y, radius, 0, Math.PI * 2);
      context.fillStyle = point.label === 1 ? "#ff5c4a" : "#38bdf8";
      context.fill();
      context.strokeStyle = "#0b0f14";
      context.lineWidth = 2;
      context.stroke();
    }
  }, [image, points, tool]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const current = models?.find((model) => model.task === tool) ?? null;
  const missing = models !== null && current !== null && !current.ready;

  function selectTool(task: MlTask) {
    setTool(task);
    setSnapshot(null);
    setError(null);
    setPoints([]);
  }

  function addPoint(event: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((event.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.round(((event.clientY - rect.top) / rect.height) * canvas.height);
    setPoints((previous) => [...previous, { x, y, label: pointLabel as 0 | 1 }]);
  }

  async function run() {
    if (!image) return;
    setBusy(true);
    setError(null);
    setSnapshot(null);
    try {
      if (tool === "ml-sam" && points.length === 0) throw new Error("sam_no_points");
      const imageId = await ensureImageId();
      if (!imageId) throw new Error("image_upload_failed");
      const params: Record<string, unknown> = { image_id: imageId };
      if (tool === "ml-sam") params.points = points;
      if (tool === "ml-neural-codec") params.step = step;
      if (tool === "ml-detect") params.threshold = threshold;
      const final = await runJob(tool, params, { onJob: setJobId, onProgress: setSnapshot });
      if (final.status !== "done" || !final.result) throw new Error(final.error ?? final.status);
      setSnapshot(final);
      if (final.result.kind === "image") {
        const blob = await fetchResultImage(final.result.image_id);
        setPreviewUrl(URL.createObjectURL(blob));
        setPreview(await decodeImageBlob(blob));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "job_failed");
    } finally {
      setBusy(false);
      setJobId(null);
    }
  }

  async function stop() {
    if (jobId) await cancelJob(jobId);
  }

  const result = snapshot?.result;
  const data = result?.kind === "image" ? result.data : null;

  return (
    <section className="flex flex-col gap-3" data-testid="ai-panel">
      <div className="flex flex-wrap gap-1">
        {TOOLS.map((option) => (
          <button
            key={option.task}
            type="button"
            data-testid={`ai-${option.key}`}
            aria-pressed={tool === option.task}
            onClick={() => selectTool(option.task)}
            className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
              tool === option.task ? "border-safelight text-chalk" : "border-edge text-slate"
            }`}
          >
            {t(`dock.ai.tools.${option.key}`)}
          </button>
        ))}
      </div>

      {models === null && (
        <p role="status" className="text-[10px] text-slate">
          {t("dock.ai.model.checking")}
        </p>
      )}

      {missing && (
        <div className="border border-dashed border-edge p-2" data-testid="ai-model-missing">
          <p className="text-[10px] text-safelight">{t("dock.ai.model.missing")}</p>
          <p className="mt-1 text-[9px] leading-4 text-slate">{t("dock.ai.model.hint")}</p>
        </div>
      )}

      {current && (
        <p className="text-[9px] leading-4 text-slate">
          {current.name} · {current.license} · {current.source}
        </p>
      )}

      {tool === "ml-sam" && image && (
        <div className="flex flex-col gap-2">
          <canvas
            ref={canvasRef}
            onClick={addPoint}
            data-testid="ai-sam-canvas"
            className="w-full cursor-crosshair border border-edge"
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-pressed={pointLabel === 1}
              onClick={() => setPointLabel(1)}
              className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
                pointLabel === 1 ? "border-safelight text-chalk" : "border-edge text-slate"
              }`}
            >
              {t("dock.ai.sam.positive")}
            </button>
            <button
              type="button"
              aria-pressed={pointLabel === 0}
              onClick={() => setPointLabel(0)}
              className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
                pointLabel === 0 ? "border-safelight text-chalk" : "border-edge text-slate"
              }`}
            >
              {t("dock.ai.sam.negative")}
            </button>
            <button
              type="button"
              onClick={() => setPoints([])}
              className="rounded-sm border border-edge px-1.5 py-0.5 text-[9px] text-slate"
            >
              {t("dock.ai.sam.clear")}
            </button>
            <span className="numeric ms-auto text-[9px] text-slate">{points.length}</span>
          </div>
          <p className="text-[9px] text-slate">{t("dock.ai.sam.hint")}</p>
        </div>
      )}

      {tool === "ml-neural-codec" && (
        <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
          <span>{t("dock.ai.step")}</span>
          <input
            type="range"
            min={1}
            max={8}
            value={step}
            onChange={(event) => setStep(Number(event.target.value))}
            className="w-32 accent-safelight"
          />
          <span className="numeric text-chalk">{step}</span>
        </label>
      )}

      {tool === "ml-detect" && (
        <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
          <span>{t("dock.ai.threshold")}</span>
          <input
            type="range"
            min={0.1}
            max={0.9}
            step={0.05}
            value={threshold}
            onChange={(event) => setThreshold(Number(event.target.value))}
            className="w-32 accent-safelight"
          />
          <span className="numeric text-chalk">{threshold.toFixed(2)}</span>
        </label>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="ai-run"
          onClick={run}
          disabled={!image || busy || missing}
          className="rounded-sm border border-safelight px-2 py-1 text-[10px] text-chalk disabled:opacity-40"
        >
          {busy ? t("dock.ai.running") : t("dock.ai.run")}
        </button>
        {busy && (
          <button
            type="button"
            onClick={stop}
            className="rounded-sm border border-edge px-2 py-1 text-[10px] text-slate"
          >
            {t("dock.ai.cancel")}
          </button>
        )}
      </div>

      {busy && (
        <div>
          <progress max={100} value={snapshot?.progress ?? 0} className="w-full accent-safelight" />
          <p className="mt-1 text-[9px] text-slate">{snapshot?.message ?? t("dock.ai.running")}</p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-[10px] text-safelight">
          {t("dock.ai.failed")} <span className="numeric">({error})</span>
        </p>
      )}

      {previewUrl && result?.kind === "image" && (
        <img src={previewUrl} alt="" className="w-full border border-edge" />
      )}

      {result?.kind === "labels" && (
        <div>
          <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-slate">
            {t("dock.ai.labels")}
          </p>
          <ol className="flex flex-col gap-0.5 text-[10px]">
            {result.labels.map((label) => (
              <li key={label.label} className="flex justify-between gap-2">
                <span className="text-chalk">{label.label}</span>
                <span className="numeric text-slate">{label.score.toFixed(3)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {data?.detections && (
        <div>
          <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-slate">
            {t("dock.ai.detections")}
          </p>
          {data.detections.length === 0 ? (
            <p className="text-[9px] text-slate">{t("dock.ai.noDetections")}</p>
          ) : (
            <ol className="flex flex-col gap-0.5 text-[10px]">
              {data.detections.map((detection) => (
                <li
                  key={`${detection.label}-${detection.box.join(",")}`}
                  className="flex justify-between gap-2"
                >
                  <span className="text-chalk">{detection.label}</span>
                  <span className="numeric text-slate">{detection.score.toFixed(3)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {data?.items && (
        <div>
          <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-slate">
            {t("dock.ai.text")}
          </p>
          {data.items.length === 0 ? (
            <p className="text-[9px] text-slate">{t("dock.ai.noText")}</p>
          ) : (
            <ol className="flex flex-col gap-0.5 text-[10px]">
              {data.items.map((item) => (
                <li
                  key={`${item.text}-${item.box[0]?.join(",") ?? ""}`}
                  className="flex justify-between gap-2"
                >
                  <span className="text-chalk">{item.text}</span>
                  <span className="numeric text-slate">{item.score.toFixed(3)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {data && (data.bpp !== undefined || data.coverage !== undefined) && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
          {data.bpp !== undefined && (
            <>
              <dt className="text-slate">{t("dock.ai.metrics.bpp")}</dt>
              <dd className="numeric">{data.bpp.toFixed(4)}</dd>
            </>
          )}
          {data.psnr !== undefined && (
            <>
              <dt className="text-slate">{t("dock.ai.metrics.psnr")}</dt>
              <dd className="numeric">{data.psnr.toFixed(2)} dB</dd>
            </>
          )}
          {data.coverage !== undefined && (
            <>
              <dt className="text-slate">{t("dock.ai.metrics.coverage")}</dt>
              <dd className="numeric">{(data.coverage * 100).toFixed(1)}%</dd>
            </>
          )}
          {data.iou !== undefined && (
            <>
              <dt className="text-slate">{t("dock.ai.metrics.iou")}</dt>
              <dd className="numeric">{data.iou.toFixed(3)}</dd>
            </>
          )}
        </dl>
      )}

      {data?.neural_curve && data.jpeg_curve && (
        <RdChart neural={data.neural_curve} jpeg={data.jpeg_curve} />
      )}

      <p className="text-[9px] leading-4 text-slate">{t("dock.ai.note")}</p>
      <TheoryPanel topic="ai" />
    </section>
  );
}
