import UIKit
import WebKit
// 作業用: ホーム画面から開いた時と同じ形の WKWebView。FULL=1 は時計の所まで広げ、ページは時計の下から始まる（流れた中身が時計の所に透ける形）
@main class A: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds); window!.rootViewController = V(); window!.makeKeyAndVisible(); return true
  }
}
class V: UIViewController {
  let w = WKWebView(frame: .zero); let full = ProcessInfo.processInfo.environment["FULL"] == "1"
  override func viewDidLoad() {
    super.viewDidLoad(); view.backgroundColor = .black; view.addSubview(w); w.isInspectable = true
    w.load(URLRequest(url: URL(string: ProcessInfo.processInfo.environment["PAGE"] ?? "http://127.0.0.1:8765/ios.html")!))
  }
  override func viewDidLayoutSubviews() {
    let t = view.safeAreaInsets.top
    if full, #available(iOS 26.0, *) { w.frame = view.bounds; w.obscuredContentInsets = UIEdgeInsets(top: t, left: 0, bottom: 0, right: 0) }
    else { w.frame = CGRect(x: 0, y: t, width: view.bounds.width, height: view.bounds.height - t) }
  }
  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}
