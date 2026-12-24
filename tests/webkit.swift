// The engine of Safari, without a window anyone sees: opens index.html and runs tests/in-page.js in it.
//   swiftc -O tests/webkit.swift -o /tmp/webkit && /tmp/webkit . [sample.svg ...]
import AppKit
import WebKit

let root = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
var samples: [String: String] = [:]
for f in CommandLine.arguments.dropFirst(2) { samples[URL(fileURLWithPath: f).deletingPathExtension().lastPathComponent] = try! String(contentsOfFile: f, encoding: .utf8) }

final class Page: NSObject, WKNavigationDelegate {
  let view: WKWebView, window: NSWindow
  override init() {
    let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.mediaTypesRequiringUserActionForPlayback = []
    view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1000, height: 800), configuration: c)
    window = NSWindow(contentRect: NSRect(x: -9000, y: -9000, width: 1000, height: 800), styleMask: .borderless, backing: .buffered, defer: false)
    super.init(); window.contentView = view; window.orderBack(nil); view.navigationDelegate = self
    view.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
  }
  func webView(_ v: WKWebView, didFinish n: WKNavigation!) {
    Task { @MainActor in
      do {
        _ = try await v.evaluateJavaScript(String(contentsOf: root.appendingPathComponent("tests/in-page.js"), encoding: .utf8) + ";0")
        let r = try await v.callAsyncJavaScript("return JSON.stringify({ agent: navigator.userAgent, encoder: typeof VideoEncoder, results: await checkLoopjar(samples) })", arguments: ["samples": samples], in: nil, contentWorld: .page)
        print(r as? String ?? "{}"); exit(0)
      } catch { print("{\"error\":\"\(String(describing: error).replacingOccurrences(of: "\"", with: "'").replacingOccurrences(of: "\n", with: " "))\"}"); exit(1) }
    }
  }
}
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let page = Page()
DispatchQueue.main.asyncAfter(deadline: .now() + 280) { print("{\"error\":\"took too long\"}"); exit(1) }
app.run()
