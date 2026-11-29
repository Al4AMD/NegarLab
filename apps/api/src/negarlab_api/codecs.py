from __future__ import annotations

import io
import math
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

from .errors import ApiError

FORMATS = {"jpeg", "webp", "jxl", "heic", "j2k"}
MEDIA_TYPES = {
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "jxl": "image/jxl",
    "heic": "image/heic",
    "j2k": "image/jp2",
}
MAX_OUTPUT_BYTES = 50 * 1024 * 1024


def _require(binary: str) -> str:
    path = shutil.which(binary)
    if path is None:
        raise ApiError("codec_unavailable", 503, f"{binary} is not installed")
    return path


def _run(command: list[str]) -> None:
    try:
        result = subprocess.run(command, capture_output=True, timeout=30, check=False)
    except subprocess.TimeoutExpired as exc:
        raise ApiError("codec_failed", 500, f"{Path(command[0]).name} timed out") from exc
    if result.returncode != 0:
        stderr = result.stderr.decode("utf-8", "replace").strip()
        lines = stderr.splitlines()
        detail = lines[-1][:200] if lines else "unknown error"
        unavailable = ("No decoding plugin", "No encoding plugin", "No HEVC encoder")
        if any(marker in stderr for marker in unavailable):
            raise ApiError(
                "codec_unavailable",
                503,
                f"{Path(command[0]).name} has no codec plugin: {detail}",
            )
        raise ApiError("codec_failed", 500, f"{Path(command[0]).name} failed: {detail}")


def _j2k_resolutions(width: int, height: int) -> int:
    return max(1, min(6, int(math.log2(max(1, min(width, height)))) + 1))


def _j2k_ratio(quality: int) -> int:
    return max(1, round((100 - quality) / 5 + 1))


def encode_image(png: bytes, fmt: str, quality: int) -> bytes:
    with Image.open(io.BytesIO(png)) as image:
        rgb = image.convert("RGB")
    if fmt == "jpeg":
        out = io.BytesIO()
        rgb.save(out, format="JPEG", quality=quality)
        encoded = out.getvalue()
    elif fmt == "webp":
        out = io.BytesIO()
        rgb.save(out, format="WEBP", quality=quality)
        encoded = out.getvalue()
    else:
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "in.png"
            rgb.save(source, format="PNG")
            if fmt == "jxl":
                target = Path(directory) / "out.jxl"
                _run(
                    [
                        _require("cjxl"),
                        str(source),
                        str(target),
                        "-q",
                        str(quality),
                        "--effort",
                        "7",
                    ]
                )
            elif fmt == "heic":
                target = Path(directory) / "out.heic"
                _run([_require("heif-enc"), str(source), "-q", str(quality), "-o", str(target)])
            else:
                target = Path(directory) / "out.j2k"
                _run(
                    [
                        _require("opj_compress"),
                        "-i",
                        str(source),
                        "-o",
                        str(target),
                        "-r",
                        str(_j2k_ratio(quality)),
                        "-n",
                        str(_j2k_resolutions(*rgb.size)),
                        "-I",
                    ]
                )
            encoded = target.read_bytes()
    if len(encoded) > MAX_OUTPUT_BYTES:
        raise ApiError("codec_too_large", 413, "Encoded image exceeds the size limit")
    return encoded


def decode_image(raw: bytes, fmt: str) -> bytes:
    if fmt in {"jpeg", "webp"}:
        try:
            with Image.open(io.BytesIO(raw)) as image:
                out = io.BytesIO()
                image.convert("RGBA").save(out, format="PNG")
        except OSError as exc:
            raise ApiError("invalid_image", 415, "Image could not be decoded") from exc
        return out.getvalue()
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / f"in.{fmt}"
        target = Path(directory) / "out.png"
        source.write_bytes(raw)
        if fmt == "jxl":
            _run([_require("djxl"), str(source), str(target)])
        elif fmt == "heic":
            decoder = "heif-dec" if shutil.which("heif-dec") else "heif-convert"
            _run([_require(decoder), str(source), str(target)])
        else:
            _run([_require("opj_decompress"), "-i", str(source), "-o", str(target)])
        if not target.exists():
            raise ApiError("codec_failed", 500, "Decoder produced no output")
        return target.read_bytes()
