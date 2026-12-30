# Third-Party Notices & Attributions

## Design & Architecture Inspiration

The extension architecture, popup interaction model, clean copy/paste `<rt>` pseudo-element technique, pure-CSS Chao pitch contour rendering, and color-blind-safe four-slot phonetic palette are inspired by [**CanCLID/inject-jyutping**](https://github.com/CanCLID/inject-jyutping) (BSD 2-Clause License, Copyright (c) 2024 Cantonese Computational Linguistics Infrastructure Development Workgroup).

## Runtime Dependencies & Linguistic Data

- [**`to-hakka`**](https://github.com/HakkaCL/to-hakka) (MIT License for code) — Standard Huiyang Hakka G2P converter and bundled Huiyang lexicon. Upstream lexicon data notices are documented in `to-hakka`'s `NOTICE.md`.
- [**`@hakkacl/hakka`**](https://github.com/HakkaCL/hakka) (MIT License for code) — Hakka syllable parser and multi-scheme romanization converter (H++, H++ diacritic, Guangdong 1960, HKILANG, IPA). Upstream data notices are documented in `hakka`'s `NOTICE.md`.
- [**`webextension-polyfill`**](https://github.com/mozilla/webextension-polyfill) (MPL 2.0) — Promise-based cross-browser WebExtension API wrapper.

## Brand Assets

- `assets/hakkacl-horizontal-color.svg` and `assets/hakkacl-horizontal-on-dark.svg` are official HakkaCL brand lockups from `HakkaCL-Work-Plan/brand/`.
