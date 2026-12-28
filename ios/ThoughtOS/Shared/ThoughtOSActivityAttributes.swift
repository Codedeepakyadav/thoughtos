import Foundation
import ActivityKit

// MARK: - Shared Dynamic Island Live Activity Attributes
// Included in BOTH the main ThoughtOS app target AND the ThoughtOSWidgetExtension target.

public struct ThoughtOSActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var phase: CapturePhase
        public var triggerPhrase: String
        public var liveTranscript: String
        public var elapsedSeconds: Int
        public var audioLevel: Double // 0.0 ... 1.0
        public var savedTitle: String?
        public var actionCount: Int

        public init(
            phase: CapturePhase = .listening,
            triggerPhrase: String = "Suno",
            liveTranscript: String = "",
            elapsedSeconds: Int = 0,
            audioLevel: Double = 0.25,
            savedTitle: String? = nil,
            actionCount: Int = 0
        ) {
            self.phase = phase
            self.triggerPhrase = triggerPhrase
            self.liveTranscript = liveTranscript
            self.elapsedSeconds = elapsedSeconds
            self.audioLevel = audioLevel
            self.savedTitle = savedTitle
            self.actionCount = actionCount
        }
    }

    public var sessionId: String

    public init(sessionId: String = UUID().uuidString) {
        self.sessionId = sessionId
    }
}

public enum CapturePhase: String, Codable, Hashable {
    case armed
    case listening
    case processing
    case saved
}
