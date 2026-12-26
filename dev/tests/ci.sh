#!/usr/bin/env bash
set -u
cd "$(dirname "$0")/../.."
python3 -m http.server 8765 >/dev/null 2>&1 &
sleep 1
mkdir -p /tmp/shots
SHOT=/tmp/shots/hb.png timeout 300 node dev/tests/hb_turn.js 2>&1 | tail -30
