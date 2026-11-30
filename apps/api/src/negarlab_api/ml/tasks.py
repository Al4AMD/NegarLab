from __future__ import annotations

import asyncio
import io
import json
import math
import threading
from collections import OrderedDict
from pathlib import Path
from typing import Any, cast

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

from ..config import Settings
from ..errors import ApiError
from ..jobs import Job
from ..storage import Storage
from . import neural_codec, ocr
from .models import require_model, session

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
SAFELIGHT = (255, 92, 74)
NO_OBJECT_CLASS = 91
SAM_CACHE_SIZE = 8


def _validate_image_id(params: dict[str, object]) -> str:
    image_id = params.get("image_id")
    if not isinstance(image_id, str) or not image_id:
        raise ApiError("invalid_params", 422, "image_id is required")
    return image_id


def _validate_common(params: dict[str, object]) -> None:
    _validate_image_id(params)


def _validate_sam(params: dict[str, object]) -> None:
    _validate_image_id(params)
    points = params.get("points")
    if not isinstance(points, list) or not points:
        raise ApiError("invalid_params", 422, "points must be a non-empty list")
    for point in points:
        if not isinstance(point, dict):
            raise ApiError("invalid_params", 422, "each point must be an object")
        if not all(isinstance(point.get(key), (int, float)) for key in ("x", "y")):
            raise ApiError("invalid_params", 422, "each point needs numeric x and y")
        if point.get("label") not in (0, 1):
            raise ApiError("invalid_params", 422, "point label must be 0 or 1")


def _validate_detect(params: dict[str, object]) -> None:
    _validate_image_id(params)
    threshold = params.get("threshold")
    if threshold is not None and (
        isinstance(threshold, bool) or not isinstance(threshold, (int, float))
    ):
        raise ApiError("invalid_params", 422, "threshold must be a number")
    if threshold is not None and not 0.0 <= float(threshold) <= 1.0:
        raise ApiError("invalid_params", 422, "threshold must be between 0 and 1")


def _validate_codec(params: dict[str, object]) -> None:
    _validate_image_id(params)
    step = params.get("step")
    if step is not None and (isinstance(step, bool) or not isinstance(step, int)):
        raise ApiError("invalid_params", 422, "step must be an integer")
    if step is not None and not 1 <= int(step) <= 16:
        raise ApiError("invalid_params", 422, "step must be between 1 and 16")


def _resize_max(image: Image.Image, max_side: int) -> tuple[Image.Image, float]:
    width, height = image.size
    largest = max(width, height)
    if largest <= max_side:
        return image, 1.0
    scale = max_side / largest
    return (
        image.resize(
            (max(1, round(width * scale)), max(1, round(height * scale))),
            Image.Resampling.BICUBIC,
        ),
        scale,
    )


def _to_nchw(
    image: Image.Image, size: tuple[int, int], mean: np.ndarray, std: np.ndarray
) -> np.ndarray:
    resized = image.resize(size, Image.Resampling.BICUBIC)
    array = np.asarray(resized, dtype=np.float32) / 255.0
    array = (array - mean) / std
    return array.transpose(2, 0, 1)[None]


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - logits.max()
    exp = np.exp(shifted)
    return exp / exp.sum()


def _turbo(value: np.ndarray) -> np.ndarray:
    t = np.clip(value, 0.0, 1.0)
    red = 0.13572138 + t * (
        4.61539260 + t * (-42.66032258 + t * (132.13108234 + t * (-152.94239396 + t * 59.28637943)))
    )
    green = 0.09140261 + t * (
        2.19418839 + t * (4.84296658 + t * (-14.18503333 + t * (4.27729857 + t * 2.82956604)))
    )
    blue = 0.10667330 + t * (
        12.64194608 + t * (-60.58204836 + t * (110.36276771 + t * (-89.90310912 + t * 27.34824973)))
    )
    return np.clip(np.stack([red, green, blue], axis=-1), 0.0, 1.0)


def _detr_size(width: int, height: int) -> tuple[int, int]:
    scale = 800.0 / min(width, height)
    if max(width, height) * scale > 1333:
        scale = 1333.0 / max(width, height)
    return max(1, round(width * scale)), max(1, round(height * scale))


def _label_font(image: Image.Image) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    return ImageFont.load_default(size=max(12, round(min(image.size) * 0.035)))


def _image_result(image_id: str, image: Image.Image, data: dict[str, object]) -> dict[str, object]:
    return {
        "kind": "image",
        "image_id": image_id,
        "width": image.width,
        "height": image.height,
        "data": data,
    }


def _overlay_mask(image: Image.Image, mask: np.ndarray, color: tuple[int, int, int]) -> Image.Image:
    base = image.convert("RGBA")
    overlay = Image.new("RGBA", image.size, (*color, 0))
    alpha = Image.fromarray(mask.astype(np.uint8) * 114)
    overlay.putalpha(alpha)
    return Image.alpha_composite(base, overlay).convert("RGB")


class MlService:
    def __init__(self, storage: Storage, settings: Settings) -> None:
        self.storage = storage
        self.settings = settings
        self._sam_cache: OrderedDict[tuple[str, int, int], np.ndarray] = OrderedDict()
        self._sam_lock = threading.Lock()

    def handlers(self) -> dict[str, Any]:
        return {
            "ml-superres": self.superres,
            "ml-denoise": self.denoise,
            "ml-background": self.background,
            "ml-sam": self.sam,
            "ml-depth": self.depth,
            "ml-classify": self.classify,
            "ml-detect": self.detect,
            "ml-ocr": self.ocr,
            "ml-neural-codec": self.neural_codec,
        }

    def validators(self) -> dict[str, Any]:
        base: dict[str, Any] = {
            "ml-superres": _validate_common,
            "ml-denoise": _validate_common,
            "ml-background": _validate_common,
            "ml-sam": _validate_sam,
            "ml-depth": _validate_common,
            "ml-classify": _validate_common,
            "ml-detect": _validate_detect,
            "ml-ocr": _validate_common,
            "ml-neural-codec": _validate_codec,
        }

        def with_model(task: str, validator: Any) -> Any:
            def check(params: dict[str, object]) -> None:
                validator(params)
                if task == "ml-ocr":
                    if not self._ocr_ready():
                        raise ApiError(
                            "model_unavailable",
                            503,
                            "OCR runtime is not installed. Install the API dependencies.",
                        )
                else:
                    require_model(task, self.settings)

            return check

        return {task: with_model(task, validator) for task, validator in base.items()}

    def _load_image(self, params: dict[str, object]) -> tuple[str, Image.Image]:
        image_id = _validate_image_id(params)
        record = self.storage.get(image_id)
        if record is None:
            raise ApiError("image_not_found", 404, "Image not found or expired")
        _, data = record
        return image_id, Image.open(io.BytesIO(data)).convert("RGB")

    def _save_image(self, image: Image.Image, meta: dict[str, object]) -> str:
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return str(self.storage.save(buffer.getvalue(), meta)["image_id"])

    async def superres(self, job: Job) -> dict[str, object]:
        _, image = self._load_image(job.params)
        paths = require_model("ml-superres", self.settings)
        return await asyncio.to_thread(self._superres_work, job, image, paths)

    def _superres_work(
        self, job: Job, image: Image.Image, paths: dict[str, Path]
    ) -> dict[str, object]:
        job.check_cancelled()
        working, scale = _resize_max(image, 512)
        model = session(paths["model.onnx"], self.settings.ml_threads)
        array = np.asarray(working, dtype=np.float32) / 255.0
        height, width = array.shape[:2]
        output = np.zeros((height * 4, width * 4, 3), dtype=np.float32)
        tiles = math.ceil(height / 128) * math.ceil(width / 128)
        done = 0
        for top in range(0, height, 128):
            for left in range(0, width, 128):
                job.check_cancelled()
                tile = array[top : top + 128, left : left + 128]
                tile_height, tile_width = tile.shape[:2]
                if tile_height < 128 or tile_width < 128:
                    tile = np.pad(
                        tile,
                        ((0, 128 - tile_height), (0, 128 - tile_width), (0, 0)),
                        mode="edge",
                    )
                upscaled = model.run(None, {"image": tile.transpose(2, 0, 1)[None]})[0][0]
                upscaled = upscaled.transpose(1, 2, 0)
                output[top * 4 : (top + tile_height) * 4, left * 4 : (left + tile_width) * 4] = (
                    upscaled[: tile_height * 4, : tile_width * 4]
                )
                done += 1
                job.report(20 + round(70 * done / tiles), "Running super-resolution")
        result = Image.fromarray((np.clip(output, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8), "RGB")
        image_id = self._save_image(result, {"source": "ml-superres"})
        return _image_result(
            image_id,
            result,
            {"scale": 4, "scaled": scale < 1.0, "working_width": working.width},
        )

    async def denoise(self, job: Job) -> dict[str, object]:
        _, image = self._load_image(job.params)
        paths = require_model("ml-denoise", self.settings)
        return await asyncio.to_thread(self._denoise_work, job, image, paths)

    def _denoise_work(
        self, job: Job, image: Image.Image, paths: dict[str, Path]
    ) -> dict[str, object]:
        job.check_cancelled()
        working, scale = _resize_max(image, 512)
        model = session(paths["scunet_color_real_psnr.onnx"], self.settings.ml_threads)
        job.report(20, "Running denoiser")
        array = np.asarray(working, dtype=np.float32) / 255.0
        height, width = array.shape[:2]
        pad_h = (-height) % 64
        pad_w = (-width) % 64
        padded = np.pad(array, ((0, pad_h), (0, pad_w), (0, 0)), mode="edge")
        output = model.run(None, {"image": padded.transpose(2, 0, 1)[None]})[0][0]
        job.check_cancelled()
        output = np.clip(output.transpose(1, 2, 0), 0.0, 1.0)[:height, :width]
        result = Image.fromarray((output * 255.0 + 0.5).astype(np.uint8), "RGB")
        image_id = self._save_image(result, {"source": "ml-denoise"})
        return _image_result(
            image_id,
            result,
            {
                "scaled": scale < 1.0,
                "working_width": working.width,
                "working_height": working.height,
            },
        )

    async def background(self, job: Job) -> dict[str, object]:
        _, image = self._load_image(job.params)
        paths = require_model("ml-background", self.settings)
        return await asyncio.to_thread(self._background_work, job, image, paths)

    def _background_work(
        self, job: Job, image: Image.Image, paths: dict[str, Path]
    ) -> dict[str, object]:
        job.check_cancelled()
        model = session(paths["u2netp.onnx"], self.settings.ml_threads)
        job.report(20, "Running background removal")
        array = _to_nchw(image, (320, 320), IMAGENET_MEAN, IMAGENET_STD)
        output = model.run(None, {"input.1": array})[0][0, 0]
        job.check_cancelled()
        mask = Image.fromarray((np.clip(output, 0.0, 1.0) * 255.0).astype(np.uint8))
        mask = mask.resize(image.size, Image.Resampling.BILINEAR)
        alpha = np.asarray(mask, dtype=np.uint8)
        rgba = np.dstack([np.asarray(image), alpha])
        result = Image.fromarray(rgba, "RGBA")
        image_id = self._save_image(result, {"source": "ml-background"})
        return _image_result(image_id, result, {"coverage": float((alpha > 127).mean())})

    async def depth(self, job: Job) -> dict[str, object]:
        _, image = self._load_image(job.params)
        paths = require_model("ml-depth", self.settings)
        return await asyncio.to_thread(self._depth_work, job, image, paths)

    def _depth_work(
        self, job: Job, image: Image.Image, paths: dict[str, Path]
    ) -> dict[str, object]:
        job.check_cancelled()
        model = session(paths["model_quantized.onnx"], self.settings.ml_threads)
        job.report(20, "Running depth model")
        array = _to_nchw(image, (518, 518), IMAGENET_MEAN, IMAGENET_STD)
        output = model.run(None, {"pixel_values": array})[0][0]
        job.check_cancelled()
        low = float(output.min())
        high = float(output.max())
        normalized = (output - low) / max(high - low, 1e-6)
        colored = (_turbo(normalized) * 255.0 + 0.5).astype(np.uint8)
        result = Image.fromarray(colored, "RGB").resize(image.size, Image.Resampling.BICUBIC)
        image_id = self._save_image(result, {"source": "ml-depth"})
        return _image_result(image_id, result, {"min": low, "max": high, "relative": True})

    async def classify(self, job: Job) -> dict[str, object]:
        _, image = self._load_image(job.params)
        paths = require_model("ml-classify", self.settings)
        return await asyncio.to_thread(self._classify_work, job, image, paths)

    def _classify_work(
        self, job: Job, image: Image.Image, paths: dict[str, Path]
    ) -> dict[str, object]:
        job.check_cancelled()
        model = session(paths["model_quantized.onnx"], self.settings.ml_threads)
        job.report(20, "Running classifier")
        crop = ImageOps.fit(image, (224, 224), method=Image.Resampling.BICUBIC)
        array = _to_nchw(crop, (224, 224), IMAGENET_MEAN, IMAGENET_STD)
        logits = model.run(None, {"pixel_values": array})[0][0]
        probabilities = _softmax(logits)
        labels = json.loads(paths["config.json"].read_text())["id2label"]
        top = np.argsort(-probabilities)[:5]
        items = [
            {
                "label": labels.get(str(int(index)), str(int(index))),
                "score": float(probabilities[index]),
            }
            for index in top
        ]
        return {"kind": "labels", "labels": items}

    async def detect(self, job: Job) -> dict[str, object]:
        _, image = self._load_image(job.params)
        paths = require_model("ml-detect", self.settings)
        threshold = float(cast(float, job.params.get("threshold", 0.5)))
        return await asyncio.to_thread(self._detect_work, job, image, paths, threshold)

    def _detect_work(
        self, job: Job, image: Image.Image, paths: dict[str, Path], threshold: float
    ) -> dict[str, object]:
        job.check_cancelled()
        model = session(paths["model_quantized.onnx"], self.settings.ml_threads)
        job.report(20, "Running detector")
        width, height = image.size
        new_width, new_height = _detr_size(width, height)
        array = _to_nchw(
            image.resize((new_width, new_height), Image.Resampling.BICUBIC),
            (new_width, new_height),
            IMAGENET_MEAN,
            IMAGENET_STD,
        )
        logits, boxes = model.run(None, {"pixel_values": array})
        probabilities = _softmax(logits[0])
        scores = probabilities.max(axis=-1)
        classes = probabilities.argmax(axis=-1)
        labels = json.loads(paths["config.json"].read_text())["id2label"]
        detections: list[dict[str, object]] = []
        for index in range(len(scores)):
            if scores[index] < threshold or int(classes[index]) == NO_OBJECT_CLASS:
                continue
            center_x, center_y, box_width, box_height = boxes[0, index]
            x1 = float((center_x - box_width / 2.0) * width)
            y1 = float((center_y - box_height / 2.0) * height)
            x2 = float((center_x + box_width / 2.0) * width)
            y2 = float((center_y + box_height / 2.0) * height)
            detections.append(
                {
                    "label": labels.get(str(int(classes[index])), str(int(classes[index]))),
                    "score": float(scores[index]),
                    "box": [x1, y1, x2, y2],
                }
            )
        detections.sort(key=lambda item: cast(float, item["score"]), reverse=True)
        detections = detections[:20]
        result = image.copy()
        draw = ImageDraw.Draw(result)
        font = _label_font(result)
        for detection in detections:
            x1, y1, x2, y2 = (float(value) for value in cast(list[float], detection["box"]))
            draw.rectangle([x1, y1, x2, y2], outline=SAFELIGHT, width=2)
            draw.text(
                (x1 + 2, y1 + 2),
                f"{detection['label']} {cast(float, detection['score']):.2f}",
                fill=SAFELIGHT,
                font=font,
            )
        image_id = self._save_image(result, {"source": "ml-detect"})
        return _image_result(
            image_id,
            result,
            {"detections": detections, "threshold": threshold},
        )

    async def ocr(self, job: Job) -> dict[str, object]:
        _, image = self._load_image(job.params)
        if not self._ocr_ready():
            raise ApiError(
                "model_unavailable",
                503,
                "OCR runtime is not installed. Install the API dependencies.",
            )
        return await asyncio.to_thread(self._ocr_work, job, image)

    @staticmethod
    def _ocr_ready() -> bool:
        import importlib.util

        return importlib.util.find_spec("rapidocr") is not None

    def _ocr_work(self, job: Job, image: Image.Image) -> dict[str, object]:
        job.check_cancelled()
        working, scale = _resize_max(image, 1600)
        job.report(20, "Running OCR")
        items = ocr.recognize(working, self.settings.ml_threads)
        job.check_cancelled()
        for item in items:
            box = cast(list[list[float]], item["box"])
            item["box"] = [[float(x) / scale, float(y) / scale] for x, y in box]
        result = image.copy()
        draw = ImageDraw.Draw(result)
        font = _label_font(result)
        for item in items:
            points = [(float(x), float(y)) for x, y in cast(list[list[float]], item["box"])]
            draw.line(points + [points[0]], fill=SAFELIGHT, width=2)
            draw.text(
                (points[0][0] + 2, points[0][1] + 2), str(item["text"]), fill=SAFELIGHT, font=font
            )
        image_id = self._save_image(result, {"source": "ml-ocr"})
        return _image_result(image_id, result, {"items": items, "scaled": scale < 1.0})

    async def sam(self, job: Job) -> dict[str, object]:
        image_id, image = self._load_image(job.params)
        points = job.params["points"]
        paths = require_model("ml-sam", self.settings)
        return await asyncio.to_thread(self._sam_work, job, image_id, image, points, paths)

    def _sam_work(
        self,
        job: Job,
        image_id: str,
        image: Image.Image,
        points: object,
        paths: dict[str, Path],
    ) -> dict[str, object]:
        job.check_cancelled()
        working, scale = _resize_max(image, 1024)
        width, height = working.size
        key = (image_id, width, height)
        embedding: np.ndarray | None = None
        with self._sam_lock:
            cached = self._sam_cache.get(key)
            if cached is not None:
                self._sam_cache.move_to_end(key)
                embedding = cached
        if embedding is None:
            encoder = session(paths["mobile_sam_image_encoder.onnx"], self.settings.ml_threads)
            job.report(20, "Encoding image")
            embedding = encoder.run(None, {"input_image": np.asarray(working, dtype=np.float32)})[0]
            with self._sam_lock:
                self._sam_cache[key] = embedding
                while len(self._sam_cache) > SAM_CACHE_SIZE:
                    self._sam_cache.popitem(last=False)
        job.report(60, "Decoding mask")
        decoder = session(paths["sam_mask_decoder_single.onnx"], self.settings.ml_threads)
        assert isinstance(points, list)
        coordinates = np.array(
            [
                [
                    [
                        min(max(float(point["x"]), 0.0), image.width - 1.0) * width / image.width,
                        min(max(float(point["y"]), 0.0), image.height - 1.0)
                        * height
                        / image.height,
                    ]
                    for point in points
                ]
            ],
            dtype=np.float32,
        )
        labels = np.array([[float(point["label"]) for point in points]], dtype=np.float32)
        masks, iou, _ = decoder.run(
            None,
            {
                "image_embeddings": embedding,
                "point_coords": coordinates,
                "point_labels": labels,
                "mask_input": np.zeros((1, 1, 256, 256), dtype=np.float32),
                "has_mask_input": np.array([0.0], dtype=np.float32),
                "orig_im_size": np.array([height, width], dtype=np.float32),
            },
        )
        job.check_cancelled()
        mask = masks[0, 0] > 0
        result = _overlay_mask(working, mask, SAFELIGHT)
        if scale < 1.0:
            result = result.resize(image.size, Image.Resampling.BICUBIC)
        image_id = self._save_image(result, {"source": "ml-sam"})
        return _image_result(
            image_id,
            result,
            {
                "coverage": float(mask.mean()),
                "iou": float(iou[0, 0]),
                "scaled": scale < 1.0,
                "points": len(points),
            },
        )

    async def neural_codec(self, job: Job) -> dict[str, object]:
        _, image = self._load_image(job.params)
        step = cast(int, job.params.get("step", 1))
        paths = require_model("ml-neural-codec", self.settings)
        return await asyncio.to_thread(self._codec_work, job, image, step, paths)

    def _codec_work(
        self, job: Job, image: Image.Image, step: int, paths: dict[str, Path]
    ) -> dict[str, object]:
        job.check_cancelled()
        working, scale = _resize_max(image, 512)
        encoder = session(paths["encoder_fp32.onnx"], self.settings.ml_threads)
        hyper = session(paths["hyper_decoder_fp32.onnx"], self.settings.ml_threads)
        decoder = session(paths["decoder_fp32.onnx"], self.settings.ml_threads)
        job.report(10, "Encoding latents")
        y, z, source = neural_codec.encode_latents(encoder, working)
        steps = sorted({1, 2, 4, 8, step})
        neural_points: list[dict[str, float]] = []
        preview = None
        metrics = None
        for index, candidate in enumerate(steps):
            job.check_cancelled()
            job.report(20 + 10 * index, f"Decoding step {candidate}")
            point, decoded = neural_codec.decode_step(hyper, decoder, y, z, source, candidate)
            neural_points.append({"step": float(candidate), "bpp": point.bpp, "psnr": point.psnr})
            if candidate == step:
                preview = neural_codec.to_image(decoded)
                metrics = {"bpp": point.bpp, "psnr": point.psnr, "step": step}
        assert preview is not None and metrics is not None
        jpeg_points = neural_codec.jpeg_curve(working)
        image_id = self._save_image(preview, {"source": "ml-neural-codec"})
        return _image_result(
            image_id,
            preview,
            {
                **metrics,
                "scaled": scale < 1.0,
                "neural_curve": neural_points,
                "jpeg_curve": jpeg_points,
            },
        )
