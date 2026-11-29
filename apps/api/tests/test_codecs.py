import io
import shutil
import subprocess

import pytest
from fastapi.testclient import TestClient
from PIL import Image


def _tool_works(name: str) -> bool:
    path = shutil.which(name)
    if path is None:
        return False
    try:
        return subprocess.run([path, "--version"], capture_output=True, timeout=10).returncode == 0
    except OSError:
        return False


def _png() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGBA", (8, 8), (120, 40, 200, 128)).save(buffer, format="PNG")
    return buffer.getvalue()


def _encode(client: TestClient, fmt: str, quality: int = 90):
    return client.post(
        "/api/v1/codecs/encode",
        files={"file": ("in.png", _png(), "image/png")},
        data={"format": fmt, "quality": str(quality)},
    )


@pytest.mark.parametrize("fmt", ["jpeg", "webp"])
def test_pillow_codecs_round_trip(app_factory, fmt):
    client = TestClient(app_factory())
    encoded = _encode(client, fmt)
    assert encoded.status_code == 200
    assert encoded.headers["content-type"] == f"image/{'jpeg' if fmt == 'jpeg' else 'webp'}"
    assert encoded.content
    assert encoded.headers["X-Encoded-Bytes"] == str(len(encoded.content))

    decoded = client.post(
        "/api/v1/codecs/decode",
        files={"file": (f"in.{fmt}", encoded.content, "application/octet-stream")},
        data={"format": fmt},
    )
    assert decoded.status_code == 200
    assert decoded.headers["content-type"] == "image/png"
    with Image.open(io.BytesIO(decoded.content)) as image:
        assert image.size == (8, 8)
        assert image.mode == "RGBA"
        assert image.getpixel((0, 0))[3] == 255


@pytest.mark.skipif(
    not (_tool_works("cjxl") and _tool_works("djxl")),
    reason="libjxl tools are not usable",
)
def test_jxl_round_trip(app_factory):
    client = TestClient(app_factory())
    encoded = _encode(client, "jxl")
    assert encoded.status_code == 200
    decoded = client.post(
        "/api/v1/codecs/decode",
        files={"file": ("in.jxl", encoded.content, "application/octet-stream")},
        data={"format": "jxl"},
    )
    assert decoded.status_code == 200
    with Image.open(io.BytesIO(decoded.content)) as image:
        assert image.size == (8, 8)


@pytest.mark.skipif(
    shutil.which("heif-enc") is None
    or (shutil.which("heif-dec") is None and shutil.which("heif-convert") is None),
    reason="libheif tools are not installed",
)
def test_heic_round_trip(app_factory):
    client = TestClient(app_factory())
    encoded = _encode(client, "heic")
    assert encoded.status_code == 200
    decoded = client.post(
        "/api/v1/codecs/decode",
        files={"file": ("in.heic", encoded.content, "application/octet-stream")},
        data={"format": "heic"},
    )
    assert decoded.status_code == 200
    with Image.open(io.BytesIO(decoded.content)) as image:
        assert image.size == (8, 8)


@pytest.mark.skipif(
    shutil.which("opj_compress") is None or shutil.which("opj_decompress") is None,
    reason="openjpeg tools are not installed",
)
def test_j2k_round_trip(app_factory):
    client = TestClient(app_factory())
    encoded = _encode(client, "j2k")
    assert encoded.status_code == 200
    decoded = client.post(
        "/api/v1/codecs/decode",
        files={"file": ("in.j2k", encoded.content, "application/octet-stream")},
        data={"format": "j2k"},
    )
    assert decoded.status_code == 200
    with Image.open(io.BytesIO(decoded.content)) as image:
        assert image.size == (8, 8)


def test_codecs_validate_parameters(app_factory):
    client = TestClient(app_factory())
    invalid_format = _encode(client, "bmp")
    assert invalid_format.status_code == 422
    assert invalid_format.json()["error"]["code"] == "invalid_format"
    for quality in (0, 101):
        response = _encode(client, "jpeg", quality)
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "invalid_quality"


def test_codecs_reject_non_image(app_factory):
    client = TestClient(app_factory())
    response = client.post(
        "/api/v1/codecs/encode",
        files={"file": ("in.txt", b"not an image", "text/plain")},
        data={"format": "jpeg", "quality": "90"},
    )
    assert response.status_code == 415


def test_codec_unavailable(app_factory, monkeypatch):
    client = TestClient(app_factory())
    monkeypatch.setattr("negarlab_api.codecs.shutil.which", lambda _: None)
    response = _encode(client, "jxl")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "codec_unavailable"


def test_codec_missing_plugin_is_unavailable(app_factory, monkeypatch):
    client = TestClient(app_factory())
    monkeypatch.setattr("negarlab_api.codecs.shutil.which", lambda _: "/usr/bin/heif-enc")

    def fake_run(command, **_):
        return subprocess.CompletedProcess(command, 1, b"", b"No HEVC encoder available.\n")

    monkeypatch.setattr("negarlab_api.codecs.subprocess.run", fake_run)
    response = _encode(client, "heic")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "codec_unavailable"


def test_j2k_resolutions_fit_small_images():
    from negarlab_api.codecs import _j2k_resolutions

    assert _j2k_resolutions(1, 1) == 1
    assert _j2k_resolutions(8, 8) == 4
    assert _j2k_resolutions(512, 512) == 6
