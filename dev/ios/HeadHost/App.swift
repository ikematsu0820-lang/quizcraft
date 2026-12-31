import UIKit
import WebKit
// 作業用: ホーム画面から開いた時と同じ形（時計の帯の下から画面の下の端まで）の WKWebView
@main class A: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds); window!.rootViewController = V(); window!.makeKeyAndVisible(); return true
  }
}
class V: UIViewController {
  let w = WKWebView(frame: .zero)
  override func viewDidLoad() {
    super.viewDidLoad(); view.backgroundColor = .black; view.addSubview(w); w.isInspectable = true
    w.load(URLRequest(url: URL(string: ProcessInfo.processInfo.environment["PAGE"] ?? "http://127.0.0.1:8765/ios.html")!))
  }
  override func viewDidLayoutSubviews() { let t = view.safeAreaInsets.top; w.frame = CGRect(x: 0, y: t, width: view.bounds.width, height: view.bounds.height - t) }
  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}
