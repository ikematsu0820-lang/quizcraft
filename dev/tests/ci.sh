#!/usr/bin/env bash
# 一時（調べる用のブランチだけ）
cd "$(dirname "$0")/../.."
python3 -m http.server 8765 >/dev/null 2>&1 &
sleep 1
timeout 200 node dev/tests/probe_c20.js
exit 0
