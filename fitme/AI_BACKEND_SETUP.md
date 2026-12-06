# FitMe AI 主機安裝說明（V3.0・CatVTON 本機擬真試穿）

> **授權提醒**：CatVTON 的程式碼與權重採 **CC BY-NC-SA 4.0**，**僅限個人非商業技術測試**，不得直接用於商業營運。
> FitMe 不串接付費 API、不購買生成額度、不需要信用卡或雲端 GPU；全部模型都是免費下載，在你自己的電腦上運算。

## 1. 這是什麼

```
手機／電腦瀏覽器（FitMe 網頁）
        │  同一個 Wi-Fi（區域網路），照片只送到你自己的電腦
        ▼
你的電腦：FitMe AI 主機（FastAPI，port 8765）
        ├─ 直接提供 FitMe 網頁（同源，手機打開網址就能用）
        ├─ CatVTON（SD1.5 inpainting＋CatVTON attention 權重）
        └─ 暫存資料夾 data/jobs（輸入檔生成完立即刪除，結果 6 小時後自動刪除）
```

## 2. 硬體需求與支援狀態

| 平台 | 狀態 | 說明 |
|---|---|---|
| Windows 10/11＋NVIDIA 顯示卡 | 支援（尚未在實機驗證） | `install.bat` → `start.bat` |
| Linux＋NVIDIA 顯示卡 | 支援（尚未在實機驗證） | `./install.sh` → `./start.sh` |
| Windows WSL2＋NVIDIA | 支援（尚未在實機驗證） | 在 WSL 裡用 Linux 腳本；手機連線需設定 WSL 連接埠轉送（見第 7 節） |
| macOS Apple Silicon（M1～M4） | **不保證** | 會嘗試用 MPS＋低解析度設定，可能非常慢或失敗 |
| 只有 CPU | 只能做流程驗證 | `start.sh --allow-cpu --profile cpu-test`：384×512、20 步 |

VRAM 與自動選擇的設定（`--profile auto`）：

| 設定 | 解析度 | 步數 | 建議 VRAM |
|---|---|---|---|
| high | 768×1024 | 50 | 10 GB 以上 |
| medium | 576×768 | 40 | 7 GB 以上 |
| low | 384×512 | 30 | 4.5 GB 以上 |
| cpu-test | 384×512 | 20 | 不用 GPU（很慢） |

CatVTON 官方說明：1024×768、bf16 約需 8 GB VRAM。RTX 20 系列不支援 bf16 會自動改用 fp16。

磁碟：約 10 GB（PyTorch＋模型權重約 6 GB）。

## 3. 安裝（只需一次）

需要：Python 3.10 或 3.11（3.9～3.12 可）、Node.js 20 以上（用來建置網頁）、網路（下載模型）。

**Windows**：雙擊 `fitme/ai-backend/install.bat`
**Linux／macOS**：

```bash
cd fitme/ai-backend
./install.sh
```

安裝腳本會：
1. 建立 `.venv` 虛擬環境。
2. 有 NVIDIA 顯示卡時安裝 CUDA 版 PyTorch（預設 cu121；其他版本可設 `TORCH_INDEX`）。
3. 安裝 `requirements.txt`（全部是開源套件）。
4. 從 Hugging Face 下載 CatVTON 官方程式碼（固定版本 `24a6952`）到 `vendor/catvton`，以及權重：
   `zhengchong/CatVTON`（mix-48k-1024、DensePose、SCHP）、`booksforcharlie/stable-diffusion-inpainting`、`stabilityai/sd-vae-ft-mse`。
5. 嘗試安裝 detectron2（自動遮罩用）。失敗沒關係：App 內可以手動畫遮罩。Windows 需要 Visual Studio C++ Build Tools 才裝得起來。
6. 建置 FitMe 網頁（`npm ci && npm run build`），讓 AI 主機直接提供網頁。
7. 印出系統檢查（GPU、VRAM、會使用的設定）。也可以隨時執行 `python -m fitme_ai.system`。

## 4. 啟動

**Windows**：雙擊 `start.bat`　**Linux／macOS**：`./start.sh`

主機視窗會顯示：
- 本機網址 `http://127.0.0.1:8765`
- 區域網路網址（例如 `http://192.168.1.20:8765`）
- **6 位數配對碼**（給手機用）

其他選項：

```bash
./start.sh --local            # 只給這台電腦用（不開放區域網路）
./start.sh --profile low      # 指定較低解析度（VRAM 不足時）
./start.sh --allow-cpu --profile cpu-test   # 沒有 GPU，只做流程驗證
./start.sh --no-load          # 啟動時不載入模型（到 App 的「主機」頁按「載入模型」）
```

## 5. 手機連線

1. 手機與電腦連同一個 Wi-Fi。
2. 手機瀏覽器開啟主機視窗顯示的區域網路網址（例如 `http://192.168.1.20:8765`）。FitMe 網頁由主機直接提供，會自動偵測並連線（同源）。
3. 第一次連線時到「AI 擬真試穿 → 主機」輸入配對碼。配對碼錯誤 5 次會暫停 5 分鐘。
4. 狀態顯示「可以使用」後即可生成。

連不上時：確認電腦防火牆允許 Python 使用 8765 連接埠（只允許「私人網路」）、手機沒有開 VPN、兩者在同一個網段。

## 6. 區網 HTTPS（免費、選用）

一般 `http://` 區網網址就能使用。若想用 HTTPS（例如瀏覽器限制、或想用相機 API），可用免費的 [mkcert](https://github.com/FiloSottile/mkcert)：

```bash
mkcert -install
mkdir -p certs
mkcert -cert-file certs/fitme.pem -key-file certs/fitme-key.pem 192.168.1.20 localhost 127.0.0.1
./start.sh    # 偵測到 certs/ 會自動用 HTTPS
```

手機需要信任 mkcert 的根憑證（`mkcert -CAROOT` 資料夾裡的 `rootCA.pem`，傳到手機後在設定中安裝並信任）。

> 不要從 HTTPS 網站（例如線上預覽版）連到 `http://` 的主機：瀏覽器會擋（混合內容）。請直接開主機提供的網址。

## 7. 安全與隱私

- 預設只聽 `127.0.0.1`；加 `--lan` 才開放區域網路。**不要**在路由器設定連接埠轉發，主機不是設計給網際網路使用的。
- 本機（127.0.0.1）不需配對；其他裝置必須用配對碼換取 token（`X-FitMe-Token`）。
- 上傳上限 12 MB（`FITME_MAX_UPLOAD_MB`）、排隊上限 4（`FITME_MAX_QUEUE`）。
- 輸入照片在生成結束後立即刪除；結果 6 小時後自動刪除（`FITME_RESULT_TTL_HOURS`），App 也可以單張或全部刪除。
- 照片不會傳到任何外部服務，也不會用於模型訓練。App 第一次送照片到主機前會先徵求同意。
- 「官方線上 Demo」只是開啟 CatVTON 作者的 Hugging Face Space 連結，App 不會替你上傳；在該網站上傳照片前請自行評估其條款與隱私。
- WSL2：Windows 端需 `netsh interface portproxy add v4tov4 listenport=8765 connectaddress=<WSL IP> connectport=8765`，並在防火牆只允許私人網路。

## 8. API

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/health` | 主機與模型狀態（不需 token） |
| POST | `/pair` | 用配對碼換 token |
| GET | `/system-info` | 作業系統、GPU、VRAM、設定、授權、限制 |
| POST | `/load` | 載入模型 |
| POST | `/try-on` | multipart：`person`、`cloth`、`mask`（選用，白＝要替換）、`cloth_type`（upper／lower／overall）、`steps`、`guidance`、`seed` → 202＋job |
| POST | `/mask` | 自動遮罩預覽（需要 detectron2） |
| GET | `/jobs/{id}` | 真實任務狀態：queued／running／done／error／cancelled、step／total、耗時、VRAM 峰值 |
| GET | `/results/{id}?kind=result\|person\|mask` | 結果圖 |
| DELETE | `/jobs/{id}` | 取消（執行中會在目前這一步結束後停止）或刪除 |
| DELETE | `/jobs` | 清除全部暫存 |

錯誤：503＝模型未就緒、400＝輸入錯誤／缺遮罩、401＝未配對、413＝檔案過大、429＝排隊已滿；任務 `error_code=oom` 表示 GPU 記憶體不足。

## 9. 已知限制

- 生成影像只是視覺參考，可能有文字、細節、手部錯誤；**不能用來判斷真實尺寸**。尺寸推薦仍以量測資料＋尺寸表為準。
- 已以真實推論驗證：短袖上衣（upper）。長褲（lower）尚未以真實商品照驗證；用程式繪製的純色長褲圖測試時產生雜亂花紋（見 `docs/v3-test/README.md`）。
- 模型不會也不應該改變人體比例；遮罩請只蓋衣服，不要蓋臉和手掌。
- 測試記錄見 `docs/v3-test/README.md`。
