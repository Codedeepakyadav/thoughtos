import Foundation
import AVFoundation
import Speech
import ActivityKit
import Combine
import UIKit

/// Central ThoughtOS engine connecting:
/// 1. Real iPhone 17 Pro Dynamic Island via ActivityKit Live Activities
/// 2. Hands-free in-app wake detection ("Suno", "Hey Suno", "Arey Suno")
/// 3. Simultaneous high-clarity AVAudioRecorder capture (.m4a)
/// 4. Local-first Hinglish/English structuring & persistent vault storage
@MainActor
final class ThoughtOSController: ObservableObject {
    static let shared = ThoughtOSController()

    @Published var notes: [ThoughtNote] = []
    @Published var phase: CapturePhase = .armed
    @Published var isCaptureOpen: Bool = false
    @Published var isWakeArmed: Bool = false
    @Published var selectedLangCode: String = "en-IN"
    @Published var matchedTrigger: String = "Suno"
    @Published var liveTranscript: String = ""
    @Published var lastHeardPreview: String = ""
    @Published var elapsedSeconds: Int = 0
    @Published var audioLevel: Double = 0.12
    @Published var errorMessage: String?
    @Published var lastSavedNote: ThoughtNote?
    @Published var playingNoteID: UUID?

    private let store = ThoughtVaultStore.shared
    private let audioEngine = AVAudioEngine()
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private var speechRecognizer: SFSpeechRecognizer?
    private var audioRecorder: AVAudioRecorder?
    private var audioPlayer: AVAudioPlayer?
    private var activeRecordingFileName: String?
    private var elapsedTimer: Timer?
    private var meterTimer: Timer?
    private var liveActivity: Activity<ThoughtOSActivityAttributes>?
    private var restartWorkItem: DispatchWorkItem?

    private init() {
        notes = store.loadNotes()
    }

    // MARK: - Permissions
    func requestPermissions() async -> Bool {
        let speechStatus = await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { status in
                continuation.resume(returning: status)
            }
        }
        let micGranted = await AVAudioApplication.requestRecordPermission()
        guard speechStatus == .authorized && micGranted else {
            errorMessage = "Allow Microphone & Speech Recognition in iOS Settings so ThoughtOS can hear \"Suno\"."
            return false
        }
        errorMessage = nil
        return true
    }

    // MARK: - In-App Hands-Free Wake Word ("Suno", "Hey Suno", "Arey Suno")
    func toggleWakeArmed() {
        if isWakeArmed {
            stopWakeListener()
        } else {
            Task {
                guard await requestPermissions() else { return }
                startWakeListener()
            }
        }
    }

    func startWakeListener() {
        guard !isCaptureOpen else { return }
        stopAudioGraph()
        isWakeArmed = true
        lastHeardPreview = ""
        phase = .armed

        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetooth, .duckOthers])
            try session.setActive(true, options: .notifyOthersOnDeactivation)

            speechRecognizer = SFSpeechRecognizer(locale: Locale(identifier: selectedLangCode))
                ?? SFSpeechRecognizer(locale: Locale(identifier: "en-IN"))

            let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true
            request.addsPunctuation = false
            recognitionRequest = request

            let inputNode = audioEngine.inputNode
            let format = inputNode.outputFormat(forBus: 0)
            inputNode.removeTap(onBus: 0)
            inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                self?.recognitionRequest?.append(buffer)
            }

            audioEngine.prepare()
            try audioEngine.start()

            recognitionTask = speechRecognizer?.recognitionTask(with: request) { [weak self] result, error in
                Task { @MainActor [weak self] in
                    guard let self, self.isWakeArmed, !self.isCaptureOpen else { return }

                    if let result {
                        // Scan ALL alternatives (fixes iOS mishearing "Suno" as alt #2 or "so know")
                        let candidates = result.transcriptions.map { $0.formattedString }
                        if let best = candidates.first {
                            self.lastHeardPreview = String(best.suffix(42))
                        }
                        let m = WakeWordMatcher.match(in: candidates)
                        if m.matched {
                            UINotificationFeedbackGenerator().notificationOccurred(.success)
                            self.stopAudioGraph()
                            self.beginCapture(trigger: m.phrase, initialText: m.afterText)
                            return
                        }
                    }

                    if error != nil || (result?.isFinal ?? false) {
                        self.scheduleWakeRestart()
                    }
                }
            }
        } catch {
            errorMessage = "Could not start wake listener: \(error.localizedDescription)"
            isWakeArmed = false
        }
    }

    private func scheduleWakeRestart() {
        restartWorkItem?.cancel()
        let item = DispatchWorkItem { [weak self] in
            Task { @MainActor [weak self] in
                guard let self, self.isWakeArmed, !self.isCaptureOpen else { return }
                self.startWakeListener()
            }
        }
        restartWorkItem = item
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35, execute: item)
    }

    func stopWakeListener() {
        isWakeArmed = false
        lastHeardPreview = ""
        restartWorkItem?.cancel()
        stopAudioGraph()
    }

    // MARK: - Active Capture + Real Dynamic Island Live Activity
    func beginCapture(trigger: String = "Action Button", initialText: String = "") {
        Task {
            guard await requestPermissions() else { return }
            restartWorkItem?.cancel()
            stopAudioGraph()

            matchedTrigger = trigger
            liveTranscript = initialText
            elapsedSeconds = 0
            lastSavedNote = nil
            phase = .listening
            isCaptureOpen = true
            errorMessage = nil

            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            await startDynamicIslandActivity()

            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth])
                try session.setActive(true)

                // 1. Start real M4A audio recorder so original voice is ALWAYS preserved
                let fileName = "thought-\(Int(Date().timeIntervalSince1970))-\(UUID().uuidString.prefix(5)).m4a"
                let url = store.audioURL(for: fileName)
                let recSettings: [String: Any] = [
                    AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
                    AVSampleRateKey: 44100,
                    AVNumberOfChannelsKey: 1,
                    AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue
                ]
                let recorder = try AVAudioRecorder(url: url, settings: recSettings)
                recorder.isMeteringEnabled = true
                recorder.record()
                audioRecorder = recorder
                activeRecordingFileName = fileName

                // 2. Start live SFSpeechRecognizer transcription
                speechRecognizer = SFSpeechRecognizer(locale: Locale(identifier: selectedLangCode))
                    ?? SFSpeechRecognizer(locale: Locale(identifier: "en-IN"))

                let request = SFSpeechAudioBufferRecognitionRequest()
                request.shouldReportPartialResults = true
                recognitionRequest = request

                let inputNode = audioEngine.inputNode
                let format = inputNode.outputFormat(forBus: 0)
                inputNode.removeTap(onBus: 0)
                inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                    self?.recognitionRequest?.append(buffer)
                }

                audioEngine.prepare()
                try audioEngine.start()

                recognitionTask = speechRecognizer?.recognitionTask(with: request) { [weak self] result, _ in
                    Task { @MainActor [weak self] in
                        guard let self, let result, self.phase == .listening else { return }
                        let spoken = result.bestTranscription.formattedString
                        self.liveTranscript = initialText.isEmpty ? spoken : "\(initialText) \(spoken)"
                    }
                }

                // 3. Drive live equalizer + Dynamic Island updates
                elapsedTimer?.invalidate()
                elapsedTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
                    Task { @MainActor [weak self] in
                        guard let self, self.phase == .listening else { return }
                        self.elapsedSeconds += 1
                        await self.updateDynamicIslandActivity()
                    }
                }

                meterTimer?.invalidate()
                meterTimer = Timer.scheduledTimer(withTimeInterval: 0.12, repeats: true) { [weak self] _ in
                    Task { @MainActor [weak self] in
                        guard let self, let rec = self.audioRecorder, self.phase == .listening else { return }
                        rec.updateMeters()
                        let power = rec.averagePower(forChannel: 0) // -160 ... 0
                        let normalized = max(0.08, min(1.0, Double((power + 52) / 52)))
                        self.audioLevel = normalized
                    }
                }
            } catch {
                errorMessage = "Recording failed: \(error.localizedDescription)"
            }
        }
    }

    func finishAndStructure() {
        elapsedTimer?.invalidate()
        meterTimer?.invalidate()
        let recordedFile = activeRecordingFileName
        let duration = audioRecorder?.currentTime
        audioRecorder?.stop()
        audioRecorder = nil
        stopAudioGraph()

        phase = .processing
        Task {
            await updateDynamicIslandActivity()
            let text = liveTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
            let finalRaw = text.isEmpty ? "Voice thought saved (replay audio to listen and refine)." : text
            let result = ThoughtStructurer.process(rawTranscript: finalRaw, langCode: selectedLangCode)

            let note = ThoughtNote(
                title: result.title,
                summary: result.summary,
                rawTranscript: finalRaw,
                englishTranslation: result.englishTranslation,
                detectedLanguage: result.detectedLanguage,
                category: result.category,
                todos: result.todos,
                tags: result.tags,
                triggerPhrase: matchedTrigger,
                audioFileName: recordedFile,
                audioDurationSec: duration,
                needsReview: text.isEmpty ? true : result.needsReview,
                reviewReason: text.isEmpty ? "Audio saved cleanly without live text." : result.reviewReason
            )

            notes.insert(note, at: 0)
            store.saveNotes(notes)
            lastSavedNote = note
            phase = .saved
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            await updateDynamicIslandActivity(savedTitle: note.title, actionCount: note.todos.count)
        }
    }

    func dismissCapture() {
        elapsedTimer?.invalidate()
        meterTimer?.invalidate()
        audioRecorder?.stop()
        audioRecorder = nil
        activeRecordingFileName = nil
        stopAudioGraph()
        isCaptureOpen = false
        phase = .armed

        Task {
            await endDynamicIslandActivity()
            if isWakeArmed {
                scheduleWakeRestart()
            }
        }
    }

    private func stopAudioGraph() {
        recognitionRequest?.endAudio()
        recognitionRequest = nil
        recognitionTask?.cancel()
        recognitionTask = nil
        if audioEngine.isRunning {
            audioEngine.stop()
        }
        audioEngine.inputNode.removeTap(onBus: 0)
    }

    // MARK: - Real iPhone 17 Pro Dynamic Island (ActivityKit)
    private func startDynamicIslandActivity() async {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        await endDynamicIslandActivity()

        let attrs = ThoughtOSActivityAttributes()
        let state = ThoughtOSActivityAttributes.ContentState(
            phase: .listening,
            triggerPhrase: matchedTrigger,
            liveTranscript: liveTranscript,
            elapsedSeconds: 0,
            audioLevel: 0.3
        )
        do {
            liveActivity = try Activity<ThoughtOSActivityAttributes>.request(
                attributes: attrs,
                content: .init(state: state, staleDate: nil),
                pushType: nil
            )
        } catch {
            // Silently ignore if Live Activities are disabled in Settings
        }
    }

    private func updateDynamicIslandActivity(savedTitle: String? = nil, actionCount: Int = 0) async {
        guard let activity = liveActivity else { return }
        let state = ThoughtOSActivityAttributes.ContentState(
            phase: phase,
            triggerPhrase: matchedTrigger,
            liveTranscript: String(liveTranscript.suffix(90)),
            elapsedSeconds: elapsedSeconds,
            audioLevel: audioLevel,
            savedTitle: savedTitle,
            actionCount: actionCount
        )
        await activity.update(.init(state: state, staleDate: nil))
    }

    private func endDynamicIslandActivity() async {
        for activity in Activity<ThoughtOSActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        liveActivity = nil
    }

    // MARK: - Note & Audio Vault Actions
    func toggleTodo(noteID: UUID, todoID: UUID) {
        guard let idx = notes.firstIndex(where: { $0.id == noteID }),
              let tIdx = notes[idx].todos.firstIndex(where: { $0.id == todoID }) else { return }
        notes[idx].todos[tIdx].completed.toggle()
        notes[idx].updatedAt = Date()
        store.saveNotes(notes)
    }

    func toggleStar(noteID: UUID) {
        guard let idx = notes.firstIndex(where: { $0.id == noteID }) else { return }
        notes[idx].starred.toggle()
        store.saveNotes(notes)
    }

    func updateNote(_ updated: ThoughtNote) {
        guard let idx = notes.firstIndex(where: { $0.id == updated.id }) else { return }
        notes[idx] = updated
        store.saveNotes(notes)
    }

    func deleteNote(_ note: ThoughtNote) {
        store.deleteAudio(fileName: note.audioFileName)
        notes.removeAll { $0.id == note.id }
        store.saveNotes(notes)
    }

    func togglePlayback(for note: ThoughtNote) {
        if playingNoteID == note.id {
            audioPlayer?.stop()
            playingNoteID = nil
            return
        }
        guard let file = note.audioFileName else { return }
        let url = store.audioURL(for: file)
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
            audioPlayer = try AVAudioPlayer(contentsOf: url)
            audioPlayer?.play()
            playingNoteID = note.id
        } catch {
            errorMessage = "Could not play audio file."
        }
    }
}
