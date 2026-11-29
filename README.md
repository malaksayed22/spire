# Spire

Veridian Dynamics Spire is a conversational interface for an agentic AI assistant. One Expo (React Native) codebase runs in the browser and on Android and iOS.

There is no backend. The agent is simulated on the device: every scenario returns mock data in the same shapes a real MCP-backed agent would stream, so the whole interface can be exercised end to end, offline.

## Free and open source only

Everything in the project is free to use: Expo SDK 58 with Expo Router, React Native and react-native-web, `@expo/vector-icons` for icons, `zod` for validation, and the open-licensed fonts Inter, JetBrains Mono and Instrument Serif. Builds use Expo's free EAS tier. No paid service, API key or account other than a free Expo account is needed.

## What you see

Signed in as **Malak** (Chief Financial Officer by default), the app has three areas:

- **Left sidebar:** brand, the destinations (Playground, Tasks, Decisions, History, News, Agent studio), Settings, and the profile card at the foot. Click the profile card to switch between the demo identities. The chevron at the top collapses the sidebar to an icon rail.
- **Centre:** the Playground. The greeting and a large command bar sit in the middle of the page. Once a message is sent, the bar docks at the bottom of the conversation.
- **Right, "Run settings":** the execution graph, immutable audit ledger and grounding sources. It is open by default on wide windows and toggles from the button at the top right of the conversation.

Other pages: Decisions, History (searchable list of past conversations), Settings, and Agent studio. Tasks and News are placeholders. Workspaces, CapEx Approvals and Fleet Management exist but are not in the sidebar; open them by address (`/workspaces`, `/capex`, `/fleet`).

### Responsive layout

| Width | Layout |
| --- | --- |
| 1100px and up | Sidebar, conversation and Run settings side by side |
| 768px to 1099px | Sidebar and conversation. Run settings is a slide-over |
| Below 768px | Conversation only. The sidebar and Run settings are slide-overs, opened by the menu button |

### Design principles

| Principle | Where it lives |
| --- | --- |
| Affordance and discoverability | Role-scoped suggestions, follow-up chips, a `/` command palette |
| State and reasoning transparency | Execution graph in the right plane and a live step label in the chat |
| Generative UI | Sortable tables, bar charts, approval, disambiguation and failure cards ([src/features/blocks](src/features/blocks)) |
| Explicit ambiguity resolution | "Replace the server" and "Delete the user account for Jordan" ask which one before anything proceeds |
| Immutable auditability | Append-only, hash-chained audit ledger recording each tool call |
| Human in the loop | State-changing calls wait in an approval card. Nothing runs until a person confirms |
| Graceful failure | A timed-out tool shows a plain-language failure card with Retry |
| Skeleton loaders | Skeletons shaped like the expected table, chart or card |
| Source citations | Documents and records behind each answer |

Visual language: a dark navy base shared by the sidebar and Run settings, Inter for prose and JetBrains Mono for IDs, figures and logs. Purple marks the page you are on. Amber means running, green means succeeded, red means a human is required.

## Try it

| Prompt | Shows |
| --- | --- |
| Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies | Table, chart, citations |
| Show server fleet status | 50-row sortable table |
| Replace the server | Two-step disambiguation, then a financial approval |
| Delete the user account for Jordan | Disambiguation, then a destructive approval |
| Show payroll | Graceful tool failure with Retry |
| `/` | Command palette |

## Setup

Requires Node.js 22.13 or newer.

```bash
npm install
npm run typecheck    # TypeScript
npm run lint         # ESLint
npx expo-doctor      # project health check
```

## Run

```bash
npm run web          # browser at http://localhost:8081
npm run android      # Android emulator or device
npm run ios          # iOS simulator (macOS only)
npm start            # Expo dev server; scan the QR code with Expo Go on a phone
```

## Build

### Web

```bash
npm run build:web    # static site in dist/
npm run serve:web    # serve dist/ locally to check it
```

### Android and iOS (EAS, free tier)

One-time setup:

```bash
npx eas-cli@latest login      # free Expo account
npx eas-cli@latest init       # links the project and writes the project ID into app.json
```

Then:

```bash
npm run build:android         # preview profile: an installable .apk
npm run build:ios             # preview profile: an iOS simulator build
```

Builds run on Expo's servers, so no Android Studio or Xcode is required. The `preview` profile in [eas.json](eas.json) produces an `.apk` and a simulator build. The `.apk` installs on an emulator or device. The iOS simulator build runs in the Xcode simulator on a Mac, or can be tried through Expo Go. A signed `.ipa` for the App Store needs a paid Apple Developer account and is outside the free tier.

To check that the app bundles for both native platforms without an account:

```bash
npx expo export --platform android --platform ios
```

The identifiers are set in [app.json](app.json): `ios.bundleIdentifier` and `android.package` are both `com.malak.spire`. Change them to your own before publishing.

## Structure

```text
src/
  app/            Expo Router routes (/, /session/[id], /tasks, /decisions, /history, /news, /agent-studio, /settings, ...)
  local/          The on-device service: router, store saved to AsyncStorage, audit chain, mock agent adapters
  api/            Client that calls the local service and validates every response with zod
  contract/       Shared request, response and stream types
  domain/         Types, personas, formatting
  agent/          Intent matching, run planning, scenarios, mock data
  state/          External store, reducer, actions, selector hooks
  features/
    shell/        Layout and slide-overs
    navigation/   Sidebar: brand, nav, settings link, profile card
    conversation/ Feed, command bar, slash palette, composer
    blocks/       Generative UI components
    audit/        Execution graph, ledger, sources
    pages/        Decisions, History, Tasks, News, Agent studio, ...
  theme/          Design tokens, fonts, layout hooks
  ui/             Primitives: text, buttons, chips, badges, skeleton
```

## Replacing the mock agent

The seam is [src/local/service.ts](src/local/service.ts): `startAgentRun` streams events from the mock adapter in `src/local/adapters`. To connect a real agent, stream the same events from your backend and keep the approval gate in front of every write. The request and event shapes are documented in [docs/spire-agent-contract.md](docs/spire-agent-contract.md).

## Known limits

- Data lives on the device (AsyncStorage) and is cleared when the app data or browser storage is cleared.
- The identity switcher stands in for authentication, and the password field on destructive actions only checks that it is filled.
- Tasks and News are placeholders.
- Source links point at `erp.veridian.example`, a reserved placeholder domain.
- File attach and drag-and-drop work on web only.
- Dark theme only.
- The Playwright UI tests in `e2e/` were written for the earlier sidebar and need updating before they are run.
