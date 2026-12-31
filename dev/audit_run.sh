for t in flow_grab scene_match rule_card ui_guard judge_sound slide_flow preview_real; do echo "== $t"; timeout 900 node dev/tests/$t.js; echo "exit $?"; done
