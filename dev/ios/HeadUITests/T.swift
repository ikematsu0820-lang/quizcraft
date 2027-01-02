import XCTest
final class T: XCTestCase {
  let out = ProcessInfo.processInfo.environment["OUT"] ?? "/tmp/iosout"
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  var app = XCUIApplication(); var ch = "a"; var lines: [String] = [] { didSet { try? lines.joined(separator: "\n").write(toFile: "\(out)/result.txt", atomically: true, encoding: .utf8) } }; var top: CGFloat = 59
  @discardableResult func js(_ s: String) -> String {
    var r = URLRequest(url: URL(string: "http://127.0.0.1:8765/run?\(ch)")!); r.httpMethod = "POST"; r.httpBody = s.data(using: .utf8); r.timeoutInterval = 40
    let e = expectation(description: "js"); var o = ""
    URLSession.shared.dataTask(with: r) { d, _, er in o = d.flatMap { String(data: $0, encoding: .utf8) } ?? "ERR \(String(describing: er))"; e.fulfill() }.resume()
    wait(for: [e], timeout: 45); return o
  }
  func shot(_ n: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(out)/\(n).png")) }
  func pt(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { sb.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)) }
  func drag(_ y0: CGFloat, _ y1: CGFloat, fast: Bool = false) {
    let w = UIScreen.main.bounds.width * 0.6
    if fast { pt(w, y0).press(forDuration: 0.01, thenDragTo: pt(w, y1), withVelocity: 2500, thenHoldForDuration: 0) }
    else { pt(w, y0).press(forDuration: 0.03, thenDragTo: pt(w, y1), withVelocity: 700, thenHoldForDuration: 0.1) }
  }
  func rec(_ t: String, _ head: String, _ body: String, _ act: () -> Void) {
    js("window.__L=()=>{const q=s=>[...document.querySelectorAll(s)].find(e=>e.getClientRects().length), h=q('\(head)'), b=q('\(body)'); return {h:h?h.getBoundingClientRect().top-visualViewport.offsetTop:-999,c:b?b.getBoundingClientRect().top:-999,w:scrollY}}; window.__fr=[]; window.__on=true; const f=()=>{ if(!window.__on) return; window.__fr.push(__L()); requestAnimationFrame(f); }; requestAnimationFrame(f); return 1")
    act(); usleep(900_000)
    let r = js("window.__on=false; const s=k=>{const v=window.__fr.map(f=>f[k]); return Math.round(Math.min(...v)*10)/10+'〜'+Math.round(Math.max(...v)*10)/10}; return 'コマ'+window.__fr.length+' 見出し '+s('h')+' 中身 '+s('c')+' ページ '+s('w')")
    lines.append("\(ch) \(t): \(r)")
  }
  let SEED = """
  App.State.currentShowId='S'; window.__qcShowRuleScreen=false;
  const H=['意各危記義況近決月見険語式識次者十称状正性制前相象地庁的伝踏同廃分名有用録','最上定猛','以温気高暑年','日'];
  const mk=i=>({type:'assoc_oral',q:'漢字から推測される単語は？',c:H,correct:['酷暑日'],commentary:'2007年に「猛暑日」が制定される以前までは最高気温35℃以上と同義で用いられていたが、のちに廃語となっていた。しかし近年、各地で記録的な高温が相次ぎ、「猛暑日」だけでは暑さの危険性を十分に伝えきれない状況となったため、2026年4月17日、気象庁がホームページでのアンケートや有識者の意見を踏まえ、最高気温40℃以上の日の正式な名称として「酷暑日」に決定した。'});
  App._creatorFrom='saved-items-view';
  """
  func run(_ c: String, full: Bool) {
    ch = c; app = XCUIApplication(bundleIdentifier: "qc.head.HeadHost"); app.launchEnvironment["PAGE"] = c == "b" ? "http://127.0.0.1:8765/before/ios.html" : "http://127.0.0.1:8765/ios.html"; app.launchEnvironment["FULL"] = full ? "1" : "0"
    app.launch(); js("return 1"); let H = UIScreen.main.bounds.height, k = full ? "full-\(c)" : c
    let ih = js("await new Promise(r=>setTimeout(r,900)); const e=document.createElement('div'); e.style.cssText='position:fixed;inset:0;visibility:hidden'; document.body.append(e); const h=e.getBoundingClientRect().height; e.remove(); return JSON.stringify([h,innerHeight,visualViewport.height,screen.height])"); lines.append("\(k) 大きさ \(ih)")
    if let n = Double(ih.dropFirst().split(separator: ",").first ?? "") { top = H - CGFloat(n) }
    js(SEED + "App.Creator.loadSet('L',{title:'漢字連想',createdAt:1,config:{mode:'normal'},questions:Array.from({length:8},(_,i)=>mk(i))}); await new Promise(r=>setTimeout(r,1200)); return 1")
    let L = (".cs-head", ".cs-cards"), E = ("#cm-edit-head", "#creator-editor-wrap")
    shot("\(k)-list-1")
    rec("\(k) 一覧 上へ", L.0, L.1) { drag(H*0.6, H*0.5) }; shot("\(k)-list-2")
    rec("\(k) 一覧 はじく", L.0, L.1) { drag(H*0.75, H*0.3, fast: true) }
    rec("\(k) 一覧 見出しを引く", L.0, L.1) { drag(top + 28, H*0.5) }
    js("const b=document.querySelector('#cs-screen .cs-body'); if(b) b.scrollTop=0; scrollTo(0,0); return 1")
    rec("\(k) 一覧 一番上で下へ", L.0, L.1) { drag(H*0.35, H*0.7) }
    js("document.querySelector('#cs-screen .cs-card .cs-card-in').click(); await new Promise(r=>setTimeout(r,900)); return 1"); shot("\(k)-edit-1")
    rec("\(k) 書く画面 上へ", E.0, E.1) { drag(H*0.7, H*0.55) }; shot("\(k)-edit-2")
    rec("\(k) 書く画面 はじく", E.0, E.1) { drag(H*0.75, H*0.3, fast: true) }; shot("\(k)-edit-3")
    rec("\(k) 書く画面 一番下で上へ", E.0, E.1) { drag(H*0.7, H*0.35) }
    rec("\(k) 書く画面 下へ", E.0, E.1) { drag(H*0.3, H*0.75) }
    rec("\(k) 書く画面 一番上で下へ", E.0, E.1) { drag(H*0.3, H*0.75) }
    rec("\(k) 書く画面 見出しを引く", E.0, E.1) { drag(top + 36, H*0.5) }
    js("const b=document.getElementById('cm-edit-body'); if(b) b.scrollTop=99999; scrollTo(0,99999); return 1")
    rec("\(k) 書く画面 見出しを押す", E.0, E.1) { pt(125, top + 36).tap(); usleep(800_000) }
    if full { js("scrollTo(0,0); return 1"); rec("\(k) 書く画面 見出しを上へ引く", E.0, E.1) { drag(top + 36, 5) }; shot("\(k)-head-up") }
    if full { app.terminate(); return }
    // シート
    for s in ["rules", "design"] {
      js("App.CreatorMobile.openSheet('\(s)'); await new Promise(r=>setTimeout(r,700)); document.querySelectorAll('#cm-sheet .fold-h, #cm-sheet [aria-expanded=false]').forEach(e=>e.click()); await new Promise(r=>setTimeout(r,500)); return 1")
      rec("\(k) シート\(s) 上へ", ".cm-sheet-head", "#cm-sheet-body > *") { drag(H*0.8, H*0.55) }
      js("[...document.querySelectorAll('#cm-sheet, #cm-sheet *')].forEach(e=>{ if(/auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop=99999; }); return 1")
      rec("\(k) シート\(s) 一番下で上へ", ".cm-sheet-head", "#cm-sheet-body > *") { drag(H*0.85, H*0.5) }; shot("\(k)-sheet-\(s)")
      js("App.CreatorMobile.closeSheet(); return 1")
    }
    // キーボード: 書く画面の問題文（カウントアップは欄に直に書く）・一問一答の正解
    js("document.querySelector('#cm-back-btn').click(); await new Promise(r=>setTimeout(r,900)); App.Creator.hasUnsavedWork=()=>false; App.Ui.showView('select-type-view'); await new Promise(r=>setTimeout(r,600)); document.querySelector('.type-select-card[data-type=card_sum]').click(); await new Promise(r=>setTimeout(r,1000)); return 1")
    for (n, q, h) in [("カウントアップの問題文", "#question-text", "#cm-edit-head"), ("一問一答の正解", "#cs-screen .cs-a", ".cs-ehead")] {
      if n.hasPrefix("一問") { js("App.Ui.showView('select-type-view'); await new Promise(r=>setTimeout(r,600)); document.querySelector('.type-select-card[data-type=free]').click(); await new Promise(r=>setTimeout(r,1000)); return 1") }
      let y = js("const r=document.querySelector('\(q)').getBoundingClientRect(); return String(r.top+r.height/2)")
      rec("\(k) \(n) キーボードを出す", h, q) { pt(120, top + CGFloat(Double(y) ?? 100)).tap(); sleep(3) }
      lines.append("\(k) \(n) 押した後: " + js("const a=document.activeElement,v=visualViewport; return JSON.stringify([a.tagName,a.id||a.className,v.height,v.offsetTop,scrollY])") + " キーボード \(app.keyboards.count)")
      if js("return String(document.activeElement===document.body)").contains("true") { let f = app.webViews.textViews.count > 0 ? app.webViews.textViews.firstMatch : app.webViews.textFields.firstMatch; if f.exists { f.tap(); sleep(3) }
        lines.append("\(k) \(n) もう一度: " + js("const a=document.activeElement,v=visualViewport; return JSON.stringify([a.tagName,a.id||a.className,v.height,v.offsetTop,scrollY])") + " キーボード \(app.keyboards.count)") }
      shot("\(k)-kb-\(q == "#question-text" ? 1 : 2)")
      rec("\(k) \(n) 出したまま上へ", h, q) { drag(H*0.45, H*0.25) }; shot("\(k)-kb-\(q == "#question-text" ? 1 : 2)b")
      lines.append("\(k) \(n): " + js("const a=document.activeElement,r=a.getBoundingClientRect(),v=visualViewport,h=document.querySelector('\(h)').getBoundingClientRect(); return JSON.stringify({act:a.id||a.className,field:[Math.round(r.top-v.offsetTop),Math.round(r.bottom-v.offsetTop)],head:[Math.round(h.top-v.offsetTop),Math.round(h.bottom-v.offsetTop)],vv:[Math.round(v.height),Math.round(v.offsetTop)],cls:document.body.className})"))
      js("document.activeElement.blur(); await new Promise(r=>setTimeout(r,1200)); return 1"); shot("\(k)-kb-\(q == "#question-text" ? 1 : 2)c")
      lines.append("\(k) \(n) 閉じた後: " + js("const v=visualViewport,V=document.getElementById('creator-view').getBoundingClientRect(),h=document.querySelector('\(h)').getBoundingClientRect(); return JSON.stringify({view:[V.top,V.height],head:h.top,vv:[v.height,v.offsetTop],y:scrollY,cls:document.body.className})"))
    }
    app.terminate()
  }
  func testAll() {
    continueAfterFailure = true
    run("a", full: true); run("a", full: false)
    lines.append("終わり")
  }
}
