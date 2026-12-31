for t in flow_grab; do echo "== $t"; timeout 900 node dev/tests/$t.js; echo "exit $?"; done
