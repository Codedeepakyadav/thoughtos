import SwiftUI

struct ArcReactorView: View {
    var size: CGFloat = 60
    var active: Bool = false
    var audioLevel: Double = 0.25

    @State private var spinOuter = false
    @State private var spinInner = false

    var body: some View {
        ZStack {
            // Soft outer cyan halo
            Circle()
                .fill(
                    RadialGradient(
                        colors: [
                            Color(red: 0.22, green: 0.74, blue: 0.97).opacity(active ? 0.38 : 0.16),
                            .clear
                        ],
                        center: .center,
                        startRadius: size * 0.15,
                        endRadius: size * 0.65
                    )
                )
                .scaleEffect(active ? 1.0 + CGFloat(audioLevel * 0.32) : 1.0)
                .animation(.easeOut(duration: 0.1), value: audioLevel)

            // Outer segmented titanium cyan arc
            Circle()
                .trim(from: 0.04, to: 0.3)
                .stroke(Color(red: 0.22, green: 0.74, blue: 0.97), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
                .frame(width: size * 0.88, height: size * 0.88)
                .rotationEffect(.degrees(spinOuter ? 360 : 0))
            Circle()
                .trim(from: 0.38, to: 0.64)
                .stroke(Color(red: 0.22, green: 0.74, blue: 0.97), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
                .frame(width: size * 0.88, height: size * 0.88)
                .rotationEffect(.degrees(spinOuter ? 360 : 0))
            Circle()
                .trim(from: 0.72, to: 0.96)
                .stroke(Color(red: 0.22, green: 0.74, blue: 0.97), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
                .frame(width: size * 0.88, height: size * 0.88)
                .rotationEffect(.degrees(spinOuter ? 360 : 0))

            // Middle counter-rotating amber gold ring
            Circle()
                .trim(from: 0.08, to: 0.44)
                .stroke(Color(red: 0.96, green: 0.62, blue: 0.04), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                .frame(width: size * 0.62, height: size * 0.62)
                .rotationEffect(.degrees(spinInner ? -360 : 0))
            Circle()
                .trim(from: 0.56, to: 0.92)
                .stroke(Color(red: 0.96, green: 0.62, blue: 0.04), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                .frame(width: size * 0.62, height: size * 0.62)
                .rotationEffect(.degrees(spinInner ? -360 : 0))

            // Acoustic pulsing core
            Circle()
                .fill(Color(red: 0.22, green: 0.74, blue: 0.97))
                .frame(width: size * (0.24 + CGFloat(audioLevel * 0.12)), height: size * (0.24 + CGFloat(audioLevel * 0.12)))
                .animation(.easeOut(duration: 0.09), value: audioLevel)
            Circle()
                .fill(.white)
                .frame(width: size * 0.11, height: size * 0.11)
        }
        .frame(width: size, height: size)
        .onAppear {
            withAnimation(.linear(duration: active ? 3.2 : 8.0).repeatForever(autoreverses: false)) {
                spinOuter = true
            }
            withAnimation(.linear(duration: 4.8).repeatForever(autoreverses: false)) {
                spinInner = true
            }
        }
    }
}
