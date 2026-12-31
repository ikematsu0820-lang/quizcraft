for t in flow_grab scene_match sample_rows ui_guard ox_labels; do echo "== $t"; timeout 900 node dev/tests/$t.js; echo "exit $?"; done
