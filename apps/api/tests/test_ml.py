from __future__ import annotations

import asyncio
import hashlib
import importlib.util
import io
import os
from pathlib import Path

import numpy as np
import pytest
from fastapi import FastAPI
from PIL import Image, ImageDraw, ImageFont

from negarlab_api.jobs import JobRegistry
from negarlab_api.ml import neural_codec
from negarlab_api.ml.models import MODELS, ModelFile, missing_files
from negarlab_api.ml.tasks import _detr_size, _resize_max, _softmax, _turbo

RUN_ML = os.environ.get("NEGARLAB_RUN_ML_TESTS") == "1"


def png_bytes(size: tuple[int, int] = (32, 24), color: str = "red") -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format="PNG")
    return buffer.getvalue()


async def wait_for_job(registry: JobRegistry, job_id: str) -> dict[str, object]:
    for _ in range(500):
        snapshot = registry.get(job_id)
        if snapshot is not None and snapshot["status"] in {"done", "failed", "cancelled"}:
            return snapshot
        await asyncio.sleep(0.01)
    raise AssertionError("job did not finish")


def test_model_status_lists_every_task(app_factory, tmp_path: Path):
    async def run() -> None:
        async with make_client(app_factory(model_dir=tmp_path / "models")) as client:
            response = await client.get("/api/v1/ml/models")
        assert response.status_code == 200
        models = response.json()["models"]
        assert {item["task"] for item in models} == set(MODELS) | {"ml-ocr"}
        by_task = {item["task"]: item for item in models}
        assert by_task["ml-depth"]["ready"] is False
        assert by_task["ml-depth"]["missing"] == ["model_quantized.onnx"]
        assert by_task["ml-depth"]["license"] == "Apache-2.0"

    asyncio.run(run())


def make_client(app: FastAPI):
    import httpx

    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")


async def test_missing_model_is_503_before_job_starts(app_factory, tmp_path: Path):
    async with make_client(app_factory(model_dir=tmp_path / "models")) as client:
        response = await client.post(
            "/api/v1/jobs",
            json={"task": "ml-depth", "params": {"image_id": "anything"}},
        )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "model_unavailable"


async def test_sam_requires_points(app_factory, tmp_path: Path):
    async with make_client(app_factory(model_dir=tmp_path / "models")) as client:
        response = await client.post(
            "/api/v1/jobs", json={"task": "ml-sam", "params": {"image_id": "anything"}}
        )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_params"


async def test_job_returns_handler_result_and_failure():
    async def answer(job):
        return {"answer": 42}

    async def explode(job):
        raise RuntimeError("boom")

    registry = JobRegistry(handlers={"answer": answer, "explode": explode})
    done = await wait_for_job(registry, await registry.submit("answer", {}))
    assert done["status"] == "done"
    assert done["result"] == {"answer": 42}

    failed = await wait_for_job(registry, await registry.submit("explode", {}))
    assert failed["status"] == "failed"
    assert failed["error"] == "job_failed"


def test_detr_size_keeps_aspect_and_caps_long_side():
    assert _detr_size(640, 480) == (1067, 800)
    assert _detr_size(4000, 1000) == (1333, 333)
    assert _detr_size(800, 800) == (800, 800)


def test_softmax_is_a_distribution():
    probabilities = _softmax(np.array([1.0, 2.0, 3.0]))
    assert probabilities.sum() == pytest.approx(1.0)
    assert probabilities[2] > probabilities[1] > probabilities[0]


def test_resize_max_reports_scale():
    resized, scale = _resize_max(Image.new("RGB", (1000, 500)), 512)
    assert resized.size == (512, 256)
    assert scale == pytest.approx(0.512)

    same, identity = _resize_max(Image.new("RGB", (100, 50)), 512)
    assert same.size == (100, 50)
    assert identity == 1.0


def test_turbo_map_is_rgb_and_clipped():
    colored = _turbo(np.linspace(-1.0, 2.0, 12).reshape(2, 2, 3))
    assert colored.shape == (2, 2, 3, 3)
    assert colored.min() >= 0.0
    assert colored.max() <= 1.0


def test_rate_estimate_positive_and_drops_with_step():
    y_hat = np.zeros((1, 8, 8, 8), dtype=np.float32)
    means = np.zeros_like(y_hat)
    scales = np.ones_like(y_hat)
    fine = neural_codec.estimate_bits(y_hat, means, scales, 1)
    coarse = neural_codec.estimate_bits(y_hat, means, scales, 4)
    assert fine > 0
    assert coarse < fine


def test_latent_quantizer_uses_predicted_mean():
    y = np.array([[[[0.2, 1.4]]]], dtype=np.float32)
    means = np.array([[[[0.1, 0.1]]]], dtype=np.float32)
    np.testing.assert_allclose(neural_codec.quantize_latents(y, means, 1), [[[[0.1, 1.1]]]])
    np.testing.assert_allclose(neural_codec.quantize_latents(y, means, 2), [[[[0.1, 2.1]]]])


def test_verify_file_checks_size_and_digest(tmp_path: Path):
    path = tmp_path / "weights.bin"
    path.write_bytes(b"negarlab")
    digest = hashlib.sha256(b"negarlab").hexdigest()
    good = ModelFile("weights.bin", "https://example.invalid", digest, 8)
    bad_digest = ModelFile("weights.bin", "https://example.invalid", "0" * 64, 8)
    bad_size = ModelFile("weights.bin", "https://example.invalid", digest, 9)

    module = _load_downloader()
    assert module.verify_file(path, good) is True
    assert module.verify_file(path, bad_digest) is False
    assert module.verify_file(path, bad_size) is False
    assert module.verify_file(tmp_path / "absent.bin", good) is False


def _load_downloader():
    script = Path(__file__).resolve().parents[1] / "scripts" / "download_models.py"
    spec = importlib.util.spec_from_file_location("negarlab_download_models", script)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def submit_and_wait(client, task: str, params: dict[str, object]) -> dict[str, object]:
    response = await client.post("/api/v1/jobs", json={"task": task, "params": params})
    assert response.status_code == 202, response.text
    job_id = response.json()["job_id"]
    for _ in range(1200):
        snapshot = (await client.get(f"/api/v1/jobs/{job_id}")).json()
        if snapshot["status"] in {"done", "failed"}:
            break
        await asyncio.sleep(0.1)
    assert snapshot["status"] == "done", (task, snapshot)
    return snapshot["result"]


async def ingest(client, image: Image.Image) -> str:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    response = await client.post(
        "/api/v1/ingest", files={"file": ("input.png", buffer.getvalue(), "image/png")}
    )
    assert response.status_code == 201
    return response.json()["image_id"]


@pytest.mark.skipif(not RUN_ML, reason="set NEGARLAB_RUN_ML_TESTS=1 with models present")
async def test_models_end_to_end(app_factory):
    model_dir = Path(os.environ.get("NEGARLAB_MODEL_DIR", "models"))
    settings = _settings_with(model_dir)
    missing = [task for task in MODELS if missing_files(MODELS[task], settings)]
    if missing:
        pytest.skip(f"model files are missing for: {', '.join(missing)}")

    app = app_factory(model_dir=model_dir, job_step_delay_ms=0)
    async with make_client(app) as client:
        image_id = await ingest(client, Image.new("RGB", (160, 120), "steelblue"))
        results = {}
        for task, extra in {
            "ml-superres": {},
            "ml-denoise": {},
            "ml-background": {},
            "ml-depth": {},
            "ml-classify": {},
            "ml-detect": {"threshold": 0.1},
            "ml-neural-codec": {"step": 2},
        }.items():
            results[task] = await submit_and_wait(client, task, {"image_id": image_id, **extra})

        assert results["ml-superres"]["width"] == 640
        assert results["ml-superres"]["height"] == 480
        assert 0.0 <= results["ml-background"]["data"]["coverage"] <= 1.0
        assert results["ml-depth"]["data"]["relative"] is True
        assert results["ml-classify"]["labels"]
        assert isinstance(results["ml-detect"]["data"]["detections"], list)
        codec = results["ml-neural-codec"]["data"]
        assert codec["bpp"] > 0 and codec["psnr"] > 20
        assert len(codec["neural_curve"]) >= 4 and len(codec["jpeg_curve"]) >= 4

        circle = Image.new("RGB", (256, 256), "white")
        ImageDraw.Draw(circle).ellipse([68, 68, 188, 188], fill="crimson")
        sam = await submit_and_wait(
            client,
            "ml-sam",
            {
                "image_id": await ingest(client, circle),
                "points": [{"x": 128, "y": 128, "label": 1}],
            },
        )
        assert sam["data"]["coverage"] > 0.01
        assert sam["data"]["iou"] > 0.5

        if importlib.util.find_spec("rapidocr") is not None:
            text_image = Image.new("RGB", (640, 200), "white")
            draw = ImageDraw.Draw(text_image)
            font = ImageFont.load_default(size=48)
            draw.text((30, 40), "NegarLab OCR 2026", fill="black", font=font)
            draw.text((30, 110), "Second line of text", fill="black", font=font)
            ocr = await submit_and_wait(
                client, "ml-ocr", {"image_id": await ingest(client, text_image)}
            )
            texts = [item["text"] for item in ocr["data"]["items"]]
            assert any("NegarLab" in text for text in texts), texts


def _settings_with(model_dir: Path):
    from negarlab_api.config import Settings

    return Settings(model_dir=model_dir)
