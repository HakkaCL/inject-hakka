# inject-hakka｜客家話網頁注音擴充功能

[![CI](https://github.com/HakkaCL/inject-hakka/actions/workflows/ci.yml/badge.svg)](https://github.com/HakkaCL/inject-hakka/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-1C365B.svg)](LICENSE)
[![to-hakka](https://img.shields.io/badge/Engine-to--hakka-C8523F.svg)](https://github.com/HakkaCL/to-hakka)
[![@hakkacl/hakka](https://img.shields.io/badge/Schemes-%40hakkacl%2Fhakka-0f766e.svg)](https://github.com/HakkaCL/hakka)

[English](README-en.md)

A Manifest V3 browser extension for Chrome, Edge, and Firefox that automatically
annotates Chinese webpages with **Standard Huiyang Hakka** romanization,
supporting **5 transcription schemes**, **pure-CSS Chao pitch contours**,
**pitch-register phonetic coloring**, and **copy-clean `<rt>` rendering**.

專為學習與閱讀客家話打造的離線瀏覽器擴充功能，整合
[`HakkaCL/to-hakka`](https://github.com/HakkaCL/to-hakka) 與
[`HakkaCL/hakka`](https://github.com/HakkaCL/hakka)（`@hakkacl/hakka`）開源基座。
所有切分與轉音皆於本機瀏覽器端完成，不傳送任何瀏覽內容至外部伺服器；介面設計與無文字節點
`<rt>` 排版技術致敬並啟發自 [`CanCLID/inject-jyutping`](https://github.com/CanCLID/inject-jyutping)。

---

## 效果預覽

| 模擬網頁標音（深色橫幅自適應・繁簡橋接・純 CSS 調形） | 五種標音方案與惠陽六調對照（含泥來合流） |
| :---: | :---: |
| <img src="assets/preview-webpage.png" alt="模擬網頁標音效果" width="440"/> | <img src="assets/preview-schemes.png" alt="五種標音方案與惠陽六調對照" width="440"/> |
| **擴充功能彈窗（淺色模式）** | **擴充功能彈窗（深色模式）** |
| <img src="assets/preview-popup-light.png" alt="擴充功能彈窗淺色模式" width="320"/> | <img src="assets/preview-popup-dark.png" alt="擴充功能彈窗深色模式" width="320"/> |

---

## 功能

- **語境詞彙標音與微任務批次轉換**：內置 [`to-hakka`](https://github.com/HakkaCL/to-hakka) 標準惠陽腔詞庫（9,608 單字／28,184 詞），以詞頻加權 Viterbi DP 切分消歧，支援繁體、簡體與擴展 B 區客字（如 `𠊎` `ngai2`）；內容腳本透過微任務分批（每批最多 64 個文字節點）向背景腳本請求 `convertBatch`，大幅降低長網頁的跨進程通訊開銷。
- **五種標音方案免刷新切換**：透過 [`@hakkacl/hakka`](https://github.com/HakkaCL/hakka) 支援於彈窗即時切換並原地更新整頁標音：
  - **擴展客拼（H++）**：`hag7`（預設）
  - **客拼調符**：`hagˋ`
  - **廣東 1960 方案**：`hag5`
  - **香港羅馬字（HKILANG）**：`hăk`
  - **國際音標（IPA 調值）**：`hak¹`
- **高低音域聲韻調分色（預設開啟，可即時關閉）**：以四角色色覺友善配色區分聲母（靛紫）、韻母（青綠）、高音調組 `1/5/8`（琥珀橙）與低音調組 `2/3/7`（緋紅），自動偵測淺色、深色與彩色橫幅背景並切換高對比亮度。
- **純 CSS 趙氏調形顯示**：以 CSP 安全的線性漸層繪製標準惠陽腔六個聲調之高低與長短調形（如 `hag˩₇`），並自動保護 IPA 上標調值（`⁴⁴` 等）與客拼調符（`ˇ ˋ ^`）免於二次縮小或位移。
- **泥來合流（`n- → l-`）開關**：單向將聲母 `n-`（保留 `ng-` 與聲化韻 `n`）摺疊為 `l-`，並保留原始 H++ 供隨時切回，免刷新即時生效。
- **三段大小與複製零干擾**：提供「細／中／大」三級即時調節，保留宿主網頁原本字體；`<rt>` 內部不含文字節點，選取與複製貼上僅保留純淨漢字。
- **選定文字注入與快捷鍵**：右鍵選單「注入客拼」可單獨標註選定文字（即使宿主網頁誤標 `lang` 屬性亦可手動注入）或整頁；按 <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>H</kbd> 隨時切換目前分頁的標音顯示。
- **多語介面與完全離線**：內置 9 套 `_locales/`（`en`、`zh_HK`、`zh_TW`、`zh_CN`、`ms`、`ja`、`ko`、`th`、`vi`），所有計算於本機離線完成，宣告 `data_collection_permissions.required: ["none"]`。

---

## 標準惠陽腔六調與分色說明

`inject-hakka` 預設按**高低音域**將標準惠陽腔六個聲調分為兩組配色：

| 調類 | 調名 | 調值 | 趙氏調形 | 例字 | 分色組別 |
|---:|---|---:|---|---|---|
| `1` | 陰平 | 44 | 半高平 | 家 `ga1` | 高音組（琥珀橙） |
| `5` | 去聲 | 53 | 高降 | 係 `he5` | 高音組（琥珀橙） |
| `8` | 陽入 | 5 | 短高入 | 食 `sid8` | 高音組（琥珀橙） |
| `2` | 陽平 | 11 | 低平 | 人 `ngin2` | 低音組（緋紅） |
| `3` | 上聲 | 31 | 低降 | 好 `hau3` | 低音組（緋紅） |
| `7` | 陰入 | 1 | 短低入 | 客 `hag7` | 低音組（緋紅） |

---

## 安裝方式

### 方式一：從 GitHub Releases 下載

1. 前往 [Releases](https://github.com/HakkaCL/inject-hakka/releases) 下載對應瀏覽器的壓縮包（`inject-hakka-chrome.zip` 或 `inject-hakka-firefox.zip`）並解壓；
2. **Chrome / Edge**：打開 `chrome://extensions/`（或 `edge://extensions/`），開啟「開發人員模式」，點擊「載入未封裝項目」並選擇解壓後的資料夾；
3. **Firefox**：打開 `about:debugging#/runtime/this-firefox`，點擊「臨時載入附加元件」，選擇解壓後資料夾內的 `manifest.json`。

### 方式二：從原始碼建置

參見下方「本機開發」章節，建置完成後分別載入 `dist-chrome/` 或 `dist-firefox/manifest.json`。

---

## 專案結構

```text
inject-hakka/
  src/
    types.ts                     # 共用型別、預設設定與正規化輔助函數
    phonetics.ts                 # 惠陽音節切分、五方案格式快取、泥來合流與 lang 判斷
    MessageManager.ts            # 型別安全 Port RPC 與 MV3 自動重連用戶端
    background_scripts/index.ts  # to-hakka 轉音、convertBatch / formatBatch、右鍵選單與快捷鍵
    content_scripts/
      index.ts                   # DOM 遍歷、微任務批次注入、選取注入與即時重繪
      index.css                  # 四角色配色、深色自適應與純 CSS 趙氏調形樣式
    popup/
      index.html                 # 擴充功能彈窗結構
      index.ts                   # 彈窗狀態同步與即時客語注音預覽
      index.css                  # HakkaCL 品牌色淺／深色主題樣式
  _locales/                      # 9 種語言介面資源（en / zh_HK / zh_TW / zh_CN / ms / ja / ko / th / vi）
  assets/                        # HakkaCL 橫式標誌與 README 預覽截圖
  icons/                         # 純矢量圖標母檔 icon.svg 及 48 / 96 / 128 px PNG
  scripts/
    build.mjs                    # esbuild 多目標建置（universal / chrome / firefox）
    generate-icons.py            # 以 fontTools + 無頭 Chrome 生成純矢量圖標
  test/
    phonetics.test.mjs           # 全 1,589 音節無損切分、語言過濾、多語言鍵集與產物驗證
  manifest.json                  # Manifest V3 來源設定檔
  .github/workflows/ci.yml       # 自動型別檢查、建置、測試與 Release 打包
```

---

## 本機開發

需要 Node.js 20+（重新生成圖標另需 Python 3.10+、`fontTools` 及本機 Chrome／Chromium）：

```bash
npm ci
npm start              # 監聽模式，輸出至 dist/
npm run lint           # TypeScript 嚴格類型檢查
npm run build          # 建置通用 MV3 版至 dist/
npm run build:chrome   # 建置 Chrome / Edge 版至 dist-chrome/
npm run build:firefox  # 建置 Firefox 版至 dist-firefox/
npm test               # 執行單元與建置產物測試
```

若需重新產生擴充功能圖標：

```bash
python3 scripts/generate-icons.py
```

---

## 已知限制

- **Google Docs**：自 2021 年起 Google Docs 改採 canvas 繪製文件內容，瀏覽器擴充功能無法讀取文件 DOM 文本，無法直接標註 Google Docs 內文字。
- **日／韓／越語網頁**：預設略過 `lang` 為 `ja`、`ko`、`vi` 的區塊以免誤標漢字；如需手動標註，可選取文字後使用右鍵選單「注入客拼」。

---

## 授權與資料來源

- **程式碼**：[MIT License](LICENSE)。
- **第三方依賴、資料與致謝**：詳見 [NOTICE.md](NOTICE.md)。架構、無文字節點 `<rt>` 渲染與調形視覺設計致敬並啟發自 [`CanCLID/inject-jyutping`](https://github.com/CanCLID/inject-jyutping)（BSD 2-Clause）。
- **HakkaCL 姊妹專案**：[`to-hakka`](https://github.com/HakkaCL/to-hakka)（標準惠陽腔轉拼音庫）、[`hakka`](https://github.com/HakkaCL/hakka)（多語言計算語言學庫）、[`OpenHakka-web`](https://github.com/HakkaCL/OpenHakka-web)（客家話開放詞典與文章／字幕注音排版）、[`rime-hakka-web`](https://github.com/HakkaCL/rime-hakka-web)（客家話網頁輸入法）、[`HakkaAtlas`](https://github.com/HakkaCL/HakkaAtlas)（客家方言數字地圖集）。

歡迎透過 [GitHub Issues](https://github.com/HakkaCL/inject-hakka/issues) 回報問題或提交 PR。
