# Masidy Developer Guide

This is the current contributor guide for the Masidy repository. It explains
how the application is divided, where a change belongs, and how to verify it.
For local credentials and Cloudflare resource setup, start with
[`setup.md`](./setup.md). Repository-specific coding and tooling rules live in
[`../AGENTS.md`](../AGENTS.md).

## Start here

1. Read [`../README.md`](../README.md) for product capabilities and the local
   quick start.
2. Read [`setup.md`](./setup.md), then run `bun install`, `bun run setup`, and
   `bun run dev` from the repository root.
3. Find the owning subsystem in the source map below before editing.
4. Update the corresponding types, callers, tests, and docs together.
5. Run the checks for every package you changed; root checks do not cover every
   workspace.

Do not read, paste, commit, or share `.dev.vars`, `.prod.vars`, or other files
containing credentials. Do not replace local files or revert work that is
unrelated to your task.

## System overview

Masidy consists of a React application and a Cloudflare Worker in one Vite
development/deployment project, plus a workspace package and an independently
tested TypeScript SDK.

```mermaid
flowchart LR
    Browser[React UI] <-->|HTTP and WebSocket| Worker[Cloudflare Worker + Hono]
    Worker --> D1[D1 + Drizzle]
    Worker --> AuthDO[ThinkAgent Durable Object]
    Worker --> Space[SpaceDO workspace Durable Object]
    AuthDO <-->|workspace RPC| Space
    Worker --> Gateway[AI Gateway and configured model providers]
    Space --> Bundle[worker-bundler]
    Bundle --> Loader[Worker Loader]
    Loader --> Preview[Dynamic Worker preview]
    Preview --> Facet[Generated App Facet + SQLite]
    Space -. optional version-history backend .-> Artifacts[Cloudflare Artifacts]
```

### Request and application flow

1. `worker/index.ts` is the Worker entry point and Durable Object export
   surface. It routes hostnames and preview/git-protocol traffic before
   delegating application/API handling to `worker/app.ts`.
2. `worker/app.ts` wires Hono middleware, security headers, CORS, CSRF,
   rate-limiting, and the default owner-only policy for `/api/*`.
   `worker/api/routes/index.ts` registers route modules. A public API endpoint
   must explicitly opt out of the default auth policy using the established
   route-auth pattern.
3. The React app is bootstrapped in `src/main.tsx`; `src/App.tsx` provides
   query persistence, auth, theme, feature flags, usage limits, the shared
   layout, and nested route rendering. Route definitions are centralized in
   `src/routes.tsx`.
4. For a build session, the chat UI uses `useChat` and the typed WebSocket
   protocol. The host behavior resolves model configuration and coordinates
   the Think agent with the app's SpaceDO workspace. The Think agent runs
   iterative model/tool turns; workspace operations are explicit RPC-backed
   tools, not arbitrary workspace shell access.
5. SpaceDO owns the live workspace. A deploy commits the chosen branch,
   bundles its files with `@cloudflare/worker-bundler`, and loads a Dynamic
   Worker preview. The generated app can run as a Durable Object Facet with
   its own SQLite database.
6. Cloudflare Artifacts is an optional durable history backend. When it is not
   enabled, the SpaceDO SQLite workspace backend is used. Do not assume every
   deployment has an Artifacts binding.

The Worker still exports legacy agent and sandbox classes used by older
paths. Confirm which behavior owns the feature before changing those systems;
the Think path and legacy phasic/agentic paths are not interchangeable.

## Repository map

| Path | Responsibility |
| --- | --- |
| `src/` | React UI, routes, frontend state, API client, and frontend API types |
| `src/routes/chat/` | Build-session UI, chat state, WebSocket handling, preview and workspace panels |
| `src/components/layout/` | Shared shell, sidebar, global header, and header context |
| `src/hooks/` | Frontend feature and data hooks |
| `src/lib/api-client.ts` | Typed HTTP boundary between the frontend and Worker API |
| `src/lib/query-keys.ts` | Central TanStack Query key hierarchy |
| `worker/index.ts` | Worker entry point, host routing, and Durable Object exports |
| `worker/app.ts` | Hono setup, middleware, auth defaults, and API route registration |
| `worker/api/routes/` | Route registration and HTTP boundary |
| `worker/api/controllers/` | HTTP handlers coordinating request validation and services |
| `worker/api/websocketTypes.ts` | Shared Worker/SDK WebSocket message protocol |
| `worker/agents/` | Agent host, behavior implementations, ThinkAgent integration, prompts, tools, and state |
| `worker/agents/core/behaviors/think.ts` | Host orchestration for Think behavior |
| `worker/agents/think/` | ThinkAgent, prompts, skills, question/browser/deploy/commit tools, and SpaceDO adapter |
| `worker/database/schema.ts` | Source of truth for D1 tables and Drizzle types |
| `worker/database/services/` | Domain persistence services backed by D1 |
| `worker/services/` | Worker integrations and infrastructure services (auth, OAuth, billing, rate limit, secrets, etc.) |
| `shared/` | Types and constants shared across app and Worker |
| `space/src/` | SpaceDO workspace, filesystem/versioning backends, deployment, and generated-app inspection |
| `space/types/index.d.ts` | Hand-maintained public package types; keep aligned with `space/src/index.ts` |
| `sdk/src/` | Public TypeScript client, session, state, HTTP/WebSocket protocol, and utilities |
| `sdk/test/` | SDK unit and integration tests; run with Bun, not the root Vitest suite |
| `packages/artifacts-viewer/` | Vendored Artifacts viewer integration |
| `container/` | Container/monitor support and legacy tooling; not the current Dynamic Worker preview path |
| `migrations/` | Generated D1 migration files; do not edit the Drizzle schema only and forget migration generation |
| `scripts/` | Interactive setup and deployment utilities |
| `test/` | Root Worker-pool tests and fixtures |
| `docs/` | Architecture, setup, invariants, and operational documentation |

Generated artifacts such as `space/dist/` are not source-of-truth files. Edit
the package source and rebuild instead.

## Frontend routes and state

The route tree in `src/routes.tsx` includes:

| Route | Screen |
| --- | --- |
| `/` | Home/marketing page |
| `/chat/:chatId` | New or existing build session |
| `/app/:id` | App detail, preview, and project actions |
| `/discover` | Public app discovery |
| `/apps` | Authenticated user's app list |
| `/profile` | Authenticated profile and activity |
| `/settings` | Account, usage, security, and integrations |
| `/pricing`, `/about`, `/terms`, `/privacy` | Marketing and legal pages |
| `/reset-password` | Password recovery |

Protected screens use `ProtectedRoute`. Shared application providers are
composed in `src/App.tsx`; do not add a competing provider or duplicate global
server-state cache.

Frontend server state belongs in TanStack Query:

- Add or reuse a hook in `src/hooks/` and use the existing `apiClient` methods.
- Add keys in `src/lib/query-keys.ts`; preserve hierarchical invalidation.
- Include account identity in user-specific keys or clear that data when the
  account changes.
- On successful mutations, update the cache or invalidate the relevant shared
  keys so other screens stay in sync.
- Keep client-only view state local or in its existing context.

All frontend HTTP requests should go through `src/lib/api-client.ts`; do not
add direct `fetch()` calls in components unless the existing boundary cannot
represent the operation and the deviation is justified.

For localization, use `useLocalization()` and add the same message key to all
locales in `src/lib/localization.tsx`. Keep the English catalog authoritative,
preserve the existing locale codes (`en`, `ar`, `it`), and verify Arabic RTL
layout as well as Italian text. Avoid adding hardcoded user-facing strings to
components.

## Worker API and persistence

### Add or change an HTTP endpoint

Follow the repository's existing route/controller/service conventions:

1. Define or update the contract in `src/api-types.ts` (and `shared/` only for
   types that truly cross the frontend/Worker boundary).
2. Add a typed method to `src/lib/api-client.ts`.
3. If persistence is required, update `worker/database/schema.ts`, generate a
   migration, and implement the operation in `worker/database/services/`.
4. Implement request handling in `worker/api/controllers/`.
5. Register the route in the appropriate `worker/api/routes/*Routes.ts` module
   and ensure that module is wired from `worker/api/routes/index.ts`.
6. Check auth, CSRF, rate limiting, ownership, failure responses, and the
   relevant caller/tests.

Every `/api/*` route is owner-only by default. Public routes must explicitly
follow the existing override pattern; do not make a whole route module public
to expose one endpoint.

### D1 schema and migrations

`worker/database/schema.ts` is the Drizzle schema source. Generate migrations
with `bun run db:generate`, review the generated files under `migrations/`,
then apply locally with `bun run db:migrate:local`. Remote migration commands
are operational/destructive: use them only when explicitly intended and with
the right Cloudflare environment.

Do not treat Durable Object SQLite as D1. D1 stores platform/account data;
each generated app Facet has isolated SQLite; SpaceDO also uses SQLite for its
workspace backend and deployment metadata.

### Secrets and credentials

Worker code reads Cloudflare bindings and secrets from `env`; do not use
Vite's `import.meta.env` in Worker code. Keep browser-safe configuration
separate from server credentials. User secret RPCs in `worker/services/secrets/`
have a documented `null`/`boolean`-on-failure contract; preserve it rather than
introducing thrown failures.

## Build sessions and WebSockets

The platform protocol is shared with the SDK, so a message change must be
coordinated across all three layers:

1. Add/update the discriminated message type in
   `worker/api/websocketTypes.ts`.
2. Implement sending/handling in `worker/agents/core/websocket.ts` and the
   owning behavior/tool path.
3. Handle it in
   `src/routes/chat/utils/handle-websocket-message.ts` and update UI state as
   needed.
4. Keep SDK protocol re-exports and SDK tests compatible.

Do not rename or repurpose existing message fields without checking session
restore/reconnect behavior. The frontend restores conversation and build
state after reconnect; deduplication rules are intentional.

## Think tools and workspace changes

There are two distinct tool-registration paths:

- Legacy/core tools live under `worker/agents/tools/toolkit/` and are
  registered through `worker/agents/tools/customTools.ts`.
- Think tools live under `worker/agents/think/` and are registered by
  `ThinkAgent.getTools()`. Think behavior does not use the legacy `buildTools`
  registry.

For a Think tool, add concrete input/output types, use the SpaceDO adapter
(`worker/agents/think/space-workspace-ops.ts`) for workspace operations, wire
the tool into `ThinkAgent`, and update the applicable prompt or skill. Add
focused tests for observable behavior. Keep the tool's failure behavior
explicit; do not hide errors behind success-shaped fallbacks.

SpaceDO's public RPC surface is implemented in
`space/src/space/durable-object.ts`; package exports are listed in
`space/src/index.ts` and typed in `space/types/index.d.ts`. If an RPC contract
changes, update its Worker-side stub/adapter and public type surface together.

## Generated app preview and version history

The current Think preview path is SpaceDO + Worker Loader + Dynamic Workers;
Docker containers and the legacy sandbox do not power this path. The relevant
implementation is under `space/src/space/`:

- `durable-object.ts` owns workspace RPC, preview serving, and database
  inspection.
- `fs-backend.ts` selects the SpaceDO filesystem/version-history backend.
- `artifacts-sync.ts` handles Artifacts-backed synchronization when enabled.
- `deploy-engine.ts` commits/reads a branch, bundles the app, and records the
  deployment bundle.
- `inspector-wrapper.ts` provides the generated app database inspector bridge.

Preview authorization and routing also cross the Worker boundary; see
`worker/api/handlers/space-preview.ts` and `worker/index.ts`. A preview bug may
be in URL/token routing, SpaceDO deployment state, bundling, Loader execution,
or the generated app itself. Identify which stage failed before changing code.

Cloudflare Artifacts is optional. Do not assume its binding exists or that
every SpaceDO is configured to use it. Review
[`architecture-diagrams.md`](./architecture-diagrams.md) and
[`llm.md#current-architecture`](./llm.md#current-architecture) for the current
data flow; the older sections in those files are marked historical.

## SDK and supporting packages

The SDK under `sdk/` is an independent Bun package. Its public API is exported
from `sdk/src/index.ts`; its WebSocket protocol is coupled to the Worker's
`worker/api/websocketTypes.ts`. Run SDK unit tests with
`bun run --cwd sdk test`. Integration tests require the local platform and
`VIBESDK_INTEGRATION_API_KEY`; see [`../AGENTS.md`](../AGENTS.md) and
[`../sdk/README.md`](../sdk/README.md) before running them.

`space/` is a root Bun workspace package (`workspace:*`) and is bundled before
the root app build. For changes there, run its typecheck and build in addition
to relevant root checks. `container/` and `SandboxDockerfile` contain older
container-oriented functionality; verify a consumer still uses it before
extending it.

## Verification

Use the smallest relevant check, then expand if the change crosses boundaries:

| Change | Checks |
| --- | --- |
| Root frontend or Worker | `bun run typecheck`; focused root test with `bunx vitest run path/to/test.test.ts`; `bun run lint` for lint-covered files |
| Root production bundle | `bun run build` (builds `space` and Vite/Worker; does not typecheck) |
| `space/` | `bun run --cwd space typecheck` and `bun run --cwd space build` |
| `sdk/` | `bun run --cwd sdk typecheck`, `bun run --cwd sdk test`, or `bun run --cwd sdk package` |
| WebSocket protocol | Root tests plus SDK tests |
| D1 schema | Migration generation/check and the focused service/controller tests |

Root Vitest uses the Cloudflare Workers pool and `wrangler.test.jsonc`. It
excludes `sdk/test/**` and `container/monitor-cli.test.ts`; SDK tests use Bun.
The ESLint config covers `src/**` and `worker/**` and intentionally ignores
tests, so a passing root lint is not a repository-wide validation result.

Pre-commit hooks typecheck staged TypeScript and run related tests.
`RUN_ALL_TESTS=1` opts into a broader test run; `SKIP_TESTS=1` bypasses hook
tests and should not be used to represent that tests passed.

## Configuration and deployment

- `wrangler.jsonc` is the primary Worker configuration; `wrangler.staging.jsonc`
  and `wrangler.test.jsonc` serve environment-specific workflows.
- After changing Wrangler bindings, run `bun run cf-typegen` and review
  `worker-configuration.d.ts`.
- `bun run setup` is interactive and can create/update local configuration and
  Cloudflare resources. Review its final report and generated diffs before
  proceeding.
- `bun run dev` runs the frontend and Worker together at
  `http://localhost:5173`; there is no separate Worker dev command.
- `bun run dev:browser` is an optional Chromium sidecar for agent browser-log
  inspection. Its absence does not prevent ordinary local development.
- `bun run deploy` uses `.prod.vars`; it is a production operation, not a local
  verification command.
- Dashboard-managed production vars are preserved by Wrangler `keep_vars`.
  Consult [`setup.md`](./setup.md#dashboard-managed-feature-toggles) before
  changing feature flags or bindings.

## Documentation and ownership

| Document | Use it for |
| --- | --- |
| [`../README.md`](../README.md) | Product overview and first-time local setup |
| [`setup.md`](./setup.md) | Cloudflare setup, variables, resources, deployment, troubleshooting |
| `development-guide.md` | Current source map and contributor change paths |
| [`llm.md`](./llm.md) | Current architecture summary at the top; remainder is explicitly legacy |
| [`architecture-diagrams.md`](./architecture-diagrams.md) | Current diagram and historical diagrams |
| [`usage-limits-ui.md`](./usage-limits-ui.md) | Usage and billing UI invariants |
| [`../space/README.md`](../space/README.md) | Space package's public API and runtime requirements |
| [`../sdk/README.md`](../sdk/README.md) | SDK API and integration examples |
| [`POSTMAN_COLLECTION_README.md`](./POSTMAN_COLLECTION_README.md) | Legacy Postman collection only; not authoritative current API docs |
| [`roadmap.md`](./roadmap.md) | Product planning; verify status against the application before relying on it |

Keep documentation close to its owner. Update this guide when a lasting
cross-package boundary or standard workflow changes; update setup and
feature-specific docs when their behavior changes. Prefer focused comments
explaining non-obvious intent over narrating straightforward code.
