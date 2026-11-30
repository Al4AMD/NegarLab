import type { WaveletBandName, WaveletDecomposition, WaveletName } from "@negarlab/ip";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useImageStore } from "../lib/imageStore";
import { createIpWorker, type IpWorkerHandle } from "../lib/ipClient";
import { useLabParam } from "../lib/labStore";
import { TheoryPanel } from "./TheoryPanel";

type WaveletView = "reconstructed" | WaveletBandName;

const WAVELETS: WaveletName[] = ["haar", "db2"];
const VIEWS: WaveletView[] = [
  "reconstructed",
  "approximation",
  "horizontal",
  "vertical",
  "diagonal",
];

export function WaveletPanel() {
  const { t } = useTranslation();
  const image = useImageStore((state) => state.image);
  const setPreview = useImageStore((state) => state.setPreview);
  const [wavelet, setWavelet] = useLabParam("wavelet", "wavelet", "haar" as WaveletName);
  const [levels, setLevels] = useLabParam("wavelet", "levels", 2);
  const [threshold, setThreshold] = useLabParam("wavelet", "threshold", 0);
  const [view, setView] = useLabParam("wavelet", "view", "reconstructed" as WaveletView);
  const [decomposition, setDecomposition] = useState<WaveletDecomposition | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const workerRef = useRef<IpWorkerHandle | null>(null);

  useEffect(() => {
    if (!image) {
      setDecomposition(null);
      setPreview(null);
      return;
    }
    setFailed(false);
    setBusy(true);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        workerRef.current ??= createIpWorker();
        const result = await workerRef.current.api.wavelet(image, {
          kind: "decompose",
          wavelet,
          levels,
        });
        if (cancelled || !("levels" in result)) return;
        setDecomposition(result);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [image, wavelet, levels, setPreview]);

  useEffect(() => {
    if (!image || !decomposition) return;
    let cancelled = false;
    setBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        workerRef.current ??= createIpWorker();
        const api = workerRef.current.api;
        const result =
          view === "reconstructed"
            ? await api.wavelet(image, {
                kind: "reconstruct",
                decomposition,
                threshold,
              })
            : await api.wavelet(image, {
                kind: "band",
                decomposition,
                level: decomposition.levels.length,
                band: view,
              });
        if (!cancelled && !("levels" in result)) setPreview(result);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [image, decomposition, view, threshold, setPreview]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  const coefficients = decomposition
    ? decomposition.levels.reduce(
        (total, level) =>
          total +
          level.approximation.length +
          level.horizontal.length +
          level.vertical.length +
          level.diagonal.length,
        0,
      )
    : 0;
  const energy = decomposition
    ? decomposition.levels.reduce((total, level) => {
        let sum = 0;
        for (const band of [level.horizontal, level.vertical, level.diagonal]) {
          for (const value of band) {
            const shrunk = Math.max(0, Math.abs(value) - threshold);
            sum += shrunk * shrunk;
          }
        }
        return total + sum;
      }, 0)
    : 0;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1">
        {WAVELETS.map((option) => (
          <button
            key={option}
            type="button"
            data-testid={`wavelet-${option}`}
            aria-pressed={wavelet === option}
            onClick={() => setWavelet(option)}
            className={`rounded-sm border px-2 py-1 text-[10px] ${
              wavelet === option ? "border-safelight text-chalk" : "border-edge text-slate"
            }`}
          >
            {t(`dock.wavelet.names.${option}`)}
          </button>
        ))}
        <span className="ms-auto numeric text-[10px] text-slate">
          {busy ? t("dock.wavelet.working") : `${coefficients}`}
        </span>
      </div>

      <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
        <span>{t("dock.wavelet.levels")}</span>
        <input
          type="range"
          min={1}
          max={4}
          step={1}
          value={levels}
          data-testid="wavelet-levels"
          onChange={(event) => setLevels(Number(event.target.value))}
          className="w-32 accent-safelight"
        />
        <span className="numeric text-chalk">{levels}</span>
      </label>

      <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
        <span>{t("dock.wavelet.threshold")}</span>
        <input
          type="range"
          min={0}
          max={0.2}
          step={0.005}
          value={threshold}
          data-testid="wavelet-threshold"
          onChange={(event) => setThreshold(Number(event.target.value))}
          className="w-32 accent-safelight"
        />
        <span className="numeric text-chalk">{threshold.toFixed(3)}</span>
      </label>

      <div className="flex flex-wrap gap-1">
        {VIEWS.map((option) => (
          <button
            key={option}
            type="button"
            data-testid={`wavelet-view-${option}`}
            aria-pressed={view === option}
            onClick={() => setView(option)}
            className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
              view === option ? "border-safelight text-chalk" : "border-edge text-slate"
            }`}
          >
            {t(`dock.wavelet.views.${option}`)}
          </button>
        ))}
      </div>

      {failed && (
        <p role="alert" className="text-xs text-safelight">
          {t("dock.error")}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        <dt className="text-slate">{t("dock.wavelet.coefficients")}</dt>
        <dd className="numeric">{coefficients}</dd>
        <dt className="text-slate">{t("dock.wavelet.energy")}</dt>
        <dd className="numeric">{energy.toFixed(3)}</dd>
      </dl>

      <button
        type="button"
        data-testid="wavelet-reset"
        onClick={() => {
          setPreview(null);
          setDecomposition(null);
          setThreshold(0);
        }}
        className="self-start rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk"
      >
        {t("dock.reset")}
      </button>

      <TheoryPanel topic="wavelet" />
    </section>
  );
}
