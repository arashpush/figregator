import Cocoa
import WebKit
import UserNotifications

final class DragStripView: NSView {
    override var mouseDownCanMoveWindow: Bool { true }
    override func mouseDown(with event: NSEvent) {
        window?.performDrag(with: event)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate, UNUserNotificationCenterDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var discoverWindow: NSWindow?
    private var discoverWebView: WKWebView?
    private var discoverAccountId: String?
    private var downloadWindow: NSWindow?
    private var downloadWebView: WKWebView?
    private var downloadTarget: (key: String, name: String, accountId: String)?
    private var downloadDestPath: String?
    private var activeDownload: WKDownload?
    private var downloadProgressTimer: Timer?
    private var downloadStartTime: Date?
    private var downloadStatusLabel: NSTextField?
    private var serverProcess: Process?
    private let port = 3456
    private var lastClipboardSeen: String = ""

    private var projectDir: String {
        if let envDir = ProcessInfo.processInfo.environment["FIGREGATOR_DIR"], !envDir.isEmpty {
            return envDir
        }
        if let plistDir = Bundle.main.object(forInfoDictionaryKey: "FigregatorProjectDir") as? String, !plistDir.isEmpty {
            return plistDir
        }
        return Bundle.main.bundleURL.deletingLastPathComponent().path
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        NSApp.appearance = NSAppearance(named: .darkAqua)
        setupMainMenu()
        setupWindow()
        startServerIfNeeded { [weak self] in
            DispatchQueue.main.async {
                guard let self = self else { return }
                let url = URL(string: "http://localhost:\(self.port)/")!
                self.webView.load(URLRequest(url: url))
            }
        }
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let proc = serverProcess, proc.isRunning {
            proc.terminate()
        }
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenu.addItem(NSMenuItem(title: "Reload", action: #selector(reloadWebView), keyEquivalent: "r"))
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(NSMenuItem(title: "Quit Figregator", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        appMenuItem.submenu = appMenu

        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(NSMenuItem(title: "Undo", action: Selector(("undo:")), keyEquivalent: "z"))
        editMenu.addItem(NSMenuItem(title: "Redo", action: Selector(("redo:")), keyEquivalent: "Z"))
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(NSMenuItem(title: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
        editMenu.addItem(NSMenuItem(title: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
        editMenu.addItem(NSMenuItem(title: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
        editMenu.addItem(NSMenuItem(title: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))
        editMenuItem.submenu = editMenu

        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(NSMenuItem(title: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))
        windowMenu.addItem(NSMenuItem(title: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w"))
        windowMenuItem.submenu = windowMenu

        NSApp.mainMenu = mainMenu
    }

    @objc private func reloadWebView() {
        webView.reload()
    }

    private func setupWindow() {
        let frame = NSRect(x: 0, y: 0, width: 1260, height: 820)
        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "Figregator"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isMovableByWindowBackground = true
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 820, height: 560)
        window.backgroundColor = NSColor(calibratedRed: 0.051, green: 0.051, blue: 0.059, alpha: 1.0)
        window.delegate = self
        window.center()

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.userContentController.add(self, name: "figregator")
        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.setValue(false, forKey: "drawsBackground")

        let dragStrip = DragStripView(frame: NSRect(x: 90, y: window.contentView!.bounds.height - 38, width: window.contentView!.bounds.width - 90, height: 38))
        dragStrip.autoresizingMask = [.width, .minYMargin]

        window.contentView?.addSubview(webView)
        window.contentView?.addSubview(dragStrip)
        positionTrafficLights()
        window.makeKeyAndOrderFront(nil)
    }

    func windowDidResize(_ notification: Notification) {
        if notification.object as? NSWindow === window {
            positionTrafficLights()
        }
    }

    private func positionTrafficLights() {
        let buttons: [NSWindow.ButtonType] = [.closeButton, .miniaturizeButton, .zoomButton]
        let startX: CGFloat = 20
        let gap: CGFloat = 20
        for (idx, type) in buttons.enumerated() {
            guard let btn = window.standardWindowButton(type), let superview = btn.superview else { continue }
            let y = superview.bounds.height - btn.frame.height - 18
            btn.setFrameOrigin(NSPoint(x: startX + CGFloat(idx) * gap, y: y))
        }
    }

    func windowDidBecomeKey(_ notification: Notification) {
        if notification.object as? NSWindow === window {
            checkClipboardAndNotify()
        }
    }

    private func checkClipboardAndNotify() {
        guard let str = NSPasteboard.general.string(forType: .string)?.trimmingCharacters(in: .whitespacesAndNewlines),
              !str.isEmpty,
              str != lastClipboardSeen,
              str.contains("figma.com/") else { return }
        lastClipboardSeen = str
        if let data = try? JSONSerialization.data(withJSONObject: ["url": str]),
           let jsonStr = String(data: data, encoding: .utf8) {
            webView.evaluateJavaScript("window.onFigregatorClipboard && window.onFigregatorClipboard(\(jsonStr))", completionHandler: nil)
        }
    }

    private func findNodeBinary() -> String {
        let home = NSHomeDirectory()
        let candidates = [
            "\(home)/.local/bin/node",
            "\(home)/.hermes/node/bin/node",
            "/opt/homebrew/bin/node",
            "/usr/local/bin/node",
            "/usr/bin/node"
        ]
        for path in candidates where FileManager.default.isExecutableFile(atPath: path) {
            return path
        }
        return "/usr/bin/env"
    }

    private func isServerReady() -> Bool {
        let semaphore = DispatchSemaphore(value: 0)
        var ready = false
        let url = URL(string: "http://127.0.0.1:\(port)/api/state")!
        var req = URLRequest(url: url)
        req.timeoutInterval = 0.5
        URLSession.shared.dataTask(with: req) { _, response, _ in
            if let http = response as? HTTPURLResponse, http.statusCode == 200 {
                ready = true
            }
            semaphore.signal()
        }.resume()
        semaphore.wait()
        return ready
    }

    private func startServerIfNeeded(completion: @escaping () -> Void) {
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            if self.isServerReady() {
                completion()
                return
            }

            let proc = Process()
            let nodePath = self.findNodeBinary()
            if nodePath == "/usr/bin/env" {
                proc.executableURL = URL(fileURLWithPath: "/usr/bin/env")
                proc.arguments = ["node", "server/index.js"]
            } else {
                proc.executableURL = URL(fileURLWithPath: nodePath)
                proc.arguments = ["server/index.js"]
            }
            proc.currentDirectoryURL = URL(fileURLWithPath: self.projectDir)
            var env = ProcessInfo.processInfo.environment
            let home = NSHomeDirectory()
            env["PORT"] = "\(self.port)"
            env["PATH"] = "\(home)/.local/bin:\(home)/.hermes/node/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
            proc.environment = env

            do {
                try proc.run()
                self.serverProcess = proc
            } catch {
                DispatchQueue.main.async {
                    let alert = NSAlert()
                    alert.messageText = "Failed to start Figregator server"
                    alert.informativeText = error.localizedDescription
                    alert.runModal()
                }
                return
            }

            for _ in 0..<40 {
                if self.isServerReady() {
                    completion()
                    return
                }
                Thread.sleep(forTimeInterval: 0.2)
            }
            completion()
        }
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        if url.scheme == "figma" {
            // Don't bounce out of the Download .fig browser window into Figma.app
            if webView !== downloadWebView {
                NSWorkspace.shared.open(url)
            }
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if webView === downloadWebView {
            NSLog("Figregator downloadWebView didFail: %@", error.localizedDescription)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if webView === downloadWebView {
            NSLog("Figregator downloadWebView didFailProvisional: %@", error.localizedDescription)
        }
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationResponse: WKNavigationResponse,
        decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
    ) {
        if !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
        startTrackingDownload(download)
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
        startTrackingDownload(download)
    }

    private func startTrackingDownload(_ download: WKDownload) {
        activeDownload = download
        downloadStartTime = Date()
        downloadProgressTimer?.invalidate()
        DispatchQueue.main.async {
            self.downloadProgressTimer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
                self?.emitDownloadProgress()
            }
        }
        emitDownloadProgress()
    }

    private func emitDownloadProgress() {
        guard let dl = activeDownload, let target = downloadTarget else { return }
        let p = dl.progress
        let completed = p.completedUnitCount
        let total = p.totalUnitCount
        let elapsed = Date().timeIntervalSince(downloadStartTime ?? Date())
        let payload: [String: Any] = [
            "active": true,
            "key": target.key,
            "name": target.name,
            "completedBytes": completed,
            "totalBytes": total > 0 ? total : 0,
            "fraction": total > 0 ? p.fractionCompleted : 0,
            "elapsedSeconds": elapsed
        ]
        if let data = try? JSONSerialization.data(withJSONObject: payload),
           let jsonStr = String(data: data, encoding: .utf8) {
            DispatchQueue.main.async {
                let mb = String(format: "%.1f MB", Double(completed) / 1_048_576.0)
                if total > 0 {
                    let totalMb = String(format: "%.1f MB", Double(total) / 1_048_576.0)
                    let pct = Int(p.fractionCompleted * 100)
                    self.downloadStatusLabel?.stringValue = "Downloading .fig: \(mb) / \(totalMb) (\(pct)%)"
                } else {
                    self.downloadStatusLabel?.stringValue = "Downloading .fig: \(mb)..."
                }
                self.webView.evaluateJavaScript("window.onFigregatorDownloadProgress && window.onFigregatorDownloadProgress(\(jsonStr))", completionHandler: nil)
            }
        }
    }

    private func stopTrackingDownload() {
        downloadProgressTimer?.invalidate()
        downloadProgressTimer = nil
        activeDownload = nil
        DispatchQueue.main.async {
            self.webView.evaluateJavaScript("window.onFigregatorDownloadProgress && window.onFigregatorDownloadProgress({active:false})", completionHandler: nil)
        }
    }

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let offlineDir = URL(fileURLWithPath: NSHomeDirectory())
            .appendingPathComponent("Documents")
            .appendingPathComponent("Figregator Offline")
        try? FileManager.default.createDirectory(at: offlineDir, withIntermediateDirectories: true)

        let rawName = downloadTarget?.name ?? suggestedFilename.replacingOccurrences(of: ".fig", with: "")
        let safeName = rawName
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: ":", with: "_")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let keySuffix = downloadTarget?.key ?? "file"
        let fileName = "\(safeName.isEmpty ? "FigmaFile" : safeName) (\(keySuffix)).fig"
        let destURL = offlineDir.appendingPathComponent(fileName)
        try? FileManager.default.removeItem(at: destURL)
        downloadDestPath = destURL.path
        completionHandler(destURL)
    }

    func downloadDidFinish(_ download: WKDownload) {
        stopTrackingDownload()
        guard let target = downloadTarget, let destPath = downloadDestPath else { return }
        let attrs = try? FileManager.default.attributesOfItem(atPath: destPath)
        let sizeBytes = (attrs?[.size] as? NSNumber)?.intValue ?? 0

        let endpoint = URL(string: "http://127.0.0.1:\(port)/api/files/\(target.key)/local-copy")!
        var req = URLRequest(url: endpoint)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: [
            "accountId": target.accountId,
            "localPath": destPath,
            "sizeBytes": sizeBytes
        ])

        URLSession.shared.dataTask(with: req) { [weak self] _, _, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.downloadWindow?.close()
                self.downloadWindow = nil
                self.downloadWebView = nil
                let escaped = target.name.replacingOccurrences(of: "'", with: "\\'")
                self.webView.evaluateJavaScript("window.onFigregatorLocalSaved && window.onFigregatorLocalSaved('\(escaped)')", completionHandler: nil)
            }
        }.resume()
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        stopTrackingDownload()
        DispatchQueue.main.async {
            let alert = NSAlert()
            alert.messageText = "Download Failed"
            alert.informativeText = error.localizedDescription
            alert.runModal()
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = "Figregator"
        alert.informativeText = message
        alert.runModal()
        completionHandler()
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = "Figregator"
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        let response = alert.runModal()
        completionHandler(response == .alertFirstButtonReturn)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "figregator",
              let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        if action == "discover", let accountId = body["accountId"] as? String {
            DispatchQueue.main.async {
                self.openDiscoverWindow(accountId: accountId)
            }
        } else if action == "downloadLocalFig",
                  let key = body["key"] as? String,
                  let name = body["name"] as? String {
            let accountId = body["accountId"] as? String ?? ""
            let accountHandle = body["accountHandle"] as? String ?? ""
            let accountEmail = body["accountEmail"] as? String ?? ""
            DispatchQueue.main.async {
                self.openDownloadFigWindow(
                    key: key,
                    name: name,
                    accountId: accountId,
                    accountHandle: accountHandle,
                    accountEmail: accountEmail
                )
            }
        } else if action == "pickLocalFolders" {
            DispatchQueue.main.async {
                let panel = NSOpenPanel()
                panel.canChooseFiles = false
                panel.canChooseDirectories = true
                panel.allowsMultipleSelection = true
                panel.prompt = "Add Folders"
                if panel.runModal() == .OK {
                    let paths = panel.urls.map { $0.path }
                    if let data = try? JSONSerialization.data(withJSONObject: ["paths": paths]),
                       let jsonStr = String(data: data, encoding: .utf8) {
                        self.webView.evaluateJavaScript("window.onFigregatorFoldersPicked && window.onFigregatorFoldersPicked(\(jsonStr))", completionHandler: nil)
                    }
                }
            }
        } else if action == "checkClipboard" {
            DispatchQueue.main.async {
                self.checkClipboardAndNotify()
            }
        } else if action == "getNotificationPermission" {
            self.pushNotificationPermissionToWeb()
        } else if action == "requestNotificationPermission" {
            UNUserNotificationCenter.current().delegate = self
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in
                self.pushNotificationPermissionToWeb()
            }
        } else if action == "sendMacNotification",
                  let title = body["title"] as? String,
                  let msg = body["body"] as? String {
            self.sendMacNotification(title: title, body: msg, id: body["id"] as? String)
        }
    }

    private func pushNotificationPermissionToWeb() {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let status: String
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                status = "granted"
            case .denied:
                status = "denied"
            default:
                status = "not_determined"
            }
            DispatchQueue.main.async {
                self.webView?.evaluateJavaScript(
                    "window.onFigregatorNotifPermission && window.onFigregatorNotifPermission({ status: '\(status)' })",
                    completionHandler: nil
                )
            }
        }
    }

    private func sendMacNotification(title: String, body: String, id: String?) {
        UNUserNotificationCenter.current().delegate = self
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        let req = UNNotificationRequest(
            identifier: id ?? UUID().uuidString,
            content: content,
            trigger: nil
        )
        UNUserNotificationCenter.current().add(req, withCompletionHandler: nil)
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }

    private func openDownloadFigWindow(key: String, name: String, accountId: String, accountHandle: String, accountEmail: String) {
        downloadTarget = (key: key, name: name, accountId: accountId)
        downloadDestPath = nil
        downloadWebView?.stopLoading()
        downloadWindow?.close()

        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1180, height: 780),
            styleMask: [.titled, .closable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.isReleasedWhenClosed = false
        win.isMovableByWindowBackground = true
        win.title = "Save Local .fig — \(name)"
        win.backgroundColor = NSColor(calibratedRed: 0.08, green: 0.08, blue: 0.1, alpha: 1.0)
        win.center()

        let root = NSView(frame: win.contentView!.bounds)
        root.autoresizingMask = [.width, .height]

        let barHeight: CGFloat = 56
        let bar = DragStripView(frame: NSRect(x: 0, y: root.bounds.height - barHeight, width: root.bounds.width, height: barHeight))
        bar.autoresizingMask = [.width, .minYMargin]
        bar.wantsLayer = true
        bar.layer?.backgroundColor = NSColor(calibratedRed: 0.11, green: 0.11, blue: 0.14, alpha: 1.0).cgColor

        let accountStr = accountEmail.isEmpty ? accountHandle : "\(accountHandle) (\(accountEmail))"
        let acctLabel = NSTextField(labelWithString: "Account: \(accountStr.isEmpty ? "Connected Figma Account" : accountStr)")
        acctLabel.frame = NSRect(x: 16, y: 29, width: root.bounds.width - 130, height: 18)
        acctLabel.textColor = .white
        acctLabel.font = NSFont.systemFont(ofSize: 12.5, weight: .semibold)
        acctLabel.autoresizingMask = [.width]
        bar.addSubview(acctLabel)

        let label = NSTextField(labelWithString: "Log in with this account if asked, then click Figma Menu (top-left) → File → Save local copy...")
        label.frame = NSRect(x: 16, y: 9, width: root.bounds.width - 130, height: 17)
        label.textColor = .lightGray
        label.font = NSFont.systemFont(ofSize: 11.5)
        label.autoresizingMask = [.width]
        bar.addSubview(label)
        downloadStatusLabel = label

        let reloadBtn = NSButton(title: "Reload", target: self, action: #selector(reloadDownloadWebView))
        reloadBtn.bezelStyle = .rounded
        reloadBtn.frame = NSRect(x: root.bounds.width - 96, y: 8, width: 80, height: 30)
        reloadBtn.autoresizingMask = [.minXMargin]
        bar.addSubview(reloadBtn)

        let wvConfig = WKWebViewConfiguration()
        wvConfig.websiteDataStore = .default()
        wvConfig.preferences.setValue(true, forKey: "developerExtrasEnabled")
        let wv = WKWebView(frame: NSRect(x: 0, y: 0, width: root.bounds.width, height: root.bounds.height - barHeight), configuration: wvConfig)
        wv.autoresizingMask = [.width, .height]
        wv.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.load(URLRequest(url: URL(string: "https://www.figma.com/design/\(key)")!))

        root.addSubview(wv)
        root.addSubview(bar)
        win.contentView = root
        win.makeKeyAndOrderFront(nil)

        downloadWindow = win
        downloadWebView = wv
    }

    @objc private func reloadDownloadWebView() {
        downloadWebView?.reload()
    }

    private func openDiscoverWindow(accountId: String) {
        discoverAccountId = accountId
        discoverWindow?.close()

        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1120, height: 740),
            styleMask: [.titled, .closable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.isReleasedWhenClosed = false
        win.isMovableByWindowBackground = true
        win.title = "Discover Figma Teams, Projects & Files"
        win.backgroundColor = NSColor(calibratedRed: 0.08, green: 0.08, blue: 0.1, alpha: 1.0)
        win.center()

        let root = NSView(frame: win.contentView!.bounds)
        root.autoresizingMask = [.width, .height]

        let barHeight: CGFloat = 48
        let bar = NSView(frame: NSRect(x: 0, y: root.bounds.height - barHeight, width: root.bounds.width, height: barHeight))
        bar.autoresizingMask = [.width, .minYMargin]
        bar.wantsLayer = true
        bar.layer?.backgroundColor = NSColor(calibratedRed: 0.1, green: 0.1, blue: 0.12, alpha: 1.0).cgColor

        let label = NSTextField(labelWithString: "Sign in to your Figma account, open your Teams/Recents/Drafts, then click Scan & Import.")
        label.frame = NSRect(x: 16, y: 14, width: 720, height: 20)
        label.textColor = .lightGray
        label.font = NSFont.systemFont(ofSize: 12)
        label.autoresizingMask = [.width]
        bar.addSubview(label)

        let scanBtn = NSButton(title: "Scan & Import Visible Links", target: self, action: #selector(scanDiscoverPage))
        scanBtn.bezelStyle = .rounded
        scanBtn.keyEquivalent = "\r"
        scanBtn.frame = NSRect(x: root.bounds.width - 230, y: 9, width: 214, height: 30)
        scanBtn.autoresizingMask = [.minXMargin]
        bar.addSubview(scanBtn)

        let wvConfig = WKWebViewConfiguration()
        wvConfig.websiteDataStore = .nonPersistent()
        let wv = WKWebView(frame: NSRect(x: 0, y: 0, width: root.bounds.width, height: root.bounds.height - barHeight), configuration: wvConfig)
        wv.autoresizingMask = [.width, .height]
        wv.uiDelegate = self
        wv.load(URLRequest(url: URL(string: "https://www.figma.com/files/recents-and-sharing")!))

        root.addSubview(wv)
        root.addSubview(bar)
        win.contentView = root
        win.makeKeyAndOrderFront(nil)

        discoverWindow = win
        discoverWebView = wv
    }

    @objc private func scanDiscoverPage() {
        guard let wv = discoverWebView, let accountId = discoverAccountId else { return }
        let js = """
        (() => {
          const urls = new Set([window.location.href]);
          document.querySelectorAll('a[href]').forEach(a => urls.add(a.href));
          return Array.from(urls);
        })();
        """
        wv.evaluateJavaScript(js) { [weak self] result, _ in
            guard let self = self, let urls = result as? [String] else { return }
            let endpoint = URL(string: "http://127.0.0.1:\(self.port)/api/accounts/\(accountId)/sources/bulk")!
            var req = URLRequest(url: endpoint)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try? JSONSerialization.data(withJSONObject: ["urls": urls])

            URLSession.shared.dataTask(with: req) { data, _, _ in
                DispatchQueue.main.async {
                    var msg = "Scan complete"
                    if let data = data,
                       let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                        if let err = json["error"] as? String {
                            msg = err
                        } else if let discovered = json["discovered"] as? Int,
                                  let fileCount = json["fileCount"] as? Int {
                            msg = "Discovered \(discovered) source(s) · \(fileCount) files synced"
                        }
                    }
                    self.discoverWindow?.close()
                    self.discoverWindow = nil
                    self.discoverWebView = nil
                    let escaped = msg.replacingOccurrences(of: "'", with: "\\'")
                    self.webView.evaluateJavaScript("window.onFigregatorDiscoverComplete && window.onFigregatorDiscoverComplete('\(escaped)')", completionHandler: nil)
                }
            }.resume()
        }
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
