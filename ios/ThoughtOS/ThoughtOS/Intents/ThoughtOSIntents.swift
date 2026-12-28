import AppIntents
import Foundation

// MARK: - Native App Intents for iPhone 17 Pro Action Button, Siri, Back Tap & Control Center

struct SummonThoughtOSIntent: AppIntent {
    static var title: LocalizedStringResource = "Listen with ThoughtOS"
    static var description = IntentDescription("Opens ThoughtOS into Dynamic Island voice capture instantly.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        ThoughtOSController.shared.beginCapture(trigger: "Suno")
        return .result()
    }
}

struct ThoughtOSAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: SummonThoughtOSIntent(),
            phrases: [
                "Suno \(.applicationName)",
                "Hey Suno in \(.applicationName)",
                "Arey Suno in \(.applicationName)",
                "Capture an idea with \(.applicationName)"
            ],
            shortTitle: "Summon ThoughtOS",
            systemImageName: "waveform.circle.fill"
        )
    }
}
