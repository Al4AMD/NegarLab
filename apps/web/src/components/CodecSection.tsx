import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type CodecFormat, decodeCodec, type EncodedImage, encodeCodec } from "../lib/codec";
import { useImageStore } from "../lib/imageStore";
import { createIpWorker, type IpWorkerHandle } from "../lib/ipClient";

const FORMATS: CodecFormat[] = ["jpeg", "webp", "jxl", "heic", "j2k"];

interface CodecResult {
  encoded: EncodedImage;
  psnr: number;
  ssim: number;
}

export function CodecSection() {
  const { t } = useTranslation();
  const image = useImageStore((state) => state.image);
  const setPreview = useImageStore((state) => state.setPreview);
  const [format, setFormat] = useState<CodecFormat>("jpeg");
  const [quality, setQuality] = useState(90);
  const [result, setResult] = useState<CodecResult | null>(null);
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

  async function encode() {
    if (!image) return;
    setBusy(true);
    setErrorKey(null);
    try {
      const encoded = await encodeCodec(image, format, quality);
      const decoded = await decodeCodec(encoded);
      workerRef.current ??= createIpWorker();
      const comparison = await workerRef.current.api.metricsCompare(image, decoded);
      setResult({ encoded, psnr: comparison.metrics.psnr, ssim: comparison.metrics.ssim });
      setPreview(decoded);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setErrorKey(message.endsWith("_503") ? "dock.codec.unavailable" : "dock.codec.failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-edge pt-3">
      <div className="flex flex-wrap gap-1">
        {FORMATS.map((option) => (
          <button
            key={option}
            type="button"
            data-testid={`codec-${option}`}
            aria-pressed={format === option}
            onClick={() => setFormat(option)}
            className={`rounded-sm border px-1.5 py-0.5 text-[9px] ${
              format === option ? "border-safelight text-chalk" : "border-edge text-slate"
            }`}
          >
            {t(`dock.codec.formats.${option}`)}
          </button>
        ))}
      </div>

      <label className="flex items-center justify-between gap-2 text-[10px] text-slate">
        <span>{t("dock.codec.quality")}</span>
        <input
          type="range"
          min={1}
          max={100}
          step={1}
          value={quality}
          data-testid="codec-quality"
          onChange={(event) => setQuality(Number(event.target.value))}
          className="w-32 accent-safelight"
        />
        <span className="numeric text-chalk">{quality}</span>
      </label>

      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="codec-encode"
          disabled={!image || busy}
          onClick={encode}
          className="rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk disabled:opacity-40"
        >
          {busy ? t("dock.codec.working") : t("dock.codec.encode")}
        </button>
        <button
          type="button"
          data-testid="codec-reset"
          onClick={() => {
            setResult(null);
            setErrorKey(null);
            setPreview(null);
          }}
          className="rounded-sm border border-edge px-2 py-1 text-[10px] text-slate transition-colors hover:text-chalk"
        >
          {t("dock.reset")}
        </button>
      </div>

      {errorKey && (
        <p role="alert" data-testid="codec-error" className="text-xs text-safelight">
          {t(errorKey)}
        </p>
      )}

      {result && (
        <dl data-testid="codec-stats" className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          <dt className="text-slate">{t("dock.codec.size")}</dt>
          <dd className="numeric">
            {result.encoded.size} B
            <span className="ms-1 text-slate">
              ({(result.encoded.size * 8) / Math.max(1, image ? image.width * image.height : 1)}{" "}
              bpp)
            </span>
          </dd>
          <dt className="text-slate">{t("dock.codec.psnr")}</dt>
          <dd className="numeric">{result.psnr.toFixed(2)} dB</dd>
          <dt className="text-slate">{t("dock.codec.ssim")}</dt>
          <dd className="numeric">{result.ssim.toFixed(4)}</dd>
        </dl>
      )}
    </div>
  );
}
