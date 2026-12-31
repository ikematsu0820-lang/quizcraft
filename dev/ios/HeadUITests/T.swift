import XCTest
final class T: XCTestCase {
  let out = ProcessInfo.processInfo.environment["OUT"] ?? "/tmp/iosout"
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  @discardableResult func js(_ s: String) -> String {
    var r = URLRequest(url: URL(string: "http://127.0.0.1:8765/run?\(ch)")!); r.httpMethod = "POST"; r.httpBody = s.data(using: .utf8); r.timeoutInterval = 40
    let e = expectation(description: "js"); var o = ""
    URLSession.shared.dataTask(with: r) { d, _, er in o = d.flatMap { String(data: $0, encoding: .utf8) } ?? "ERR \(String(describing: er))"; e.fulfill() }.resume()
    wait(for: [e], timeout: 45); return o
  }
  func shot(_ n: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(out)/\(n).png")) }
  func dump(_ n: String, _ a: XCUIApplication) { try? a.debugDescription.write(toFile: "\(out)/\(n).txt", atomically: true, encoding: .utf8) }
  func pt(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { sb.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)) }
  func drag(_ y0: CGFloat, _ y1: CGFloat, fast: Bool = false) {
    let w = UIScreen.main.bounds.width / 2
    if fast { pt(w, y0).press(forDuration: 0.01, thenDragTo: pt(w, y1), withVelocity: 2500, thenHoldForDuration: 0) }
    else { pt(w, y0).press(forDuration: 0.03, thenDragTo: pt(w, y1), withVelocity: 700, thenHoldForDuration: 0.1) }
  }
  static let METRIC = """
  const st=document.createElement('div'); st.style.cssText='position:fixed;left:0;top:0;width:1px;visibility:hidden;'; document.body.appendChild(st);
  const m={}; for(const u of ['100vh','100dvh','100svh','100lvh','100%','env(safe-area-inset-top)','env(safe-area-inset-bottom)']){ st.style.height=u; m[u]=+st.getBoundingClientRect().height.toFixed(1);} st.style.height='auto'; st.style.bottom='0'; m.fixedInset=st.getBoundingClientRect().height; st.remove();
  const de=document.documentElement; const v=[...document.querySelectorAll('.view:not(.hidden)')][0];
  return {inner:innerHeight,outer:outerHeight,screen:screen.height,vv:visualViewport.height,client:de.clientHeight,scrollH:de.scrollHeight,bodyH:document.body.getBoundingClientRect().height,view:v&&[v.id,v.getBoundingClientRect().height,getComputedStyle(v).minHeight,getComputedStyle(v).boxSizing,getComputedStyle(v).padding],standalone:matchMedia('(display-mode: standalone)').matches,nav:navigator.standalone,ua:navigator.userAgent,m};
  """
  var app = XCUIApplication(); var ch = "a"
  func rec(_ t: String, _ id: String, _ act: () -> Void) {
    js("window.__fr=[]; window.__on=true; const f=()=>{ if(!window.__on) return; window.__fr.push(__look('\(id)')); requestAnimationFrame(f); }; requestAnimationFrame(f); return 1")
    act(); usleep(1_000_000)
    js("/* \(t) */ window.__on=false; const s=k=>{const v=window.__fr.map(f=>f[k]); return [Math.min(...v),Math.max(...v),v[v.length-1]]}; return {n:window.__fr.length,h:s('h'),c:s('c'),low:s('low'),win:s('win')}")
  }
  func one(_ c: String) {
    ch = c; app = XCUIApplication(bundleIdentifier: "qc.head.HeadHost"); app.launchEnvironment["PAGE"] = c == "b" ? "http://127.0.0.1:8765/before/ios.html" : "http://127.0.0.1:8765/ios.html"
    app.launch(); js("return 1")
    let H = UIScreen.main.bounds.height
    js("__seed(true); return 1")
    let views: [(String, String, String)] = [("type", "select-type-view", "App.Ui.showView('select-type-view')"), ("saved", "saved-items-view", "App.Dashboard.openSavedItems()"), ("public", "public-sets-view", "App.PublicSets.open()")]
    for (k, id, open) in views {
      js("\(open); await new Promise(r=>setTimeout(r,900)); return 1"); let t = "\(c)-\(k)"
      js("/* \(t) metric */ \(T.METRIC)"); shot("\(t)-1")
      rec("\(t) down at top", id) { drag(H*0.35, H*0.75) }
      rec("\(t) up", id) { drag(H*0.8, H*0.45) }
      rec("\(t) flick", id) { drag(H*0.8, H*0.3, fast: true) }
      rec("\(t) head", id) { drag(110, H*0.5) }
      if k != "type" {
        js("const b=document.querySelector('#\(id) > .view-body'); if(b) b.scrollTop=99999; else { const l=document.querySelector('#\(id) .scroll-list'); if(l) l.scrollTop=99999; scrollTo(0,99999);} return 1"); shot("\(t)-2")
        rec("\(t) up at bottom", id) { drag(H*0.8, H*0.4) }
        rec("\(t) clock tap", id) { pt(60, 28).tap() }
      }
      if k == "public" {
        js("const b=document.querySelector('#\(id) > .view-body'); if(b) b.scrollTop=0; scrollTo(0,0); return 1")
        let q = js("const r=document.getElementById('public-set-search').getBoundingClientRect(); return String(r.top+r.height/2)")
        rec("\(t) keyboard", id) { pt(150, 62 + CGFloat(Double(q) ?? 150)).tap(); sleep(2) }
        shot("\(t)-kb"); js("/* \(t) kb */ return {vv:visualViewport.height,off:visualViewport.offsetTop,inner:innerHeight,act:document.activeElement.id,look:__look('\(id)')}")
        rec("\(t) drag with keyboard", id) { drag(H*0.45, H*0.25) }
        js("document.activeElement.blur(); await new Promise(r=>setTimeout(r,900)); return __look('\(id)')"); shot("\(t)-kb-off")
      }
    }
    app.terminate()
  }
  // 画面を移る時に、描く動きが止まらないか
  func hop(_ c: String) {
    ch = c; app = XCUIApplication(bundleIdentifier: "qc.head.HeadHost"); app.launchEnvironment["PAGE"] = c == "b" ? "http://127.0.0.1:8765/before/ios.html" : "http://127.0.0.1:8765/ios.html"
    app.launch(); js("return 1"); js("__seed(true); return 1"); let H = UIScreen.main.bounds.height
    let v: [(String, String)] = [("type", "App.Ui.showView('select-type-view')"), ("saved", "App.Dashboard.openSavedItems()"), ("menu", "App.Dashboard.enter()"), ("type", "App.Ui.showView('select-type-view')"), ("menu", "App.Dashboard.enter()"), ("public", "App.PublicSets.open()")]
    for r in 0..<4 { for (k, open) in v {
      js("/* \(c) \(r) \(k) */ const t0=performance.now(); let p=t0, g=0, n=0, first=0; \(open); await new Promise(res=>{ const f=()=>{ const t=performance.now(); if(!first) first=t-t0; g=Math.max(g,t-p); p=t; n++; t-t0>1000?res():requestAnimationFrame(f)}; requestAnimationFrame(f); setTimeout(res,5000)}); return {n,first:Math.round(first),maxGap:Math.round(g),took:Math.round(performance.now()-t0)}")
      let vis = js("return [...document.querySelectorAll('.view:not(.hidden)')].map(x=>x.id).join()")
      if r % 2 == 0 { shot("\(c)-\(r)-\(k)-\(vis.prefix(6))") }
      if r % 2 == 0 { drag(110, H*0.5) } else { drag(H*0.75, H*0.4, fast: true) }
    } }
    app.terminate()
  }
  func tapHead() {
    ch = "a"; app = XCUIApplication(bundleIdentifier: "qc.head.HeadHost"); app.launchEnvironment["PAGE"] = "http://127.0.0.1:8765/ios.html"
    app.launch(); js("return 1"); js("__seed(true); return 1"); let H = UIScreen.main.bounds.height
    for (k, id, open) in [("saved", "saved-items-view", "App.Dashboard.openSavedItems()"), ("public", "public-sets-view", "App.PublicSets.open()"), ("sound", "sound-library-view", "document.getElementById('menu-btn-sound-library').click()")] {
      js("\(open); await new Promise(r=>setTimeout(r,900)); return 1")
      js("document.querySelector('#\(id) > .view-body').scrollTop=900; return 1"); shot("tap-\(k)-1")
      rec("tap \(k) head", id) { pt(110, 62 + 41).tap(); usleep(700_000) }; shot("tap-\(k)-2")
      rec("tap \(k) while moving", id) { drag(H*0.8, H*0.3, fast: true); pt(110, 62 + 41).tap(); sleep(1) }
      js("document.querySelector('#\(id) > .view-body').scrollTop=900; return 1")
      rec("tap \(k) clock", id) { pt(60, 28).tap() }
    }
    app.terminate()
  }
  func testAll() { continueAfterFailure = true; tapHead() }
}
