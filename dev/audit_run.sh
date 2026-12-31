for t in flow_grab pc_panel49; do echo "== $t"; timeout 900 node dev/tests/$t.js; echo "exit $?"; done
