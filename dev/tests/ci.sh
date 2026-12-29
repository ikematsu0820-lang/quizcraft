#!/usr/bin/env bash
cd "$(dirname "$0")/../.."
for t in style_guard ui_guard; do node dev/tests/$t.js >/dev/null 2>&1 && echo "OK $t" || echo "NG $t"; done
for t in near_minus near_kind near_date near_pin creator_script; do echo "== $t"; timeout 300 node dev/tests/$t.js 2>&1 | tail -12; done
for f in dev/tests/out/near-minus-*.png; do echo "IMG $(basename $f) $(base64 -w0 $f)"; done
