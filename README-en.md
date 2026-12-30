# inject-hakka｜Hakka Web Ruby Annotation Extension

[![CI](https://github.com/HakkaCL/inject-hakka/actions/workflows/ci.yml/badge.svg)](https://github.com/HakkaCL/inject-hakka/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-1C365B.svg)](LICENSE)
[![to-hakka](https://img.shields.io/badge/Engine-to--hakka-C8523F.svg)](https://github.com/HakkaCL/to-hakka)
[![@hakkacl/hakka](https://img.shields.io/badge/Schemes-%40hakkacl%2Fhakka-0f766e.svg)](https://github.com/HakkaCL/hakka)

[繁體中文](README.md)

A Manifest V3 browser extension for Chrome, Edge, and Firefox that automatically
annotates Chinese webpages with **Standard Huiyang Hakka** romanization —
powered by [`HakkaCL/to-hakka`](https://github.com/HakkaCL/to-hakka) and
[`HakkaCL/hakka`](https://github.com/HakkaCL/hakka) (`@hakkacl/hakka`). All
segmentation and conversion run 100% locally in the browser with zero external
data collection. Architecture and copy-clean `<rt>` rendering are inspired by
[`CanCLID/inject-jyutping`](https://github.com/CanCLID/inject-jyutping).

---

## Preview

| Webpage Annotation (Dark Banner Adaptation & Pure-CSS Contours) | 5 Romanization Schemes & 6 Huiyang Tones (incl. `n- → l-`) |
| :---: | :---: |
| <img src="assets/preview-webpage.png" alt="Simulated webpage annotation preview" width="440"/> | <img src="assets/preview-schemes.png" alt="Five romanization schemes and six tones preview" width="440"/> |
| **Popup Controls (Light Theme)** | **Popup Controls (Dark Theme)** |
| <img src="assets/preview-popup-light.png" alt="Popup controls in light mode" width="320"/> | <img src="assets/preview-popup-dark.png" alt="Popup controls in dark mode" width="320"/> |

---

## Features

- **Context-Aware Word Annotation & Microtask Batching**: Powered by [`to-hakka`](https://github.com/HakkaCL/to-hakka) (9,608 characters / 28,184 words) with frequency-weighted Viterbi DP segmentation across Traditional, Simplified, and Ext-B Hakka characters (e.g. `𠊎` `ngai2`). Text nodes are flushed in microtask chunks of up to 64 nodes via `convertBatch` to minimize cross-process IPC overhead on long pages.
- **5 Romanization Schemes (Live Switching)**: Switch schemes via [`@hakkacl/hakka`](https://github.com/HakkaCL/hakka) without reloading the page:
  - **H++ (Extended Hakka Pinyin)**: `hag7` (default)
  - **H++ Diacritic**: `hagˋ`
  - **Guangdong 1960**: `hag5`
  - **HKILANG**: `hăk`
  - **IPA (Pitch Values)**: `hak¹`
- **Pitch-Register Phonetic Coloring (Default ON)**: Color-blind-friendly 4-role palette separating initials (indigo-violet), finals (teal), high-pitch tones `1/5/8` (amber), and low-pitch tones `2/3/7` (crimson), adapting automatically to light themes, dark themes, and colored banners.
- **Pure-CSS Chao Pitch Contours**: CSP-safe linear-gradient pitch contour letters for all six Standard Huiyang tones (e.g. `hag˩₇`), while preserving IPA superscript digits and H++ tone diacritics without shrinking or misalignment.
- **Optional `n- → l-` Merger**: One-way merger folding leading `n-` (excluding `ng-` and syllabic `n`) to `l-`, updating existing page annotations live while retaining canonical H++ underneath.
- **Live 3-Step Sizing & Clean Copy/Paste**: Small / Medium / Large (`細 / 中 / 大`) presets that preserve host fonts. Zero selectable text nodes live inside `<rt>`, so copied text remains pure Chinese characters.
- **Selection Injection & Shortcut**: Right-click selected text (even on pages declaring `ja`/`ko`/`vi` `lang` tags) or a page to choose **Inject Hakka**, or press <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>H</kbd> to toggle annotations on the current tab.
- **Localized & 100% Offline**: Ships with 9 `_locales/` bundles (`en`, `zh_HK`, `zh_TW`, `zh_CN`, `ms`, `ja`, `ko`, `th`, `vi`) and declares Firefox `data_collection_permissions.required: ["none"]`.

---

## Standard Huiyang 6-Tone Register Colors

| Class | Name | Chao Value | Contour | Example | Color Register |
|---:|---|---:|---|---|---|
| `1` | Yin Ping | 44 | High-mid level | 家 `ga1` | High (Amber) |
| `5` | Qu | 53 | High falling | 係 `he5` | High (Amber) |
| `8` | Yang Ru | 5 | Short high checked | 食 `sid8` | High (Amber) |
| `2` | Yang Ping | 11 | Low level | 人 `ngin2` | Low (Crimson) |
| `3` | Shang | 31 | Low falling | 好 `hau3` | Low (Crimson) |
| `7` | Yin Ru | 1 | Short low checked | 客 `hag7` | Low (Crimson) |

---

## Installation

### From GitHub Releases

1. Download and unzip `inject-hakka-chrome.zip` or `inject-hakka-firefox.zip` from [Releases](https://github.com/HakkaCL/inject-hakka/releases).
2. **Chrome / Edge**: Open `chrome://extensions/` (or `edge://extensions/`), enable **Developer mode**, click **Load unpacked**, and select the extracted directory.
3. **Firefox**: Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and select `manifest.json` inside the extracted directory.

### From Source

See **Development** below, then load `dist-chrome/` or `dist-firefox/manifest.json`.

---

## Project Structure

```text
inject-hakka/
  src/
    types.ts                     # Shared types, default settings & normalizers
    phonetics.ts                 # Slot splitting, cached scheme formatting, n→l & lang filter
    MessageManager.ts            # Typed Port RPC & MV3 auto-reconnecting client
    background_scripts/index.ts  # to-hakka engine, convertBatch / formatBatch, menu & shortcut
    content_scripts/
      index.ts                   # DOM walk, microtask batching, selection inject & live rerender
      index.css                  # 4-role palette, dark adaptation & pure-CSS Chao contours
    popup/
      index.html                 # Popup markup
      index.ts                   # State sync & live Hakka ruby preview
      index.css                  # HakkaCL light/dark theme styling
  _locales/                      # 9 locale bundles (en / zh_HK / zh_TW / zh_CN / ms / ja / ko / th / vi)
  assets/                        # HakkaCL lockups and README preview screenshots
  icons/                         # Pure-vector icon.svg and 48 / 96 / 128 px PNGs
  scripts/
    build.mjs                    # esbuild multi-target bundler (universal / chrome / firefox)
    generate-icons.py            # Pure-vector icon generator (fontTools + headless Chrome)
  test/
    phonetics.test.mjs           # Exhaustive 1,589-syllable, locale, and artifact test suite
  manifest.json                  # Source Manifest V3 config
  .github/workflows/ci.yml       # Type-check, multi-target build, tests & release packaging
```

---

## Development

Requires Node.js 20+ (icon regeneration also uses Python 3.10+, `fontTools`, and local Chrome/Chromium):

```bash
npm ci
npm start              # Watch mode -> dist/
npm run lint           # Strict TypeScript check
npm run build          # Universal MV3 build -> dist/
npm run build:chrome   # Chrome / Edge build -> dist-chrome/
npm run build:firefox  # Firefox build -> dist-firefox/
npm test               # Run unit & artifact tests
```

---

## Known Limitations

- **Google Docs**: Since 2021, Google Docs uses canvas-based rendering, preventing browser extensions from reading document text directly.
- **Japanese / Korean / Vietnamese Pages**: Elements tagged `ja`, `ko`, or `vi` are skipped by default to avoid mis-annotating non-Chinese text; highlight any passage and use the **Inject Hakka** context menu to annotate manually.

---

## License & Acknowledgements

- **Code**: [MIT License](LICENSE).
- **Third-Party Notices**: See [NOTICE.md](NOTICE.md). Extension architecture, copy-clean `<rt>` rendering, and contour design are inspired by [`CanCLID/inject-jyutping`](https://github.com/CanCLID/inject-jyutping) (BSD 2-Clause).
- **HakkaCL Sibling Projects**: [`to-hakka`](https://github.com/HakkaCL/to-hakka), [`hakka`](https://github.com/HakkaCL/hakka), [`OpenHakka-web`](https://github.com/HakkaCL/OpenHakka-web), [`rime-hakka-web`](https://github.com/HakkaCL/rime-hakka-web), and [`HakkaAtlas`](https://github.com/HakkaCL/HakkaAtlas).

Issues and pull requests are welcome at [GitHub Issues](https://github.com/HakkaCL/inject-hakka/issues).
