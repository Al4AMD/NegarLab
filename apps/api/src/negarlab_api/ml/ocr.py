from __future__ import annotations

import threading
from typing import Any

import numpy as np
from PIL import Image

_engine = None
_engine_lock = threading.Lock()


def _get_engine(threads: int) -> Any:
    global _engine
    with _engine_lock:
        if _engine is None:
            from rapidocr import RapidOCR

            _engine = RapidOCR(
                params={
                    "Global.log_level": "error",
                    "EngineConfig.onnxruntime.intra_op_num_threads": max(1, threads),
                    "EngineConfig.onnxruntime.inter_op_num_threads": 1,
                }
            )
        return _engine


def recognize(image: Image.Image, threads: int) -> list[dict[str, object]]:
    result = _get_engine(threads)(np.asarray(image.convert("RGB")))
    boxes = result.boxes
    texts = result.txts
    scores = result.scores
    if boxes is None or texts is None or scores is None:
        return []
    items: list[dict[str, object]] = []
    for box, text, score in zip(boxes, texts, scores, strict=False):
        items.append(
            {
                "box": [[float(point[0]), float(point[1])] for point in box],
                "text": str(text),
                "score": float(score),
            }
        )
    return items
