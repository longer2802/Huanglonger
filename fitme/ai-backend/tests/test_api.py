"""API 測試：用測試專用的假引擎（只在測試裡注入，正式程式不會使用）驗證任務流程、進度、取消、配對與限制。
假引擎產生的圖片不是 AI 生成結果，只用來檢查 API 行為。"""
import io
import time

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from fitme_ai.config import Settings
from fitme_ai.engine import Cancelled, OutOfMemory, RunResult
from fitme_ai.server import create_app


class FakeEngine:
    state, error, automask_ready, profile = "ready", None, False, {"steps": 6, "name": "test"}
    oom = False
    step_delay = 0.01

    def status(self):
        return {"state": self.state}

    def auto_mask(self, *_):
        raise RuntimeError("no automask")

    def run(self, person, cloth, mask, cloth_type, steps, guidance, seed, on_step, is_cancelled, on_stage):
        on_stage("CatVTON 生成中")
        if self.oom:
            raise OutOfMemory("CUDA out of memory")
        for i in range(steps + 1):
            on_step(i, steps)
            if is_cancelled():
                raise Cancelled()
            time.sleep(self.step_delay)
        img = Image.new("RGB", (48, 64), (10, 120, 60))
        return RunResult(image=img, person=person.convert("RGB").resize((48, 64)), mask=mask or Image.new("L", (48, 64)), timings={"inference_s": 0.1})


def png(color=(200, 50, 50), size=(60, 80), mode="RGB"):
    b = io.BytesIO()
    Image.new(mode, size, color).save(b, "PNG")
    return b.getvalue()


@pytest.fixture
def client(tmp_path):
    eng = FakeEngine()
    app = create_app(Settings(data_dir=tmp_path, frontend_dir=tmp_path / "none"), engine=eng)
    with TestClient(app) as c:
        c.eng = eng
        c.app_ = app
        yield c


def files(mask=True):
    f = {"person": ("p.png", png(), "image/png"), "cloth": ("c.png", png((0, 0, 200)), "image/png")}
    if mask:
        f["mask"] = ("m.png", png(255, mode="L"), "image/png")
    return f


def wait(c, jid, until=("done", "error", "cancelled")):
    for _ in range(300):
        j = c.get(f"/jobs/{jid}").json()
        if j["status"] in until:
            return j
        time.sleep(0.02)
    raise AssertionError("timeout")


def test_health_and_system_info(client):
    h = client.get("/health").json()
    assert h["app"] == "fitme-ai" and h["model"] == "ready" and h["paired"]
    info = client.get("/system-info").json()
    assert "torch" in info["system"] and "CC BY-NC-SA" in info["license"]


def test_job_lifecycle_real_progress_and_cleanup(client, tmp_path):
    r = client.post("/try-on", files=files(), data={"cloth_type": "upper", "steps": 6})
    assert r.status_code == 202
    jid = r.json()["id"]
    j = wait(client, jid)
    assert j["status"] == "done" and j["step"] == 6 and j["total"] == 6 and j["mask_source"] == "app"
    res = client.get(f"/results/{jid}")
    assert res.status_code == 200 and res.headers["content-type"] == "image/png"
    assert Image.open(io.BytesIO(res.content)).size == (48, 64)
    assert client.get(f"/results/{jid}?kind=person").status_code == 200
    d = tmp_path / "jobs" / jid
    assert not any(p.suffix == ".in" for p in d.iterdir())  # 原始照片已刪除
    assert client.delete(f"/jobs/{jid}").json()["ok"]
    assert not d.exists() and client.get(f"/jobs/{jid}").status_code == 404


def test_cancel_running_job(client):
    client.eng.step_delay = 0.1
    jid = client.post("/try-on", files=files(), data={"steps": 30}).json()["id"]
    wait(client, jid, until=("running",))
    client.delete(f"/jobs/{jid}")
    j = wait(client, jid, until=("cancelled",))
    assert j["status"] == "cancelled" and j["step"] < 30


def test_oom_reported(client):
    client.eng.oom = True
    jid = client.post("/try-on", files=files(), data={"steps": 6}).json()["id"]
    j = wait(client, jid)
    assert j["status"] == "error" and j["error_code"] == "oom" and "GPU 記憶體不足" in j["error"]


def test_requires_mask_when_no_automask(client):
    r = client.post("/try-on", files=files(mask=False), data={"steps": 6})
    assert r.status_code == 400 and "遮罩" in r.json()["detail"]


def test_rejects_bad_inputs(client):
    bad = files()
    bad["person"] = ("p.txt", b"hello", "text/plain")
    assert client.post("/try-on", files=bad).status_code == 400
    assert client.post("/try-on", files=files(), data={"cloth_type": "hat"}).status_code == 400


def test_upload_size_limit(tmp_path):
    app = create_app(Settings(data_dir=tmp_path, frontend_dir=tmp_path / "x", max_upload_mb=0), engine=FakeEngine())
    with TestClient(app) as c:
        assert c.post("/try-on", files=files()).status_code == 413


def test_not_ready_returns_503(tmp_path):
    eng = FakeEngine()
    eng.state, eng.error = "no_device", "沒有偵測到可用的 NVIDIA GPU"
    with TestClient(create_app(Settings(data_dir=tmp_path, frontend_dir=tmp_path / "x"), engine=eng)) as c:
        r = c.post("/try-on", files=files())
        assert r.status_code == 503 and "GPU" in r.json()["detail"]


def test_lan_clients_must_pair(client):
    app = client.app_
    lan = TestClient(app, client=("192.168.1.20", 5000))
    assert lan.get("/system-info").status_code == 401
    assert lan.get("/health").json()["paired"] is False
    assert lan.post("/pair", data={"code": "000000" if app.state.auth.code != "000000" else "111111"}).status_code == 403
    tok = lan.post("/pair", data={"code": app.state.auth.code}).json()["token"]
    assert lan.get("/system-info", headers={"X-FitMe-Token": tok}).status_code == 200
    for _ in range(6):
        lan.post("/pair", data={"code": "999999x"})
    assert lan.post("/pair", data={"code": app.state.auth.code}).status_code == 429


class FakeMasklessEngine(FakeEngine):
    """模擬 FASHN 這類免遮罩引擎：記錄每一階段收到的人物照與類型"""
    name = "fashn-vton-1.5"
    calls: list

    def status(self):
        return {"state": self.state, "maskless": True}

    def run(self, person, cloth, mask, cloth_type, steps, guidance, seed, on_step, is_cancelled, on_stage, photo_type="flat-lay"):
        self.calls.append((person.getpixel((0, 0)), cloth_type, photo_type, mask is None, guidance))
        r = super().run(person, cloth, mask, cloth_type, steps, guidance, seed, on_step, is_cancelled, on_stage)
        color = (10, 120, 60) if cloth_type == "upper" else (200, 200, 20)
        r.image = Image.new("RGB", (48, 64), color)
        return r


@pytest.fixture
def mclient(tmp_path):
    eng = FakeMasklessEngine()
    eng.calls = []
    app = create_app(Settings(data_dir=tmp_path, frontend_dir=tmp_path / "none"), engine=eng)
    with TestClient(app) as c:
        c.eng = eng
        yield c


def test_maskless_no_mask_needed_and_two_stage_outfit(mclient):
    f = files(mask=False)
    f["cloth2"] = ("c2.png", png((0, 200, 0)), "image/png")
    r = mclient.post("/try-on", files=f, data={"cloth_type": "upper", "cloth2_type": "lower", "photo_type2": "model"})
    assert r.status_code == 202, r.text
    j = wait(mclient, r.json()["id"])
    assert j["status"] == "done" and [g["type"] for g in j["garments"]] == ["upper", "lower"]
    assert j["total"] == 12 and j["step"] == 12  # 兩階段×6 步，真實步數累計
    calls = mclient.eng.calls
    # 第二階段用第一階段的結果（上衣顏色）當人物照，所以會保留上衣
    assert calls[0][1:] == ("upper", "flat-lay", True, 1.5) and calls[1][1:] == ("lower", "model", True, 1.5)
    assert calls[1][0] == (10, 120, 60)
    assert mclient.get(f"/results/{j['id']}?kind=stage1").status_code == 200
    assert mclient.get("/health").json()["maskless"] is True


def test_two_garments_must_differ(mclient):
    f = files(mask=False)
    f["cloth2"] = ("c2.png", png(), "image/png")
    assert mclient.post("/try-on", files=f, data={"cloth_type": "upper", "cloth2_type": "upper"}).status_code == 400
    assert mclient.post("/try-on", files=files(mask=False), data={"photo_type": "selfie"}).status_code == 400
