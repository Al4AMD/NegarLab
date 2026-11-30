import type { RgbaImage } from "@negarlab/ip";
import { useEffect, useRef } from "react";

export function StageThumb({ image, alt }: { image: RgbaImage; alt: string }) {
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

  return (
    <canvas ref={ref} aria-label={alt} className="h-auto w-full max-w-[120px] border border-edge" />
  );
}
