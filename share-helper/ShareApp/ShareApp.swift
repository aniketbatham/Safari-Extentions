import AppKit
import SwiftUI

@main
struct TeamXShareApp: App {
    @State private var triggerCount = 0

    var body: some Scene {
        WindowGroup("Share TEAM X Extensions") {
            ShareView(triggerCount: triggerCount)
                .onOpenURL { _ in
                    triggerCount += 1
                    NSApplication.shared.activate(ignoringOtherApps: true)
                }
        }
        .defaultSize(width: 420, height: 260)
    }
}

struct SharePickerAnchor: NSViewRepresentable {
    let triggerCount: Int
    let fileURL: URL

    func makeNSView(context: Context) -> NSView {
        let view = NSView(frame: .zero)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
            showPicker(from: view)
        }
        return view
    }

    func updateNSView(_ nsView: NSView, context: Context) {
        if context.coordinator.lastTrigger != triggerCount {
            context.coordinator.lastTrigger = triggerCount
            DispatchQueue.main.async {
                showPicker(from: nsView)
            }
        }
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    final class Coordinator {
        var lastTrigger = 0
    }

    private func showPicker(from view: NSView) {
        guard FileManager.default.fileExists(atPath: fileURL.path) else { return }
        let picker = NSSharingServicePicker(items: [fileURL])
        let rect = NSRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        picker.show(relativeTo: rect, of: view, preferredEdge: .minY)
    }
}

struct ShareView: View {
    let triggerCount: Int
    @State private var manualTrigger = 0

    private let zipURL = URL(
        fileURLWithPath: "/Users/aniketbatham/.gemini/antigravity/scratch/teamx-safari-share/TEAM-X-Safari-Extensions.zip"
    )

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                Image(systemName: "square.and.arrow.up.circle.fill")
                    .font(.system(size: 32))
                    .foregroundStyle(.blue)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Share TEAM X Safari Extensions")
                        .font(.headline)
                    Text("AdBlock by TEAM X + Dark Mode by TEAM X (.zip)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }

            Text("Share the bundled installer ZIP directly via AirDrop, WhatsApp, Mail, or Messages so others can unzip and run both extensions on their Mac.")
                .font(.caption)
                .foregroundStyle(.secondary)

            ZStack {
                SharePickerAnchor(triggerCount: triggerCount + manualTrigger, fileURL: zipURL)
                    .frame(width: 1, height: 1)

                HStack(spacing: 10) {
                    Button {
                        manualTrigger += 1
                    } label: {
                        Label("Share ZIP File...", systemImage: "square.and.arrow.up")
                    }
                    .buttonStyle(.borderedProminent)

                    Button {
                        NSWorkspace.shared.activateFileViewerSelecting([zipURL])
                    } label: {
                        Label("Show in Finder", systemImage: "folder")
                    }
                    .buttonStyle(.bordered)
                }
            }
        }
        .padding(20)
        .frame(width: 420)
    }
}
