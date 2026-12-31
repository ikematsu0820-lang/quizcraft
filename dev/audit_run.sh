for t in flow_grab flow_corners flow_quiz rule_card; do echo "== $t"; timeout 600 node dev/tests/$t.js; echo "exit $?"; done
