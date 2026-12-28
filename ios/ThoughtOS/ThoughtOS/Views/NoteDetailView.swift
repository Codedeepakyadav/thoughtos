import SwiftUI

struct NoteDetailView: View {
    @EnvironmentObject private var controller: ThoughtOSController
    @Environment(\.dismiss) private var dismiss

    @State var note: ThoughtNote
    @State private var tab: Int = 0 // 0=Structured, 1=English, 2=Original

    var body: some View {
        NavigationStack {
            ZStack {
                Color(red: 0.04, green: 0.05, blue: 0.08).ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        // Badges
                        HStack(spacing: 8) {
                            Text("\(note.detectedLanguage) → EN")
                                .font(.system(size: 11, weight: .bold, design: .monospaced))
                                .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Color(red: 0.22, green: 0.74, blue: 0.97).opacity(0.15))
                                .clipShape(Capsule())

                            Text(note.category.label)
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(note.category.color)

                            Spacer()

                            Text(note.triggerPhrase)
                                .font(.system(size: 11, design: .monospaced))
                                .foregroundStyle(.white.opacity(0.5))
                        }

                        TextField("Thought title", text: $note.title, axis: .vertical)
                            .font(.system(size: 24, weight: .bold, design: .rounded))
                            .foregroundStyle(.white)
                            .onChange(of: note.title) { _, _ in controller.updateNote(note) }

                        // Original Audio Playback Card
                        if note.audioFileName != nil {
                            HStack(spacing: 14) {
                                Button {
                                    controller.togglePlayback(for: note)
                                } label: {
                                    Image(systemName: controller.playingNoteID == note.id ? "stop.fill" : "play.fill")
                                        .font(.system(size: 16, weight: .bold))
                                        .foregroundStyle(.black)
                                        .frame(width: 44, height: 44)
                                        .background(Color(red: 0.22, green: 0.74, blue: 0.97))
                                        .clipShape(Circle())
                                }
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Original Voice Audio")
                                        .font(.system(size: 14, weight: .semibold))
                                        .foregroundStyle(.white)
                                    Text(String(format: "Saved locally (.m4a) · %.0fs", note.audioDurationSec ?? 0))
                                        .font(.system(size: 12, design: .monospaced))
                                        .foregroundStyle(.white.opacity(0.55))
                                }
                                Spacer()
                            }
                            .padding(14)
                            .background(Color.white.opacity(0.06))
                            .clipShape(RoundedRectangle(cornerRadius: 16))
                        }

                        // Comparison Tabs
                        Picker("Context", selection: $tab) {
                            Text("Structured").tag(0)
                            Text("English").tag(1)
                            Text("Original").tag(2)
                        }
                        .pickerStyle(.segmented)

                        Group {
                            if tab == 0 {
                                TextEditor(text: $note.summary)
                                    .scrollContentBackground(.hidden)
                                    .foregroundStyle(.white)
                                    .frame(minHeight: 110)
                                    .padding(10)
                                    .background(Color.white.opacity(0.05))
                                    .clipShape(RoundedRectangle(cornerRadius: 14))
                                    .onChange(of: note.summary) { _, _ in controller.updateNote(note) }
                            } else if tab == 1 {
                                TextEditor(text: $note.englishTranslation)
                                    .scrollContentBackground(.hidden)
                                    .foregroundStyle(.white)
                                    .frame(minHeight: 110)
                                    .padding(10)
                                    .background(Color.white.opacity(0.05))
                                    .clipShape(RoundedRectangle(cornerRadius: 14))
                                    .onChange(of: note.englishTranslation) { _, _ in controller.updateNote(note) }
                            } else {
                                VStack(alignment: .leading, spacing: 10) {
                                    TextEditor(text: $note.rawTranscript)
                                        .scrollContentBackground(.hidden)
                                        .foregroundStyle(.white)
                                        .frame(minHeight: 110)
                                        .padding(10)
                                        .background(Color.white.opacity(0.05))
                                        .clipShape(RoundedRectangle(cornerRadius: 14))

                                    Button {
                                        let re = ThoughtStructurer.process(rawTranscript: note.rawTranscript, langCode: "en-IN")
                                        note.title = re.title
                                        note.summary = re.summary
                                        note.englishTranslation = re.englishTranslation
                                        note.detectedLanguage = re.detectedLanguage
                                        note.needsReview = false
                                        controller.updateNote(note)
                                        tab = 0
                                    } label: {
                                        Label("Save & Re-structure", systemImage: "arrow.triangle.2.circlepath")
                                            .font(.system(size: 13, weight: .bold))
                                            .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                                    }
                                }
                            }
                        }

                        // Action Items
                        VStack(alignment: .leading, spacing: 10) {
                            Text("ACTION ITEMS")
                                .font(.system(size: 11, weight: .bold, design: .monospaced))
                                .foregroundStyle(.white.opacity(0.5))

                            ForEach(note.todos) { todo in
                                Button {
                                    controller.toggleTodo(noteID: note.id, todoID: todo.id)
                                    if let updated = controller.notes.first(where: { $0.id == note.id }) {
                                        note = updated
                                    }
                                } label: {
                                    HStack(spacing: 12) {
                                        Image(systemName: todo.completed ? "checkmark.square.fill" : "square")
                                            .foregroundStyle(todo.completed ? Color(red: 0.06, green: 0.73, blue: 0.51) : .white.opacity(0.45))
                                            .font(.system(size: 18))
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(todo.text)
                                                .strikethrough(todo.completed)
                                                .foregroundStyle(todo.completed ? .white.opacity(0.45) : .white)
                                                .font(.system(size: 14, weight: .medium))
                                                .multilineTextAlignment(.leading)
                                            if let due = todo.dueLabel {
                                                Text(due)
                                                    .font(.system(size: 11, design: .monospaced))
                                                    .foregroundStyle(todo.priority.color)
                                            }
                                        }
                                        Spacer()
                                    }
                                    .padding(12)
                                    .background(Color.white.opacity(0.05))
                                    .clipShape(RoundedRectangle(cornerRadius: 12))
                                }
                            }
                        }
                    }
                    .padding(20)
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button(role: .destructive) {
                        controller.deleteNote(note)
                        dismiss()
                    } label: {
                        Image(systemName: "trash")
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .fontWeight(.bold)
                }
            }
        }
    }
}
