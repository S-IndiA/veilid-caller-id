# VeilID — Zero-Knowledge Privacy Caller ID

A privacy-oriented Caller ID Progressive Web App (PWA) that **never asks for your details** — no sign-up, no phone verification, no contact-list upload, and no tracking.

## Privacy Guarantees
- **Zero Account / Zero User Details**: Runs immediately in your browser with no registration.
- **100% Local-First IndexedDB**: Contacts, personal blocklists, regex spam rules, imported community hashes, and call logs stay strictly on your device.
- **k-Anonymity SHA-256 Prefix Lookup**: Phone numbers are normalized and hashed locally with Web Crypto (`SHA-256`). Only a 5-character hex prefix is checked against the bucket; the remaining 59 characters never leave your device.
- **Offline Community Blocklist Import**: Paste CSV, TXT, or JSON blocklists; numbers are immediately hashed into SHA-256 locally.
- **Live Incoming Call Simulator**: Test call screening and auto-blocking in real time.
- **GitHub Auto-Update & Download**: Anonymously checks public GitHub Releases (`api.github.com`) for new versions and updates the PWA Service Worker.

## Local Development
```bash
npm install
npm test
npm run dev
```

## Production Build
```bash
npm run build
```
