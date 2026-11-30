import io

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response
from PIL import Image

from ...codecs import FORMATS, MEDIA_TYPES, decode_image, encode_image
from ...config import Settings
from ...deps import get_app_settings
from ...errors import ApiError
from ...imaging import prepare_image

router = APIRouter(tags=["codecs"])


def _read(file: UploadFile, settings: Settings) -> bytes:
    raw = file.file.read(settings.upload_max_bytes + 1)
    if len(raw) > settings.upload_max_bytes:
        raise ApiError("upload_too_large", 413, "Upload exceeds the size limit")
    return raw


def _validate_decoded(png: bytes, settings: Settings) -> None:
    try:
        with Image.open(io.BytesIO(png)) as image:
            width, height = image.size
    except OSError as exc:
        raise ApiError("invalid_image", 415, "Image could not be decoded") from exc
    if width * height > settings.image_max_pixels:
        raise ApiError("image_too_large", 413, "Image exceeds the pixel limit")
    if settings.working_cap_px > 0 and max(width, height) > settings.working_cap_px:
        raise ApiError("image_too_large", 413, "Image exceeds the working size limit")


@router.post("/codecs/encode")
def encode(
    file: UploadFile = File(...),
    format: str = Form(...),
    quality: int = Form(90),
    settings: Settings = Depends(get_app_settings),
) -> Response:
    fmt = format.lower()
    if fmt not in FORMATS:
        raise ApiError("invalid_format", 422, "Unknown codec format")
    if not 1 <= quality <= 100:
        raise ApiError("invalid_quality", 422, "Quality must be within 1..100")
    _, png = prepare_image(_read(file, settings), settings)
    encoded = encode_image(png, fmt, quality)
    return Response(
        content=encoded,
        media_type=MEDIA_TYPES[fmt],
        headers={"X-Encoded-Bytes": str(len(encoded))},
    )


@router.post("/codecs/decode")
def decode(
    file: UploadFile = File(...),
    format: str = Form(...),
    settings: Settings = Depends(get_app_settings),
) -> Response:
    fmt = format.lower()
    if fmt not in FORMATS:
        raise ApiError("invalid_format", 422, "Unknown codec format")
    png = decode_image(_read(file, settings), fmt)
    _validate_decoded(png, settings)
    return Response(content=png, media_type="image/png")
