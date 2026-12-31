for k in a b; do ONLY="num_group,slideshow" node dev/tests/scene_match.js 2>&1 | grep "^NG\|^scene" & done
node dev/tests/scene_match.js; wait
