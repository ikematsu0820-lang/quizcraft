#!/usr/bin/env bash
# Claude Code の Stop フック（.claude/settings.json）— 作業を終える前に、決まりの見張りを2つ動かす。
#   どちらかが失敗したら、終わらせずに直させる（言われなくても DESIGN.md の決まりに戻らないように）。
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
out=$( { node dev/tests/style_guard.js; node dev/tests/ui_guard.js; } 2>&1 )
if echo "$out" | grep -q "^ERR "; then
  echo "決まりの見張りが失敗しました。終える前に直してください（上限を上げて逃げない）:" >&2
  echo "$out" | grep -A9 "^ERR " | head -40 >&2
  exit 2
fi
exit 0
