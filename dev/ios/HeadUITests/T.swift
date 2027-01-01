import XCTest
final class T: XCTestCase {
  let out = ProcessInfo.processInfo.environment["OUT"] ?? "/tmp/iosout"
  var app = XCUIApplication(); var ch = "a"; var lines: [String] = []
  @discardableResult func js(_ s: String) -> String {
    var r = URLRequest(url: URL(string: "http://127.0.0.1:8765/run?\(ch)")!); r.httpMethod = "POST"; r.httpBody = s.data(using: .utf8); r.timeoutInterval = 40
    let e = expectation(description: "js"); var o = ""
    URLSession.shared.dataTask(with: r) { d, _, er in o = d.flatMap { String(data: $0, encoding: .utf8) } ?? "ERR \(String(describing: er))"; e.fulfill() }.resume()
    wait(for: [e], timeout: 45); return o
  }
  func shot(_ n: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(out)/\(n).png")) }
  func tap(_ s: String) { // s は "x,y"（ページの中の場所）
    let v = s.split(separator: ",").compactMap { Double($0) }; guard v.count == 2 else { lines.append("bad \(s)"); return }
    app.webViews.firstMatch.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: v[0], dy: v[1])).tap(); usleep(900_000)
  }
  func testAll() {
    continueAfterFailure = true
    for c in ["b", "a"] {
      ch = c; app = XCUIApplication(bundleIdentifier: "qc.head.HeadHost"); app.launchEnvironment["PAGE"] = c == "b" ? "http://127.0.0.1:8765/before/ios.html" : "http://127.0.0.1:8765/ios.html"
      app.launch(); js("return 1")
      js("App.State.currentShowId='S'; const d={}; App.Themes.apply(d,'classic'); const mk=q=>({type:'choice',q,c:['石狩川','信濃川','利根川','天塩川'],correct:[1],correctIndex:1,design:d,layout:'standard',align:'center'}); await db.ref('saved_sets/S/k').set({title:'年末クイズ',config:{mode:'normal'},questions:[mk('一番長い川は？'),mk('一番短い川は？')]}); await App.Creator.loadSet('k',(await db.ref('saved_sets/S/k').once('value')).val()); await new Promise(r=>setTimeout(r,800)); return 1")
      let on = "return String(!!document.querySelector('#pv-ov:not(.sh-out)'))"
      for role in ["monitor", "player"] {
        let op = "if(!document.querySelector('#pv-ov:not(.sh-out)')) App.Preview.open(); document.querySelector('#pv-ov [data-role=\"\(role)\"]').click(); await new Promise(r=>setTimeout(r,1500)); "
        let st = "const s=document.querySelector('#pv-ov .pv-\(role)').getBoundingClientRect(); "
        js(op + "return 1"); shot("\(c)-\(role)-1")
        tap(js(st + "return (s.left+s.width/2)+','+(s.top+s.height/2)")); lines.append("\(c) \(role) 枠の中 → 開いている=\(js(on))")
        js(op + "return 1")
        tap(js(st + (role == "monitor" ? "return (s.left+s.width/2)+','+(s.top-60)" : "return (s.left/2)+','+(s.top+s.height/2)"))); lines.append("\(c) \(role) 枠の周り → 開いている=\(js(on))"); shot("\(c)-\(role)-2")
        js("App.Preview.close(); await new Promise(r=>setTimeout(r,500)); return 1")
      }
      js("App.Dialog.confirm('試し'); await new Promise(r=>setTimeout(r,900)); return 1"); shot("\(c)-dialog-1")
      tap("190,120"); lines.append("\(c) ふつうの窓の外側 → 開いている=\(js("return String(!!document.querySelector('.qd-ov:not(.sh-out)'))"))"); shot("\(c)-dialog-2")
      app.terminate()
    }
    try? lines.joined(separator: "\n").write(toFile: "\(out)/result.txt", atomically: true, encoding: .utf8)
  }
}
