"""啟動 FitMe AI 主機：python -m fitme_ai [--lan] [--port 8765] [--profile auto|high|medium|low|cpu-test]"""
from __future__ import annotations

import argparse
import socket
import threading

import uvicorn

from .config import Settings
from .server import create_app


def lan_ips() -> list[str]:
    ips: set[str] = set()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sk:
            sk.connect(("10.255.255.255", 1))  # 不會真的送出封包，只用來找出對外網卡
            ips.add(sk.getsockname()[0])
    except OSError:
        pass
    return sorted(i for i in ips if not i.startswith("127."))


def main() -> None:
    ap = argparse.ArgumentParser(description="FitMe AI 主機（預設 FASHN VTON v1.5；--engine catvton 為非商業舊引擎）")
    ap.add_argument("--lan", action="store_true", help="讓同一個 Wi-Fi 的手機連線（只開放區域網路，請勿在路由器設定轉發）")
    ap.add_argument("--port", type=int)
    ap.add_argument("--profile", choices=["auto", "high", "medium", "low", "cpu-test"])
    ap.add_argument("--allow-cpu", action="store_true", help="沒有 GPU 時仍用 CPU 執行（極慢，只用來驗證）")
    ap.add_argument("--cert", help="HTTPS 憑證（mkcert 產生的 .pem）")
    ap.add_argument("--key", help="HTTPS 私鑰")
    ap.add_argument("--engine", choices=["fashn", "catvton"], help="生成模型（預設 fashn）")
    ap.add_argument("--no-load", action="store_true", help="啟動時不載入模型")
    a = ap.parse_args()
    s = Settings()
    if a.lan:
        s.host = "0.0.0.0"
    if a.port:
        s.port = a.port
    if a.profile:
        s.profile = a.profile
    if a.engine:
        s.engine = a.engine
    if a.allow_cpu:
        s.allow_cpu = True
    app = create_app(s)
    scheme = "https" if a.cert else "http"
    print("\n========== FitMe AI 主機 ==========")
    print(f"本機開啟：{scheme}://127.0.0.1:{s.port}")
    if a.lan:
        for ip in lan_ips():
            print(f"手機開啟（同一個 Wi-Fi）：{scheme}://{ip}:{s.port}")
        print(f"手機配對碼：{app.state.auth.code}")
    else:
        print("只允許這台電腦連線；要讓手機連線請加上 --lan")
    print(f"模型：{getattr(app.state.engine, 'name', 'catvton')}")
    print(getattr(app.state.engine, "license", "CatVTON 授權：CC BY-NC-SA 4.0，僅限個人非商業用途"))
    print("===================================\n")
    if not a.no_load and s.load_on_start:
        threading.Thread(target=app.state.engine.load, daemon=True).start()
    uvicorn.run(app, host=s.host, port=s.port, ssl_certfile=a.cert, ssl_keyfile=a.key, log_level="info")


if __name__ == "__main__":
    main()
