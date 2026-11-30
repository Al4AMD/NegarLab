from __future__ import annotations

import io
import math
import zlib
from dataclasses import dataclass
from typing import Any

import numpy as np
from PIL import Image

SCALE_MIN = 0.11
PAD_MULTIPLE = 64
JPEG_QUALITIES = (20, 35, 50, 65, 80, 95)


@dataclass
class CodecPoint:
    step: int
    bpp: float
    psnr: float


def _pad_to_multiple(array: np.ndarray, multiple: int) -> np.ndarray:
    height, width = array.shape[:2]
    pad_h = (-height) % multiple
    pad_w = (-width) % multiple
    if pad_h == 0 and pad_w == 0:
        return array
    return np.pad(array, ((0, pad_h), (0, pad_w), (0, 0)), mode="edge")


def _normal_cdf(values: np.ndarray) -> np.ndarray:
    return 0.5 * (1.0 + np.vectorize(math.erf)(values / math.sqrt(2.0)))


def estimate_bits(y_hat: np.ndarray, means: np.ndarray, scales: np.ndarray, step: int) -> float:
    sigma = np.maximum(scales, SCALE_MIN)
    low = _normal_cdf((y_hat - step / 2.0 - means) / sigma)
    high = _normal_cdf((y_hat + step / 2.0 - means) / sigma)
    probabilities = np.maximum(high - low, 1e-12)
    return float(-np.log2(probabilities).sum())


def psnr(reference: np.ndarray, result: np.ndarray) -> float:
    mse = float(np.mean((reference - result) ** 2))
    return 10.0 * math.log10(1.0 / max(mse, 1e-12))


def encode_latents(encoder: Any, image: Image.Image) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    source = np.asarray(image, np.float32) / 255.0
    padded = _pad_to_multiple(source, PAD_MULTIPLE)
    x = padded.transpose(2, 0, 1)[None]
    y, z = encoder.run(None, {"x": x})
    return y, z, source


def quantize_latents(y: np.ndarray, means: np.ndarray, step: int) -> np.ndarray:
    return np.round((y - means) / step) * step + means


def decode_step(
    hyper: Any,
    decoder: Any,
    y: np.ndarray,
    z: np.ndarray,
    source: np.ndarray,
    step: int,
) -> tuple[CodecPoint, np.ndarray]:
    z_hat = np.round(z)
    scales, means = hyper.run(None, {"z_hat": z_hat})
    y_hat = quantize_latents(y, means, step)
    bits_y = estimate_bits(y_hat, means, scales, step)
    bits_z = 8 * len(zlib.compress(z_hat.astype(np.int16).tobytes(), 9))
    height, width = source.shape[:2]
    x_hat = decoder.run(None, {"y_hat": y_hat})[0][0]
    x_hat = np.clip(x_hat.transpose(1, 2, 0), 0.0, 1.0)[:height, :width]
    return (
        CodecPoint(
            step=step,
            bpp=(bits_y + bits_z) / (height * width),
            psnr=psnr(source, x_hat),
        ),
        x_hat,
    )


def to_image(x_hat: np.ndarray) -> Image.Image:
    return Image.fromarray((x_hat * 255.0 + 0.5).astype(np.uint8), "RGB")


def jpeg_curve(
    image: Image.Image, qualities: tuple[int, ...] = JPEG_QUALITIES
) -> list[dict[str, float]]:
    width, height = image.size
    source = np.asarray(image, np.float32) / 255.0
    points: list[dict[str, float]] = []
    for quality in qualities:
        buffer = io.BytesIO()
        image.save(buffer, format="JPEG", quality=quality)
        data = buffer.getvalue()
        decoded = Image.open(io.BytesIO(data)).convert("RGB")
        points.append(
            {
                "quality": float(quality),
                "bpp": len(data) * 8.0 / (width * height),
                "psnr": psnr(source, np.asarray(decoded, np.float32) / 255.0),
            }
        )
    return points
