import io

import cv2
import numpy as np
from fastapi.testclient import TestClient
from PIL import Image


def _png() -> bytes:
    image = np.zeros((64, 64, 4), dtype=np.uint8)
    image[..., 3] = 255
    cv2.circle(image, (32, 32), 15, (255, 255, 255, 255), -1)
    ok, encoded = cv2.imencode(".png", image)
    assert ok
    return encoded.tobytes()


def _post(client: TestClient, path: str, data: dict[str, str]):
    return client.post(
        "/api/v1" + path,
        files={"file": ("in.png", _png(), "image/png")},
        data=data,
    )


def test_watershed_returns_png(app_factory):
    client = TestClient(app_factory())
    response = _post(
        client,
        "/segment/watershed",
        {"min_distance": "5", "threshold_scale": "1.0"},
    )
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"
    with Image.open(io.BytesIO(response.content)) as image:
        assert image.size == (64, 64)


def test_hough_circles_returns_png(app_factory):
    client = TestClient(app_factory())
    response = _post(
        client,
        "/features/hough-circles",
        {"min_dist": "20", "param2": "20", "min_radius": "5", "max_radius": "30"},
    )
    assert response.status_code == 200
    with Image.open(io.BytesIO(response.content)) as image:
        assert image.size == (64, 64)


def test_template_match_returns_png(app_factory):
    client = TestClient(app_factory())
    response = _post(client, "/features/template-match", {"x": "20", "y": "20", "size": "24"})
    assert response.status_code == 200
    with Image.open(io.BytesIO(response.content)) as image:
        assert image.size == (64, 64)


def test_orb_returns_side_by_side_png(app_factory):
    client = TestClient(app_factory())
    response = _post(
        client,
        "/features/orb",
        {"nfeatures": "500", "rotate": "15", "scale": "1.0"},
    )
    assert response.status_code == 200
    with Image.open(io.BytesIO(response.content)) as image:
        assert image.size == (128, 64)


def test_vision_validates_parameters(app_factory):
    client = TestClient(app_factory())
    watershed = _post(client, "/segment/watershed", {"min_distance": "0", "threshold_scale": "1"})
    assert watershed.status_code == 422
    assert watershed.json()["error"]["code"] == "invalid_parameters"
    circles = _post(
        client,
        "/features/hough-circles",
        {"min_dist": "20", "param2": "20", "min_radius": "40", "max_radius": "30"},
    )
    assert circles.status_code == 422
    template = _post(client, "/features/template-match", {"x": "0", "y": "0", "size": "4"})
    assert template.status_code == 422
    orb = _post(client, "/features/orb", {"nfeatures": "500", "rotate": "0", "scale": "2"})
    assert orb.status_code == 422


def test_vision_rejects_non_image(app_factory):
    client = TestClient(app_factory())
    response = client.post(
        "/api/v1/segment/watershed",
        files={"file": ("in.txt", b"not an image", "text/plain")},
        data={"min_distance": "5", "threshold_scale": "1"},
    )
    assert response.status_code == 415
