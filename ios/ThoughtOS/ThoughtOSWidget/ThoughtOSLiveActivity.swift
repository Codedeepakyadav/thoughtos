import WidgetKit
import SwiftUI
import ActivityKit

// MARK: - Real iPhone 17 Pro Dynamic Island & Lock Screen Live Activity Widget

struct ThoughtOSLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ThoughtOSActivityAttributes.self) { context in
            // Lock Screen / Notification Banner presentation
            LockScreenThoughtBanner(state: context.state)
                .activityBackgroundTint(Color(red: 0.04, green: 0.05, blue: 0.08))
                .activitySystemActionForegroundColor(Color(red: 0.22, green: 0.74, blue: 0.97))
        } dynamicIsland: { context in
            DynamicIsland {
                // Expanded Dynamic Island (long-press / active capture on iPhone 17 Pro)
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        Image(systemName: iconName(for: context.state.phase))
                            .foregroundStyle(accentColor(for: context.state.phase))
                            .font(.system(size: 14, weight: .bold))
                        Text(context.state.triggerPhrase)
                            .font(.system(size: 12, weight: .bold, design: .rounded))
                            .foregroundStyle(.white)
                    }
                    .padding(.leading, 4)
                }

                DynamicIslandExpandedRegion(.trailing) {
                    Text(formatElapsed(context.state.elapsedSeconds))
                        .font(.system(size: 12, weight: .semibold, design: .monospaced))
                        .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                        .padding(.trailing, 4)
                }

                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 8) {
                        if context.state.phase == .saved, let title = context.state.savedTitle {
                            Text(title)
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(.white)
                                .lineLimit(2)
                            Text("\(context.state.actionCount) action item(s) locked locally")
                                .font(.system(size: 11, design: .monospaced))
                                .foregroundStyle(Color(red: 0.43, green: 0.91, blue: 0.72))
                        } else if context.state.phase == .processing {
                            HStack(spacing: 8) {
                                ProgressView()
                                    .tint(Color(red: 0.22, green: 0.74, blue: 0.97))
                                Text("Structuring thought & extracting actions…")
                                    .font(.system(size: 12, weight: .medium))
                                    .foregroundStyle(.white.opacity(0.85))
                            }
                        } else {
                            Text(context.state.liveTranscript.isEmpty
                                 ? "Listening in English, Hindi, or any language…"
                                 : context.state.liveTranscript)
                                .font(.system(size: 13))
                                .foregroundStyle(.white.opacity(0.92))
                                .lineLimit(2)

                            LiveMiniWaveform(level: context.state.audioLevel)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 4)
                    .padding(.bottom, 4)
                }
            } compactLeading: {
                // Compact pill left side inside iPhone 17 Pro hardware Dynamic Island
                Image(systemName: iconName(for: context.state.phase))
                    .foregroundStyle(accentColor(for: context.state.phase))
                    .font(.system(size: 13, weight: .bold))
            } compactTrailing: {
                // Compact pill right side
                if context.state.phase == .saved {
                    Image(systemName: "checkmark.circle.fill")
                        .foregroundStyle(Color(red: 0.06, green: 0.73, blue: 0.51))
                } else {
                    Text(formatElapsed(context.state.elapsedSeconds))
                        .font(.system(size: 11, weight: .semibold, design: .monospaced))
                        .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                }
            } minimal: {
                // Minimal pill when another Live Activity shares the Dynamic Island
                Image(systemName: "waveform")
                    .foregroundStyle(Color(red: 0.22, green: 0.74, blue: 0.97))
            }
            .widgetURL(URL(string: "thoughtos://capture"))
            .keylineTint(Color(red: 0.22, green: 0.74, blue: 0.97))
        }
    }

    private func iconName(for phase: CapturePhase) -> String {
        switch phase {
        case .armed: return "ear"
        case .listening: return "waveform"
        case .processing: return "sparkles"
        case .saved: return "checkmark.seal.fill"
        }
    }

    private func accentColor(for phase: CapturePhase) -> Color {
        switch phase {
        case .armed: return Color(red: 0.96, green: 0.62, blue: 0.04)
        case .listening: return Color(red: 0.22, green: 0.74, blue: 0.97)
        case .processing: return Color(red: 0.96, green: 0.62, blue: 0.04)
        case .saved: return Color(red: 0.06, green: 0.73, blue: 0.51)
        }
    }

    private func formatElapsed(_ sec: Int) -> String {
        let m = sec / 60
        let s = sec % 60
        return String(format: "%d:%02d", m, s)
    }
}

private struct LockScreenThoughtBanner: View {
    let state: ThoughtOSActivityAttributes.ContentState

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle()
                    .fill(Color(red: 0.22, green: 0.74, blue: 0.97).opacity(0.18))
                    .frame(width: 40, height: 40)
                Image(systemName: state.phase == .saved ? "checkmark" : "waveform")
                    .foregroundStyle(Color(red: 0.22, green: 0.74, blue: 0.97))
                    .font(.system(size: 16, weight: .bold))
            }

            VStack(alignment: .leading, spacing: 3) {
                Text(state.phase == .saved
                     ? (state.savedTitle ?? "Thought saved")
                     : "\(state.triggerPhrase) · Listening")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(.white)
                Text(state.liveTranscript.isEmpty
                     ? "Original audio saving locally on device"
                     : state.liveTranscript)
                    .font(.system(size: 12))
                    .foregroundStyle(.white.opacity(0.75))
                    .lineLimit(1)
            }
            Spacer()
        }
        .padding(14)
    }
}

private struct LiveMiniWaveform: View {
    let level: Double
    private let multipliers: [Double] = [0.4, 0.75, 1.0, 0.6, 0.9, 0.5, 0.85, 0.45]

    var body: some View {
        HStack(spacing: 4) {
            ForEach(Array(multipliers.enumerated()), id: \.offset) { _, m in
                Capsule()
                    .fill(
                        LinearGradient(
                            colors: [
                                Color(red: 0.22, green: 0.74, blue: 0.97),
                                Color(red: 0.96, green: 0.62, blue: 0.04)
                            ],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    .frame(width: 4, height: max(5, CGFloat(level * m * 18)))
            }
        }
    }
}

@main
struct ThoughtOSWidgetBundle: WidgetBundle {
    var body: some Widget {
        ThoughtOSLiveActivity()
    }
}
