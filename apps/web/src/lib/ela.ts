import { elaDifference, type RgbaImage } from "@negarlab/ip";
import { decodeImageBlob } from "./decodeImage";
import { encodeJpeg } from "./png";

export async function errorLevelAnalysis(
  image: RgbaImage,
  quality: number,
  scale: number,
): Promise<RgbaImage> {
  const recompressed = await decodeImageBlob(await encodeJpeg(image, quality));
  return elaDifference(image, recompressed, scale);
}
