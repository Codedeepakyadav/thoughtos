import SwiftUI

@main
struct ThoughtOSApp: App {
    @StateObject private var controller = ThoughtOSController.shared

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(controller)
                .preferredColorScheme(.dark)
                .onOpenURL { url in
                    // Handles thoughtos://capture deep link from Dynamic Island tap, Shortcuts, or Action Button
                    if url.scheme == "thoughtos" {
                        controller.beginCapture(trigger: "Shortcut")
                    }
                }
        }
    }
}
