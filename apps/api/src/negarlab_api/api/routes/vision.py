from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response

from ...config import Settings
from ...deps import get_app_settings
from ...errors import ApiError
from ...imaging import prepare_image
from ...vision import hough_circles, orb_matches, template_match, watershed

router = APIRouter(tags=["vision"])


def _prepare(file: UploadFile, settings: Settings) -> bytes:
    raw = file.file.read(settings.upload_max_bytes + 1)
    if len(raw) > settings.upload_max_bytes:
        raise ApiError("upload_too_large", 413, "Upload exceeds the size limit")
    _, png = prepare_image(raw, settings)
    return png


def _png(payload: bytes) -> Response:
    return Response(content=payload, media_type="image/png")


@router.post("/segment/watershed")
def segment_watershed(
    file: UploadFile = File(...),
    min_distance: int = Form(5),
    threshold_scale: float = Form(1.0),
    settings: Settings = Depends(get_app_settings),
) -> Response:
    if not 1 <= min_distance <= 50 or not 0.1 <= threshold_scale <= 3:
        raise ApiError("invalid_parameters", 422, "Parameters are out of range")
    return _png(watershed(_prepare(file, settings), min_distance, threshold_scale))


@router.post("/features/hough-circles")
def features_hough_circles(
    file: UploadFile = File(...),
    min_dist: int = Form(20),
    param2: int = Form(30),
    min_radius: int = Form(1),
    max_radius: int = Form(200),
    settings: Settings = Depends(get_app_settings),
) -> Response:
    if (
        not 1 <= min_dist <= 200
        or not 1 <= param2 <= 100
        or not 1 <= min_radius <= 500
        or not min_radius <= max_radius <= 1000
    ):
        raise ApiError("invalid_parameters", 422, "Parameters are out of range")
    return _png(
        hough_circles(_prepare(file, settings), min_dist, param2, min_radius, max_radius)
    )


@router.post("/features/template-match")
def features_template_match(
    file: UploadFile = File(...),
    x: int = Form(0),
    y: int = Form(0),
    size: int = Form(32),
    settings: Settings = Depends(get_app_settings),
) -> Response:
    if not 8 <= size <= 256:
        raise ApiError("invalid_parameters", 422, "Template size must be within 8..256")
    return _png(template_match(_prepare(file, settings), x, y, size))


@router.post("/features/orb")
def features_orb(
    file: UploadFile = File(...),
    nfeatures: int = Form(500),
    rotate: float = Form(15),
    scale: float = Form(1.0),
    settings: Settings = Depends(get_app_settings),
) -> Response:
    if not 50 <= nfeatures <= 2000 or not -45 <= rotate <= 45 or not 0.5 <= scale <= 1.5:
        raise ApiError("invalid_parameters", 422, "Parameters are out of range")
    return _png(orb_matches(_prepare(file, settings), nfeatures, rotate, scale))
