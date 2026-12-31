SHOTS=1 node dev/tests/scene_match.js
node dev/tests/style_guard.js
node dev/tests/ui_guard.js
case "$SHARD" in 1/*) node dev/tests/pv_shots.js; node dev/tests/pc_thumb.js; node dev/tests/preview_real.js; node dev/tests/derby_nine.js; node dev/tests/territory_preview.js; node dev/tests/assoc_preview.js;; esac
