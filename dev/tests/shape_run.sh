(time timeout 500 node dev/tests/panel_shape.js) > shout/log-shape.txt 2>&1
for t in panel_size panel_cell popup_motion qa_cells panel_say panel_open form_pick board_shape merge_labels; do echo "== $t"; timeout 200 node dev/tests/$t.js; done > shout/log-tests.txt 2>&1
TAG=c timeout 500 node dev/tests/shape_shots.js > shout/log-shots.txt 2>&1
