# FitMe AI 主機安裝說明（V3.1・AI 直接生成式擬真穿搭）

> **預設模型：FASHN VTON v1.5**（[fashn-ai/fashn-vton-1.5](https://github.com/fashn-AI/fashn-vton-1.5)，**Apache-2.0**，可商業使用）。
> 姿勢偵測 DWPose 也是 Apache-2.0。唯一的例外是**人體解析模型 FashnHumanParser（NVIDIA SegFormer 非商業授權）**：
> 只有在商品照選「模特兒穿著照」時才會載入；預設的「平拍／去背商品照」完全不使用它。
> 舊引擎 CatVTON（CC BY-NC-SA 4.0，**僅限個人非商業測試**）改為選用：`--engine catvton`。
>
> FitMe 不串接付費 API、不購買生成額度、不需要信用卡或雲端 GPU；模型免費下載，在你自己的電腦上運算。

## 1. 這是什麼

```
手機／電腦瀏覽器（FitMe 網頁）
        │  同一個 Wi-Fi（區域網路），照片只送到你自己的電腦
        ▼
你的電腦：FitMe AI 主機（FastAPI，port 8765）
        ├─ 直接提供 FitMe 網頁（同源，手機打開網址就能用）
        ├─ FASHN VTON v1.5（972M 參數 MMDiT，像素空間生成，免遮罩）＋ DWPose 姿勢
        └─ 暫存資料夾 data/jobs（輸入檔生成完立即刪除，結果 6 小時後自動刪除）
```

FASHN VTON 是「專用虛擬試穿模型」：輸入＝人物全身照＋商品照＋類別（上衣／下身／連身）＋商品照類型（平拍或模特兒穿著），
模型會**重新生成**人物穿上該商品的照片（不是把商品圖貼上去），不需要畫遮罩、不需要調整位置或大小。
它沒有文字提示詞輸入，所以 FitMe 依官方用法只送這些參數，不硬塞 prompt。

上衣＋褲子：模型一次只換一件。FitMe 會**分兩階段**生成：先換上衣，再把第一階段的結果當成人物照換褲子
（第二階段的輸入就包含已經換好的上衣）。多一次生成，細節可能稍微失真，App 會提醒使用者比對原始照片。

## 2. 硬體需求與支援狀態

| 平台 | 狀態 | 說明 |
|---|---|---|
| Windows 10/11＋NVIDIA 顯示卡（8 GB VRAM 以上） | 支援（**尚未在實機 GPU 驗證**） | `install.bat` → `start.bat` |
| Linux＋NVIDIA 顯示卡 | 支援（**尚未在實機 GPU 驗證**） | `./install.sh` → `./start.sh` |
| Windows WSL2＋NVIDIA | 支援（尚未驗證） | 在 WSL 裡用 Linux 腳本；手機連線需設定 WSL 連接埠轉送（見第 7 節） |
| macOS Apple Silicon | **不保證** | 會嘗試 MPS，可能非常慢或失敗 |
| 只有 CPU | 只能做流程驗證 | `./start.sh --allow-cpu`：20 步，每張數分鐘（見下表） |

| 裝置 | 解析度 | 步數 | 精度 | 實測 |
|---|---|---|---|---|
| NVIDIA GPU（官方建議約 8 GB VRAM） | 576×864（依原圖比例裁回） | 30 | bf16（RTX 30 以後）／fp32 | 尚未實機驗證；官方數字：H100 約 5 秒 |
| CPU（有 AMX／AVX512-BF16） | 576×864 | 20 | bf16 | 4 核雲端 CPU：約 22 秒／步，單件約 7 分鐘、上衣＋褲子約 15 分鐘 |
| CPU（沒有 bf16） | 576×864 | 20 | fp32 | 約 67 秒／步（太慢，只建議驗證） |

VRAM 少於 7.5 GB 時主機會顯示警告；記憶體不足時任務會回報 `error_code=oom`，App 顯示「GPU 記憶體不足」，**不會**拿任何疊圖代替。

磁碟：約 7 GB（PyTorch 約 3～4 GB＋FASHN 權重約 2 GB＋DWPose 約 0.4 GB）。選用 CatVTON 再加約 6 GB。

## 3. 安裝（只需一次）

需要：Python 3.10 或 3.11（3.9～3.12 可）、**Git**（安裝 FASHN 推論程式用；Windows 請安裝 [Git for Windows](https://git-scm.com/download/win)）、
Node.js 20 以上（建置網頁用）、網路（下載模型）。

**Windows**：雙擊 `fitme/ai-backend/install.bat`
**Linux／macOS**：

```bash
cd fitme/ai-backend
./install.sh
```

安裝腳本會：
1. 建立 `.venv` 虛擬環境。
2. 有 NVIDIA 顯示卡時安裝 CUDA 版 PyTorch（預設 cu121；其他版本可設 `TORCH_INDEX`）與 `onnxruntime-gpu`，否則安裝 CPU 版。
3. 安裝 `requirements.txt`（全部是開源套件）。
4. 從官方 GitHub 安裝 FASHN VTON 推論程式（固定版本 `7c0f10a`）與 `fashn-human-parser` 套件（模型只有在需要時才下載）。
5. 從 Hugging Face 下載權重到 `ai-backend/models/fashn`：`fashn-ai/fashn-vton-1.5` 的 `model.safetensors`、`fashn-ai/DWPose` 的兩個 ONNX。
6. 選用 CatVTON：先設 `FITME_WITH_CATVTON=1`（Windows：`$env:FITME_WITH_CATVTON=1`）再執行安裝腳本。
7. 建置 FitMe 網頁（`npm ci && npm run build`），讓 AI 主機直接提供網頁。
8. 印出系統檢查（GPU、VRAM）。也可以隨時執行 `python -m fitme_ai.system`。

## 4. 啟動

**Windows**：雙擊 `start.bat`　**Linux／macOS**：`./start.sh`

主機視窗會顯示：本機網址 `http://127.0.0.1:8765`、區域網路網址（例如 `http://192.168.1.20:8765`）、**6 位數配對碼**、使用中的模型與授權。

```bash
./start.sh --local            # 只給這台電腦用（不開放區域網路）
./start.sh --allow-cpu        # 沒有 GPU，只做流程驗證（很慢）
./start.sh --no-load          # 啟動時不載入模型（到 App 的「主機」頁按「載入模型」）
./start.sh --engine catvton   # 改用舊引擎 CatVTON（非商業，需要遮罩或 detectron2 自動遮罩；可搭配 --profile low 等）
```

環境變數：`FITME_ENGINE`（fashn／catvton）、`FITME_FASHN_WEIGHTS`（權重資料夾）、`FITME_MAX_UPLOAD_MB`、`FITME_MAX_QUEUE`、`FITME_RESULT_TTL_HOURS`。

## 5. 手機連線

1. 手機與電腦連同一個 Wi-Fi。
2. 手機瀏覽器開啟主機視窗顯示的區域網路網址（例如 `http://192.168.1.20:8765`）。FitMe 網頁由主機直接提供，會自動偵測並連線（同源）。
3. 第一次連線時到「我的試衣間 → 主機」輸入配對碼。配對碼錯誤 5 次會暫停 5 分鐘。
4. 狀態顯示「可以使用」後：我的全身照 → 匯入上衣／匯入褲子 → **AI 生成穿搭**。

連不上時：確認電腦防火牆允許 Python 使用 8765 連接埠（只允許「私人網路」）、手機沒有開 VPN、兩者在同一個網段。

## 6. 區網 HTTPS（免費、選用）

一般 `http://` 區網網址就能使用。若想用 HTTPS，可用免費的 [mkcert](https://github.com/FiloSottile/mkcert)：

```bash
mkcert -install
mkdir -p certs
mkcert -cert-file certs/fitme.pem -key-file certs/fitme-key.pem 192.168.1.20 localhost 127.0.0.1
./start.sh    # 偵測到 certs/ 會自動用 HTTPS
```

手機需要信任 mkcert 的根憑證（`mkcert -CAROOT` 資料夾裡的 `rootCA.pem`）。

> 不要從 HTTPS 網站（例如線上預覽版）連到 `http://` 的主機：瀏覽器會擋（混合內容）。請直接開主機提供的網址。

## 7. 安全與隱私

- 程式預設只聽 `127.0.0.1`；`start` 腳本加 `--lan` 只開放區域網路。**不要**在路由器設定連接埠轉發，主機不是設計給網際網路使用的。
- 本機（127.0.0.1）不需配對；其他裝置必須用配對碼換取 token（`X-FitMe-Token`）。
- 上傳上限 12 MB、排隊上限 4。輸入照片在生成結束後立即刪除；結果 6 小時後自動刪除，App 也可以單張或全部刪除。
- 照片不會傳到任何外部服務，也不會用於模型訓練。App 第一次送照片到主機前會先徵求同意。
- 「官方免費線上 Demo（外部）」只是開啟 FASHN 作者在 Hugging Face 上的 Space 連結（受該網站免費排隊與限制約束），App 不會替你上傳；在該網站上傳照片前會先跳出提醒。
- WSL2：Windows 端需 `netsh interface portproxy add v4tov4 listenport=8765 connectaddress=<WSL IP> connectport=8765`，並在防火牆只允許私人網路。

## 8. API

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/health` | 主機與模型狀態（`engine`、`maskless`，不需 token） |
| POST | `/pair` | 用配對碼換 token |
| GET | `/system-info` | 作業系統、GPU、VRAM、設定、授權、限制 |
| POST | `/load` | 載入模型 |
| POST | `/try-on` | multipart：`person`、`cloth`、`cloth_type`（upper／lower／overall）、`photo_type`（flat-lay／model）；選用 `cloth2`＋`cloth2_type`＋`photo_type2`（第二件，類別必須不同，分兩階段生成）；`steps`、`guidance`（0＝模型預設）、`seed`；CatVTON 另需 `mask` → 202＋job |
| GET | `/jobs/{id}` | 真實任務狀態：queued／running／done／error／cancelled、step／total（兩階段時為兩階段合計）、目前階段文字、耗時、VRAM 峰值 |
| GET | `/results/{id}?kind=result\|person\|mask\|stage1` | 結果圖（`stage1`＝兩階段時第一階段結果） |
| DELETE | `/jobs/{id}` | 取消（執行中會在目前這一步結束後停止）或刪除 |
| DELETE | `/jobs` | 清除全部暫存 |

錯誤：503＝模型未就緒、400＝輸入錯誤、401＝未配對、413＝檔案過大、429＝排隊已滿；任務 `error_code=oom` 表示 GPU 記憶體不足。

## 9. 已知限制

- 生成影像只是視覺參考（App 標示「AI 穿搭視覺模擬」），可能有文字、細節、手部錯誤；**不能用來判斷真實尺寸**。尺寸推薦仍以量測資料＋尺寸表為準。
- 模型會重新生成整張照片：臉、髮型、背景大致保留，但細節（例如臉部紋理、小飾品）可能有些微變化。
- FASHN 官方說明的限制：身形保留不一定完美；長袖換短袖、寬大換貼身時，原本衣服可能殘留痕跡。
- 輸出解析度上限 576×864（模型原生），比原始照片小。
- 只在 CPU（bf16）完成真實推論驗證，**尚未在 NVIDIA GPU 實機驗證**。測試記錄見 `docs/v3.1-test/README.md`。
