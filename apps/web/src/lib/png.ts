import type { RgbaImage } from "@negarlab/ip";

function draw(image: RgbaImage): OffscreenCanvas {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas_unavailable");
  context.putImageData(
    new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
    0,
    0,
  );
  return canvas;
}

export async function encodePng(image: RgbaImage): Promise<Blob> {
  return draw(image).convertToBlob({ type: "image/png" });
}

export async function encodeJpeg(image: RgbaImage, quality: number): Promise<Blob> {
  return draw(image).convertToBlob({ type: "image/jpeg", quality: quality / 100 });
}
