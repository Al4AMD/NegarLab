import type { RgbaImage } from "@negarlab/ip";
import { decodeImageBlob } from "./decodeImage";
import { encodePng } from "./png";

export type VisionRequest =
  | { kind: "watershed"; minDistance: number; thresholdScale: number }
  | { kind: "circles"; minDist: number; param2: number; minRadius: number; maxRadius: number }
  | { kind: "template"; x: number; y: number; size: number }
  | { kind: "orb"; nfeatures: number; rotate: number; scale: number };

const PATHS = {
  watershed: "/api/v1/segment/watershed",
  circles: "/api/v1/features/hough-circles",
  template: "/api/v1/features/template-match",
  orb: "/api/v1/features/orb",
} as const;

const FIELDS = {
  watershed: { minDistance: "min_distance", thresholdScale: "threshold_scale" },
  circles: {
    minDist: "min_dist",
    param2: "param2",
    minRadius: "min_radius",
    maxRadius: "max_radius",
  },
  template: { x: "x", y: "y", size: "size" },
  orb: { nfeatures: "nfeatures", rotate: "rotate", scale: "scale" },
} as const;

export async function runVision(image: RgbaImage, request: VisionRequest): Promise<RgbaImage> {
  const form = new FormData();
  form.append("file", await encodePng(image), "image.png");
  const fields: Record<string, string> = FIELDS[request.kind];
  for (const [key, value] of Object.entries(request)) {
    if (key === "kind") continue;
    const field = fields[key];
    if (field) form.append(field, String(value));
  }
  const response = await fetch(PATHS[request.kind], { method: "POST", body: form });
  if (!response.ok) throw new Error(`vision_failed_${response.status}`);
  return decodeImageBlob(await response.blob());
}
