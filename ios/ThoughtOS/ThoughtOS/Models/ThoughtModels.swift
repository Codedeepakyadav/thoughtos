import Foundation
import SwiftUI

enum ThoughtCategory: String, Codable, CaseIterable, Identifiable {
    case product, personal, errands, creative, learning, health, finance

    var id: String { rawValue }

    var label: String {
        switch self {
        case .product: return "Product & Work"
        case .personal: return "Personal"
        case .errands: return "Errands"
        case .creative: return "Creative Spark"
        case .learning: return "Learning"
        case .health: return "Health"
        case .finance: return "Finance"
        }
    }

    var color: Color {
        switch self {
        case .product: return Color(red: 0.22, green: 0.74, blue: 0.97)
        case .personal: return Color(red: 0.06, green: 0.73, blue: 0.51)
        case .errands: return Color(red: 0.96, green: 0.62, blue: 0.04)
        case .creative: return Color(red: 0.98, green: 0.44, blue: 0.52)
        case .learning: return Color(red: 0.38, green: 0.65, blue: 0.98)
        case .health: return Color(red: 0.20, green: 0.83, blue: 0.60)
        case .finance: return Color(red: 0.58, green: 0.64, blue: 0.72)
        }
    }
}

enum ThoughtPriority: String, Codable, CaseIterable {
    case high, medium, low

    var color: Color {
        switch self {
        case .high: return Color(red: 0.97, green: 0.44, blue: 0.44)
        case .medium: return Color(red: 0.96, green: 0.62, blue: 0.04)
        case .low: return Color(red: 0.58, green: 0.64, blue: 0.72)
        }
    }
}

struct ThoughtTodoItem: Identifiable, Codable, Hashable {
    var id: UUID = UUID()
    var text: String
    var completed: Bool = false
    var priority: ThoughtPriority = .medium
    var dueLabel: String?
    var createdAt: Date = Date()
}

struct ThoughtNote: Identifiable, Codable, Hashable {
    var id: UUID = UUID()
    var createdAt: Date = Date()
    var updatedAt: Date = Date()
    var title: String
    var summary: String
    var rawTranscript: String
    var englishTranslation: String
    var detectedLanguage: String
    var category: ThoughtCategory
    var todos: [ThoughtTodoItem]
    var tags: [String]
    var triggerPhrase: String
    var audioFileName: String?
    var audioDurationSec: Double?
    var needsReview: Bool = false
    var reviewReason: String?
    var starred: Bool = false
    var isSample: Bool = false
}

struct LanguageOption: Identifiable, Hashable {
    let code: String
    let label: String
    var id: String { code }

    static let all: [LanguageOption] = [
        .init(code: "en-IN", label: "Auto (EN / Hinglish)"),
        .init(code: "hi-IN", label: "Hindi (हिन्दी)"),
        .init(code: "en-US", label: "English (US)"),
        .init(code: "ta-IN", label: "Tamil (தமிழ்)"),
        .init(code: "te-IN", label: "Telugu (తెలుగు)"),
        .init(code: "mr-IN", label: "Marathi (मराठी)"),
        .init(code: "bn-IN", label: "Bengali (বাংলা)"),
        .init(code: "gu-IN", label: "Gujarati (ગુજરાતી)"),
        .init(code: "es-ES", label: "Spanish"),
        .init(code: "fr-FR", label: "French"),
        .init(code: "de-DE", label: "German"),
        .init(code: "ja-JP", label: "Japanese"),
    ]
}
