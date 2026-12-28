import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var controller: ThoughtOSController
    @State private var selectedTab: Int = 0 // 0=Stream, 1=Actions
    @State private var selectedNote: ThoughtNote?
    @State private var searchText: String = ""

    private var filteredNotes: [ThoughtNote] {
        guard !searchText.trimmingCharacters(in: .whitespaces).isEmpty else {
            return controller.notes
        }
        let q = searchText.lowercased()
        return controller.notes.filter {
            $0.title.lowercased().contains(q) ||
            $0.summary.lowercased().contains(q) ||
            $0.rawTranscript.lowercased().contains(q)
        }
    }

    private var openActionsCount: Int {
        controller.notes.flatMap(\.todos).filter { !$0.completed }.count
    }

    var body: some View {
        NavigationStack {
            ZStack(alignment: .bottomTrailing) {
                Color(red: 0.03, green: 0.04, blue: 0.07).ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        // Top Wake Status Card (with live "Heard:" readout so user knows mic works!)
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                HStack(spacing: 8) {
                                    Circle()
                                        .fill(controller.isWakeArmed ? Color(red: 0.06, green: 0.73, blue: 0.51) : Color.gray)
                                        .frame(width: 8, height: 8)
                                    Text(controller.isWakeArmed ? "Wake Armed · In-App" : "Say \"Suno\", \"Hey Suno\", or \"Arey Suno\"")
                                        .font(.system(size: 13, weight: .bold))
                                        .foregroundStyle(.white)
                                }
                                Spacer()
                                Toggle("", isOn: Binding(
                                    get: { controller.isWakeArmed },
                                    set: { _ in controller.toggleWakeArmed() }
                                ))
                                .labelsHidden()
                                .tint(Color(red: 0.06, green: 0.73, blue: 0.51))
                            }

                            if controller.isWakeArmed {
                                Text(controller.lastHeardPreview.isEmpty
                                     ? "Listening via native Apple SFSpeechRecognizer…"
                                     : "Heard: \"\(controller.lastHeardPreview)\"")
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                                    .lineLimit(1)
                            } else {
                                Text("Bind iPhone 17 Pro Action Button → \"Summon ThoughtOS\" for instant Lock Screen Dynamic Island launch.")
                                    .font(.system(size: 11))
                                    .foregroundStyle(.white.opacity(0.55))
                            }
                        }
                        .padding(14)
                        .background(Color.white.opacity(0.055))
                        .clipShape(RoundedRectangle(cornerRadius: 18))
                        .overlay(
                            RoundedRectangle(cornerRadius: 18)
                                .stroke(controller.isWakeArmed
                                        ? Color(red: 0.06, green: 0.73, blue: 0.51).opacity(0.45)
                                        : Color.white.opacity(0.08), lineWidth: 1)
                        )

                        // Tabs
                        Picker("View", selection: $selectedTab) {
                            Text("Stream (\(controller.notes.count))").tag(0)
                            Text("Actions (\(openActionsCount))").tag(1)
                        }
                        .pickerStyle(.segmented)

                        if selectedTab == 0 {
                            ForEach(filteredNotes) { note in
                                Button {
                                    selectedNote = note
                                } label: {
                                    ThoughtCardView(note: note)
                                }
                                .buttonStyle(.plain)
                            }
                        } else {
                            let allPairs = controller.notes.flatMap { n in n.todos.map { (n, $0) } }
                            ForEach(allPairs, id: \.1.id) { note, todo in
                                HStack(spacing: 12) {
                                    Button {
                                        controller.toggleTodo(noteID: note.id, todoID: todo.id)
                                    } label: {
                                        Image(systemName: todo.completed ? "checkmark.square.fill" : "square")
                                            .font(.system(size: 20))
                                            .foregroundStyle(todo.completed ? Color(red: 0.06, green: 0.73, blue: 0.51) : .white.opacity(0.45))
                                    }
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(todo.text)
                                            .strikethrough(todo.completed)
                                            .foregroundStyle(todo.completed ? .white.opacity(0.45) : .white)
                                            .font(.system(size: 14, weight: .medium))
                                        Text(note.title)
                                            .font(.system(size: 11, design: .monospaced))
                                            .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                                            .lineLimit(1)
                                    }
                                    Spacer()
                                }
                                .padding(14)
                                .background(Color.white.opacity(0.05))
                                .clipShape(RoundedRectangle(cornerRadius: 14))
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 100)
                }

                // Floating Jarvis Arc Reactor Trigger Orb
                Button {
                    controller.beginCapture(trigger: "Suno")
                } label: {
                    ArcReactorView(size: 66, active: controller.isWakeArmed, audioLevel: 0.25)
                        .background(Color(red: 0.04, green: 0.06, blue: 0.09))
                        .clipShape(Circle())
                        .shadow(color: Color(red: 0.22, green: 0.74, blue: 0.97).opacity(0.45), radius: 16)
                }
                .padding(.trailing, 20)
                .padding(.bottom, 18)
                .accessibilityLabel("Summon ThoughtOS Dynamic Island Listener")
            }
            .navigationTitle("ThoughtOS")
            .searchable(text: $searchText, prompt: "Search thoughts, Hindi, tags…")
            .fullScreenCover(isPresented: $controller.isCaptureOpen) {
                CaptureSheetView()
                    .environmentObject(controller)
            }
            .sheet(item: $selectedNote) { note in
                NoteDetailView(note: note)
                    .environmentObject(controller)
            }
        }
    }
}

private struct ThoughtCardView: View {
    let note: ThoughtNote

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Text(note.detectedLanguage == "English" ? "EN" : "\(note.detectedLanguage)→EN")
                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                    .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(Color(red: 0.22, green: 0.74, blue: 0.97).opacity(0.16))
                    .clipShape(Capsule())

                Circle().fill(note.category.color).frame(width: 6, height: 6)
                Text(note.category.label)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(.white.opacity(0.72))

                Spacer()

                if note.starred {
                    Image(systemName: "star.fill")
                        .font(.system(size: 12))
                        .foregroundStyle(Color(red: 0.96, green: 0.62, blue: 0.04))
                }
            }

            Text(note.title)
                .font(.system(size: 17, weight: .bold, design: .rounded))
                .foregroundStyle(.white)
                .multilineTextAlignment(.leading)

            Text(note.summary)
                .font(.system(size: 13))
                .foregroundStyle(.white.opacity(0.74))
                .lineLimit(3)
                .multilineTextAlignment(.leading)

            HStack {
                if note.audioFileName != nil {
                    Label("Audio saved", systemImage: "waveform")
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(Color(red: 0.43, green: 0.91, blue: 0.72))
                } else if note.isSample {
                    Text("Demo sample")
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(.white.opacity(0.42))
                }
                Spacer()
                Text("\(note.todos.filter(\.completed).count)/\(note.todos.count) done")
                    .font(.system(size: 11, design: .monospaced))
                    .foregroundStyle(.white.opacity(0.48))
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.055))
        .clipShape(RoundedRectangle(cornerRadius: 20))
        .overlay(
            RoundedRectangle(cornerRadius: 20)
                .stroke(Color.white.opacity(0.09), lineWidth: 1)
        )
    }
}
