#!/usr/bin/env bash
# 用假的 demo 設定 build 一份連模擬器的 App，跑多人同步測試（不需要真的 Firebase 專案）
set -euo pipefail
cd "$(dirname "$0")/.."
export NEXT_DIST_DIR=.next-emu NEXT_PUBLIC_FIREBASE_EMULATOR=1 \
  NEXT_PUBLIC_FIREBASE_API_KEY=demo-key NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=localhost \
  NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-eldercare NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=demo-eldercare.appspot.com \
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=0 NEXT_PUBLIC_FIREBASE_APP_ID=demo-app
npx next build > /dev/null
node node_modules/next/dist/bin/next start -p 3410 > /dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
sleep 3
npx firebase emulators:exec --only auth,firestore --project demo-eldercare "node e2e/sync.e2e.cjs"
