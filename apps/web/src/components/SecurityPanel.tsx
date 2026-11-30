import { dctWatermarkCapacity, elaDifference, lsbCapacity, type RgbaImage } from "@negarlab/ip";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorLevelAnalysis } from "../lib/ela";
import { useImageStore } from "../lib/imageStore";
import { createIpWorker, type IpWorkerHandle } from "../lib/ipClient";
import { useLabParam } from "../lib/labStore";
import { TheoryPanel } from "./TheoryPanel";

type SecurityMode = "lsb" | "dct" | "ela" | "exif";

const MODES: SecurityMode[] = ["lsb", "dct", "ela", "exif"];
const EXIF_FIELDS = [
  "make",
  "model",
  "datetime",
  "exposure_time",
  "f_number",
  "iso",
  "focal_length",
  "gps_present",
] as const;

export function SecurityPanel() {
  const { t } = useTranslation();
  const image = useImageStore((state) => state.image);
  const metadata = useImageStore((state) => state.metadata);
  const setPreview = useImageStore((state) => state.setPreview);
  const [mode, setMode] = useLabParam("security", "mode", "lsb" as SecurityMode);
  const [text, setText] = useLabParam<string>("security", "text", "negarlab");
  const [strength, setStrength] = useLabParam("security", "strength", 20);
  const [quality, setQuality] = useLabParam("security", "quality", 75);
  const [scale, setScale] = useLabParam("security", "scale", 8);
  const [embedded, setEmbedded] = useState<RgbaImage | null>(null);
  const [extracted, setExtracted] = useState<string | null>(null);
  const [difference, setDifference] = useState<RgbaImage | null>(null);
  const [showingDifference, setShowingDifference] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const workerRef = useRef<IpWorkerHandle | null>(null);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!showingDifference) return;
    setPreview(difference);
  }, [showingDifference, difference, setPreview]);

  async function embed() {
    if (!image) return;
    setBusy(true);
    setErrorKey(null);
    try {
      workerRef.current ??= createIpWorker();
      const result =
        mode === "lsb"
          ? await workerRef.current.api.security(image, { kind: "lsb-embed", text })
          : await workerRef.current.api.security(image, { kind: "dct-embed", text, strength });
      if (typeof result === "string") return;
      setEmbedded(result);
      setDifference(null);
      setShowingDifference(false);
      setExtracted(null);
      setPreview(result);
    } catch {
      setErrorKey("dock.security.tooLarge");
    } finally {
      setBusy(false);
    }
  }

  async function extract() {
    if (!embedded) return;
    setBusy(true);
    setErrorKey(null);
    try {
      workerRef.current ??= createIpWorker();
      const result =
        mode === "lsb"
          ? await workerRef.current.api.security(embedded, { kind: "lsb-extract" })
          : await workerRef.current.api.security(embedded, { kind: "dct-detect", strength });
      if (typeof result === "string") setExtracted(result);
    } catch {
      setErrorKey("dock.security.noPayload");
    } finally {
      setBusy(false);
    }
  }

  async function showDifference() {
    if (!image || !embedded) return;
    if (showingDifference) {
      setShowingDifference(false);
      setPreview(embedded);
      return;
    }
    setBusy(true);
    setErrorKey(null);
    try {
      workerRef.current ??= createIpWorker();
      const result =
        mode === "lsb"
          ? await workerRef.current.api.security(image, { kind: "lsb-difference", embedded })
          : elaDifference(image, embedded, 8);
      if (typeof result !== "string") {
        setDifference(result);
        setShowingDifference(true);
        setPreview(result);
      }
    } catch {
      setErrorKey("dock.security.failed");
    } finally {
      setBusy(false);
    }
  }

  async function analyze() {
    if (!image) return;
    setBusy(true);
    setErrorKey(null);
    try {
      const result = await errorLevelAnalysis(image, quality, scale);
      setPreview(result);
    } catch {
      setErrorKey("dock.security.failed");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setEmbedded(null);
    setExtracted(null);
    setDifference(null);
    setShowingDifference(false);
    setErrorKey(null);
    setPreview(null);
  }

  const capacity =
    image && (mode === "lsb" || mode === "dct")
      ? mode === "lsb"
        ? lsbCapacity(image)
        : dctWatermarkCapacity(image)
      : 0;
  const exif = metadata?.exif as Record<string, unknown> | undefined;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1">
        {MODES.map((option) => (
          <button
            key={option}
            type="button"
            data-testid={`security-${option}`}
            aria-pressed={mode === option}
            onClick={() => setMode(option)}
            className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
              mode === option ? "border-safelight text-chalk" : "border-edge text-slate"
            }`}
          >
            {t(`dock.security.modes.${option}`)}
          </button>
        ))}
      </div>

      {(mode === "lsb" || mode === "dct") && (
        <>
          <textarea
            data-testid="security-payload"
            value={text}
            rows={2}
            onChange={(event) => setText(event.target.value)}
            className="w-full border border-edge bg-ink px-2 py-1 text-[11px] text-chalk"
          />
          <p className="numeric text-[10px] text-slate">
            {t("dock.security.capacity")}: {capacity} B
          </p>
          {mode === "dct" && (
            <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
              <span>{t("dock.security.strength")}</span>
              <input
                type="range"
                min={5}
                max={50}
                value={strength}
                onChange={(event) => setStrength(Number(event.target.value))}
                className="w-32 accent-safelight"
              />
              <span className="numeric text-chalk">{strength}</span>
            </label>
          )}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              data-testid="security-embed"
              disabled={!image || busy}
              onClick={embed}
              className="rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk disabled:opacity-40"
            >
              {t("dock.security.embed")}
            </button>
            <button
              type="button"
              data-testid="security-extract"
              disabled={!embedded || busy}
              onClick={extract}
              className="rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk disabled:opacity-40"
            >
              {t("dock.security.extract")}
            </button>
            <button
              type="button"
              data-testid="security-difference"
              aria-pressed={showingDifference}
              disabled={!embedded || busy}
              onClick={showDifference}
              className={`rounded-sm border px-2 py-1 text-[10px] disabled:opacity-40 ${
                showingDifference ? "border-safelight text-chalk" : "border-edge text-slate"
              }`}
            >
              {t("dock.security.difference")}
            </button>
          </div>
          {extracted !== null && (
            <p className="text-[11px] text-slate">
              {t("dock.security.extracted")}:{" "}
              <span data-testid="security-extracted" className="text-chalk">
                {extracted}
              </span>
            </p>
          )}
        </>
      )}

      {mode === "ela" && (
        <>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.security.quality")}</span>
            <input
              type="range"
              min={50}
              max={95}
              value={quality}
              onChange={(event) => setQuality(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{quality}</span>
          </label>
          <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
            <span>{t("dock.security.scale")}</span>
            <input
              type="range"
              min={1}
              max={50}
              value={scale}
              onChange={(event) => setScale(Number(event.target.value))}
              className="w-32 accent-safelight"
            />
            <span className="numeric text-chalk">{scale}</span>
          </label>
          <button
            type="button"
            data-testid="security-analyze"
            disabled={!image || busy}
            onClick={analyze}
            className="self-start rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk disabled:opacity-40"
          >
            {busy ? t("dock.security.working") : t("dock.security.analyze")}
          </button>
        </>
      )}

      {mode === "exif" && (
        <div data-testid="security-exif">
          {exif && Object.keys(exif).length > 0 ? (
            <table className="w-full text-[10px]">
              <tbody>
                {EXIF_FIELDS.map((field) =>
                  exif[field] === undefined ? null : (
                    <tr key={field}>
                      <td className="text-slate">{t(`dock.security.exif.${field}`)}</td>
                      <td className="numeric text-end text-chalk">
                        {field === "gps_present"
                          ? t(exif[field] ? "dock.security.yes" : "dock.security.no")
                          : String(exif[field])}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          ) : (
            <p className="text-[11px] text-slate">{t("dock.security.noExif")}</p>
          )}
        </div>
      )}

      {errorKey && (
        <p role="alert" className="text-xs text-safelight">
          {t(errorKey)}
        </p>
      )}

      <button
        type="button"
        data-testid="security-reset"
        onClick={reset}
        className="self-start rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk"
      >
        {t("dock.reset")}
      </button>

      <TheoryPanel topic="security" />
    </section>
  );
}
