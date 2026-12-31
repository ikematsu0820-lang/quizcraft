(time timeout 500 node dev/tests/panel_shape.js) > shout/log-shape.txt 2>&1
for t in panel_size panel_cell popup_motion; do echo "== $t"; timeout 200 node dev/tests/$t.js; done > shout/log-tests.txt 2>&1
timeout 100 node dev/tests/css_probe.js > shout/log-css.txt 2>&1
