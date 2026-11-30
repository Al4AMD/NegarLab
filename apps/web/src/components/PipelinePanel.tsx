import { type PipelineResult, type PipelineStage, resizeNearest } from "@negarlab/ip";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useImageStore } from "../lib/imageStore";
import { createIpWorker, type IpWorkerHandle } from "../lib/ipClient";
import { useLabParam } from "../lib/labStore";
import { parsePipelineJson, serializePipelineJson } from "../lib/pipelineFile";
import { StageThumb } from "./StageThumb";

const OPS: PipelineStage["op"][] = [
  "negative",
  "equalize",
  "otsu",
  "gamma",
  "stretch",
  "quantize",
  "threshold",
  "mean",
  "gaussian",
  "median",
  "sharpen",
  "sobel",
  "canny",
  "resize",
];

function defaultStage(op: PipelineStage["op"]): PipelineStage {
  switch (op) {
    case "gamma":
      return { op, value: 0.6 };
    case "stretch":
      return { op, low: 0.05, high: 0.95 };
    case "quantize":
      return { op, bits: 4 };
    case "threshold":
      return { op, cutoff: 0.5 };
    case "mean":
      return { op, size: 5 };
    case "gaussian":
      return { op, size: 5, sigma: 1 };
    case "median":
      return { op, radius: 2 };
    case "canny":
      return { op, low: 0.08, high: 0.2, sigma: 1 };
    case "resize":
      return { op, factor: 2 };
    default:
      return { op } as PipelineStage;
  }
}

function NumberRow({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
      <span>{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
        className="numeric w-20 rounded-sm border border-edge bg-ink px-1.5 py-0.5 text-chalk"
      />
    </label>
  );
}

function StageParams({
  stage,
  onChange,
}: {
  stage: PipelineStage;
  onChange: (stage: PipelineStage) => void;
}) {
  const { t } = useTranslation();

  switch (stage.op) {
    case "gamma":
      return (
        <NumberRow
          label={t("pipeline.fields.value")}
          value={stage.value}
          min={0.1}
          max={5}
          step={0.1}
          onChange={(value) => onChange({ ...stage, value })}
        />
      );
    case "stretch":
      return (
        <div className="flex flex-col gap-1">
          <NumberRow
            label={t("pipeline.fields.low")}
            value={stage.low}
            min={0}
            max={1}
            step={0.01}
            onChange={(low) => onChange({ ...stage, low })}
          />
          <NumberRow
            label={t("pipeline.fields.high")}
            value={stage.high}
            min={0}
            max={1}
            step={0.01}
            onChange={(high) => onChange({ ...stage, high })}
          />
        </div>
      );
    case "quantize":
      return (
        <NumberRow
          label={t("pipeline.fields.bits")}
          value={stage.bits}
          min={1}
          max={8}
          onChange={(bits) => onChange({ ...stage, bits })}
        />
      );
    case "threshold":
      return (
        <NumberRow
          label={t("pipeline.fields.cutoff")}
          value={stage.cutoff}
          min={0}
          max={1}
          step={0.01}
          onChange={(cutoff) => onChange({ ...stage, cutoff })}
        />
      );
    case "mean":
      return (
        <NumberRow
          label={t("pipeline.fields.size")}
          value={stage.size}
          min={3}
          max={15}
          step={2}
          onChange={(size) => onChange({ ...stage, size })}
        />
      );
    case "gaussian":
      return (
        <div className="flex flex-col gap-1">
          <NumberRow
            label={t("pipeline.fields.size")}
            value={stage.size}
            min={3}
            max={15}
            step={2}
            onChange={(size) => onChange({ ...stage, size })}
          />
          <NumberRow
            label={t("pipeline.fields.sigma")}
            value={stage.sigma}
            min={0.1}
            max={5}
            step={0.1}
            onChange={(sigma) => onChange({ ...stage, sigma })}
          />
        </div>
      );
    case "median":
      return (
        <NumberRow
          label={t("pipeline.fields.radius")}
          value={stage.radius}
          min={1}
          max={5}
          onChange={(radius) => onChange({ ...stage, radius })}
        />
      );
    case "canny":
      return (
        <div className="flex flex-col gap-1">
          <NumberRow
            label={t("pipeline.fields.low")}
            value={stage.low}
            min={0}
            max={1}
            step={0.01}
            onChange={(low) => onChange({ ...stage, low })}
          />
          <NumberRow
            label={t("pipeline.fields.high")}
            value={stage.high}
            min={0}
            max={1}
            step={0.01}
            onChange={(high) => onChange({ ...stage, high })}
          />
          <NumberRow
            label={t("pipeline.fields.sigma")}
            value={stage.sigma}
            min={0.1}
            max={5}
            step={0.1}
            onChange={(sigma) => onChange({ ...stage, sigma })}
          />
        </div>
      );
    case "resize":
      return (
        <NumberRow
          label={t("pipeline.fields.factor")}
          value={stage.factor}
          min={0.1}
          max={8}
          step={0.1}
          onChange={(factor) => onChange({ ...stage, factor })}
        />
      );
    default:
      return null;
  }
}

function formatMetric(value: number | null): string {
  if (value === null) return "—";
  if (!Number.isFinite(value)) return "∞";
  return value.toFixed(2);
}

export function PipelinePanel() {
  const { t } = useTranslation();
  const source = useImageStore((state) => state.preview ?? state.image);
  const [stages, setStages] = useLabParam<PipelineStage[]>("pipeline", "stages", []);
  const [op, setOp] = useState<PipelineStage["op"]>("negative");
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scaled, setScaled] = useState(false);
  const workerRef = useRef<IpWorkerHandle | null>(null);
  const runId = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  const update = (index: number, next: PipelineStage) => {
    setStages(stages.map((stage, position) => (position === index ? next : stage)));
    setResult(null);
  };

  const move = (index: number, offset: number) => {
    const target = index + offset;
    if (target < 0 || target >= stages.length) return;
    const next = [...stages];
    const [stage] = next.splice(index, 1);
    if (stage) next.splice(target, 0, stage);
    setStages(next);
    setResult(null);
  };

  const run = async () => {
    if (!source || stages.length === 0 || busy) return;
    const id = ++runId.current;
    setBusy(true);
    setFailed(false);
    setStatus("pipeline.running");
    let input = source;
    let capped = false;
    if (input.width > 1024 || input.height > 1024) {
      const scale = 1024 / Math.max(input.width, input.height);
      input = resizeNearest(
        input,
        Math.max(1, Math.round(input.width * scale)),
        Math.max(1, Math.round(input.height * scale)),
      );
      capped = true;
    }
    workerRef.current ??= createIpWorker();
    try {
      const value = await workerRef.current.api.pipeline(input, stages);
      if (runId.current !== id) return;
      setResult(value);
      setScaled(capped);
      setStatus("pipeline.done");
    } catch (error) {
      if (runId.current !== id) return;
      setFailed(true);
      setStatus(
        error instanceof Error && error.message === "pipeline_too_long"
          ? "pipeline.tooLong"
          : "pipeline.failed",
      );
    } finally {
      if (runId.current === id) setBusy(false);
    }
  };

  const save = () => {
    const blob = new Blob([serializePipelineJson(stages)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "negarlab-pipeline.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus("pipeline.saved");
  };

  const load = async (file: File) => {
    try {
      setStages(parsePipelineJson(await file.text()));
      setResult(null);
      setFailed(false);
      setStatus("pipeline.loaded");
    } catch (error) {
      setFailed(true);
      setStatus(
        error instanceof Error && error.message === "pipeline_too_long"
          ? "pipeline.tooLong"
          : "pipeline.invalid",
      );
    }
  };

  return (
    <section className="flex flex-col gap-3" data-testid="pipeline-panel">
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[10px] text-slate">
          <span>{t("pipeline.op")}</span>
          <select
            value={op}
            data-testid="pipeline-op"
            onChange={(event) => setOp(event.target.value as PipelineStage["op"])}
            className="rounded-sm border border-edge bg-ink px-2 py-1 text-[11px] text-chalk"
          >
            {OPS.map((option) => (
              <option key={option} value={option}>
                {t(`pipeline.ops.${option}`)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          data-testid="pipeline-add"
          disabled={stages.length >= 12}
          onClick={() => {
            setStages([...stages, defaultStage(op)]);
            setResult(null);
          }}
          className="rounded-sm border border-edge px-2 py-1 text-[11px] text-slate transition-colors hover:text-chalk disabled:opacity-40"
        >
          {t("pipeline.add")}
        </button>
      </div>

      {stages.length === 0 && <p className="text-[11px] text-slate">{t("pipeline.empty")}</p>}

      <ol className="flex flex-col gap-2">
        {stages.map((stage, index) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: stages are positional
            key={`${stage.op}-${index}`}
            data-testid="pipeline-stage"
            className="flex flex-col gap-1 border border-edge p-2"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="numeric text-[11px] text-chalk">
                {index + 1}. {t(`pipeline.ops.${stage.op}`)}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  aria-label={t("pipeline.up")}
                  className="rounded-sm border border-edge px-1 text-[10px] text-slate hover:text-chalk"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  aria-label={t("pipeline.down")}
                  className="rounded-sm border border-edge px-1 text-[10px] text-slate hover:text-chalk"
                >
                  ↓
                </button>
                <button
                  type="button"
                  data-testid="pipeline-remove"
                  onClick={() => {
                    setStages(stages.filter((_, position) => position !== index));
                    setResult(null);
                  }}
                  aria-label={t("pipeline.remove")}
                  className="rounded-sm border border-edge px-1 text-[10px] text-slate hover:text-chalk"
                >
                  ✕
                </button>
              </div>
            </div>
            <StageParams stage={stage} onChange={(next) => update(index, next)} />
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          data-testid="pipeline-run"
          disabled={!source || stages.length === 0 || busy}
          onClick={() => void run()}
          className="rounded-sm border border-safelight px-2 py-1 text-[11px] text-chalk transition-colors hover:bg-safelight/10 disabled:opacity-40"
        >
          {t("pipeline.run")}
        </button>
        <button
          type="button"
          data-testid="pipeline-save"
          disabled={stages.length === 0}
          onClick={save}
          className="rounded-sm border border-edge px-2 py-1 text-[11px] text-slate transition-colors hover:text-chalk disabled:opacity-40"
        >
          {t("pipeline.save")}
        </button>
        <button
          type="button"
          data-testid="pipeline-load"
          onClick={() => inputRef.current?.click()}
          className="rounded-sm border border-edge px-2 py-1 text-[11px] text-slate transition-colors hover:text-chalk"
        >
          {t("pipeline.load")}
        </button>
        <button
          type="button"
          data-testid="pipeline-clear"
          disabled={stages.length === 0}
          onClick={() => {
            setStages([]);
            setResult(null);
            setStatus("");
            setFailed(false);
          }}
          className="rounded-sm border border-edge px-2 py-1 text-[11px] text-slate transition-colors hover:text-chalk disabled:opacity-40"
        >
          {t("pipeline.clear")}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void load(file);
            event.target.value = "";
          }}
        />
      </div>

      {status && (
        <p
          role={failed ? "alert" : "status"}
          className={`text-[11px] ${failed ? "text-safelight" : "text-slate"}`}
        >
          {t(status)}
          {scaled && status === "pipeline.done" ? ` ${t("pipeline.scaled")}` : ""}
        </p>
      )}

      {result && (
        <div data-testid="pipeline-metrics" className="flex flex-col gap-2">
          <p className="text-[10px] uppercase tracking-[0.18em] text-slate">
            {t("pipeline.metrics")}
          </p>
          <ol className="flex flex-col gap-2">
            {result.stages.map((entry, index) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: stages are positional
                key={`${entry.stage.op}-${index}`}
                className="flex items-center gap-2 border border-edge p-2"
              >
                <StageThumb
                  image={entry.image}
                  alt={`${index + 1} ${t(`pipeline.ops.${entry.stage.op}`)}`}
                />
                <div className="min-w-0 text-[10px] text-slate">
                  <p className="text-chalk">
                    {index + 1}. {t(`pipeline.ops.${entry.stage.op}`)}
                  </p>
                  <p className="numeric mt-1">
                    PSNR {formatMetric(entry.psnr)} · SSIM {formatMetric(entry.ssim)}
                  </p>
                  <p className="numeric">
                    {t("pipeline.bytes")} {entry.bytes.toLocaleString("en-US")}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
