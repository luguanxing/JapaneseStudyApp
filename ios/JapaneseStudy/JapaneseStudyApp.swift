import AVFoundation
import SwiftUI
import WebKit

/// 日语学习：打开先是首页（app/index.html），一个功能一个格子；现在只有「五十音学习」，点进去是五十音网页（app/gojuon.html）。
/// 网页版打开的也是这同一套页面。
/// 网页、笔顺、GENKI 原声和字体在构建时拷进 App 的 web/ 文件夹（见 copy_web.sh），手机不联网也能用。
@main
struct JapaneseStudyApp: App {
    init() {
        // 手机开着静音键也出声，和在 Safari 里用时一样
        try? AVAudioSession.sharedInstance().setCategory(.playback)
    }

    var body: some Scene {
        WindowGroup {
            WebPage().ignoresSafeArea() // 铺满全屏；刘海和底部横条的留白由网页自己留
        }
    }
}

struct WebPage: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = [] // 「播放」读完一个自动接着读下一个
        config.userContentController.addScriptMessageHandler(AppIconBridge(), contentWorld: .page, name: "appIcon")
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = true // 五十音页、设置里从屏幕左边往右滑，回到首页
        webView.allowsLinkPreview = false // 长按首页的格子不弹网页预览
        // 网页画出来之前先用网页的底色，深色模式下不会先闪一下白
        webView.isOpaque = false
        webView.backgroundColor = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(red: 0x17 / 255, green: 0x14 / 255, blue: 0x11 / 255, alpha: 1)
                : UIColor(red: 0xF7 / 255, green: 0xF3 / 255, blue: 0xEC / 255, alpha: 1)
        }
        if let home = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") {
            webView.loadFileURL(home, allowingReadAccessTo: home.deletingLastPathComponent())
        }
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        // App 里只显示自己的网页；外部链接（比如笔顺的 KanjiVG 署名）交给 Safari
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url, !url.isFileURL else { return decisionHandler(.allow) }
            openInSafari(url)
            decisionHandler(.cancel)
        }

        // target="_blank" 的链接走这里
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url { openInSafari(url) }
            return nil
        }

        // App 在后台放久了，系统可能把网页进程收掉；回来时重新载入，不会白屏
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.reload()
        }

        private func openInSafari(_ url: URL) {
            if url.scheme == "http" || url.scheme == "https" { UIApplication.shared.open(url) }
        }
    }
}

/// 设置里的「App 图标」：网页叫这里换主屏幕上的图标。网页里是 window.webkit.messageHandlers.appIcon：
///   postMessage({})              → 手机上现在用的哪个
///   postMessage({ set: "torii" }) → 换成它，换好了回答现在用的哪个；换不了就报错
/// 名字是 Info.plist 里 CFBundleAlternateIcons 登记的；"default" 是主图标（红底「あ」）。
/// 换的时候系统会弹一个框说图标换了，这是 iOS 定的
final class AppIconBridge: NSObject, WKScriptMessageHandlerWithReply {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let app = UIApplication.shared
        let current = { app.alternateIconName ?? "default" }
        guard let body = message.body as? [String: Any], let wanted = body["set"] as? String,
              wanted != current() else {
            return replyHandler(current(), nil)
        }
        guard app.supportsAlternateIcons else { return replyHandler(nil, "这台手机不能换图标") }
        app.setAlternateIconName(wanted == "default" ? nil : wanted) { error in
            DispatchQueue.main.async {
                if let error = error { replyHandler(nil, error.localizedDescription) } else { replyHandler(current(), nil) }
            }
        }
    }
}
