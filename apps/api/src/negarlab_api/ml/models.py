from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path

import onnxruntime as ort

from ..config import Settings
from ..errors import ApiError


@dataclass(frozen=True)
class ModelFile:
    name: str
    url: str
    sha256: str
    size: int


@dataclass(frozen=True)
class ModelSpec:
    task: str
    name: str
    repo: str
    revision: str
    license: str
    files: tuple[ModelFile, ...]
    note: str = ""


MODELS: dict[str, ModelSpec] = {
    "ml-superres": ModelSpec(
        task="ml-superres",
        name="Real-ESRGAN x4",
        repo="TheGuy444/Real-ESRGAN-ONNX",
        revision="4c80f3da1a8a85f0757a9e7f79e08d0307220eb5",
        license="BSD-3-Clause",
        files=(
            ModelFile(
                "model.onnx",
                "https://huggingface.co/TheGuy444/Real-ESRGAN-ONNX/resolve/4c80f3da1a8a85f0757a9e7f79e08d0307220eb5/onnx/model.onnx",
                "2d1810f8b75c6a899487decf933697241eafbe6327d7b723674ba6df73a08fda",
                42443,
            ),
            ModelFile(
                "model.data",
                "https://huggingface.co/TheGuy444/Real-ESRGAN-ONNX/resolve/4c80f3da1a8a85f0757a9e7f79e08d0307220eb5/onnx/model.data",
                "512d0ec9940c2e9d85d27f2952f12a0b77b7841dc22df4ce9f3ea458bc98f37f",
                4836096,
            ),
        ),
        note="4x RRDBNet; weights from Real-ESRGAN (BSD-3-Clause).",
    ),
    "ml-denoise": ModelSpec(
        task="ml-denoise",
        name="SCUNet color real PSNR",
        repo="Heliosoph/scunet-onnx",
        revision="6d11417ee2fbcc73783c502a238ac115097754fe",
        license="Apache-2.0",
        files=(
            ModelFile(
                "scunet_color_real_psnr.onnx",
                "https://huggingface.co/Heliosoph/scunet-onnx/resolve/6d11417ee2fbcc73783c502a238ac115097754fe/scunet_color_real_psnr.onnx",
                "231be201ab413dbc999d7951caa9844846b93a12a40a41e037d6b5888ed4e88c",
                3798678,
            ),
            ModelFile(
                "scunet_color_real_psnr.onnx.data",
                "https://huggingface.co/Heliosoph/scunet-onnx/resolve/6d11417ee2fbcc73783c502a238ac115097754fe/scunet_color_real_psnr.onnx.data",
                "98825ea1210b641c71e5f052f582c70c49fd44b35387ebe2c034268c17df3feb",
                73138176,
            ),
        ),
        note="Blind real-world PSNR variant; upstream SCUNet (Apache-2.0).",
    ),
    "ml-background": ModelSpec(
        task="ml-background",
        name="U2Netp salient object",
        repo="Heliosoph/u2net-onnx",
        revision="7fc34deee10329bc039c10a73b98090d0c6f5c59",
        license="Apache-2.0",
        files=(
            ModelFile(
                "u2netp.onnx",
                "https://huggingface.co/Heliosoph/u2net-onnx/resolve/7fc34deee10329bc039c10a73b98090d0c6f5c59/u2netp.onnx",
                "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8",
                4574861,
            ),
        ),
        note="320x320 input; upstream U-2-Net (Apache-2.0).",
    ),
    "ml-sam": ModelSpec(
        task="ml-sam",
        name="MobileSAM",
        repo="Acly/MobileSAM",
        revision="0d3b403339b4674a82493d5e97964dd78089ddc8",
        license="MIT",
        files=(
            ModelFile(
                "mobile_sam_image_encoder.onnx",
                "https://huggingface.co/Acly/MobileSAM/resolve/0d3b403339b4674a82493d5e97964dd78089ddc8/mobile_sam_image_encoder.onnx",
                "580f5fb648ea1062c0aabc26217aed56921985f03f0cbbd852bba81d760cc749",
                28157093,
            ),
            ModelFile(
                "sam_mask_decoder_single.onnx",
                "https://huggingface.co/Acly/MobileSAM/resolve/0d3b403339b4674a82493d5e97964dd78089ddc8/sam_mask_decoder_single.onnx",
                "93915fc7c993ab9d59ab8c9ccd3bce37f7509c81ab4150a74abd4d2abbd8570d",
                16501323,
            ),
        ),
        note="NHWC 0..255 encoder; prompt loop in app code; upstream MobileSAM (Apache-2.0).",
    ),
    "ml-depth": ModelSpec(
        task="ml-depth",
        name="Depth-Anything-V2-Small",
        repo="onnx-community/depth-anything-v2-small",
        revision="4472b7362082ad9968fee890ca0f1e5aca36b93d",
        license="Apache-2.0",
        files=(
            ModelFile(
                "model_quantized.onnx",
                "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx",
                "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d",
                27258801,
            ),
        ),
        note="Quantized; relative inverse depth; 518x518 multiple-of-14 input.",
    ),
    "ml-classify": ModelSpec(
        task="ml-classify",
        name="MobileNetV4 conv small",
        repo="onnx-community/mobilenetv4_conv_small.e2400_r224_in1k",
        revision="3ba07f12712fa58fd6b3d661f9909c9e332c5005",
        license="Apache-2.0",
        files=(
            ModelFile(
                "model_quantized.onnx",
                "https://huggingface.co/onnx-community/mobilenetv4_conv_small.e2400_r224_in1k/resolve/3ba07f12712fa58fd6b3d661f9909c9e332c5005/onnx/model_quantized.onnx",
                "270717121efb0960d60feb712574d55fa27b585f3c4afc14741d81ea980bcd9a",
                3931745,
            ),
            ModelFile(
                "config.json",
                "https://huggingface.co/onnx-community/mobilenetv4_conv_small.e2400_r224_in1k/resolve/3ba07f12712fa58fd6b3d661f9909c9e332c5005/config.json",
                "ae99506e66f8e19bc73809e5b4c3ae31fc7c2bca53752dc7cb89c1e47831a335",
                69895,
            ),
        ),
        note="ImageNet-1k labels in config.json; timm base (Apache-2.0).",
    ),
    "ml-detect": ModelSpec(
        task="ml-detect",
        name="DETR ResNet-50",
        repo="onnx-community/detr-resnet-50-ONNX",
        revision="1b7b402cbb89a4f96db3bc81c06e73b5a607973b",
        license="Apache-2.0",
        files=(
            ModelFile(
                "model_quantized.onnx",
                "https://huggingface.co/onnx-community/detr-resnet-50-ONNX/resolve/1b7b402cbb89a4f96db3bc81c06e73b5a607973b/onnx/model_quantized.onnx",
                "e1593a59d16c5bea0fcbc624692048176801d1cc291e5f6956fb3e8d567b8084",
                42959592,
            ),
            ModelFile(
                "config.json",
                "https://huggingface.co/onnx-community/detr-resnet-50-ONNX/resolve/1b7b402cbb89a4f96db3bc81c06e73b5a607973b/config.json",
                "a01020e7c46db9805bfc7fa37439a787de4c4e69d417a4b73d2e40c740363669",
                4855,
            ),
        ),
        note="COCO labels; quantized; base facebook/detr-resnet-50 (Apache-2.0).",
    ),
    "ml-neural-codec": ModelSpec(
        task="ml-neural-codec",
        name="mbt2018-mean q3 (ONNX)",
        repo="ai-inspire/latentmux-mbt2018-mean-onnx",
        revision="cb2a874608d1aa2fcb133b871e9ec0eded80f130",
        license="BSD-3-Clause-Clear",
        files=(
            ModelFile(
                "encoder_fp32.onnx",
                "https://huggingface.co/ai-inspire/latentmux-mbt2018-mean-onnx/resolve/cb2a874608d1aa2fcb133b871e9ec0eded80f130/encoder_fp32.onnx",
                "e2cd76cf05ead435b05f87780382bb199f86acd1932ef01cae0d8a03fa19b75c",
                10149040,
            ),
            ModelFile(
                "hyper_decoder_fp32.onnx",
                "https://huggingface.co/ai-inspire/latentmux-mbt2018-mean-onnx/resolve/cb2a874608d1aa2fcb133b871e9ec0eded80f130/hyper_decoder_fp32.onnx",
                "b8cc8fa21237db13a6455583b1a0daaaafe6eb24bf2d2398b7ad210da0bd2173",
                11974385,
            ),
            ModelFile(
                "decoder_fp32.onnx",
                "https://huggingface.co/ai-inspire/latentmux-mbt2018-mean-onnx/resolve/cb2a874608d1aa2fcb133b871e9ec0eded80f130/decoder_fp32.onnx",
                "163234b470d65dbe84fbf42d466c2fe5d1cf305cd269c6a760a6c45cbfb9392f",
                5984186,
            ),
        ),
        note="CompressAI mbt2018-mean export; rate estimated from the Gaussian prior.",
    ),
}

OCR_TASK = "ml-ocr"
OCR_NAME = "RapidOCR PP-OCRv6 small"
OCR_LICENSE = "Apache-2.0"

_sessions: dict[Path, ort.InferenceSession] = {}
_sessions_lock = threading.Lock()


def model_dir(settings: Settings) -> Path:
    return Path(settings.model_dir)


def task_dir(task: str, settings: Settings) -> Path:
    return model_dir(settings) / task


def file_path(spec: ModelSpec, file: ModelFile, settings: Settings) -> Path:
    return task_dir(spec.task, settings) / file.name


def missing_files(spec: ModelSpec, settings: Settings) -> list[str]:
    missing: list[str] = []
    for file in spec.files:
        path = file_path(spec, file, settings)
        if not path.is_file() or path.stat().st_size != file.size:
            missing.append(file.name)
    return missing


def require_model(task: str, settings: Settings) -> dict[str, Path]:
    spec = MODELS.get(task)
    if spec is None:
        raise ApiError("unknown_task", 422, f"Unknown task: {task}")
    missing = missing_files(spec, settings)
    if missing:
        raise ApiError(
            "model_unavailable",
            503,
            f"Model files for {task} are missing: {', '.join(missing)}. Run pnpm models.",
        )
    return {file.name: file_path(spec, file, settings) for file in spec.files}


def session(path: Path, threads: int) -> ort.InferenceSession:
    key = path.resolve()
    with _sessions_lock:
        existing = _sessions.get(key)
        if existing is not None:
            return existing
        options = ort.SessionOptions()
        options.intra_op_num_threads = max(1, threads)
        options.inter_op_num_threads = 1
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        loaded = ort.InferenceSession(
            str(key), sess_options=options, providers=["CPUExecutionProvider"]
        )
        _sessions[key] = loaded
        return loaded


def model_status(settings: Settings) -> list[dict[str, object]]:
    statuses: list[dict[str, object]] = []
    for spec in MODELS.values():
        missing = missing_files(spec, settings)
        statuses.append(
            {
                "task": spec.task,
                "name": spec.name,
                "ready": not missing,
                "bytes": sum(file.size for file in spec.files),
                "license": spec.license,
                "source": f"{spec.repo}@{spec.revision[:7]}",
                "missing": missing,
                "note": spec.note,
            }
        )
    import importlib.util

    ocr_ready = importlib.util.find_spec("rapidocr") is not None
    statuses.append(
        {
            "task": OCR_TASK,
            "name": OCR_NAME,
            "ready": ocr_ready,
            "bytes": 0,
            "license": OCR_LICENSE,
            "source": "rapidocr==3.10.0",
            "missing": [] if ocr_ready else ["rapidocr"],
            "note": "Bundled PP-OCRv6 small models; no separate download.",
        }
    )
    return statuses
