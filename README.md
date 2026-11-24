# Spire

Veridian Dynamics Spire is a conversational interface for an agentic AI assistant. One Expo (React Native) codebase runs in the browser (intranet) and on Android and iOS.

The agent is simulated. There is no backend: every scenario returns mock data through the same shapes a real MCP-backed agent would stream, so the UI can be exercised end to end.

## What it implements

The design follows the three reference documents: Executive Summary, Designing Principles and Stack Evaluation.

| Principle | Where it lives |
| --- | --- |
| Affordance and discoverability | Role-scoped suggestions on an empty conversation ([EmptyConversation.tsx](src/features/conversation/EmptyConversation.tsx)), follow-up chips, a `/` command palette |
| State and reasoning transparency | Execution graph stepper in the right plane ([ExecutionGraph.tsx](src/features/audit/ExecutionGraph.tsx)) and a live step label in the chat |
| Generative UI | Sortable tables, bar charts, approval, disambiguation and failure cards ([src/features/blocks](src/features/blocks)) |
| Explicit ambiguity resolution | "Replace the server" and "Delete the user account for Jordan" ask which one, and which budget, before anything proceeds |
| Immutable auditability | Append-only, hash-chained ledger storing the exact prompt beside each MCP call, with the payload one tap away ([domain/ledger.ts](src/domain/ledger.ts)) |
| Undo affordance / HITL | State-changing calls are held in an approval card. Nothing is sent until a person confirms. Destructive actions also require re-entering a password. |
| Graceful failure | A timed-out tool shows a plain-language failure card with Retry, never a stack trace |
| Skeleton loaders | Skeletons shaped like the expected table, chart or card instead of a spinner |
| Source citations | Documents and records behind each answer, linked to the source system |

### Layout: three planes

- **Left, 15 to 20%:** identity, mode indicator, role-based menu, searchable session memory tree.
- **Centre, 50 to 60%:** conversation, generative blocks, persistent command bar.
- **Right, 20 to 25%, collapsible:** execution graph, audit ledger, sources.

Below 1100px the right plane becomes a slide-over. Below 768px the left plane does too.

### Visual language

Dark slate base (`#0F172A` to `#1E293B`), Inter for prose, JetBrains Mono for IDs, figures, logs and code. Surfaces lighten to signal interactivity instead of using drop shadows. The accent colour is used only for action buttons. Amber means running, green means succeeded, red means a human is required.

## Try it

Use the identity switcher at the top of the left plane. Each role has its own menu, suggestions, sessions and ledger.

| Prompt | Shows |
| --- | --- |
| Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies | Table, chart, citations. Then "Actually, just show me the ones in the Dubai office" keeps context |
| Show server fleet status | 50-row sortable table with show-all |
| Replace the server | Two-step disambiguation, then a financial approval |
| Delete the user account for Jordan | Disambiguation, then a destructive approval with password |
| I want to book time off around the long weekend | Standard approval |
| Show payroll | Graceful tool failure with Retry |
| `/` | Command palette |

## Run

```bash
npm install
npm run typecheck
npm run web          # browser
npm run android      # emulator or device
npm run ios          # simulator (macOS)
```

Requires Node.js 22.13 or newer. On a phone, use Expo Go and scan the QR code from `npm start`.

## Build

```bash
npm run build:web    # static single-page site in dist/
npm run build:android
npm run build:ios    # simulator build
```

`build:android` and `build:ios` use EAS and need a free Expo account. Before publishing, change the identifiers in [app.json](app.json): `ios.bundleIdentifier` and `android.package` (currently `com.example.spire`).

## Structure

```text
src/
  app/            Expo Router routes: / and /session/[id]
  domain/         Types, personas, MCP tool registry, ledger sealing, formatting
  agent/          Intent matching, run planning and execution, scenarios, mock data
  state/          External store, reducer, actions, seed data, selector hooks
  features/
    shell/        Three-plane layout, slide-overs
    navigation/   Persona card, role menu, session tree
    conversation/ Feed, command bar, slash palette, composer
    blocks/       Generative UI components
    audit/        Execution graph, ledger, sources
  theme/          Design tokens, fonts, layout and reduced-motion hooks
  ui/             Primitives: text, buttons, chips, badges, skeleton
```

## Replacing the mock agent

The seam is [agent/runScenario.ts](src/agent/runScenario.ts). A run reports through a `RunSink` (step changes, ledger appends, a conclusion made of structured blocks), and approved writes go through `commitMutation`. To connect a real agent, stream the same events from your backend and keep the approval gate in front of every write.

## Known limits

- Data is in memory and resets on reload.
- The identity switcher stands in for authentication.
- The password field on destructive actions only checks that it is filled. Verify credentials on the server.
- Source links point at `erp.veridian.example`, a reserved placeholder domain.
- File attach and drag-and-drop work on web only.
- Dark theme only.
