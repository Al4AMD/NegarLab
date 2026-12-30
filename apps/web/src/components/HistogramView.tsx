import { useTranslation } from "react-i18next";

interface HistogramViewProps {
  counts: Uint32Array;
}

export function HistogramView({ counts }: HistogramViewProps) {
  const { t } = useTranslation();
  const max = Math.max(1, ...Array.from(counts));

  return (
    <div data-testid="histogram-view">
      <div className="border border-edge bg-ink p-1">
        <svg
          viewBox="0 0 256 64"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="block h-16 w-full"
        >
          {Array.from(counts).map((count, bin) => {
            const height = count === 0 ? 0 : Math.max(1, (count / max) * 64);
            return (
              <rect
                // biome-ignore lint/suspicious/noArrayIndexKey: histogram bins are positional
                key={`bin-${bin}`}
                x={bin}
                y={64 - height}
                width={1}
                height={height}
                className="fill-signal"
              />
            );
          })}
        </svg>
      </div>
      <p className="mt-1 text-right text-[10px] text-slate numeric">0 – 255</p>
      <p className="sr-only">{t("dock.histogram.caption")}</p>
    </div>
  );
}
