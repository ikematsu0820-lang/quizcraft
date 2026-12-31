export LOOKS=now ONLY=free SPS=
mkdir -p dev/tests/out/style
{ echo "== only"; for t in right_panel host_pts score_bonus sort_partial slideshow win_short panel_rule_pts hover_guard bulk_rows; do echo "== $t"; PLAYWRIGHT=playwright timeout 400 node dev/tests/$t.js 2>&1 | tail -12; done; } > dev/tests/out/style/tests.txt
cp dev/tests/out/*.png dev/tests/out/style/ 2>/dev/null
