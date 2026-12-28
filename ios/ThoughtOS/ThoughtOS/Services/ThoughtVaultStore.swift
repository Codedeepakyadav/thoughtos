import Foundation

/// Local-first JSON & M4A audio vault inside the iOS app's Documents directory.
final class ThoughtVaultStore {
    static let shared = ThoughtVaultStore()

    private let docsURL: URL
    private let vaultURL: URL
    let recordingsURL: URL

    private init() {
        docsURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        vaultURL = docsURL.appendingPathComponent("thoughtos_vault.json")
        recordingsURL = docsURL.appendingPathComponent("Recordings", isDirectory: true)
        try? FileManager.default.createDirectory(at: recordingsURL, withIntermediateDirectories: true)
    }

    func loadNotes() -> [ThoughtNote] {
        guard let data = try? Data(contentsOf: vaultURL),
              let notes = try? JSONDecoder().decode([ThoughtNote].self, from: data) else {
            let samples = Self.sampleNotes()
            saveNotes(samples)
            return samples
        }
        return notes.sorted { $0.createdAt > $1.createdAt }
    }

    func saveNotes(_ notes: [ThoughtNote]) {
        guard let data = try? JSONEncoder().encode(notes) else { return }
        try? data.write(to: vaultURL, options: .atomic)
    }

    func audioURL(for fileName: String) -> URL {
        recordingsURL.appendingPathComponent(fileName)
    }

    func deleteAudio(fileName: String?) {
        guard let fileName else { return }
        try? FileManager.default.removeItem(at: audioURL(for: fileName))
    }

    private static func sampleNotes() -> [ThoughtNote] {
        [
            ThoughtNote(
                createdAt: Date().addingTimeInterval(-1800),
                title: "Weekend chai pop-up & QR menu concept",
                summary: "A cozy Sunday morning chai pop-up idea with a 3-cup tasting flight (Masala, Adrak-Tulsi, Rose Cardamom) and WhatsApp pre-orders.",
                rawTranscript: "Arey suno yaar ek idea aaya hai — Sunday morning terrace pe chai pop-up kar sakte hain. Kal Rohan ko message karna hai cups aur stamp ke liye.",
                englishTranslation: "I got an idea — we can host a Sunday morning terrace chai pop-up. Tomorrow I need to message Rohan for cups and stamps.",
                detectedLanguage: "Hinglish",
                category: .creative,
                todos: [
                    ThoughtTodoItem(text: "Message Rohan about kraft cups and stamp", priority: .medium, dueLabel: "Tomorrow"),
                    ThoughtTodoItem(text: "Create WhatsApp pre-order link", priority: .high, dueLabel: "This week"),
                ],
                tags: ["chai-popup", "weekend"],
                triggerPhrase: "Arey Suno",
                needsReview: false,
                starred: true,
                isSample: true
            ),
            ThoughtNote(
                createdAt: Date().addingTimeInterval(-7200),
                title: "Evening groceries & dentist reschedule",
                summary: "Buy spinach, tomatoes, oats, and coffee beans after work. Call the dentist before 6 PM to shift Friday's slot to Tuesday.",
                rawTranscript: "आज शाम को सब्ज़ी लेनी है और 6 बजे से पहले डेंटिस्ट को कॉल करके फ्राइडे का अपॉइंटमेंट ट्यूज़डे को शिफ्ट करना है।",
                englishTranslation: "This evening I need to buy vegetables and call the dentist before 6 PM to shift Friday's appointment to Tuesday.",
                detectedLanguage: "Hindi",
                category: .errands,
                todos: [
                    ThoughtTodoItem(text: "Call dentist before 6 PM to shift Friday slot", priority: .high, dueLabel: "Today"),
                    ThoughtTodoItem(text: "Pick up spinach, tomatoes, oats, and coffee", priority: .medium, dueLabel: "Today"),
                ],
                tags: ["groceries", "follow-up"],
                triggerPhrase: "Hey Suno",
                needsReview: true,
                reviewReason: "Verify 6 PM dentist deadline.",
                isSample: true
            ),
        ]
    }
}
