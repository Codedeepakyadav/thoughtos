import Foundation

/// Phonetic wake-phrase matcher tailored for iOS SFSpeechRecognizer in English, Hinglish, and Hindi.
enum WakeWordMatcher {
    struct Match {
        let matched: Bool
        let phrase: String
        let afterText: String
    }

    private static let aliases: [String] = [
        // Longest first so multi-word triggers strip cleanly
        "arey suno", "arre suno", "are suno", "aare suno", "array suno", "arrey suno",
        "arey su no", "hey suno", "ok suno", "okay suno", "hello suno",
        "अरे सुनो", "अरे सुन", "हे सुनो", "ओके सुनो",
        "suno", "su no", "sunno", "soono", "sunoo", "soonoh", "sunoh", "sunao",
        // Common iOS English SFSpeechRecognizer mishearings of "suno"
        "soon know", "so know", "sew no", "sue no", "sono", "zuno",
        "सुनो", "सुनों", "सुन ना",
    ]

    static func match(in candidates: [String]) -> Match {
        for raw in candidates {
            let cleaned = raw
                .lowercased()
                .replacingOccurrences(of: "[.,!?।]", with: " ", options: .regularExpression)
                .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            guard !cleaned.isEmpty else { continue }

            for alias in aliases {
                let escaped = NSRegularExpression.escapedPattern(for: alias)
                let pattern = "(?:^|\\s)\(escaped)(?:\\s|$)"
                if let range = cleaned.range(of: pattern, options: [.regularExpression, .caseInsensitive]) {
                    let after = String(cleaned[range.upperBound...]).trimmingCharacters(in: .whitespaces)
                    let label = formatLabel(alias)
                    return Match(matched: true, phrase: label, afterText: after)
                }
            }
        }
        return Match(matched: false, phrase: "", afterText: "")
    }

    private static func formatLabel(_ alias: String) -> String {
        if alias.contains("are") || alias.contains("array") || alias.contains("arr") || alias.contains("अरे") {
            return "Arey Suno"
        }
        if alias.contains("hey") || alias.contains("हे") { return "Hey Suno" }
        if alias.contains("ok") || alias.contains("ओके") { return "OK Suno" }
        return "Suno"
    }
}
