# VeilID — Zero-Knowledge Privacy Caller ID (Android, Windows & PWA)

A privacy-oriented cross-platform Caller ID app that **never asks for your details** — no sign-up, no phone verification, no contact-list upload, and no tracking.

## Supported Platforms
- **Android**: Native APK via [Capacitor](https://capacitorjs.com/) (`android/`) with `VeilIdCallScreeningService` (`android.telecom.CallScreeningService`).
- **Windows Desktop**: Native `.exe` installer & portable executable via [Electron](https://www.electronjs.org/) (`electron/`).
- **Web / PWA**: Installable Progressive Web App with offline Service Worker.

## Privacy Guarantees
- **Zero Account / Zero User Details**: Runs immediately with no registration.
- **100% Local-First IndexedDB**: Contacts, personal blocklists, regex spam rules, imported community hashes, and call logs stay strictly on your device.
- **k-Anonymity SHA-256 Prefix Lookup**: Phone numbers are normalized and hashed locally with Web Crypto (`SHA-256`). Only a 5-character hex prefix is checked against the bucket; the remaining 59 characters never leave your device.
- **Offline Community Blocklist Import**: Paste CSV, TXT, or JSON blocklists; numbers are immediately hashed into SHA-256 locally.
- **Live Incoming Call Simulator**: Test call screening and auto-blocking in real time.
- **GitHub Auto-Update & Download**: Anonymously checks public GitHub Releases (`api.github.com`) and selects the matching `.exe` (Windows), `.apk` (Android), or `.zip` (PWA) release asset.

## Development & Building

### Web / PWA
```bash
npm install
npm test
npm run build
```

### Windows Desktop (Electron)
```bash
npm run electron:dev     # Run Vite + Electron desktop window
npm run electron:build   # Build Windows NSIS installer & portable .exe in release/
```

### Android (Capacitor)
```bash
npm run cap:sync         # Build web bundle & sync into android/
npm run android:open     # Open project in Android Studio
```
