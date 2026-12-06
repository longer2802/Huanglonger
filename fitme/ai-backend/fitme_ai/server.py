"""FitMe AI 主機 API（FastAPI）。這是在自己電腦上執行的本機服務，不是第三方付費 API。

同源架構：同一個服務也提供 FitMe 網頁（fitme/dist），手機用 http://電腦IP:8765 開啟即可，
不會遇到 Mixed Content 與 CORS 問題。

存取控制：本機（127.0.0.1）免驗證；其他裝置要先輸入主機畫面上顯示的 6 位數配對碼換取權杖。
"""
from __future__ import annotations

import hmac
import io
import secrets
import threading
import time
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image

from . import __version__
from .config import Settings
from .engine import CLOTH_TYPES, CatVTONEngine
from .jobs import JobManager
from .system import system_info

LOOPBACK = {"127.0.0.1", "::1", "localhost", "testclient"}


class Auth:
    def __init__(self) -> None:
        self.code = f"{secrets.randbelow(10**6):06d}"
        self.tokens: set[str] = set()
        self.fails: dict[str, list[float]] = {}

    def pair(self, ip: str, code: str) -> str:
        now = time.time()
        recent = [t for t in self.fails.get(ip, []) if now - t < 300]
        if len(recent) >= 5:
            raise HTTPException(429, "嘗試太多次，請 5 分鐘後再試")
        if not hmac.compare_digest(code.strip(), self.code):
            self.fails[ip] = recent + [now]
            raise HTTPException(403, "配對碼不正確")
        tok = secrets.token_urlsafe(24)
        self.tokens.add(tok)
        return tok

    def ok(self, token: str | None) -> bool:
        return bool(token) and any(hmac.compare_digest(token, t) for t in self.tokens)


def create_app(s: Settings | None = None, engine: Any = None) -> FastAPI:
    s = s or Settings()
    s.data_dir.mkdir(parents=True, exist_ok=True)
    if engine is None:
        if s.engine == "catvton":
            engine = CatVTONEngine(s)
        else:
            from .fashn_engine import FashnEngine

            engine = FashnEngine(s)
    jobs = JobManager(engine, s.jobs_dir, s.max_queue, s.result_ttl_hours)
    auth = Auth()
    app = FastAPI(title="FitMe AI 主機", version=__version__, docs_url=None, redoc_url=None)
    app.state.settings, app.state.engine, app.state.jobs, app.state.auth = s, engine, jobs, auth
    if s.dev_origins:  # 只有開發時（vite 5174）才開 CORS
        app.add_middleware(CORSMiddleware, allow_origins=s.dev_origins, allow_methods=["*"], allow_headers=["*"])

    def guard(request: Request, x_fitme_token: str | None = Header(default=None)) -> None:
        ip = request.client.host if request.client else ""
        if ip in LOOPBACK or auth.ok(x_fitme_token):
            return
        raise HTTPException(401, "需要配對：請輸入 AI 主機畫面上的 6 位數配對碼")

    @app.get("/health")
    def health(request: Request, x_fitme_token: str | None = Header(default=None)) -> dict[str, Any]:
        ip = request.client.host if request.client else ""
        return {"app": "fitme-ai", "version": __version__, "model": engine.state, "paired": ip in LOOPBACK or auth.ok(x_fitme_token),
                "busy": any(j.status == "running" for j in jobs.jobs.values()),
                "automask": bool(getattr(engine, "automask_ready", False)), "engine": getattr(engine, "name", "catvton"),
                "maskless": bool(engine.status().get("maskless", False))}

    @app.post("/pair")
    def pair(request: Request, code: str = Form(...)) -> dict[str, str]:
        return {"token": auth.pair(request.client.host if request.client else "", code)}

    @app.get("/system-info", dependencies=[Depends(guard)])
    def info() -> dict[str, Any]:
        return {"system": system_info(s), "model": engine.status(), "license": getattr(engine, "license", "CatVTON：CC BY-NC-SA 4.0（僅限非商業用途）"),
                "limits": {"max_upload_mb": s.max_upload_mb, "max_queue": s.max_queue, "result_ttl_hours": s.result_ttl_hours}}

    @app.post("/load", dependencies=[Depends(guard)])
    def load() -> dict[str, Any]:
        if engine.state in ("not_loaded", "error"):
            threading.Thread(target=engine.load, daemon=True).start()
        return engine.status()

    async def read_image(f: UploadFile | None, name: str) -> bytes | None:
        if f is None:
            return None
        data = await f.read(s.max_upload_mb * 1024 * 1024 + 1)
        if len(data) > s.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, f"{name}超過 {s.max_upload_mb} MB")
        try:
            im = Image.open(io.BytesIO(data))
            im.verify()
        except Exception:
            raise HTTPException(400, f"{name}不是可讀取的圖片")
        if im.format not in ("JPEG", "PNG", "WEBP"):
            raise HTTPException(400, f"{name}請使用 JPG、PNG 或 WebP")
        return data

    @app.post("/try-on", dependencies=[Depends(guard)])
    async def try_on(person: UploadFile = File(...), cloth: UploadFile = File(...), mask: UploadFile | None = File(None),
                     cloth_type: str = Form("upper"), steps: int = Form(0), guidance: float = Form(0), seed: int = Form(42),
                     photo_type: str = Form("flat-lay"), cloth2: UploadFile | None = File(None), cloth2_type: str = Form(""),
                     photo_type2: str = Form("flat-lay")) -> JSONResponse:
        if engine.state != "ready":
            raise HTTPException(503, engine.error or f"模型狀態：{engine.state}")
        if cloth_type not in CLOTH_TYPES:
            raise HTTPException(400, "cloth_type 只能是 upper、lower、overall")
        maskless = engine.status().get("maskless", False)
        if cloth2 is not None and (cloth2_type not in CLOTH_TYPES or cloth2_type == cloth_type):
            raise HTTPException(400, "第二件商品的類型要和第一件不同（上衣＋褲子）")
        if photo_type not in ("flat-lay", "model") or photo_type2 not in ("flat-lay", "model"):
            raise HTTPException(400, "photo_type 只能是 flat-lay 或 model")
        if mask is None and not maskless and not engine.automask_ready:
            raise HTTPException(400, "這台主機無法自動建立遮罩，請在 App 內畫好遮罩再送出")
        steps = steps or int(engine.profile.get("steps", 30))
        guidance = guidance or (1.5 if maskless else 2.5)
        if not 5 <= steps <= 100 or not 0 <= guidance <= 10:
            raise HTTPException(400, "步數 5～100、引導強度 0～10")
        p = await read_image(person, "人物照片")
        c = await read_image(cloth, "商品照片")
        m = await read_image(mask, "遮罩")
        c2 = await read_image(cloth2, "第二件商品照片")
        try:
            job = jobs.submit(p, c, m, cloth_type, steps, guidance, seed, photo_type, c2, cloth2_type or None, photo_type2)  # type: ignore[arg-type]
        except OverflowError as e:
            raise HTTPException(429, str(e))
        return JSONResponse(job.public(), status_code=202)

    @app.post("/mask", dependencies=[Depends(guard)])
    async def auto_mask(person: UploadFile = File(...), cloth_type: str = Form("upper")) -> Response:
        if engine.state != "ready" or not engine.automask_ready:
            raise HTTPException(503, engine.automask_error or "自動遮罩尚未就緒")
        if any(j.status == "running" for j in jobs.jobs.values()):
            raise HTTPException(409, "AI 正在生成，請稍後再預覽遮罩")
        data = await read_image(person, "人物照片")
        m = engine.auto_mask(Image.open(io.BytesIO(data)), cloth_type)  # type: ignore[arg-type]
        buf = io.BytesIO()
        m.convert("L").save(buf, "PNG")
        return Response(buf.getvalue(), media_type="image/png")

    @app.get("/jobs/{job_id}", dependencies=[Depends(guard)])
    def get_job(job_id: str) -> dict[str, Any]:
        job = jobs.jobs.get(job_id)
        if not job:
            raise HTTPException(404, "找不到任務（可能已清除）")
        return {**job.public(), "queue_position": jobs.queue_position(job_id)}

    @app.get("/results/{job_id}", dependencies=[Depends(guard)])
    def result(job_id: str, kind: str = "result") -> FileResponse:
        p = jobs.result_path(job_id, kind)
        if not p:
            raise HTTPException(404, "結果不存在或尚未完成")
        return FileResponse(p, media_type="image/png", headers={"Cache-Control": "no-store"})

    @app.delete("/jobs/{job_id}", dependencies=[Depends(guard)])
    def delete_job(job_id: str) -> dict[str, Any]:
        if not jobs.delete(job_id):
            raise HTTPException(404, "找不到任務")
        return {"ok": True}

    @app.delete("/jobs", dependencies=[Depends(guard)])
    def delete_all() -> dict[str, Any]:
        return {"deleted": jobs.clear_all()}

    if s.frontend_dir.exists():  # 同源提供 FitMe 網頁
        app.mount("/", StaticFiles(directory=s.frontend_dir, html=True), name="web")
    return app
