# Deployment

## Docker Compose

```sh
cp .env.example .env   # optional overrides
docker compose up -d --build
```

- Web: `http://localhost:8080` — Caddy serves the SPA and proxies `/api/*` to `api:8000` with `flush_interval -1` (SSE-safe).
- API: reachable only inside the compose network; healthcheck at `/api/v1/health`; model status at `/api/v1/ml/models`.
- Storage: named volume `negarlab-data` at `/data`; the TTL sweeper deletes expired images.
- Models: named volume `negarlab-models` at `/models`; nothing is downloaded at image build time.
- API container runs as UID 1000, non-root.

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `NEGARLAB_HTTP_PORT` | `8080` | Host port for the web container |
| `NEGARLAB_TTL_MINUTES` | `60` | Image lifetime |
| `NEGARLAB_UPLOAD_MAX_BYTES` | `26214400` (25 MiB) | Upload limit |
| `NEGARLAB_JOB_STEP_DELAY_MS` | `50` | Demo job pacing |

## Model prefetch

Models are not baked into the image. Prefetch them once into the
`negarlab-models` volume:

```sh
docker compose run --rm api python scripts/download_models.py --all
docker compose up -d
curl -sf http://localhost:8080/api/v1/health
curl -sf http://localhost:8080/api/v1/ml/models
```

Every model must report `"ready": true` before the AI tab can run it. The
RapidOCR models ship inside the Python wheel and need no download. Total
download is 253 MiB across nine tasks; each file is pinned by revision and
SHA-256 in `docs/MODELS.md`.

If the volume is lost, rerun the prefetch. A missing model returns
`503 model_unavailable` and the UI disables the run button; nothing crashes.

## Sizing

- Minimum: 2 vCPU, 4 GB RAM, 2 GB free disk for the image plus 1 GB for data.
- Recommended with ML: 4 vCPU, 8 GB RAM. ONNX sessions load lazily and stay
  cached; the depth and DETR models are the largest resident sessions.
- CPU-only by design. There is no GPU path in the compose file.
- Single instance. The job registry and image index are in-process, so two
  replicas would not share jobs or images. Scale out only after adding shared
  storage and a shared job store.

## TLS and reverse proxy

The shipped `docker/Caddyfile` listens on `:80` and keeps `flush_interval -1`
for SSE. For a public host, choose one:

1. **External proxy (recommended):** keep the container on `:80`, bind it to
   localhost (`127.0.0.1:${NEGARLAB_HTTP_PORT}:80`), and terminate TLS in
   nginx/Caddy on the host. The proxy must not buffer `/api/*`; disable
   response buffering so job progress streams.
2. **Caddy site address:** replace `:80` with the public hostname in
   `docker/Caddyfile`, publish ports 80 and 443, and let Caddy obtain the
   certificate. Set `NEGARLAB_HTTP_PORT=80` or adjust the port mapping.

Proxy requirements:

- forward `Host`, `X-Forwarded-For`, and `X-Forwarded-Proto`;
- allow request bodies up to 25 MiB;
- disable proxy buffering and set a read timeout longer than the longest ML job
  (allow at least 120 s);
- do not cache `/api/*`.

## Limits and retention

- Upload: 25 MiB, checked before decode.
- Pixels: 64 MP header check before decode; working copy capped at 2048 px.
- Image TTL: 60 minutes by default; the sweeper removes expired entries.
- Jobs: bounded pool, cooperative cancel, terminal SSE event on every path.
- No accounts and no analytics. Uploaded pixels are never written to logs.

## Backup and retention

`negarlab-data` is transient by design: it holds uploaded images that expire
after the TTL. Back it up only if a longer classroom session needs replay.
`negarlab-models` is reproducible from the pinned download script and does not
need a backup. Record the compose file, `.env`, and model revision table in the
deployment notes instead of archiving volumes.

## Public host checklist

1. Choose a host with at least 2 vCPU / 4 GB and Docker Compose.
2. Point the DNS `A`/`AAAA` record at the host.
3. Clone the repository at the release commit and run the compose build.
4. Prefetch models and confirm every entry is `ready`.
5. Put TLS in front (external proxy or Caddy site address), then set the final
   public URL in the course material.
6. Verify: `/api/v1/health` is `ok`, the SPA loads in Persian/RTL, an upload
   returns a working image, SSE progress advances, and one ML job completes.

## Verification status

Verified locally on 2026-11-30 with `NEGARLAB_HTTP_PORT=8081`: image build,
health `ok`, all nine models ready after prefetch, super-resolution returned a
2048×2048 PNG, the neural codec reported 0.0832 bpp / 32.56 dB, and OCR read
`NegarLab OCR 2026`. The stack was stopped; the `negarlab-models` volume was
kept.

No public hostname was provided. The remaining release action is DNS/TLS on the
owner's host; the application and compose stack are verified locally.

## Notes

- Demo and test images are synthetic; no external asset service is required.
- The web image builds the SPA and serves static files through Caddy. The API
  image installs JPEG XL, HEIF, and OpenJPEG tools plus the pinned Python
  dependencies.
- The API is stateless apart from `/data`; restarting it cancels in-flight jobs
  and clears the in-memory job registry.
