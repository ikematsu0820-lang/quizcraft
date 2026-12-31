for t in flow_grab flow_corners flow_quiz scene_match rule_card slide_flow; do echo "== $t"; timeout 900 node dev/tests/$t.js; echo "exit $?"; done
