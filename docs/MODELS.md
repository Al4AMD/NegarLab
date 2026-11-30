# Models

Every model that ships with NegarLab W6. This file is the single source of
truth for task, source, revision, size, license (code and weights), input
format, CPU speed, and limits.

## Rules

- Never train; never invent a model ID. Verify the repository card and pin a revision.
- ≤400 MB per model on disk; ≤2 GB across all models. Current total: **265,130,678 bytes (253 MiB)**.
- CPU inference is the baseline; lazy-load; cache in a volume; never block the event loop.
- Offline after a one-time download (`pnpm models`, which runs `apps/api/scripts/download_models.py`).
- If a license forbids public educational redistribution, do not use the model.
- Jobs show progress and can be cancelled; slow jobs cap the working excerpt and report `scaled`.
- ML tests are gated by `NEGARLAB_RUN_ML_TESTS=1` and model presence.

## Verified models

| Task | Model | Source (pinned revision) | Files (bytes) | License | Input | CPU time* |
|---|---|---|---|---|---|---|
| Super-resolution | Real-ESRGAN x4 | `TheGuy444/Real-ESRGAN-ONNX@4c80f3d` | `model.onnx` 42,443; `model.data` 4,836,096 | BSD-3-Clause | `[1,3,128,128]` float 0..1 → `[1,3,512,512]` | 0.1 s per tile |
| Learned denoise | SCUNet color real PSNR | `Heliosoph/scunet-onnx@6d11417` | `scunet_color_real_psnr.onnx` 3,798,678; `.onnx.data` 73,138,176 | Apache-2.0 | `[1,3,H,W]` float 0..1, H/W multiple of 64 | 0.45 s at 128², 2.1 s at 256² |
| Background removal | U2Netp | `Heliosoph/u2net-onnx@7fc34de` | `u2netp.onnx` 4,574,861 | Apache-2.0 | `[1,3,320,320]` ImageNet-normalized | 0.6 s |
| Interactive segmentation | MobileSAM | `Acly/MobileSAM@0d3b403` | encoder 28,157,093; decoder 16,501,323 | MIT | encoder `[H,W,3]` float 0..255; decoder point prompts | 0.76 s encode + 0.05 s decode at 512 |
| Depth | Depth-Anything-V2-Small | `onnx-community/depth-anything-v2-small@4472b73` | `model_quantized.onnx` 27,258,801 | Apache-2.0 | `[1,3,518,518]` ImageNet-normalized → `[1,518,518]` | 1.5 s |
| Classification | MobileNetV4 conv small | `onnx-community/mobilenetv4_conv_small.e2400_r224_in1k@3ba07f1` | `model_quantized.onnx` 3,931,745; `config.json` 69,895 | Apache-2.0 (timm base) | `[1,3,224,224]` ImageNet-normalized → `[1,1000]` | 0.2 s |
| Detection | DETR ResNet-50 | `onnx-community/detr-resnet-50-ONNX@1b7b402` | `model_quantized.onnx` 42,959,592; `config.json` 4,855 | Apache-2.0 (base `facebook/detr-resnet-50`) | `[1,3,800,800]` ImageNet-normalized → logits `[1,100,92]`, boxes `[1,100,4]` | 2.3 s |
| Neural codec | mbt2018-mean q3 | `ai-inspire/latentmux-mbt2018-mean-onnx@cb2a874` | encoder 10,149,040; hyper decoder 11,974,385; decoder 5,984,186 | BSD-3-Clause-Clear | `[1,3,H,W]` float 0..1, H/W multiple of 64 | 0.25 s at 160×120 |
| OCR | RapidOCR 3.10 / PP-OCRv6 small | `rapidocr==3.10.0` wheel | det 9,929,594; rec 21,234,383; cls 585,532 | Apache-2.0 | RGB array, any size ≤2000 px | 2.6 s at 640×200 |

\* Measured on macOS x86_64 with `onnxruntime` 1.23.2 and two intra-op threads.
Times are indicative; Linux CI is usually faster.

SHA-256 (verified after download):

```
2d1810f8b75c6a899487decf933697241eafbe6327d7b723674ba6df73a08fda  realesrgan/model.onnx
512d0ec9940c2e9d85d27f2952f12a0b77b7841dc22df4ce9f3ea458bc98f37f  realesrgan/model.data
231be201ab413dbc999d7951caa9844846b93a12a40a41e037d6b5888ed4e88c  scunet/scunet_color_real_psnr.onnx
98825ea1210b641c71e5f052f582c70c49fd44b35387ebe2c034268c17df3feb  scunet/scunet_color_real_psnr.onnx.data
309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8  u2net/u2netp.onnx
580f5fb648ea1062c0aabc26217aed56921985f03f0cbbd852bba81d760cc749  mobilesam2/mobile_sam_image_encoder.onnx
93915fc7c993ab9d59ab8c9ccd3bce37f7509c81ab4150a74abd4d2abbd8570d  mobilesam2/sam_mask_decoder_single.onnx
fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d  depth/model_quantized.onnx
270717121efb0960d60feb712574d55fa27b585f3c4afc14741d81ea980bcd9a  mobilenet/model_quantized.onnx
ae99506e66f8e19bc73809e5b4c3ae31fc7c2bca53752dc7cb89c1e47831a335  mobilenet/config.json
e1593a59d16c5bea0fcbc624692048176801d1cc291e5f6956fb3e8d567b8084  detr/model_quantized.onnx
a01020e7c46db9805bfc7fa37439a787de4c4e69d417a4b73d2e40c740363669  detr/config.json
e2cd76cf05ead435b05f87780382bb199f86acd1932ef01cae0d8a03fa19b75c  neuralcodec/encoder_fp32.onnx
b8cc8fa21237db13a6455583b1a0daaaafe6eb24bf2d2398b7ad210da0bd2173  neuralcodec/hyper_decoder_fp32.onnx
163234b470d65dbe84fbf42d466c2fe5d1cf305cd269c6a760a6c45cbfb9392f  neuralcodec/decoder_fp32.onnx
```

## Layout

`NEGARLAB_MODEL_DIR` (default `apps/api/models` in development, `/models` in
Docker) contains one directory per task:

```
models/
  ml-superres/model.onnx, model.data
  ml-denoise/scunet_color_real_psnr.onnx, scunet_color_real_psnr.onnx.data
  ml-background/u2netp.onnx
  ml-sam/mobile_sam_image_encoder.onnx, sam_mask_decoder_single.onnx
  ml-depth/model_quantized.onnx
  ml-classify/model_quantized.onnx, config.json
  ml-detect/model_quantized.onnx, config.json
  ml-neural-codec/encoder_fp32.onnx, hyper_decoder_fp32.onnx, decoder_fp32.onnx
```

`pnpm models --list` reports readiness. `pnpm models --all` downloads and
verifies every file. The OCR models are inside the `rapidocr` wheel and need no
download.

## Input and output contracts

- **Super-resolution**: the ONNX export has a fixed 128×128 input. The worker
  tiles the source (edge-padding the last row/column), runs each tile, and
  stitches a 4× image. Source is capped at 512 px on the longest side.
- **Denoise**: SCUNet needs H and W divisible by 64. The worker edge-pads,
  runs, and crops back. Source is capped at 512 px.
- **Background**: 320×320 ImageNet-normalized input; the first output channel
  is a sigmoid mask, resized bilinearly to the source and used as alpha.
- **SAM**: the encoder takes NHWC float 0..255 and returns a 256×64×64
  embedding; the decoder takes point coordinates in model space, labels
  (1 = object, 0 = background), a zero mask input, `has_mask_input=[0]`, and
  `orig_im_size`. Embeddings are cached per image and size (LRU, 8 entries).
- **Depth**: 518×518 input (multiple of 14), ImageNet normalization. Output is
  relative inverse depth, min–max normalized and colored with a turbo map.
- **Classification**: 224×224 center fit, ImageNet normalization, softmax,
  top-5 labels from `config.json` `id2label`.
- **Detection**: shortest side 800, longest side ≤1333, ImageNet
  normalization, softmax over 92 logits; class 91 is “no object” and is
  filtered. Boxes are center/size in normalized coordinates.
- **OCR**: RapidOCR 3.10 with ONNX Runtime, `Global.log_level=error`, two
  intra-op threads. Returns polygons, text, and scores.
- **Neural codec**: input is edge-padded to a multiple of 64. The encoder emits
  `y` (192 channels) and `z` (128 channels). `z` is rounded and entropy-coded
  with zlib; the hyper decoder predicts Gaussian means/scales for `y`; `y` is
  quantized around the predicted mean with step `s` and decoded. The reported rate is an estimate (see
  D22), not a real bitstream.

## Limits and honest labels

- Quantized ONNX models are approximate. Labels and boxes are model estimates,
  not ground truth; the UI says so.
- Depth is relative, not metric.
- OCR's bundled PP-OCRv6 small models target Latin and Chinese text. Persian
  recognition needs a different model and owner approval; the panel does not
  claim Persian support.
- DETR is trained on COCO (91 classes including “no object”); it will miss
  objects outside that vocabulary and often finds nothing in synthetic test
  images.
- The neural codec's rate is estimated from the Gaussian entropy model plus
  zlib on the hyper-latents. It is not arithmetic-coded; a real rANS coder is
  deferred.
- Super-resolution and denoising process a capped excerpt for large images and
  report `scaled: true`.

## Deferred

- Colorization, inpainting, and LPIPS (P3).
- CompressAI through PyTorch: torch 2.2.2 on macOS x86 pins numpy<2, which
  conflicts with the numpy≥2 baseline.
- A real entropy coder for the neural codec.
- Persian OCR.
