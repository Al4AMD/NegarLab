import type { RgbaImage } from "@negarlab/ip";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createIpWorker, type IpWorkerHandle } from "../lib/ipClient";

function draw(canvas: HTMLCanvasElement | null, image: RgbaImage) {
  if (!canvas) return;
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (!context) return;
  const pixels = new Uint8ClampedArray(image.data.length);
  pixels.set(image.data);
  context.putImageData(new ImageData(pixels, image.width, image.height), 0, 0);
}

interface CompareStageProps {
  source: RgbaImage;
  preview: RgbaImage;
  mode: "split" | "residual";
}

export function CompareStage({ source, preview, mode }: CompareStageProps) {
  const { t } = useTranslation();
  const [split, setSplit] = useState(50);
  const [residual, setResidual] = useState<{
    image: RgbaImage;
    mean: number;
    max: number;
  } | null>(null);
  const sourceRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const residualRef = useRef<HTMLCanvasElement>(null);
  const workerRef = useRef<IpWorkerHandle | null>(null);

  useEffect(() => {
    draw(sourceRef.current, source);
    draw(previewRef.current, preview);
  }, [source, preview]);

  useEffect(() => {
    if (mode !== "residual") return;
    let cancelled = false;
    workerRef.current ??= createIpWorker();
    workerRef.current.api
      .residual(source, preview)
      .then((result) => {
        if (!cancelled) setResidual(result);
      })
      .catch(() => {
        if (!cancelled) setResidual(null);
      });
    return () => {
      cancelled = true;
    };
  }, [source, preview, mode]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (residual) draw(residualRef.current, residual.image);
  }, [residual]);

  const setFromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect) return;
    const next = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplit(Math.min(100, Math.max(0, next)));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 2;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setSplit((value) => Math.max(0, value - step));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setSplit((value) => Math.min(100, value + step));
    } else if (event.key === "Home") {
      event.preventDefault();
      setSplit(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setSplit(100);
    }
  };

  if (mode === "residual") {
    return (
      <div
        className="border border-edge p-2"
        data-testid="stage-residual"
        style={{
          backgroundImage: "repeating-conic-gradient(#2C3138 0% 25%, #1E2227 0% 50%)",
          backgroundSize: "16px 16px",
        }}
      >
        <canvas
          ref={residualRef}
          aria-label={t("stage.compare.residual")}
          className="mx-auto block max-h-[62vh] w-auto max-w-full"
        />
        <p className="mt-2 text-center text-[10px] text-slate">
          {residual
            ? t("stage.compare.residualSummary", {
                mean: residual.mean.toFixed(2),
                max: residual.max,
              })
            : t("stage.loading")}
        </p>
      </div>
    );
  }

  return (
    <div
      className="border border-edge p-2"
      style={{
        backgroundImage: "repeating-conic-gradient(#2C3138 0% 25%, #1E2227 0% 50%)",
        backgroundSize: "16px 16px",
      }}
    >
      <div className="relative mx-auto block w-fit max-w-full" dir="ltr">
        <canvas
          ref={sourceRef}
          aria-label={t("stage.compare.source")}
          className="mx-auto block max-h-[62vh] w-auto max-w-full"
        />
        <canvas
          ref={previewRef}
          aria-label={t("stage.compare.preview")}
          className="absolute inset-0 h-full w-full"
          style={{ clipPath: `inset(0 0 0 ${split}%)` }}
        />
        <div
          role="slider"
          tabIndex={0}
          aria-label={t("stage.compare.divider")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(split)}
          data-testid="compare-divider"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setFromPointer(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) setFromPointer(event);
          }}
          onKeyDown={onKeyDown}
          className="absolute inset-y-0 z-10 w-6 -translate-x-1/2 cursor-ew-resize focus-visible:outline-2 focus-visible:outline-safelight"
          style={{ left: `${split}%` }}
        >
          <span className="absolute inset-y-0 start-1/2 w-px -translate-x-1/2 bg-chalk" />
          <span className="absolute start-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-chalk bg-ink" />
        </div>
      </div>
    </div>
  );
}
