import XCTest
final class T: XCTestCase {
  let out = ProcessInfo.processInfo.environment["OUT"] ?? "/tmp/iosout"
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
  let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  @discardableResult func js(_ s: String) -> String {
    var r = URLRequest(url: URL(string: "http://127.0.0.1:8765/run")!); r.httpMethod = "POST"; r.httpBody = s.data(using: .utf8); r.timeoutInterval = 40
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
  func measure(_ tag: String) {
    let H = UIScreen.main.bounds.height
    let views: [(String, String, String)] = [
      ("menu", "host-main-menu-view", "App.Dashboard.enter()"), ("type", "select-type-view", "App.Ui.showView('select-type-view')"),
      ("saved", "saved-items-view", "App.Dashboard.openSavedItems()"), ("public", "public-sets-view", "App.PublicSets.open()"), ("sound", "sound-library-view", "document.getElementById('menu-btn-sound-library').click()")]
    for many in [false, true] {
      js("__seed(\(many)); return 1")
      for (k, id, open) in views {
        js("\(open); await new Promise(r=>setTimeout(r,1000)); return 1")
        let t = "\(tag)-\(k)\(many ? "-many" : "")"
        js("/* \(t) */ \(T.METRIC)")
        shot("\(t)-1")
        for (n, a, b, f) in [("up", H*0.75, H*0.45, false), ("flick", H*0.75, H*0.4, true), ("down", H*0.4, H*0.8, false), ("downflick", H*0.4, H*0.8, true), ("head", CGFloat(120), H*0.5, false)] {
          js("window.__fr=[]; window.__on=true; const f=()=>{ if(!window.__on) return; window.__fr.push(__look('\(id)')); requestAnimationFrame(f); }; requestAnimationFrame(f); return 1")
          drag(a, b, fast: f); usleep(900_000)
          js("/* \(t) \(n) */ window.__on=false; const s=k=>{const v=window.__fr.map(f=>f[k]); return [Math.min(...v),Math.max(...v),v[v.length-1]]}; return {n:window.__fr.length,h:s('h'),c:s('c'),low:s('low'),win:s('win')}")
        }
        for _ in 0..<(many ? 14 : 2) { drag(H*0.8, H*0.25, fast: true) }
        usleep(1_200_000); js("/* \(t) end */ return __look('\(id)')"); shot("\(t)-2")
      }
    }
  }
  func tapAny(_ a: XCUIApplication, _ names: [String], _ wait: TimeInterval = 4) -> Bool {
    let end = Date().addingTimeInterval(wait)
    repeat {
      for n in names {
        let q = a.descendants(matching: .any).matching(NSPredicate(format: "(label ==[c] %@ OR identifier ==[c] %@) AND (elementType == 9 OR elementType == 75 OR elementType == 48)", n, n))
        let e = q.firstMatch
        if e.exists && e.isHittable { e.tap(); return true }
      }
      usleep(300_000)
    } while Date() < end
    return false
  }
  func testAll() {
    continueAfterFailure = true
    safari.activate(); sleep(6); shot("0-safari")
    _ = tapAny(safari, ["Continue", "Not Now", "Close"], 2)
    js("return 1"); measure("tab")
    js("App.Ui.showView('select-type-view'); return 1")
    shot("1-safari"); dump("1-safari", safari)
    if !tapAny(safari, ["Share", "ShareButton"], 2) { let a = tapAny(safari, ["MoreMenuButton", "More", "Page Menu"], 3); sleep(1); shot("2-more"); dump("2-more", safari); print("more", a, tapAny(safari, ["Share", "Share…"], 3)) }
    sleep(3); shot("3-share"); dump("3-share", safari)
    var ok = tapAny(safari, ["Add to Home Screen"], 2)
    if !ok { _ = tapAny(safari, ["View More", "More"], 2); sleep(1); shot("3b"); dump("3b", safari); ok = tapAny(safari, ["Add to Home Screen"], 1) }
    if !ok { for _ in 0..<3 { drag(UIScreen.main.bounds.height*0.8, UIScreen.main.bounds.height*0.3); sleep(1); ok = tapAny(safari, ["Add to Home Screen"], 1); if ok { break } } }
    sleep(3); shot("4-add"); dump("4-add", safari)
    print("add", ok, tapAny(safari, ["Add"], 3)); sleep(4); shot("5-home"); dump("5-home", sb)
    let icon = sb.icons["QuizCraft"].firstMatch
    if !icon.isHittable { XCUIDevice.shared.press(.home); sleep(2); sb.swipeLeft(); sleep(2) }
    shot("6-home"); if icon.exists { icon.tap() }
    sleep(6); shot("7-app")
    js("return 1"); js("return 1"); measure("app")
  }
}
