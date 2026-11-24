# Spire server and agent contract

This document describes the HTTP API served by `server/` and the contract an agent implementation must meet. It matches the code in `src/contract/api.ts`, `src/contract/schemas.ts` and `server/**`. The only agent implementation today is the **mock adapter** (`server/adapters/mock`). A Bedrock-backed adapter replaces it without changing anything else (see the last section).

Run it with `npm run server` (or `npx tsx server/index.ts`). Tests: `npm run test:server`.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8787` | Listen port. |
| `SPIRE_DB` | `server/data/spire.db` | SQLite file. `:memory:` is allowed. |
| `SPIRE_STATIC_DIR` | unset | When set, that folder is served as a SPA at `/` with an `index.html` fallback for non-`/api` GETs. |
| `SPIRE_STEP_DELAY_SCALE` | `1` | Multiplier for simulated latency. `0` removes waiting. |
| `SPIRE_SOURCE_BASE_URL` | `https://erp.veridian.example` | Base of every citation and source link. |
| `SPIRE_ENABLE_DEBUG_ROUTES` | unset | `1` exposes `GET /api/_debug/throw`, which throws, to prove error masking. |
| `SPIRE_DEMO` | unset | `0` disables `POST /api/auth/switch`. |

CORS: the request `Origin` is reflected when it is `http(s)://localhost` or `127.0.0.1` on any port. `Authorization` and `Content-Type` are allowed. `OPTIONS` answers 204.

## Conventions

- **Timestamps** are ISO-8601 in UTC with a `Z` suffix (`2026-11-24T14:36:30.848Z`) everywhere on the wire. Conversation `createdAt`/`updatedAt` are the exception: they are client-owned epoch milliseconds, stored as sent.
- **Authentication**: `Authorization: Bearer <token>`. A missing, unknown or expired token gives `401 unauthenticated`.
- **JSON bodies** are validated with zod. Malformed JSON or a failed schema gives `400 invalid_request`. Default body limit is 256 KB; `PUT /api/conversations/:id` allows 2 MB (413 `invalid_request` above that).
- **Errors** always have the shape below, with a fresh correlation id:

```json
{"error":{"code":"forbidden_role","message":"Your role does not have access to this resource.","correlationId":"COR-BC69411C"}}
```

Codes: `unauthenticated` (401), `invalid_credentials` (401 login, 403 confirmation password, 429 when throttled), `forbidden_role` (403), `not_found` (404; also used for another user's resource), `invalid_request` (400, 413), `read_only_mode` (403), `confirmation_required` (403), `confirmation_invalid` (403), `confirmation_used` (403), `already_decided` (409), `audit_immutable` (405), `internal_error` (500).

**Masking rule.** An uncaught exception becomes `500 internal_error` with the fixed message `Something went wrong on our side. Quote this reference if you contact support.` The stack and original message are written to stderr only, tagged with the same correlation id. No stack, file path, SQL or internal message appears in any response body or stream event. This also holds mid-stream: an unexpected failure during a run becomes an `error` event with `code: "internal_error"` and the same fixed message.

## Authentication and session

Demo accounts (password `spire-demo` for all; only a scrypt hash is stored):

| personaId | Name | Role | defaultMode |
|---|---|---|---|
| `ceo` | Maya Chen, Chief Executive Officer | `executive` | `read-only` |
| `cfo` | Omar Haddad, Chief Financial Officer | `finance` | `executing` |
| `it` | Lina Park, IT Operations Lead | `it` | `executing` |

Tokens are 32 random bytes in hex, stored hashed server-side, valid 12 hours. Mode and enabled sources belong to the login session, server-side. Demo conversations and workspaces are created on an account's first login.

`SessionInfo` (returned by login, `GET /api/auth/me`, and the two `PUT /api/session/*` calls):

- `userId`, `personaId`, `displayName`, `title`, `initials`, `role`
- `menu`: flat list of `{id,label,icon,route}` (Feather icon names). Everyone: Playground `/`, Workspaces `/workspaces`, Decisions `/decisions`, Agent Studio `/agent-studio`. IT adds Fleet Management `/fleet`. Finance adds CapEx Approvals `/capex`. There is no History item.
- `suggestionSeeds`: role-scoped prompts for an empty conversation.
- `defaultMode`, `mode` (`read-only` | `executing`)
- `sources`: `GroundingSource[]` `{id,label,system,url,enabled}`.

Grounding sources: `internal-it-db` (Internal IT Database), `odoo-erp` (Odoo ERP), `global-procurement` (Global Procurement Portal), `supplier-api-v3` (Supplier API v3), `policy-library` (Policy Library), `legacy-asset-register` (Legacy Asset Register, disabled by default, used by nothing).

| Method and path | Auth | Request | Response | Errors |
|---|---|---|---|---|
| `POST /api/auth/login` | none | `{personaId,password}` | `LoginResponse {token,expiresAt,session}` | 400, 401 `invalid_credentials`, 429 after 10 failures per minute per persona |
| `POST /api/auth/logout` | token | none | `{ok:true}` | 401 |
| `GET /api/auth/me` | token | none | `SessionInfo` | 401 |
| `POST /api/auth/switch` | token | `{personaId}` | `LoginResponse` for the new persona; the old token is revoked | 400, 401, 403 `forbidden_role` when `SPIRE_DEMO=0` |
| `PUT /api/session/mode` | token | `{mode}` | `SessionInfo` | 400, 401 |
| `PUT /api/session/sources` | token | `{enabledSourceIds: string[]}` | `SessionInfo` | 400 for an unknown id, 401 |

## Endpoints

All are under `/api`. "token" means a bearer token is required.

### Conversations

| Method and path | Request | Response | Errors |
|---|---|---|---|
| `GET /conversations?q=` | none | `ConversationSummary[]`, newest first. `q` matches the title, any user message or any text block of an answer, case-insensitively. | 401 |
| `GET /conversations/:id` | none | `Conversation` | 401, 404 |
| `PUT /conversations/:id` | full `Conversation` JSON (`id` must equal the URL), max 2 MB | stored `Conversation` (upsert) | 400, 401, 404 (belongs to someone else), 413 |
| `DELETE /conversations/:id` | none | `{ok:true}` | 401, 404 |

Another user's conversation is always `404 not_found`.

### Agent run, commands

| Method and path | Request | Response | Errors |
|---|---|---|---|
| `POST /agent/run` | `AgentRunRequest` | `200 application/x-ndjson` stream (next section) | 400, 401 |
| `GET /commands` | none | `CommandEntry[]` `{id,label,description,toolId,template,scenarioId}`. `id` is the word after the slash: `invoices inventory fleet approvals leave policy assets book`. | 401 |

### Confirmation gate

| Method and path | Request | Response | Errors |
|---|---|---|---|
| `GET /actions?status=` | `pending` (default), `executed`, `declined` or `all` | `PendingAction[]` (the caller's own) | 400, 401 |
| `POST /actions/:id/challenge` | `{password?}` | `{confirmToken,expiresAt}` | 401, 404, 409 `already_decided`, 403 `read_only_mode`, 403/429 `invalid_credentials` |
| `POST /actions/:id/execute` | `{confirmToken}` | `{ledgerId,entry}` | 403 `confirmation_required`, `confirmation_invalid`, `confirmation_used`, `read_only_mode`; 404; 409 `already_decided` |
| `POST /actions/:id/decline` | none | `{ledgerId,entry}` | 401, 404, 409 `already_decided` |

### Audit

| Method and path | Request | Response | Errors |
|---|---|---|---|
| `GET /audit?sessionId=&access=&limit=` | `access` is `read` or `write`; `limit` 1 to 500, default 100 | `AuditCall[]`, the caller's rows, newest first | 400, 401 |
| `GET /audit/verify` | none | `{intact,count,headHash}` | 401 |
| `POST /audit` | `AppendAuditRequest` | `201 AuditCall`; server stamps id, user, time, hash and stores a prompt row | 400, 401 |
| `PUT`, `PATCH`, `DELETE` on `/audit` and `/audit/*` | any | none | `405 audit_immutable` (even without a token) |

### Page data

| Method and path | Auth | Response |
|---|---|---|
| `GET /health` | none | `{status:"ok",adapter:"mock",version}` |
| `GET /workspaces` | token | `Workspace[]` (the caller's; two seeded per persona) |
| `POST /workspaces` | token | body `{name,description,prompt}`, returns `201 Workspace` |
| `DELETE /workspaces/:id` | token | `{ok:true}`, 404 if not the caller's |
| `GET /decisions` | token | `DecisionItem[]`: the caller's pending and decided actions with `conversationTitle` |
| `GET /tools` | token | `ToolDescriptor[]` |
| `GET /sources` | token | `GroundingSource[]` with the session's `enabled` flags |
| `GET /fleet` | role `it` | `FleetServer[]`, 50 servers, each with a deterministic `mac`. Others get 403 `forbidden_role`. |
| `GET /capex` | role `finance` | `CapexRequest[]`, 8 requests (pending, approved, declined). A request approved through the gate shows `approved`. Others get 403 `forbidden_role`. |
| `GET /_debug/throw` | none, only with `SPIRE_ENABLE_DEBUG_ROUTES=1` | always `500 internal_error` |

Unknown routes give `404 not_found`. Delete and logout calls return `{ok:true}` with status 200.

## The agent stream

`POST /api/agent/run` takes:

```ts
type AgentRunRequest = {
  conversationId: string; messageId: string;
  prompt: string;                        // stored verbatim in audit_prompts
  directive: { scenarioId, params } | null;   // inline action, disambiguation, form
  invoke: { commandId, toolId } | null;       // slash palette
  sources: string[];                     // grounding sources for this run
  previousScenarioId: ScenarioId | null;
  attachments: { name, sizeBytes }[];
}
```

`directive`, `invoke`, `sources`, `previousScenarioId` and `attachments` may be omitted; they default to `null`, the session's enabled sources, `null` and `[]`. The effective sources are `sources` intersected with the sources enabled on the session. An unknown `commandId`, or a `toolId` that does not belong to the command, is `400 invalid_request` and stores nothing.

The response is `200`, `Content-Type: application/x-ndjson`, `Transfer-Encoding: chunked`, `Cache-Control: no-store`. Each line is one JSON event, flushed as soon as it exists. Clients parse every line with `parseStreamLine` from `src/contract`. If the client disconnects the server stops work.

### Routing modes

- `intent`: neither `invoke` nor `directive` is set. The server matches the prompt (`resolveRequest`) and, when `previousScenarioId` is `invoice-reconciliation`, lets a short follow-up name any office ("just London", "only the Berlin office").
- `forced`: `invoke` or `directive` is set. Intent matching is skipped. With `invoke`, the command's scenario runs and `routing.toolId` is the pinned `invoke.toolId`, whatever the prompt says. With `directive`, its scenario runs with its params.

### Event order

`run.started` -> `steps.planned` -> per step: `step running`, then `ledger` (only if the step makes a call), then `step done|failed|blocked` -> a final `step blocked` for the gate step when the answer waits for a human -> `block` events (a long table opens with its first 10 rows, the rest follows as `block.append` events about 120 ms apart) -> `citations` -> `followups` -> `run.finished`. The terminal event is `run.finished`, or `error` when a step failed. After `error` nothing else is sent.

### Event types, one captured example each

(Captured from a real run; long arrays are shortened where marked.)

`run.started`
```json
{"type":"run.started","runId":"run_e90dba47","messageId":"msg-1","routing":{"mode":"intent","scenarioId":"fleet-status","toolId":"asset-mgmt"},"expects":"table","ts":"2026-11-24T14:35:40.639Z"}
```

`steps.planned`
```json
{"type":"steps.planned","steps":[{"id":"msg-1-s0","label":"Parsing intent","tool":null,"status":"pending"},{"id":"msg-1-s1","label":"Querying Asset Mgmt MCP","tool":"asset-mgmt","status":"pending"},{"id":"msg-1-s2","label":"Scoring hardware health","tool":null,"status":"pending"},{"id":"msg-1-s3","label":"Synthesizing data","tool":null,"status":"pending"}],"ts":"2026-11-24T14:35:40.639Z"}
```

`step` (a step whose source is excluded ends `blocked` and its label gains a suffix)
```json
{"type":"step","stepId":"msg-1-s1","state":"running","ts":"2026-11-24T14:35:40.639Z"}
{"type":"step","stepId":"m2-s0","state":"blocked","label":"Fetch Inventory Data (source excluded)","ts":"2026-11-24T14:36:05.957Z"}
```

`ledger` (carries the stored `audit_calls` row)
```json
{"type":"ledger","entry":{"id":"ADT-73001","promptId":"PRM-73001","userId":"usr_it","sessionId":"conv-1","ts":"2026-11-24T14:35:40.641Z","prompt":"Show server fleet status","tool":"asset-mgmt","operation":"assets.list_servers","access":"read","protocol":"json-rpc","requestPayload":"{\n  \"jsonrpc\": \"2.0\",\n  \"id\": 1,\n  \"method\": \"assets.list_servers\", ...}","responseStatus":"ok","prevHash":"0000000000000000000000000000000000000000000000000000000000000000","hash":"a3ee20aacfc107312291907372855611cad421c9a8c401222256c461799ad1dc"},"ts":"2026-11-24T14:35:40.641Z"}
```

`block` (opening of a table with 2 of its 10 first rows shown; `block.append` below carries more rows)
```json
{"type":"block","block":{"id":"blk_a5d538c7","kind":"table","title":"Server fleet · 50 hosts","columns":[{"key":"host","label":"Host","kind":"id"},{"key":"mac","label":"MAC address","kind":"text"}, ...],"rows":[{"id":"sv-ruh-01","cells":{"host":"sv-ruh-01","site":"Riyadh","model":"HPE ProLiant DL380 Gen11","mac":"02:1f:cd:6f:6d:0d","age":6,"warranty":"2025-06-30","status":{"label":"Out of warranty","tone":"running"}}}, ...],"actions":[{"id":"act_582e7686","label":"Replace a server","request":{"scenarioId":"replace-server","params":{},"prompt":"Replace the server"}}]},"ts":"2026-11-24T14:35:40.655Z"}
```

`block.append`
```json
{"type":"block.append","blockId":"blk_a5d538c7","rows":[{"id":"sv-fra-03","cells":{"host":"sv-fra-03","site":"Frankfurt","model":"Dell PowerEdge R760","mac":"02:4d:90:92:c4:27","age":2,"warranty":"2029-06-30","status":{"label":"Healthy","tone":"success"}}}, ...],"ts":"2026-11-24T14:35:40.680Z"}
```

`citations`
```json
{"type":"citations","citations":[{"id":"cit_961c1775","title":"Server inventory export","reference":"ASSET-SRV-ALL","system":"Asset DB","url":"https://erp.veridian.example/assets/inventory/servers","claim":"The estate has 50 servers, 11 at end of life.","sourceId":"internal-it-db"}],"ts":"2026-11-24T14:35:40.688Z"}
```

`followups`
```json
{"type":"followups","items":["Replace the server","Show our MacBook Pro inventory"],"ts":"2026-11-24T14:35:40.688Z"}
```

`run.finished` (`complete`, or `awaiting-input` when an approval, disambiguation or form is open)
```json
{"type":"run.finished","status":"complete","ts":"2026-11-24T14:35:40.688Z"}
```

`error` (terminal; the matching `failure` block is sent just before it)
```json
{"type":"error","code":"tool_timeout","message":"Odoo HR did not respond in time","step":"Querying Odoo HR MCP","advice":"Retry in a minute, or ask for a narrower date range.","correlationId":"COR-8D4B2DA7","retryable":true,"ts":"2026-11-24T14:35:40.768Z"}
```

### Block kinds

Every block has `id` and `kind`. The client renders known kinds with its own component and **any other kind with a generic fallback** (a labelled key/value view of the block); an unknown kind must never crash the client. The server may add kinds at any time.

| kind | Shape |
|---|---|
| `text` | `{text}` with backtick spans. |
| `table` | `{title,columns[{key,label,kind}],rows[{id,cells}],actions[]}`. Long tables stream (see above). |
| `chart` | `{title,unit,bars[{label,value,tone}]}` |
| `disambiguation` | `{question,options[{id,label,detail,request}],freeText,resolution}`. `freeText` is always present: `{label,placeholder,request}`; the typed text is sent as `params.answer` on `request`. |
| `approval` | `{actionId,title,summary,risk,facts[],confirmLabel,mutation{tool,operation,protocol,payload},decision}`. `actionId` is the pending action registered on the server. |
| `failure` | `{title,detail,step,advice,correlationId,retry}` |
| `purchase_order` | `{poNumber,vendor,currency,lines[{description,quantity,unitPrice}],total,status}`. Always followed by its `approval`. |
| `form` | `{title,description,fields[{key,label,type,required,options[{value,label}]}],submitLabel,request,resolution}`. Submitting sends `request` as a directive with the field values merged into `params`. |
| `facility_booking` | `{room,building,start,end,capacity,status:"held"}`. The client has no component for it; it exercises the fallback. |

Captured examples:

```json
{"id":"blk_1a359e68","kind":"purchase_order","poNumber":"PO-2051","vendor":"Apple Authorized Reseller","currency":"USD","lines":[{"description":"MacBook Pro 16\" M4 · 24 GB","quantity":8,"unitPrice":3499}],"total":27992,"status":"draft"}
{"id":"blk_9cc24b73","kind":"form","title":"Replace a server","description":"3 servers are past end of life. Choose which one to replace and which budget funds it.","fields":[{"key":"server","label":"Which server should I replace?","type":"select","required":true,"options":[{"value":"sv-dxb-04","label":"sv-dxb-04 · Dell PowerEdge R660 · 9 yrs · Dubai"}, ...]},{"key":"budget","label":"Which budget should fund it?","type":"select","required":true,"options":[{"value":"it-infra","label":"IT Infrastructure CapEx · $120,000 remaining"}, ...]}],"submitLabel":"Prepare replacement","request":{"scenarioId":"replace-server","params":{},"prompt":"Replace the server"},"resolution":{"status":"open"}}
{"id":"blk_8bc603d6","kind":"facility_booking","room":"Al Fahidi Boardroom","building":"Dubai HQ Tower 2, Level 14","start":"2026-12-01T09:00:00.000Z","end":"2026-12-01T10:00:00.000Z","capacity":12,"status":"held"}
{"id":"blk_fc48e798","kind":"failure","title":"Odoo HR did not respond in time","detail":"...","step":"Querying Odoo HR MCP","advice":"Retry in a minute, or ask for a narrower date range.","correlationId":"COR-8D4B2DA7","retry":{"scenarioId":"payroll-lookup","params":{},"prompt":"Retry the payroll lookup"}}
```

The `replace-server` capability answers first with the `form` and makes no tool call and registers no action. A directive with `params.server` and `params.budget` then yields the purchase approval (risk `financial`). The `asset-lookup` capability (`\bAST-\d{3,6}\b` in the prompt) asks "The asset ID provided matches two devices. Did you mean X or Y?" and resumes with `params.assetId` and `params.device`.

### Grounding-source semantics

Each step that reads a source names it. If the source is not in the run's effective sources, that step ends `blocked` with ` (source excluded)` appended to its label, **no call is made and no `audit_calls` row is written**, the answer is a single text block naming the excluded source, and citations are empty. Citations are only ever returned for enabled sources and carry `claim`, `sourceId` and a `url` built from `SPIRE_SOURCE_BASE_URL`. `legacy-asset-register` is off by default and used by nothing.

## Audit

Two append-only tables hold the trail.

`audit_prompts` (`AuditPrompt`): `id` (`PRM-#####`), `userId`, `sessionId`, `ts`, `prompt`. A row is inserted the moment a run is accepted, with the prompt exactly as submitted (unicode and trailing spaces kept), even if the run makes no tool call.

`audit_calls` (`AuditCall`): `id` (`ADT-#####`), `promptId`, `userId`, `sessionId`, `ts`, `prompt`, `tool`, `operation`, `access` (`read`|`write`), `protocol`, `requestPayload` (the exact body sent, or for a declined call the body that would have been sent), `responseStatus` (`ok|declined|failed|blocked`), `prevHash`, `hash`. Every tool call is recorded: reads, executed writes, failed calls and declined writes.

`sessionId` is the conversation the call belongs to (`AgentRunRequest.conversationId`).

Ids come from database sequences and start at 73001 for both tables. There is no seeded audit history.

**Chain.** `hash = sha256(prevHash|id|ts|tool|operation|responseStatus|prompt|requestPayload)` (hex, fields joined with `|`). The first row's `prevHash` is 64 zeros. The chain is global across users. `GET /api/audit/verify` recomputes it from the first row.

**Enforcement.** SQLite triggers `BEFORE UPDATE` and `BEFORE DELETE` on both tables execute `RAISE(ABORT,'audit tables are append-only')`, and `recursive_triggers` is on so `INSERT OR REPLACE` cannot delete behind them. HTTP `PUT`/`PATCH`/`DELETE` on `/api/audit*` return `405 audit_immutable`. Someone who drops the triggers and edits a row is caught by `verify` (`intact:false`).

## Confirmation protocol

When a scenario proposes a state-changing call, the server registers a row in `pending_actions` (`ACT-xxxxxxxx`, owner, conversation, risk, mutation, status `pending`) and puts its id in the approval block's `actionId`. Nothing runs until the human confirms.

```
client                               server
  | POST /actions/:id/challenge        |
  |   {password?}  ------------------> | owner? pending? mode executing? 
  |                                    | destructive: password must verify (5 wrong/min/user)
  | <---- {confirmToken, expiresAt} -- | token: 32 random bytes, stored hashed, 120 s,
  |                                    |   bound to action + sha256(mutation) + user
  | POST /actions/:id/execute          |
  |   {confirmToken} ----------------> | token known, for this action and user, payload matches?
  |                                    | unused? unexpired? action pending? mode executing?
  |                                    | one transaction: burn token, claim action
  |                                    | adapter.commit(mutation)   (the write)
  |                                    | one transaction: append audit_calls (write, ok,
  |                                    |   payload as shown on the card), mark executed
  | <---- {ledgerId, entry} ---------- |
  | POST /actions/:id/decline          | append audit_calls (declined), mark declined,
  |   -----------------------------> | no write
```

Check order for `execute`: owner (404) -> token present (`confirmation_required`) -> token valid for this action, user and payload (`confirmation_invalid`) -> token unused (`confirmation_used`) -> unexpired (`confirmation_invalid`) -> action still pending (409 `already_decided`) -> mode `executing` (`read_only_mode`). A rejected request does not burn the token. Two simultaneous executes with one token produce exactly one write: the second sees the used token (403 `confirmation_used`). A unique index on the action id in `audit_calls` backs this at the database. If the write throws, the action returns to `pending`, a `failed` audit row is appended and the caller gets a masked 500.

Challenge order: owner (404) -> status pending (409) -> mode (`read_only_mode`) -> for risk `destructive`, the caller's own password (403 `invalid_credentials`; after 5 wrong passwords in a minute, 429 with the same code).

Scenarios that propose a write still return the approval block in read-only mode; the gate is at challenge and execute.

## What the real (Bedrock) adapter must implement

Implement `AgentAdapter` from `server/adapters/AgentAdapter.ts` and pass it to `createSpireApp(config, adapter)` in place of `createMockAdapter()`. The server owns HTTP, auth, audit storage, the confirmation gate and error masking; the adapter owns only decisions and tool calls.

```ts
type AgentAdapter = {
  name: 'mock' | 'bedrock';                       // reported by /api/health
  data: { listFleet(): FleetServer[]; listCapex(): CapexRequest[] };
  commands(): CommandEntry[];                     // /api/commands and invoke validation
  run(request: AgentRunRequest, ctx: AgentContext, emit: (e: StreamEvent) => Promise<void>): Promise<void>;
  commit(mutation: Mutation, ctx: CommitContext): Promise<void>;   // performs an approved write
  demoSeed?(personaId, now, sourceBaseUrl): { conversations; workspaces };  // omit in production
};
```

`run` must:

1. Route: when `request.invoke` is set, run that command's capability and tool (mode `forced`); when `request.directive` is set, run it as given (`forced`); otherwise decide from the prompt (`intent`). Report the choice in `run.started.routing`.
2. Emit events in the order above, one `emit` per event, each with a UTC ISO `ts`, and stop (reject or return) when `ctx.signal` aborts.
3. For every tool call it makes, call `ctx.recordToolCall(...)` and emit the returned row as a `ledger` event. Never write an audit row for a call it did not make. Record failed calls with `responseStatus:"failed"`.
4. Respect `ctx.enabledSources`: do not query or cite a source outside it. End the corresponding step `blocked` with the ` (source excluded)` label suffix, and say in a text block which source was excluded.
5. Never perform a write itself. For a state-changing proposal, call `ctx.registerPendingAction({title,risk,mutation})` and put the returned id in the approval block's `actionId`. Risk is `standard`, `financial` or `destructive`. The write happens later through `commit` after the human confirms.
6. Return citations with `claim`, `sourceId` and an absolute `url` built from `ctx.sourceBaseUrl`.
7. Stream long tables: open the block with a first chunk of rows, then send the rest as `block.append`.
8. Emit unknown block kinds freely, but never an event that fails `streamEventSchema`.
9. On a tool failure, end the failing step `failed`, emit a `failure` block and then a terminal `error` event with the same `step`, `advice` and `correlationId` (use `ctx.newCorrelationId()`). Do not put stack traces, paths, SQL or raw upstream messages in any event; log them to stderr with the correlation id.
10. Resolve `run` only after the terminal event (`run.finished` or `error`).

`commit` receives the exact `Mutation` that was shown on the approval card, performs the write against the real system and throws on failure. The server writes the audit row.

Hardcoded demo outputs keyed to demo prompts belong only under `server/adapters/mock`. Each file there starts with the banner `MOCK ADAPTER: simulated agent. Replace with a Bedrock-backed AgentAdapter; contract in docs/spire-agent-contract.md`.
