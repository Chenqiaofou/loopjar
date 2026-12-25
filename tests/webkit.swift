// The engine of Safari, without a window anyone sees: opens index.html and runs tests/in-page.js in it.
//   swiftc -O tests/webkit.swift -o /tmp/webkit && /tmp/webkit . sample.svg ...
// FIRST: a script to run before that. LIMIT: after so many seconds it stops and says how far it came.
import AppKit
import WebKit

let root = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL, env = ProcessInfo.processInfo.environment
var samples: [String: String] = [:]
for f in CommandLine.arguments.dropFirst(2) { samples[URL(fileURLWithPath: f).deletingPathExtension().lastPathComponent] = try! String(contentsOfFile: f, encoding: .utf8) }

func finish(_ d: [String: Any], _ code: Int32) -> Never {
  print(String(data: try! JSONSerialization.data(withJSONObject: d), encoding: .utf8)!); fflush(stdout); exit(code)
}
final class Page: NSObject, WKNavigationDelegate {
  let view: WKWebView, window: NSWindow; var step = "the page does not open"
  override init() {
    let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.mediaTypesRequiringUserActionForPlayback = []
    view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1000, height: 800), configuration: c)
    window = NSWindow(contentRect: NSRect(x: -9000, y: -9000, width: 1000, height: 800), styleMask: .borderless, backing: .buffered, defer: false)
    super.init(); window.contentView = view; window.orderBack(nil); view.navigationDelegate = self
    view.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
  }
  func webView(_ v: WKWebView, didFinish n: WKNavigation!) {
    step = "the page is open"
    Task { @MainActor in
      do {
        if let first = env["FIRST"] { _ = try await v.evaluateJavaScript(first + ";0") }
        _ = try await v.evaluateJavaScript(String(contentsOf: root.appendingPathComponent("tests/in-page.js"), encoding: .utf8) + ";0")
        step = "the checks are running"
        let r = try await v.callAsyncJavaScript("return JSON.stringify({ agent: navigator.userAgent, encoder: typeof VideoEncoder, facts: typeof browserFacts === 'function' ? await browserFacts() : [], results: await checkLoopjar({ goldfish: null, ...samples }) })", arguments: ["samples": samples], in: nil, contentWorld: .page)
        print(r as? String ?? "{}"); fflush(stdout); exit(0)
      } catch { finish(["error": String(describing: error)], 1) }
    }
  }
  func webViewWebContentProcessDidTerminate(_ v: WKWebView) { finish(["error": "the page crashed (\(step))"], 1) }
  func tooLong() {
    // a page that is busy for ever cannot answer either
    DispatchQueue.main.asyncAfter(deadline: .now() + 10) { finish(["error": "took too long: \(self.step), and it does not answer any more"], 1) }
    view.evaluateJavaScript("typeof whereIsIt === 'function' ? whereIsIt() : ''") { r, _ in finish(["error": "took too long: \(self.step)", "where": r as? String ?? ""], 1) }
  }
}
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let page = Page()
DispatchQueue.main.asyncAfter(deadline: .now() + (Double(env["LIMIT"] ?? "") ?? 280)) { page.tooLong() }
app.run()
