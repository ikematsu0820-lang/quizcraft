for i in 1 2 3 4; do echo "== note $i"; timeout 200 node dev/tests/note_fit.js 2>&1 | tail -4; echo "== scene $i"; ONLY=num_group,rank_hb,choice timeout 200 node dev/tests/scene_match.js 2>&1 | tail -4; done > shout/log-tests.txt
echo > shout/log-shape.txt
