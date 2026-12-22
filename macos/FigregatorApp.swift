import Cocoa
import WebKit
import Carbon

struct QuickFileItem {
    let key: String
    let name: String
    let subtitle: String
    let isLocal: Bool
    let localPath: String
    let accountId: String
}

final class SpotlightPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, NSTextFieldDelegate, NSTableViewDataSource, NSTableViewDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var discoverWindow: NSWindow?
    private var discoverWebView: WKWebView?
    private var discoverAccountId: String?
    private var serverProcess: Process?
    private let port = 3456

    // Menu Bar & Spotlight Quick Launcher
    private var statusItem: NSStatusItem!
    private var spotlightPanel: SpotlightPanel!
    private var spotlightSearchField: NSTextField!
    private var spotlightTable: NSTableView!
    private var allQuickItems: [QuickFileItem] = []
    private var filteredQuickItems: [QuickFileItem] = []
    private var hotKeyRef: EventHotKeyRef?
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
        setupMenuBarItem()
        setupSpotlightPanel()
        registerGlobalHotKey()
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
        return false // Keep Menu Bar Quick Launcher alive
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            window.makeKeyAndOrderFront(nil)
        }
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let hk = hotKeyRef {
            UnregisterEventHotKey(hk)
        }
        if let proc = serverProcess, proc.isRunning {
            proc.terminate()
        }
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenu.addItem(NSMenuItem(title: "Quick Launcher (⌥Space)", action: #selector(toggleSpotlight), keyEquivalent: ""))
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
        windowMenu.addItem(NSMenuItem(title: "Show Main Window", action: #selector(showMainWindow), keyEquivalent: "0"))
        windowMenu.addItem(NSMenuItem(title: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))
        windowMenu.addItem(NSMenuItem(title: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w"))
        windowMenuItem.submenu = windowMenu

        NSApp.mainMenu = mainMenu
    }

    private func setupMenuBarItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let btn = statusItem.button {
            btn.image = NSImage(systemSymbolName: "square.grid.2x2.fill", accessibilityDescription: "Figregator")
            btn.action = #selector(statusItemClicked)
            btn.target = self
        }
        let menu = NSMenu()
        menu.addItem(NSMenuItem(title: "Quick Launcher (⌥Space)", action: #selector(toggleSpotlight), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Open Figregator Window", action: #selector(showMainWindow), keyEquivalent: ""))
        menu.addItem(NSMenuItem.separator())
        menu.addItem(NSMenuItem(title: "Quit Figregator", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        statusItem.menu = menu
    }

    @objc private func statusItemClicked() {
        toggleSpotlight()
    }

    @objc private func showMainWindow() {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func reloadWebView() {
        webView.reload()
    }

    private func registerGlobalHotKey() {
        var eventType = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let selfPtr = Unmanaged.passUnretained(self).toOpaque()
        InstallEventHandler(GetApplicationEventTarget(), { _, _, userData in
            guard let ptr = userData else { return noErr }
            let delegate = Unmanaged<AppDelegate>.fromOpaque(ptr).takeUnretainedValue()
            DispatchQueue.main.async {
                delegate.toggleSpotlight()
            }
            return noErr
        }, 1, &eventType, selfPtr, nil)

        // Option + Space (keyCode 49)
        let hotKeyID = EventHotKeyID(signature: OSType(0x46494752), id: 1)
        RegisterEventHotKey(UInt32(kVK_Space), UInt32(optionKey), hotKeyID, GetApplicationEventTarget(), 0, &hotKeyRef)
    }

    private func setupSpotlightPanel() {
        let panelRect = NSRect(x: 0, y: 0, width: 620, height: 390)
        spotlightPanel = SpotlightPanel(
            contentRect: panelRect,
            styleMask: [.nonactivatingPanel, .titled, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        spotlightPanel.isFloatingPanel = true
        spotlightPanel.level = .floating
        spotlightPanel.titleVisibility = .hidden
        spotlightPanel.titlebarAppearsTransparent = true
        spotlightPanel.isMovableByWindowBackground = true
        spotlightPanel.backgroundColor = .clear

        let visual = NSVisualEffectView(frame: panelRect)
        visual.material = .hudWindow
        visual.blendingMode = .behindWindow
        visual.state = .active
        visual.wantsLayer = true
        visual.layer?.cornerRadius = 14
        visual.layer?.masksToBounds = true
        visual.layer?.borderWidth = 1
        visual.layer?.borderColor = NSColor.white.withAlphaComponent(0.14).cgColor

        spotlightSearchField = NSTextField(frame: NSRect(x: 18, y: 332, width: 584, height: 36))
        spotlightSearchField.placeholderString = "Search Figma files & local .fig... (Enter to open, Esc to close)"
        spotlightSearchField.isBordered = false
        spotlightSearchField.drawsBackground = false
        spotlightSearchField.focusRingType = .none
        spotlightSearchField.font = NSFont.systemFont(ofSize: 16, weight: .medium)
        spotlightSearchField.textColor = .white
        spotlightSearchField.delegate = self

        let scroll = NSScrollView(frame: NSRect(x: 10, y: 12, width: 600, height: 310))
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true

        spotlightTable = NSTableView(frame: scroll.bounds)
        spotlightTable.backgroundColor = .clear
        spotlightTable.headerView = nil
        spotlightTable.rowHeight = 44
        spotlightTable.dataSource = self
        spotlightTable.delegate = self
        spotlightTable.target = self
        spotlightTable.doubleAction = #selector(openSelectedSpotlightItem)

        let col = NSTableColumn(identifier: NSUserInterfaceItemIdentifier("FileCol"))
        col.width = 580
        spotlightTable.addTableColumn(col)
        scroll.documentView = spotlightTable

        visual.addSubview(spotlightSearchField)
        visual.addSubview(scroll)
        spotlightPanel.contentView = visual
    }

    @objc private func toggleSpotlight() {
        if spotlightPanel.isVisible {
            spotlightPanel.orderOut(nil)
            return
        }
        refreshSpotlightItems { [weak self] in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if let screen = NSScreen.main {
                    let sf = screen.visibleFrame
                    let x = sf.midX - self.spotlightPanel.frame.width / 2
                    let y = sf.midY + 60
                    self.spotlightPanel.setFrameOrigin(NSPoint(x: x, y: y))
                }
                self.spotlightSearchField.stringValue = ""
                self.filteredQuickItems = self.allQuickItems
                self.spotlightTable.reloadData()
                if !self.filteredQuickItems.isEmpty {
                    self.spotlightTable.selectRowIndexes(IndexSet(integer: 0), byExtendingSelection: false)
                }
                self.spotlightPanel.makeKeyAndOrderFront(nil)
                NSApp.activate(ignoringOtherApps: true)
                self.spotlightPanel.makeFirstResponder(self.spotlightSearchField)
            }
        }
    }

    private func refreshSpotlightItems(completion: @escaping () -> Void) {
        let url = URL(string: "http://127.0.0.1:\(port)/api/state")!
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            defer { completion() }
            guard let self = self, let data = data,
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let files = json["files"] as? [[String: Any]] else { return }

            self.allQuickItems = files.map { f in
                let key = f["key"] as? String ?? ""
                let name = f["name"] as? String ?? key
                let team = f["teamName"] as? String ?? ""
                let proj = f["projectName"] as? String ?? ""
                let acc = f["accountHandle"] as? String ?? ""
                let isLocal = f["isLocal"] as? Bool ?? false
                let localPath = f["localPath"] as? String ?? ""
                let accId = f["accountId"] as? String ?? ""
                return QuickFileItem(
                    key: key,
                    name: name,
                    subtitle: "\(acc) · \(team) › \(proj)",
                    isLocal: isLocal,
                    localPath: localPath,
                    accountId: accId
                )
            }
        }.resume()
    }

    func controlTextDidChange(_ obj: Notification) {
        let q = spotlightSearchField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if q.isEmpty {
            filteredQuickItems = allQuickItems
        } else {
            filteredQuickItems = allQuickItems.filter {
                $0.name.lowercased().contains(q) || $0.subtitle.lowercased().contains(q)
            }
        }
        spotlightTable.reloadData()
        if !filteredQuickItems.isEmpty {
            spotlightTable.selectRowIndexes(IndexSet(integer: 0), byExtendingSelection: false)
        }
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy commandSelector: Selector) -> Bool {
        if commandSelector == #selector(NSResponder.cancelOperation(_:)) {
            spotlightPanel.orderOut(nil)
            return true
        }
        if commandSelector == #selector(NSResponder.insertNewline(_:)) {
            openSelectedSpotlightItem()
            return true
        }
        if commandSelector == #selector(NSResponder.moveDown(_:)) {
            let next = min(spotlightTable.selectedRow + 1, filteredQuickItems.count - 1)
            if next >= 0 {
                spotlightTable.selectRowIndexes(IndexSet(integer: next), byExtendingSelection: false)
                spotlightTable.scrollRowToVisible(next)
            }
            return true
        }
        if commandSelector == #selector(NSResponder.moveUp(_:)) {
            let prev = max(spotlightTable.selectedRow - 1, 0)
            if !filteredQuickItems.isEmpty {
                spotlightTable.selectRowIndexes(IndexSet(integer: prev), byExtendingSelection: false)
                spotlightTable.scrollRowToVisible(prev)
            }
            return true
        }
        return false
    }

    @objc private func openSelectedSpotlightItem() {
        let row = spotlightTable.selectedRow
        guard row >= 0 && row < filteredQuickItems.count else { return }
        let item = filteredQuickItems[row]
        spotlightPanel.orderOut(nil)

        let endpoint = item.isLocal
            ? URL(string: "http://127.0.0.1:\(port)/api/open-local-fig")!
            : URL(string: "http://127.0.0.1:\(port)/api/open-in-figma")!
        var req = URLRequest(url: endpoint)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = item.isLocal
            ? ["localPath": item.localPath]
            : ["key": item.key, "accountId": item.accountId]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession.shared.dataTask(with: req).resume()
    }

    func numberOfRows(in tableView: NSTableView) -> Int {
        return filteredQuickItems.count
    }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        let item = filteredQuickItems[row]
        let cell = NSView(frame: NSRect(x: 0, y: 0, width: 580, height: 44))
        let title = NSTextField(labelWithString: item.name)
        title.frame = NSRect(x: 12, y: 21, width: 556, height: 18)
        title.font = NSFont.systemFont(ofSize: 13.5, weight: .semibold)
        title.textColor = .white

        let sub = NSTextField(labelWithString: item.subtitle)
        sub.frame = NSRect(x: 12, y: 4, width: 556, height: 15)
        sub.font = NSFont.systemFont(ofSize: 11)
        sub.textColor = .secondaryLabelColor

        cell.addSubview(title)
        cell.addSubview(sub)
        return cell
    }

    private func setupWindow() {
        let frame = NSRect(x: 0, y: 0, width: 1260, height: 820)
        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Figregator"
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

        window.contentView?.addSubview(webView)
        window.makeKeyAndOrderFront(nil)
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
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        if url.scheme == "figma" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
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
        } else if action == "checkClipboard" {
            DispatchQueue.main.async {
                self.checkClipboardAndNotify()
            }
        }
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
