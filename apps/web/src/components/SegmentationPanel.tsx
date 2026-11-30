import type {
  ComponentsResult,
  CornerDetection,
  KMeansSegmentation,
  LineDetection,
  RegionGrowResult,
  RgbaImage,
} from "@negarlab/ip";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useImageStore } from "../lib/imageStore";
import { createIpWorker, type IpWorkerHandle } from "../lib/ipClient";
import { useLabParam } from "../lib/labStore";
import { runVision, type VisionRequest } from "../lib/vision";
import type { SegmentRequest } from "../workers/ip.worker";
import { TheoryPanel } from "./TheoryPanel";

type SegmentMode =
  | "kmeans"
  | "region"
  | "components"
  | "hough"
  | "harris"
  | "watershed"
  | "circles"
  | "template"
  | "orb";

const MODES: SegmentMode[] = [
  "kmeans",
  "region",
  "components",
  "hough",
  "harris",
  "watershed",
  "circles",
  "template",
  "orb",
];
const TS_MODES: SegmentMode[] = ["kmeans", "region", "components", "hough", "harris"];
const CONNECTIVITIES = [4, 8] as const;

function isTsMode(mode: SegmentMode): boolean {
  return TS_MODES.includes(mode);
}

export function SegmentationPanel() {
  const { t } = useTranslation();
  const image = useImageStore((state) => state.image);
  const setPreview = useImageStore((state) => state.setPreview);
  const [mode, setMode] = useLabParam("segment", "mode", "kmeans" as SegmentMode);
  const [clusters, setClusters] = useLabParam("segment", "clusters", 3);
  const [iterations, setIterations] = useLabParam("segment", "iterations", 4);
  const [seedX, setSeedX] = useLabParam("segment", "seedX", 0);
  const [seedY, setSeedY] = useLabParam("segment", "seedY", 0);
  const [tolerance, setTolerance] = useLabParam("segment", "tolerance", 0.1);
  const [threshold, setThreshold] = useLabParam("segment", "threshold", 128);
  const [connectivity, setConnectivity] = useLabParam<4 | 8>("segment", "connectivity", 4);
  const [houghThreshold, setHoughThreshold] = useLabParam("segment", "houghThreshold", 60);
  const [minLength, setMinLength] = useLabParam("segment", "minLength", 0.3);
  const [harrisThreshold, setHarrisThreshold] = useLabParam("segment", "harrisThreshold", 0.05);
  const [harrisWindow, setHarrisWindow] = useLabParam<3 | 5>("segment", "harrisWindow", 3);
  const [minDistance, setMinDistance] = useLabParam("segment", "minDistance", 5);
  const [thresholdScale, setThresholdScale] = useLabParam("segment", "thresholdScale", 1);
  const [minDist, setMinDist] = useLabParam("segment", "minDist", 20);
  const [param2, setParam2] = useLabParam("segment", "param2", 30);
  const [minRadius, setMinRadius] = useLabParam("segment", "minRadius", 1);
  const [maxRadius, setMaxRadius] = useLabParam("segment", "maxRadius", 200);
  const [templateX, setTemplateX] = useLabParam("segment", "templateX", 0);
  const [templateY, setTemplateY] = useLabParam("segment", "templateY", 0);
  const [templateSize, setTemplateSize] = useLabParam("segment", "templateSize", 32);
  const [nfeatures, setNfeatures] = useLabParam("segment", "nfeatures", 500);
  const [rotate, setRotate] = useLabParam("segment", "rotate", 15);
  const [scale, setScale] = useLabParam("segment", "scale", 1);
  const [kmeans, setKmeans] = useState<KMeansSegmentation | null>(null);
  const [region, setRegion] = useState<RegionGrowResult | null>(null);
  const [components, setComponents] = useState<ComponentsResult | null>(null);
  const [lines, setLines] = useState<LineDetection | null>(null);
  const [corners, setCorners] = useState<CornerDetection | null>(null);
  const [backend, setBackend] = useState<RgbaImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const workerRef = useRef<IpWorkerHandle | null>(null);

  useEffect(() => {
    if (!image || !isTsMode(mode)) return;
    setFailed(false);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        workerRef.current ??= createIpWorker();
        const api = workerRef.current.api;
        const request: SegmentRequest =
          mode === "kmeans"
            ? { kind: "kmeans", clusters, iterations }
            : mode === "region"
              ? { kind: "region", seedX, seedY, tolerance, connectivity: connectivity as 4 | 8 }
              : mode === "components"
                ? { kind: "components", threshold, connectivity: connectivity as 4 | 8 }
                : mode === "hough"
                  ? { kind: "hough", threshold: houghThreshold, minLength }
                  : { kind: "harris", threshold: harrisThreshold, window: harrisWindow as 3 | 5 };
        const result = await api.segment(image, request);
        if (cancelled) return;
        if ("centers" in result) {
          setKmeans(result);
          setPreview(result.image);
        } else if ("mask" in result) {
          setRegion(result);
          setPreview(result.image);
        } else if ("count" in result) {
          setComponents(result);
          setPreview(result.image);
        } else if ("lines" in result) {
          setLines(result);
          setPreview(result.image);
        } else if ("corners" in result) {
          setCorners(result);
          setPreview(result.image);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    image,
    mode,
    clusters,
    iterations,
    seedX,
    seedY,
    tolerance,
    threshold,
    connectivity,
    houghThreshold,
    minLength,
    harrisThreshold,
    harrisWindow,
    setPreview,
  ]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  async function runBackend() {
    if (!image) return;
    const request: VisionRequest =
      mode === "watershed"
        ? { kind: "watershed", minDistance, thresholdScale }
        : mode === "circles"
          ? { kind: "circles", minDist, param2, minRadius, maxRadius }
          : mode === "template"
            ? { kind: "template", x: templateX, y: templateY, size: templateSize }
            : { kind: "orb", nfeatures, rotate, scale };
    setBusy(true);
    setFailed(false);
    try {
      const result = await runVision(image, request);
      setBackend(result);
      setPreview(result);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setKmeans(null);
    setRegion(null);
    setComponents(null);
    setLines(null);
    setCorners(null);
    setBackend(null);
    setPreview(null);
  }

  const stats = kmeans
    ? `${t("dock.segment.clusters")}: ${kmeans.centers.length}`
    : region
      ? `${t("dock.segment.area")}: ${region.area}`
      : components
        ? `${t("dock.segment.count")}: ${components.count} · ${t("dock.segment.largest")}: ${components.largest}`
        : lines
          ? `${t("dock.segment.lines")}: ${lines.lines.length}`
          : corners
            ? `${t("dock.segment.corners")}: ${corners.corners.length}`
            : backend
              ? t("dock.segment.done")
              : null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1">
        {MODES.map((option) => (
          <button
            key={option}
            type="button"
            data-testid={`segment-${option}`}
            aria-pressed={mode === option}
            onClick={() => {
              setMode(option);
              setBackend(null);
            }}
            className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
              mode === option ? "border-safelight text-chalk" : "border-edge text-slate"
            }`}
          >
            {t(`dock.segment.modes.${option}`)}
          </button>
        ))}
      </div>

      {mode === "kmeans" && (
        <>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.clusterCount")}</span>
            <input
              type="range"
              min={2}
              max={8}
              value={clusters}
              onChange={(event) => setClusters(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{clusters}</span>
          </label>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.iterations")}</span>
            <input
              type="range"
              min={1}
              max={10}
              value={iterations}
              onChange={(event) => setIterations(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{iterations}</span>
          </label>
        </>
      )}

      {mode === "region" && (
        <>
          <div className="flex items-center gap-2 text-[10px] text-slate">
            <label className="flex items-center gap-1">
              x
              <input
                type="number"
                min={0}
                max={image ? image.width - 1 : 0}
                value={seedX}
                onChange={(event) => setSeedX(Number(event.target.value))}
                className="w-14 border border-edge bg-ink px-1 py-0.5 text-chalk"
              />
            </label>
            <label className="flex items-center gap-1">
              y
              <input
                type="number"
                min={0}
                max={image ? image.height - 1 : 0}
                value={seedY}
                onChange={(event) => setSeedY(Number(event.target.value))}
                className="w-14 border border-edge bg-ink px-1 py-0.5 text-chalk"
              />
            </label>
          </div>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.tolerance")}</span>
            <input
              type="range"
              min={0}
              max={0.5}
              step={0.01}
              value={tolerance}
              onChange={(event) => setTolerance(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{tolerance.toFixed(2)}</span>
          </label>
        </>
      )}

      {mode === "components" && (
        <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
          <span>{t("dock.segment.threshold")}</span>
          <input
            type="range"
            min={0}
            max={255}
            value={threshold}
            onChange={(event) => setThreshold(Number(event.target.value))}
            className="w-32 accent-safelight"
          />
          <span className="numeric text-chalk">{threshold}</span>
        </label>
      )}

      {(mode === "region" || mode === "components") && (
        <div className="flex gap-1">
          {CONNECTIVITIES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={connectivity === option}
              onClick={() => setConnectivity(option)}
              className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
                connectivity === option ? "border-safelight text-chalk" : "border-edge text-slate"
              }`}
            >
              {t("dock.segment.connectivity", { count: option })}
            </button>
          ))}
        </div>
      )}

      {mode === "hough" && (
        <>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.votes")}</span>
            <input
              type="range"
              min={10}
              max={200}
              value={houghThreshold}
              onChange={(event) => setHoughThreshold(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{houghThreshold}</span>
          </label>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.minLength")}</span>
            <input
              type="range"
              min={0}
              max={0.8}
              step={0.01}
              value={minLength}
              onChange={(event) => setMinLength(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{minLength.toFixed(2)}</span>
          </label>
        </>
      )}

      {mode === "harris" && (
        <>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.response")}</span>
            <input
              type="range"
              min={0.01}
              max={0.2}
              step={0.005}
              value={harrisThreshold}
              onChange={(event) => setHarrisThreshold(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{harrisThreshold.toFixed(3)}</span>
          </label>
          <div className="flex gap-1">
            {[3, 5].map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={harrisWindow === option}
                onClick={() => setHarrisWindow(option as 3 | 5)}
                className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
                  harrisWindow === option ? "border-safelight text-chalk" : "border-edge text-slate"
                }`}
              >
                {option}×{option}
              </button>
            ))}
          </div>
        </>
      )}

      {mode === "watershed" && (
        <>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.minDistance")}</span>
            <input
              type="range"
              min={1}
              max={50}
              value={minDistance}
              onChange={(event) => setMinDistance(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{minDistance}</span>
          </label>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.thresholdScale")}</span>
            <input
              type="range"
              min={0.1}
              max={3}
              step={0.1}
              value={thresholdScale}
              onChange={(event) => setThresholdScale(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{thresholdScale.toFixed(1)}</span>
          </label>
        </>
      )}

      {mode === "circles" && (
        <>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.minDistance")}</span>
            <input
              type="range"
              min={1}
              max={200}
              value={minDist}
              onChange={(event) => setMinDist(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{minDist}</span>
          </label>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.accumulator")}</span>
            <input
              type="range"
              min={1}
              max={100}
              value={param2}
              onChange={(event) => setParam2(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{param2}</span>
          </label>
          <div className="flex items-center gap-2 text-[10px] text-slate">
            <label className="flex items-center gap-1">
              {t("dock.segment.minRadius")}
              <input
                type="number"
                min={1}
                max={500}
                value={minRadius}
                onChange={(event) => setMinRadius(Number(event.target.value))}
                className="w-14 border border-edge bg-ink px-1 py-0.5 text-chalk"
              />
            </label>
            <label className="flex items-center gap-1">
              {t("dock.segment.maxRadius")}
              <input
                type="number"
                min={1}
                max={1000}
                value={maxRadius}
                onChange={(event) => setMaxRadius(Number(event.target.value))}
                className="w-14 border border-edge bg-ink px-1 py-0.5 text-chalk"
              />
            </label>
          </div>
        </>
      )}

      {mode === "template" && (
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate">
          <label className="flex items-center gap-1">
            x
            <input
              type="number"
              min={0}
              value={templateX}
              onChange={(event) => setTemplateX(Number(event.target.value))}
              className="w-14 border border-edge bg-ink px-1 py-0.5 text-chalk"
            />
          </label>
          <label className="flex items-center gap-1">
            y
            <input
              type="number"
              min={0}
              value={templateY}
              onChange={(event) => setTemplateY(Number(event.target.value))}
              className="w-14 border border-edge bg-ink px-1 py-0.5 text-chalk"
            />
          </label>
          <label className="flex items-center gap-1">
            {t("dock.segment.size")}
            <input
              type="number"
              min={8}
              max={256}
              value={templateSize}
              onChange={(event) => setTemplateSize(Number(event.target.value))}
              className="w-14 border border-edge bg-ink px-1 py-0.5 text-chalk"
            />
          </label>
        </div>
      )}

      {mode === "orb" && (
        <>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.features")}</span>
            <input
              type="range"
              min={50}
              max={2000}
              step={50}
              value={nfeatures}
              onChange={(event) => setNfeatures(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{nfeatures}</span>
          </label>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.rotate")}</span>
            <input
              type="range"
              min={-45}
              max={45}
              value={rotate}
              onChange={(event) => setRotate(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{rotate}°</span>
          </label>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.segment.scale")}</span>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={scale}
              onChange={(event) => setScale(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{scale.toFixed(2)}</span>
          </label>
        </>
      )}

      {!isTsMode(mode) && (
        <button
          type="button"
          data-testid="segment-run"
          disabled={!image || busy}
          onClick={runBackend}
          className="self-start rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk disabled:opacity-40"
        >
          {busy ? t("dock.segment.working") : t("dock.segment.run")}
        </button>
      )}

      {failed && (
        <p role="alert" className="text-xs text-safelight">
          {t("dock.error")}
        </p>
      )}

      {stats && (
        <p data-testid="segment-stats" className="numeric text-[11px] text-chalk">
          {stats}
        </p>
      )}

      <button
        type="button"
        data-testid="segment-reset"
        onClick={reset}
        className="self-start rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk"
      >
        {t("dock.reset")}
      </button>

      <TheoryPanel topic="segment" />
    </section>
  );
}
