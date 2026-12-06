# 使い方（リポジトリの一番上で）: python3 dev/tools/normalize_type.py style_host.css host_config.js ...
# CSS は作る側の部品の行だけ（AREA）、JS は style= の中の固定の大きさ・太さだけを直す。プレビュー（cqh・clamp・vw）と${}で決める物は触らない。
# 作る側の画面の文字の大きさ・太さを、決まり（12/14/16/20px・400/500）に元の行で直す
import re, sys
AREA = re.compile(r"#sound-library|#rp-mode-detail|\.mode-segmented|\.config-label|\.sm-pc-btn|#dash-set|#public-set|\.pub-|#creator-view|#cp-|\.cp-|#cm-|\.cm-|#creator-|\.rp-|#rp-|\.rule-|select-type|main-menu|saved-items|public-set|sound-library|#ps-|\.ps-|#cs-|\.cs-|\.choice-|\.sort-|\.multi-|\.assoc-|\.ts-|\.qc-|config-|#pbq-|\.pbq-|#ng-|#tp-guide|\.tpg-|#qimg-inline|\.qimg-|#dash-|\.dash-|#gametype-solo|#multi-mode-seg|\.type-group|\.type-select|\.sl-|#sl-")
SKIP = re.compile(r"monitor-preview|#creator-preview|\.q-area|player|viewer|\.pbv|\.pbp|#host-control-view|studio|\.hc-")
def tok(px):
    # 小さい文字（12px）は、札・区切りの見出しなど決まった部品だけ（style_app.css で指定）。それ以外の小さな値は 14px にそろえる
    if px <= 15.2: return 'var(--fs-sm)'
    if px <= 17.6: return 'var(--fs-md)'
    if px <= 22.4: return 'var(--fs-lg)'
    return None
def fix_size(m):
    v, u = float(m.group(2)), m.group(3)
    if u == 'em' and not (0.75 <= v <= 1.1): return m.group(0)   # アイコンなど、親に対する大きさで決めている物はそのまま
    px = v * 16 if u == 'rem' else v
    t = tok(px)
    return m.group(1) + t if t else m.group(0)
SIZE = re.compile(r"(font-size:\s*)(\d*\.?\d+)(rem|px|em)\b")
WEIGHT = re.compile(r"(font-weight:\s*)(bold|bolder|500|600|700|800|900)\b")
def fix_decl(body):
    n0 = body
    body = SIZE.sub(fix_size, body)
    # 太字は外す（400）。500 は見出し・主役・選んでいる物だけ（style_app.css で指定）
    body = WEIGHT.sub(lambda m: m.group(1) + '400', body)
    return body, body != n0
def css(path):
    s = open(path).read(); out = []; i = 0; changed = 0
    # walk blocks: find "{", the selector is text since last "}" or ";" at depth; handle @media by recursion-less scan
    pos = 0
    res = []
    stack = []
    sel_start = 0
    while pos < len(s):
        c = s[pos]
        if s.startswith('/*', pos):
            e = s.index('*/', pos) + 2; pos = e; continue
        if c == '{':
            sel = s[sel_start:pos].strip()
            stack.append(sel); pos += 1; body_start = pos
            # find end of this block if it has no nested braces
            j = pos; depth = 0; nested = False
            while j < len(s):
                if s.startswith('/*', j): j = s.index('*/', j) + 2; continue
                if s[j] == '{': nested = True; break
                if s[j] == '}': break
                j += 1
            if not nested:
                body = s[pos:j]
                if AREA.search(sel) and not SKIP.search(sel) and not sel.startswith('@'):
                    nb, ch = fix_decl(body)
                    if ch: s = s[:pos] + nb + s[j:]; j = pos + len(nb); changed += 1
                pos = j + 1; stack.pop(); sel_start = pos; continue
            sel_start = pos; continue
        if c == '}':
            if stack: stack.pop()
            pos += 1; sel_start = pos; continue
        pos += 1
    open(path, 'w').write(s); return changed
def js(path, line_skip=re.compile(r"cqh|cqw|clamp\(|vw|vh|min\(|max\(|\$\{[^}]*(size|Size|font|Font|weight|Weight)")):
    lines = open(path).read().split('\n'); changed = 0
    for k, l in enumerate(lines):
        if 'font-' not in l or line_skip.search(l): continue
        nl, ch = fix_decl(l)
        if ch: lines[k] = nl; changed += 1
    open(path, 'w').write('\n'.join(lines)); return changed
if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(p, css(p) if p.endswith('.css') else js(p))
