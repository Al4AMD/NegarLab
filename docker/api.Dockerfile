FROM ubuntu:24.04

COPY --from=ghcr.io/astral-sh/uv:0.12.23 /uv /bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH" \
    NEGARLAB_STORAGE_DIR=/data \
    NEGARLAB_MODEL_DIR=/models \
    PYTHONPATH=/app/src

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        python3 \
        libjxl-tools \
        libheif-examples \
        libheif-plugin-libde265 \
        libheif-plugin-x265 \
        libopenjp2-tools \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY apps/api/pyproject.toml apps/api/uv.lock ./
RUN uv sync --frozen --no-dev

COPY apps/api/src ./src
COPY apps/api/scripts ./scripts

RUN mkdir -p /data /models && chown 1000:1000 /data /models

USER 1000
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=3)"]

CMD ["uvicorn", "negarlab_api.main:app", "--host", "0.0.0.0", "--port", "8000"]
