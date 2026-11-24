## Phase 0: orientation (no code changed)

- **Stack:** Expo SDK 58 (`expo ~58.0.26`), React Native 0.88.1, React 19.3, `expo-router` ~58 (routes in `src/app`), `react-native-web` 0.21. Same source tree builds web, iOS and Android (see SE-01). So section 6.1 does not apply.
- **Backend at Phase 0:** none. The "agent" was an in-process simulation (`src/agent/**`, `setTimeout` pacing) and all state lived in client memory (README: "There is no backend … Data is in memory and resets on reload").
- **Run it:** `npm install`, then `npm run web`. Port 8081 on this machine is used by an unrelated app ("Status Board"), so Spire was run on `--port 8082`.
- **Routes at Phase 0:** `/` (Playground) and `/session/[id]`. Every other path silently rendered `/`.
- **Demo accounts at Phase 0:** a persona switcher (no login): Maya Chen (CEO), Omar Haddad (CFO), Lina Park (IT Operations Lead).
- **Git:** one commit ("Initial commit", the Expo template with `App.tsx`). All Spire code was uncommitted working-tree changes.
- **Tooling found:** `tsc` clean; `expo-doctor` 20/20; Playwright not a dependency (installed Chromium build 1234 used through `executablePath`); no ESLint config.
- **Phase 1 evidence:** `docs/conformance/phase1-probes/*.js` (the exact scripts run), screenshots `docs/conformance/_p*.png`.
