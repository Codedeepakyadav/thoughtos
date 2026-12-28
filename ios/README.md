# ThoughtOS — Native iOS App (iPhone 17 Pro Dynamic Island Edition)

This folder contains the **native SwiftUI + ActivityKit Dynamic Island + App Intents** iOS app for **ThoughtOS**.

## What makes this a real iOS app
- **Real Hardware Dynamic Island (`ActivityKit`):** [`ThoughtOSLiveActivity.swift`](ThoughtOS/ThoughtOSWidget/ThoughtOSLiveActivity.swift) renders live inside your **iPhone 17 Pro's real Dynamic Island** (compact icon + timer, expanded waveform + live transcript + saved confirmation) and on the **Lock Screen**.
- **Native Action Button & Siri Trigger (`AppIntents`):** [`ThoughtOSIntents.swift`](ThoughtOS/ThoughtOS/Intents/ThoughtOSIntents.swift) lets you launch straight into voice capture from the **Action Button**, **Back Tap**, **Control Center**, or by saying **`"Suno ThoughtOS"`** / **`"Hey Suno in ThoughtOS"`** to Siri.
- **Native Audio & Wake-Word Engine:** [`ThoughtOSController.swift`](ThoughtOS/ThoughtOS/Services/ThoughtOSController.swift) uses Apple's `AVAudioEngine` + `SFSpeechRecognizer` (scanning *all* transcription alternatives, including Hindi & English phonetic mishearings like `"so know"`, `"sew no"`, `"अरे सुनो"`), plus a live **`Heard: "..."`** readout inside the app.
- **Local M4A Audio Vault:** Original voice recordings are saved directly on your iPhone in `Documents/Recordings/` alongside structured English ideas & action items (`Documents/thoughtos_vault.json`). Zero paid servers required.

## Important iOS Limitation
Apple blocks **all** third-party apps (even native App Store apps) from listening continuously for a custom wake word like `"Suno"` while the iPhone is **locked** or in another app.
- **While ThoughtOS is open:** Toggle **Wake Armed** to trigger hands-free with **`"Suno"`**, **`"Hey Suno"`**, or **`"Arey Suno"`**.
- **From Lock Screen / any app:** Bind your **iPhone 17 Pro Action Button** → **Shortcut → Summon ThoughtOS** (or say **"Suno ThoughtOS"** to Siri). It opens immediately and launches the **real Dynamic Island Live Activity**.

## Install on Your iPhone 17 Pro (Requires a Mac with Xcode)

1. **Clone this repo on a Mac:**
   ```bash
   git clone https://github.com/Codedeepakyadav/thoughtos.git
   cd thoughtos/ios/ThoughtOS
   ```
2. **Generate the Xcode project with XcodeGen:**
   ```bash
   brew install xcodegen
   xcodegen generate
   open ThoughtOS.xcodeproj
   ```
3. **Sign & Run on your iPhone 17 Pro:**
   - Select both targets (**ThoughtOS** and **ThoughtOSWidget**) → **Signing & Capabilities** → pick your Apple ID / Team.
   - Plug in your **iPhone 17 Pro**, select it as the run destination, and press **⌘R**.
4. **Bind your Action Button:**
   - Open **iPhone Settings → Action Button → Shortcut → Listen with ThoughtOS** (or **ThoughtOS → Summon ThoughtOS**).
   - Enable **Live Activities** when prompted so ThoughtOS renders inside your real Dynamic Island.
