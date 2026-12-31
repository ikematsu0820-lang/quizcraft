(time timeout 500 node dev/tests/panel_shape.js) > shout/log-shape.txt 2>&1
for t in panel_size panel_say panel_cell form_pick panel_holes panel_flip panel_step_seg panel_drag panel_territory_grid pc_panel49 panel_paste_reopen panel_wrap_pc panel_title_click game_pop panel_rules panel_forms panel_write; do echo "== $t"; timeout 200 node dev/tests/$t.js; done > shout/log-tests.txt 2>&1
TAG=b timeout 500 node dev/tests/shape_shots.js > shout/log-shots.txt 2>&1
