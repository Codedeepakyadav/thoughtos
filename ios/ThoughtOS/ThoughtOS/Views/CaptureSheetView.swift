import SwiftUI

struct CaptureSheetView: View {
    @EnvironmentObject private var controller: ThoughtOSController

    var body: some View {
        ZStack {
            Color(red: 0.03, green: 0.04, blue: 0.07).ignoresSafeArea()

            VStack(spacing: 22) {
                // Header
                HStack {
                    HStack(spacing: 8) {
                        Circle()
                            .fill(controller.phase == .saved ? Color.green : Color(red: 0.22, green: 0.74, blue: 0.97))
                            .frame(width: 8, height: 8)
                        Text(headerLabel)
                            .font(.system(size: 13, weight: .bold, design: .rounded))
                            .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(Color(red: 0.22, green: 0.74, blue: 0.97).opacity(0.14))
                    .clipShape(Capsule())

                    Spacer()

                    Menu {
                        ForEach(LanguageOption.all) { lang in
                            Button(lang.label) {
                                controller.selectedLangCode = lang.code
                            }
                        }
                    } label: {
                        Text(LanguageOption.all.first { $0.code == controller.selectedLangCode }?.label ?? "Auto")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(.white.opacity(0.9))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(Color.white.opacity(0.08))
                            .clipShape(Capsule())
                    }

                    Button {
                        controller.dismissCapture()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(.white.opacity(0.8))
                            .frame(width: 32, height: 32)
                            .background(Color.white.opacity(0.09))
                            .clipShape(Circle())
                    }
                }

                Spacer()

                if controller.phase == .saved, let saved = controller.lastSavedNote {
                    // Saved confirmation card
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 8) {
                            Text("\(saved.detectedLanguage) → EN")
                                .font(.system(size: 11, weight: .bold, design: .monospaced))
                                .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Color(red: 0.22, green: 0.74, blue: 0.97).opacity(0.16))
                                .clipShape(Capsule())

                            if saved.audioFileName != nil {
                                Text("M4A Saved")
                                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                                    .foregroundStyle(Color(red: 0.43, green: 0.91, blue: 0.72))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(Color.green.opacity(0.16))
                                    .clipShape(Capsule())
                            }
                        }

                        Text(saved.title)
                            .font(.system(size: 22, weight: .bold, design: .rounded))
                            .foregroundStyle(.white)

                        Text(saved.summary)
                            .font(.system(size: 14))
                            .foregroundStyle(.white.opacity(0.82))

                        if !saved.todos.isEmpty {
                            Divider().overlay(Color.white.opacity(0.12))
                            Text("EXTRACTED ACTIONS (\(saved.todos.count))")
                                .font(.system(size: 10, weight: .bold, design: .monospaced))
                                .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))

                            ForEach(saved.todos) { todo in
                                HStack(spacing: 8) {
                                    Circle()
                                        .fill(todo.priority.color)
                                        .frame(width: 7, height: 7)
                                    Text(todo.text)
                                        .font(.system(size: 13))
                                        .foregroundStyle(.white.opacity(0.92))
                                }
                            }
                        }
                    }
                    .padding(20)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.white.opacity(0.06))
                    .clipShape(RoundedRectangle(cornerRadius: 24))
                    .overlay(
                        RoundedRectangle(cornerRadius: 24)
                            .stroke(Color.green.opacity(0.32), lineWidth: 1)
                    )
                } else {
                    // Live Arc Reactor Listening View
                    ArcReactorView(size: 126, active: true, audioLevel: controller.audioLevel)

                    Text(String(format: "REC · %d:%02d  •  LIVE IN DYNAMIC ISLAND",
                                controller.elapsedSeconds / 60,
                                controller.elapsedSeconds % 60))
                        .font(.system(size: 11, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.white.opacity(0.6))

                    ScrollView {
                        Text(controller.liveTranscript.isEmpty
                             ? "Speak naturally in English, Hindi, Hinglish, or any language…\nYour original voice audio is saved locally."
                             : controller.liveTranscript)
                            .font(.system(size: 17, weight: .medium))
                            .foregroundStyle(controller.liveTranscript.isEmpty ? .white.opacity(0.5) : .white)
                            .multilineTextAlignment(.center)
                            .padding(18)
                            .frame(maxWidth: .infinity)
                    }
                    .frame(maxHeight: 190)
                    .background(Color.white.opacity(0.05))
                    .clipShape(RoundedRectangle(cornerRadius: 20))
                }

                if let err = controller.errorMessage {
                    Text(err)
                        .font(.system(size: 12))
                        .foregroundStyle(Color(red: 0.99, green: 0.83, blue: 0.30))
                        .multilineTextAlignment(.center)
                }

                Spacer()

                // Bottom CTA
                if controller.phase == .saved {
                    HStack(spacing: 12) {
                        Button("Capture Another") {
                            controller.beginCapture(trigger: "Suno")
                        }
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 13)
                        .background(Color.white.opacity(0.1))
                        .clipShape(Capsule())

                        Button("Done") {
                            controller.dismissCapture()
                        }
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(.black)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .background(Color(red: 0.22, green: 0.74, blue: 0.97))
                        .clipShape(Capsule())
                    }
                } else {
                    Button {
                        controller.finishAndStructure()
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: controller.phase == .processing ? "sparkles" : "stop.fill")
                                .font(.system(size: 13))
                            Text(controller.phase == .processing ? "Structuring…" : "Lock & Structure Thought")
                                .font(.system(size: 15, weight: .bold))
                        }
                        .foregroundStyle(.black)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 15)
                        .background(
                            LinearGradient(
                                colors: [
                                    Color(red: 0.05, green: 0.65, blue: 0.91),
                                    Color(red: 0.22, green: 0.74, blue: 0.97)
                                ],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .clipShape(Capsule())
                    }
                    .disabled(controller.phase == .processing)
                }
            }
            .padding(22)
        }
    }

    private var headerLabel: String {
        switch controller.phase {
        case .armed: return "Armed"
        case .listening: return "\"\(controller.matchedTrigger)\" · Listening"
        case .processing: return "Structuring Thought…"
        case .saved: return "Locked & Structured"
        }
    }
}
