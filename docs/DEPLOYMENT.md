# Deployment

## Docker Compose

```sh
cp .env.example .env   # optional overrides
docker compose up -d --build
```

- Web: `http://localhost:8080` — Caddy serves the SPA and proxies `/api/*` to `api:8000` with `flush_interval -1` (SSE-safe). The port is published on loopback only.
- API: reachable only inside the compose network; healthcheck at `/api/v1/health`; model status at `/api/v1/ml/models`.
- Storage: named volume `negarlab-data` at `/data`; the TTL sweeper deletes expired images.
- Models: named volume `negarlab-models` at `/models`; nothing is downloaded at image build time.
- API container runs as UID 1000, non-root.

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `NEGARLAB_BIND_ADDRESS` | `127.0.0.1` | Host interface for the web port; loopback by default |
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

## Local access

The shipped compose file publishes the web port on `127.0.0.1` only. Open
`http://localhost:8080` (or the value of `NEGARLAB_HTTP_PORT`) on the host that
runs the stack. No TLS is needed on loopback, and nothing on the network can
reach the app.

There is no login. Any process that can reach the port can upload images and
run jobs, so keep the loopback binding unless the network is trusted.

### Optional LAN access

To let students on the same network connect, set
`NEGARLAB_BIND_ADDRESS=0.0.0.0` in `.env`, reopen the stack, and allow the port
through the host firewall. Students then use `http://<host-ip>:8080`. Only do
this on a trusted classroom network: the app has no accounts, uploaded images
are readable by anyone who can reach the port, and traffic is plain HTTP. For a
public host, terminate TLS in a reverse proxy that forwards `/api/*` without
buffering and allows 25 MiB request bodies.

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

## Local host checklist

1. Confirm Docker Desktop has at least 2 vCPU / 4 GB (8 GB for ML).
2. Clone the repository at the release commit and run the compose build.
3. Prefetch models and confirm every entry is `ready`.
4. Verify: `/api/v1/health` is `ok`, the SPA loads in Persian/RTL, an upload
   returns a working image, SSE progress advances, and one ML job completes.
5. Keep the default loopback binding; do not expose the port beyond the machine
   unless the owner asks for classroom LAN access.

## Verification status

Deployment target is local-only on the owner's machine; there is no public host
and no DNS/TLS step.

Verified on 2026-11-30 with `NEGARLAB_HTTP_PORT=8081`: image build, health `ok`,
all nine models ready after prefetch, super-resolution returned a 2048×2048 PNG,
the neural codec reported 0.0832 bpp / 32.56 dB, and OCR read
`NegarLab OCR 2026`. The compose port is now loopback-only by default.

## Notes

- Demo and test images are synthetic; no external asset service is required.
- The web image builds the SPA and serves static files through Caddy. The API
  image installs JPEG XL, HEIF, and OpenJPEG tools plus the pinned Python
  dependencies.
- The API is stateless apart from `/data`; restarting it cancels in-flight jobs
  and clears the in-memory job registry.
