#!/usr/bin/env bash
# 啟動 FitMe AI 主機。預設只開放給同一個區域網路（--lan），不會公開到網際網路。
# 只給這台電腦用：./start.sh --local
set -euo pipefail
cd "$(dirname "$0")"
[ -d .venv ] || { echo "請先執行 ./install.sh"; exit 1; }
# shellcheck disable=SC1091
. .venv/bin/activate
export HF_HUB_DISABLE_TELEMETRY=1
if [ ! -f ../dist/index.html ] && command -v npm >/dev/null 2>&1; then (cd .. && npm run build); fi
ARGS=(--lan)
if [ "${1:-}" = "--local" ]; then ARGS=(); shift; fi
# 有 certs/ 憑證（mkcert 產生）就自動用 HTTPS
if [ -f certs/fitme.pem ] && [ -f certs/fitme-key.pem ]; then ARGS+=(--cert certs/fitme.pem --key certs/fitme-key.pem); fi
exec python -m fitme_ai "${ARGS[@]}" "$@"
