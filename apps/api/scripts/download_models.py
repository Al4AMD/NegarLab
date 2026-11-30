"""Download the ONNX model files listed in negarlab_api.ml.models.

Usage:
    python scripts/download_models.py --list
    python scripts/download_models.py --all
    python scripts/download_models.py --model ml-depth --model ml-ocr

Files are verified by size on every run and by SHA-256 after download.
The OCR models ship inside the rapidocr wheel, so they need no download.
"""

from __future__ import annotations

import argparse
import hashlib
import sys
import tempfile
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from negarlab_api.config import Settings
from negarlab_api.ml.models import (
    MODELS,
    ModelFile,
    ModelSpec,
    file_path,
    missing_files,
    model_dir,
)

CHUNK = 1024 * 1024
RETRIES = 3


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(CHUNK):
            digest.update(chunk)
    return digest.hexdigest()


def verify_file(path: Path, file: ModelFile) -> bool:
    return path.is_file() and path.stat().st_size == file.size and sha256_of(path) == file.sha256


def download_file(file: ModelFile, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as handle:
        temp_path = Path(handle.name)
    try:
        for attempt in range(1, RETRIES + 1):
            try:
                request = urllib.request.Request(
                    file.url, headers={"User-Agent": "NegarLab-model-downloader/1"}
                )
                with urllib.request.urlopen(request, timeout=120) as response:
                    temp_path.write_bytes(response.read())
                break
            except OSError:
                if attempt == RETRIES:
                    raise
        if temp_path.stat().st_size != file.size:
            raise SystemExit(
                f"size mismatch for {file.name}: {temp_path.stat().st_size} != {file.size}"
            )
        digest = sha256_of(temp_path)
        if digest != file.sha256:
            raise SystemExit(f"sha256 mismatch for {file.name}: {digest}")
        temp_path.replace(destination)
    finally:
        temp_path.unlink(missing_ok=True)


def download_spec(spec: ModelSpec, settings: Settings, force: bool) -> None:
    for file in spec.files:
        destination = file_path(spec, file, settings)
        if not force and destination.is_file() and destination.stat().st_size == file.size:
            print(f"  ok    {file.name} ({file.size} bytes)")
            continue
        print(f"  fetch {file.name} ({file.size} bytes)")
        download_file(file, destination)
        print(f"  done  {file.name}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--list", action="store_true", help="show models and status")
    parser.add_argument("--all", action="store_true", help="download every model")
    parser.add_argument(
        "--model", action="append", default=[], metavar="TASK", help="download one task"
    )
    parser.add_argument("--force", action="store_true", help="redownload existing files")
    parser.add_argument("--model-dir", type=Path, default=None)
    args = parser.parse_args(argv)

    settings = Settings(model_dir=args.model_dir) if args.model_dir else Settings()
    root = model_dir(settings)
    selected = (
        list(MODELS.values())
        if args.all or not args.model
        else [MODELS[task] for task in args.model if task in MODELS]
    )
    unknown = [task for task in args.model if task not in MODELS]
    if unknown:
        parser.error(f"unknown model task(s): {', '.join(unknown)}")

    if args.list or not (args.all or args.model):
        for spec in MODELS.values():
            ready = not missing_files(spec, settings)
            print(f"{'ready' if ready else 'missing':8} {spec.task:18} {spec.name}")
        print(f"{'ready':8} {'ml-ocr':18} rapidocr wheel (bundled models)")
        print(f"\nmodel dir: {root.resolve()}")
        return 0

    print(f"model dir: {root.resolve()}")
    for spec in selected:
        print(f"{spec.task}: {spec.name} ({spec.license})")
        download_spec(spec, settings, args.force)
    return 0


if __name__ == "__main__":
    sys.exit(main())
