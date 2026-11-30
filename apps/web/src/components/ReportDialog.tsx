import type { RgbaImage } from "@negarlab/ip";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  buildReportData,
  downloadReport,
  printReport,
  type ReportData,
  renderReportPng,
} from "../lib/report";
import { Dialog } from "./Dialog";

function Thumb({ image, alt }: { image: RgbaImage; alt: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    const pixels = new Uint8ClampedArray(image.data.length);
    pixels.set(image.data);
    context.putImageData(new ImageData(pixels, image.width, image.height), 0, 0);
  }, [image]);

  return <canvas ref={ref} aria-label={alt} className="block h-auto max-h-64 w-auto max-w-full" />;
}

export function ReportDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [data, setData] = useState<ReportData | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    buildReportData()
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const download = async () => {
    if (!data || busy) return;
    setBusy(true);
    try {
      downloadReport(await renderReportPng(data));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <Dialog
      title={t("report.title")}
      onClose={onClose}
      testId="report-sheet"
      closeTestId="report-close"
    >
      {failed && (
        <p role="alert" className="text-xs text-safelight">
          {t("report.failed")}
        </p>
      )}
      {!failed && !data && <p className="text-xs text-slate">{t("stage.loading")}</p>}
      {data && (
        <div className="bg-[#f1ebdd] text-[#1a1c20]">
          <div className="flex items-start justify-between gap-3 bg-[#1e2227] px-4 py-3 text-[#e8e5de]">
            <div>
              <p className="font-display text-base leading-tight">NegarLab / نگارلب</p>
              <p className="mt-1 text-[11px] text-[#9aa0a6]">{data.moduleTitle}</p>
            </div>
            <p className="numeric text-[11px] text-[#9aa0a6]">
              {data.createdAt.toISOString().slice(0, 10)}
            </p>
          </div>

          <div className="px-4 py-3">
            <p className="mb-1 font-mono text-[10px] tracking-wide text-[#5d646c] uppercase">
              {t("report.result")}
            </p>
            <Thumb image={data.result} alt={t("report.result")} />

            {data.source && (
              <>
                <p className="mt-3 mb-1 font-mono text-[10px] tracking-wide text-[#5d646c] uppercase">
                  {t("report.original")}
                </p>
                <Thumb image={data.source} alt={t("report.original")} />
              </>
            )}

            <p className="mt-3 mb-1 font-mono text-[10px] tracking-wide text-[#5d646c] uppercase">
              {t("report.params")}
            </p>
            {data.params.length === 0 ? (
              <p className="text-[11px] text-[#5d646c]">{t("report.noParams")}</p>
            ) : (
              <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-1 font-mono text-[11px]">
                {data.params.map(([key, value]) => (
                  <div
                    key={key}
                    className="col-span-2 flex justify-between gap-3 border-b border-[#d8d3c7] pb-1"
                  >
                    <dt className="truncate text-[#5d646c]">{key}</dt>
                    <dd className="numeric truncate">{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <p className="numeric mt-3 font-mono text-[11px]">
              {t("report.mean")} {data.stats.mean.toFixed(2)} · {t("report.variance")}{" "}
              {data.stats.variance.toFixed(2)} · {t("report.entropy")}{" "}
              {data.stats.entropyBits.toFixed(3)}
            </p>

            <p className="mt-3 text-[10px] text-[#5d646c]">
              {data.imageLabel} · {t("report.generated")}
            </p>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="report-download"
          disabled={!data || busy}
          onClick={() => void download()}
          className="rounded-sm border border-safelight px-3 py-1.5 text-xs text-chalk transition-colors hover:bg-safelight/10 disabled:opacity-40"
        >
          {t("report.download")}
        </button>
        <button
          type="button"
          data-testid="report-print"
          disabled={!data}
          onClick={printReport}
          className="rounded-sm border border-edge px-3 py-1.5 text-xs text-slate transition-colors hover:text-chalk disabled:opacity-40"
        >
          {t("report.print")}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-sm border border-edge px-3 py-1.5 text-xs text-slate transition-colors hover:text-chalk"
        >
          {t("dialog.close")}
        </button>
      </div>
    </Dialog>,
    document.body,
  );
}
