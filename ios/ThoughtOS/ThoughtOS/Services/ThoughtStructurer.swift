import Foundation

/// Local-first multilingual detector, Hinglish-to-English converter, and action-item extractor.
/// Runs 100% on-device with zero API keys or subscription fees required.
enum ThoughtStructurer {
    struct Output {
        let title: String
        let summary: String
        let englishTranslation: String
        let detectedLanguage: String
        let category: ThoughtCategory
        let todos: [ThoughtTodoItem]
        let tags: [String]
        let needsReview: Bool
        let reviewReason: String?
    }

    private static let hinglishMarkers: Set<String> = [
        "kal", "aaj", "parso", "subah", "shaam", "raat", "karna", "karni", "karne",
        "lena", "leni", "bhejna", "kharidna", "banana", "aaya", "yaar", "bhai",
        "zaroori", "jaldi", "mujhe", "hain", "hai", "aur", "nahi", "kuch", "bahut",
        "bohot", "sabji", "doodh", "yaad", "suno", "arey", "arre"
    ]

    static func process(rawTranscript: String, langCode: String) -> Output {
        let trimmed = rawTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
        let language = detectLanguage(trimmed, fallbackCode: langCode)

        let english: String
        if language == "Hinglish" {
            english = translateHinglish(trimmed)
        } else {
            english = cleanFillers(trimmed)
        }

        let category = classifyCategory(english + " " + trimmed)
        let todos = extractTodos(english: english, raw: trimmed)
        let title = buildTitle(english: english, todos: todos)
        let tags = extractTags(english + " " + trimmed, category: category)

        let hasDevanagari = trimmed.range(of: "[\\u0900-\\u097F]", options: .regularExpression) != nil
        var needsReview = false
        var reviewReason: String?

        if hasDevanagari {
            needsReview = true
            reviewReason = "Spoken in Hindi. Replay audio anytime or refine the English text."
        } else if language == "Hinglish" {
            needsReview = true
            reviewReason = "Translated from Hinglish on-device — tap to verify any nuance."
        } else if trimmed.split(separator: " ").count <= 4 {
            needsReview = true
            reviewReason = "Short capture — replay audio to confirm full context."
        }

        return Output(
            title: title,
            summary: english,
            englishTranslation: english,
            detectedLanguage: language,
            category: category,
            todos: todos,
            tags: tags,
            needsReview: needsReview,
            reviewReason: reviewReason
        )
    }

    private static func detectLanguage(_ text: String, fallbackCode: String) -> String {
        if text.range(of: "[\\u0900-\\u097F]", options: .regularExpression) != nil { return "Hindi" }
        if text.range(of: "[\\u0B80-\\u0BFF]", options: .regularExpression) != nil { return "Tamil" }
        if text.range(of: "[\\u0C00-\\u0C7F]", options: .regularExpression) != nil { return "Telugu" }
        if text.range(of: "[\\u0980-\\u09FF]", options: .regularExpression) != nil { return "Bengali" }
        if text.range(of: "[\\u0A80-\\u0AFF]", options: .regularExpression) != nil { return "Gujarati" }

        let words = text.lowercased().components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }
        let hits = words.filter { hinglishMarkers.contains($0) }.count
        if hits >= 2 || (words.count <= 10 && hits >= 1) { return "Hinglish" }

        if fallbackCode.hasPrefix("es") { return "Spanish" }
        if fallbackCode.hasPrefix("fr") { return "French" }
        if fallbackCode.hasPrefix("de") { return "German" }
        return "English"
    }

    private static func translateHinglish(_ raw: String) -> String {
        var out = raw
        let rules: [(String, String)] = [
            ("\\b(?:arey|arre|arrey|hey|ok|okay)\\s+suno(?:\\s+yaar|\\s+ji|\\s+na)?[\\s,.:;-]*", ""),
            ("\\bsuno(?:\\s+yaar|\\s+ji|\\s+na)?[\\s,.:;-]*", ""),
            ("\\bek\\s+([a-z]+)\\s+idea\\s+aaya(?:\\s+hai)?[\\s—-]*", "I got an $1 idea: "),
            ("\\bek\\s+idea\\s+aaya(?:\\s+hai)?[\\s—-]*", "I got an idea: "),
            ("\\bidea\\s+aaya(?:\\s+hai)?[\\s—-]*", "I got an idea: "),
            ("\\bkal\\s+subah\\b", "tomorrow morning"),
            ("\\bkal\\s+shaam\\b", "tomorrow evening"),
            ("\\bkal\\s+evening\\b", "tomorrow evening"),
            ("\\baaj\\s+shaam\\b", "this evening"),
            ("\\baaj\\s+raat\\b", "tonight"),
            ("\\baaj\\b", "today"),
            ("\\bkal\\b", "tomorrow"),
            ("\\bparso\\b", "day after tomorrow"),
            ("\\bagle\\s+hafte\\b", "next week"),
            ("([A-Za-z\\s]{3,36}?)\\s+ke\\s+liye\\s+([A-Za-z\\s]{3,42}?)(?=[.,;!?\\n]|$)", "$2 for $1"),
            ("\\b((?:Dr\\.|Mr\\.|Mrs\\.|Ms\\.)?\\s*[A-Za-z]+(?:\\s+[A-Za-z]+){0,2})\\s+ko\\s+call\\s+karna\\s+zaroori\\s+hai\\b", "urgently call $1"),
            ("\\b((?:Dr\\.|Mr\\.|Mrs\\.|Ms\\.)?\\s*[A-Za-z]+(?:\\s+[A-Za-z]+){0,2})\\s+ko\\s+call\\s+karna(?:\\s+hai)?\\b", "call $1"),
            ("\\b((?:Dr\\.|Mr\\.|Mrs\\.|Ms\\.)?\\s*[A-Za-z]+(?:\\s+[A-Za-z]+){0,2})\\s+ko\\s+message\\s+karna(?:\\s+hai)?\\b", "message $1"),
            ("\\b([A-Za-z0-9]+(?:\\s+[A-Za-z0-9]+){0,2})\\s+banana\\s+hai\\b", "create $1"),
            ("\\b([A-Za-z0-9]+(?:\\s+[A-Za-z0-9]+){0,2})\\s+bhejna\\s+hai\\b", "send $1"),
            ("\\b([A-Za-z0-9]+(?:\\s+[A-Za-z0-9]+){0,2})\\s+kharidna\\s+hai\\b", "buy $1"),
            ("\\b([A-Za-z0-9]+(?:\\s+[A-Za-z0-9]+){0,2})\\s+lena\\s+hai\\b", "get $1"),
            ("\\bzaroori\\s+hai\\b", "is urgent"),
            ("\\bzaroori\\b", "important"),
            ("\\baur\\b", "and"),
            ("\\bke\\s+liye\\b", "for"),
            ("\\bpe\\b", "on"),
            ("\\bsabji\\b", "vegetables"),
            ("\\bdoodh\\b", "milk"),
            ("\\bhai\\b", ""),
            ("\\bhain\\b", ""),
            ("\\btoh\\b", "so"),
        ]
        for (pattern, replacement) in rules {
            out = out.replacingOccurrences(of: pattern, with: " \(replacement) ", options: [.regularExpression, .caseInsensitive])
        }
        return cleanFillers(out)
    }

    private static func cleanFillers(_ text: String) -> String {
        var out = text
            .replacingOccurrences(of: "^(?:arey\\s+|arre\\s+|hey\\s+|ok\\s+)?(?:suno|listen)(?:\\s+na|\\s+yaar|\\s+ji)?[\\s,.:;-]*", with: "", options: [.regularExpression, .caseInsensitive])
            .replacingOccurrences(of: "\\s{2,}", with: " ", options: .regularExpression)
            .replacingOccurrences(of: "\\s+([,.;!?])", with: "$1", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)

        if let first = out.first {
            out = first.uppercased() + out.dropFirst()
        }
        if !out.isEmpty, !out.hasSuffix("."), !out.hasSuffix("!"), !out.hasSuffix("?") {
            out += "."
        }
        return out
    }

    private static func extractTodos(english: String, raw: String) -> [ThoughtTodoItem] {
        let placeholder = "__DOT__"
        let guarded = english.replacingOccurrences(
            of: "\\b(Dr|Mr|Mrs|Ms|Prof|Sr|Jr)\\.",
            with: "$1\(placeholder)",
            options: [.regularExpression, .caseInsensitive]
        )
        let sentences = guarded
            .components(separatedBy: CharacterSet(charactersIn: ".!?;"))
            .map { $0.replacingOccurrences(of: placeholder, with: ".").trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { $0.count >= 6 }

        let actionCue = "\\b(need to|have to|must|should|remember to|urgently|call|message|text|email|send|buy|pick up|get|create|build|make|check|book|schedule|reschedule|pay|submit|finish|write|ask|confirm|sketch|fix|order|review|update)\\b"
        var items: [ThoughtTodoItem] = []
        var seen = Set<String>()

        for sentence in sentences {
            guard sentence.range(of: actionCue, options: [.regularExpression, .caseInsensitive]) != nil else { continue }
            let parts = sentence.replacingOccurrences(
                of: "\\s+and\\s+(?=(?:urgently\\s+)?(?:call|message|text|email|send|buy|get|create|build|make|check|book|pay|write|ask|sketch|fix|order)\\b)",
                with: "|||",
                options: [.regularExpression, .caseInsensitive]
            ).components(separatedBy: "|||")

            for part in parts {
                let clean = part
                    .replacingOccurrences(of: "^(also|and|then|so|tomorrow|today|later|remember to|i need to|i have to|need to|have to)\\s+", with: "", options: [.regularExpression, .caseInsensitive])
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                guard clean.count >= 5 else { continue }
                let key = clean.lowercased()
                guard !seen.contains(key) else { continue }
                seen.insert(key)

                let text = clean.prefix(1).uppercased() + clean.dropFirst()
                items.append(ThoughtTodoItem(
                    text: text,
                    completed: false,
                    priority: detectPriority(part + " " + raw),
                    dueLabel: detectDue(part) ?? detectDue(sentence)
                ))
            }
        }
        return Array(items.prefix(6))
    }

    private static func detectDue(_ text: String) -> String? {
        let lower = text.lowercased()
        if lower.contains("tomorrow morning") || lower.contains("kal subah") { return "Tomorrow morning" }
        if lower.contains("tomorrow evening") || lower.contains("kal shaam") { return "Tomorrow evening" }
        if lower.contains("tomorrow") || lower.contains("kal") { return "Tomorrow" }
        if lower.contains("today") || lower.contains("aaj") { return "Today" }
        if lower.contains("parso") || lower.contains("day after tomorrow") { return "In 2 days" }
        if lower.contains("next week") || lower.contains("agle hafte") { return "Next week" }
        if lower.contains("weekend") || lower.contains("saturday") || lower.contains("sunday") { return "This weekend" }
        return nil
    }

    private static func detectPriority(_ text: String) -> ThoughtPriority {
        let lower = text.lowercased()
        if lower.range(of: "\\b(urgent|urgently|asap|zaroori|important|must|critical|deadline)\\b", options: .regularExpression) != nil {
            return .high
        }
        if lower.range(of: "\\b(maybe|later|someday|optional)\\b", options: .regularExpression) != nil {
            return .low
        }
        return .medium
    }

    private static func classifyCategory(_ text: String) -> ThoughtCategory {
        let lower = text.lowercased()
        if lower.range(of: "\\b(buy|grocer|vegetables|sabji|milk|doodh|market|order|dentist|doctor|bill)\\b", options: .regularExpression) != nil { return .errands }
        if lower.range(of: "\\b(app|feature|product|client|meeting|launch|design|code|website|startup|demo|pitch|ui)\\b", options: .regularExpression) != nil { return .product }
        if lower.range(of: "\\b(budget|tax|invest|rent|salary|invoice|finance|money)\\b", options: .regularExpression) != nil { return .finance }
        if lower.range(of: "\\b(gym|workout|run|walk|yoga|sleep|health|clinic|medicine)\\b", options: .regularExpression) != nil { return .health }
        if lower.range(of: "\\b(read|book|course|learn|study|podcast)\\b", options: .regularExpression) != nil { return .learning }
        if lower.range(of: "\\b(story|song|photo|video|blog|recipe|chai|art|creative|idea|concept|pop-up)\\b", options: .regularExpression) != nil { return .creative }
        return .personal
    }

    private static func extractTags(_ text: String, category: ThoughtCategory) -> [String] {
        let lower = text.lowercased()
        var tags: [String] = []
        if lower.contains("app") || lower.contains("ios") { tags.append("app-idea") }
        if lower.contains("call") || lower.contains("message") || lower.contains("email") { tags.append("follow-up") }
        if lower.contains("urgent") || lower.contains("zaroori") { tags.append("urgent") }
        if lower.contains("chai") || lower.contains("coffee") { tags.append("food-idea") }
        if lower.contains("ui") || lower.contains("design") { tags.append("design") }
        if tags.isEmpty { tags.append(category.rawValue) }
        return Array(Set(tags)).prefix(4).map { $0 }
    }

    private static func buildTitle(english: String, todos: [ThoughtTodoItem]) -> String {
        let stripped = english.replacingOccurrences(
            of: "^(i got an?(?:\\s+[a-z]+)?\\s+idea|quick\\s+idea|idea|note|remember|listen|hey|okay|so)[:\\s—-]*",
            with: "",
            options: [.regularExpression, .caseInsensitive]
        )
        let firstClause = stripped.components(separatedBy: CharacterSet(charactersIn: ".!?\n;—")).first ?? stripped
        let words = firstClause.split(separator: " ").map(String.init)
        if words.count >= 2 {
            let short = words.prefix(7).joined(separator: " ")
            return short.prefix(1).uppercased() + short.dropFirst() + (words.count > 7 ? "…" : "")
        }
        if let firstTodo = todos.first {
            return firstTodo.text.split(separator: " ").prefix(6).joined(separator: " ")
        }
        return "Captured thought"
    }
}
