# Persian copy review (W7)

> **Owner native review required.** This audit was done by a non-native reviewer using rules and scripts. It does not claim native fluency. A Persian-speaking owner must read every string in context before release.

## Scope and method

- Reviewed every value in `apps/web/src/i18n/locales/fa/common.json` against the English catalog.
- `node scripts/i18n-check.mjs` enforces key parity (549 keys at the time of review).
- Automated checks: Latin sentences without a Persian translation, Arabic `ي`/`ك`, doubled ZWNJ, detached `می`/`نمی`, detached plural `ها`, ASCII question marks, double spaces, and Latin punctuation.
- Manual checks: sentence completeness, term consistency with the panels, Persian digits in prose, and first-use English glosses for course terms.

Persian digits are used for counts and prose values. Latin digits remain only in technical notation (`4:2:0`, `JPEG`, `x`/`y` coordinates) and in values copied from controls. Course terms (`JPEG`, `DCT`, `PSNR`, `SSIM`, `RGB`, `HSV`, `Lab`, `LSB`, `ELA`, `NLM`, `ONNX`) stay in Latin script because the course uses them that way; new prose terms get a Persian gloss on first use.

## Findings and fixes

| Module | Issue | Fix | Status |
|---|---|---|---|
| I01 lab | Takeaway ended with a dangling `را` and no verb. | Added `تعیین می‌کند`. | Fixed |
| I02 lab | Deuteranopia appeared as `دوتران‌وپی`, while the Color panel says `دوترانوپیا`. | Unified to `دوترانوپیا (Deuteranopia)`. | Fixed |
| I08 lab | Interpolation names were transliterated without the English term. | Added `(Bilinear)` and `(Bicubic)` glosses. | Fixed |
| I14 lab | `در دسترس‌بودن مدل‌ها` read as a noun phrase in an instruction. | Rewrote as `اگر مدل‌ها آماده‌اند`. | Fixed |
| Pipeline | `دست‌کم ۱۲ گام می‌پذیرد` said “at least 12” for a maximum. | Changed to `حداکثر ۱۲ گام`. | Fixed |
| Shortcuts | `فیلد` was a transliteration. | Changed to `کادر ورودی`. | Fixed |
| All labs | Demo names are translated but need the English name for matching the UI. | Every demo is written as `«نام فارسی (English name)»`. | Verified |
| Report / pipeline / labs | New keys exist in both catalogs. | Parity check passes. | Verified |

## Accepted as-is

- Elliptical takeaways in I12 and I13 (`... مؤلفه‌ها همبندی را، ...`) are grammatical Persian and kept for brevity.
- `x = ۰ و y = ۰` in I09 mixes Latin variable names with Persian digits. The variables are technical symbols; changing them would make the DCT coordinate instruction harder to match to the panel.
- `k-means`, `ONNX Runtime`, `pnpm models`, and `CPU` remain Latin inside prose. They name tools or commands, not concepts that need translation.
- `4:2:0` and `4:4:4` remain Latin because they are standard chroma notation.

## Remaining risk

- No native speaker has read the full catalog in context. Idiom, rhythm, and some academic term choices may still need edits.
- ZWNJ placement was checked mechanically for common cases only; it was not proofread word by word.
- Persian text rendered on the report PNG uses the browser canvas font fallback. The HTML preview is the reliable reference; the PNG may substitute a font if Vazirmatn is not loaded.
