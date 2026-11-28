import type { RgbaImage } from "@negarlab/ip";
import { decodeImageBlob } from "./decodeImage";
import { encodePng } from "./png";

export type CodecFormat = "jpeg" | "webp" | "jxl" | "heic" | "j2k";

export interface EncodedImage {
  format: CodecFormat;
  bytes: Uint8Array;
  size: number;
}

export async function encodeCodec(
  image: RgbaImage,
  format: CodecFormat,
  quality: number,
): Promise<EncodedImage> {
  const form = new FormData();
  form.append("file", await encodePng(image), "image.png");
  form.append("format", format);
  form.append("quality", String(quality));
  const response = await fetch("/api/v1/codecs/encode", { method: "POST", body: form });
  if (!response.ok) throw new Error(`codec_failed_${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return { format, bytes, size: bytes.byteLength };
}

export async function decodeCodec(encoded: EncodedImage): Promise<RgbaImage> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(encoded.bytes)]), `image.${encoded.format}`);
  form.append("format", encoded.format);
  const response = await fetch("/api/v1/codecs/decode", { method: "POST", body: form });
  if (!response.ok) throw new Error(`codec_decode_failed_${response.status}`);
  return decodeImageBlob(await response.blob());
}
