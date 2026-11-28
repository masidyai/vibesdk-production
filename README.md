# Masidy

> Build, preview, and deploy full-stack web apps by describing what you want to make.

<div align="center">

**[Visit Masidy](https://masidy.dev)**

</div>

## What is Masidy?

Masidy is an AI-powered application builder. Describe an app, answer clarifying questions, and work with the agent as it plans, edits files, deploys previews, inspects errors, and iterates with you in the loop. The interface supports English, Arabic, and Italian.

The platform runs on Cloudflare. Think drives the agentic model-and-tool loop, a Durable Object provides an isolated workspace for each project, Dynamic Workers serve generated application previews, Durable Object Facets provide per-app SQLite storage, and Cloudflare Artifacts can provide durable git history and restore points.

## Capabilities

- **Agentic code generation**: Build iteratively through a model-and-tool loop instead of a fixed sequence of generation phases.
- **Human-in-the-loop clarification**: Let the agent ask structured questions when a request is underspecified.
- **Live workspace**: Follow generated files and edits in an integrated code editor.
- **Dynamic previews**: Bundle generated code and load each preview as a Dynamic Worker without a long-running development server.
- **Browser verification**: Inspect browser console output, repair runtime errors, and redeploy in the same loop.
- **Application data**: Give each generated app isolated SQLite-backed storage through a Durable Object Facet, with database inspection and reset controls.
- **Version history**: Save agent-created restore points and roll back without rewriting existing history. Cloudflare Artifacts is optional; the default workspace stores history in SQLite.
- **Model flexibility**: Route configured model providers through AI Gateway with centralized observability and caching.
- **Realtime progress**: Stream agent output, tool activity, file changes, and deployment status to the UI.
- **Project export**: Export generated projects when you want to continue development outside Masidy.

## Architecture

| Component | Role |
|---|---|
| `ThinkAgent` | Cloudflare Think agent backed by a Durable Object; owns the conversation, tools, and model-and-tool loop |
| `SpaceDO` | Durable Object that provides each project's isolated workspace and files |
| Cloudflare Artifacts | Optional binding for durable commits, branches, history, and restore points |
| Worker Loader | Binding that loads bundled code as a Dynamic Worker preview |
| Generated `App` | Durable Object Facet with isolated SQLite storage |
| AI Gateway | Routes configured model providers with observability and caching |

```mermaid
flowchart LR
    U[User] <--> T[ThinkAgent]
    T <--> M[Models via AI Gateway]
    T <--> S[SpaceDO workspace]
    S -. optional .-> A[Cloudflare Artifacts]
    S -. default backend .-> DB[SpaceDO SQLite workspace]
    S --> L[Worker Loader]
    L --> W[Dynamic Worker preview]
    W <--> F[App Facet + SQLite]
```

### Agent and tools

Think manages conversation history, streaming, skills, and the iterative model-and-tool loop. Its explicit tools read and edit the SpaceDO workspace, create restore points, deploy previews, inspect browser logs, and ask clarifying questions. Bash access is disabled.

### Previews and application data

Masidy bundles each deployment with `@cloudflare/worker-bundler` and loads it through the Worker Loader binding. Static assets are served by SpaceDO, while backend requests and WebSockets are forwarded to the generated `App` Durable Object Facet. Each Facet has isolated SQLite storage that users can inspect and reset.

### Files and version history

SpaceDO is the workspace and file layer. When Artifacts are enabled, Cloudflare Artifacts stores durable git history; otherwise, the default SQLite workspace filesystem stores it. Rollback restores a selected tree, creates a new commit on the current branch, and redeploys without rewriting history.

## Agent workflow

1. **Understand**: Read the request and ask structured questions when important details are missing.
2. **Build**: Create and edit files in the SpaceDO workspace.
3. **Save**: Record coherent restore points in the configured version-history backend.
4. **Deploy**: Commit and bundle the current branch into a Dynamic Worker preview.
5. **Verify**: Inspect the live preview and browser console output.
6. **Repair**: Fix build or runtime errors and repeat the deploy-and-verify loop.
7. **Stream**: Continuously surface output, tool calls, files, and preview status in the UI.

## Self-host Masidy

For a production deployment you will need:

- A Cloudflare account with the required Workers features enabled.
- A Workers Paid plan and Workers for Platforms access for production app previews.
- A Cloudflare API token with permissions for the resources created by setup.
- Credentials for at least one supported model provider, or provider credentials configured in AI Gateway.
- A custom domain and DNS configuration for production app URLs.

Authentication providers and optional integrations depend on your deployment. See the [setup guide](docs/setup.md) for Cloudflare permissions, DNS, AI Gateway, provider, OAuth, local, and production configuration.

The repository is [masidyai/vibesdk-production](https://github.com/masidyai/vibesdk-production). Follow the setup guide before deploying; the one-click Cloudflare template for the upstream VibeSDK is not a deployment path for this repository.

## Documentation map

- [Developer guide](docs/development-guide.md) — source map, architecture, key flows, change paths, testing, and contributor workflow.
- [Setup guide](docs/setup.md) — local setup, Cloudflare resources, configuration, troubleshooting, and deployment.
- [Current architecture notes](docs/llm.md#current-architecture) — concise Think/SpaceDO/preview overview. The remainder is explicitly marked as historical.
- [Architecture diagrams](docs/architecture-diagrams.md) — current diagram followed by clearly labeled legacy diagrams.
- [Usage-limit UI invariants](docs/usage-limits-ui.md) — required reading before changing credits, limits, or related popups.
- [Space package guide](space/README.md) — reusable workspace/preview package.
- [SDK guide](sdk/README.md) — TypeScript SDK usage and tests.
- [Postman collection notes](docs/POSTMAN_COLLECTION_README.md) — legacy API collection; verify endpoints against current routes before relying on examples.

## Local development

### Prerequisites

- Node.js 22 or later
- [Bun](https://bun.sh/)
- A Cloudflare account and API token

### Quick start

```bash
git clone https://github.com/masidyai/vibesdk-production.git
cd vibesdk-production
bun install
bun run setup
bun run dev
```

Open `http://localhost:5173`. `bun run dev` starts the React app and Worker together through the Cloudflare Vite plugin. `bun run setup` interactively bootstraps local configuration and Cloudflare resources; details and manual setup options are in the [setup guide](docs/setup.md).

Do not commit `.dev.vars`, `.prod.vars`, or other environment files containing credentials.

### Feature toggles

Feature flags and their defaults are documented in the [setup guide](docs/setup.md#dashboard-managed-feature-toggles). Do not add credentials or dashboard-managed production settings to committed Wrangler configuration.

### Development commands

| Command | Purpose |
|---|---|
| `bun run dev` | Start the React frontend and Worker together |
| `bun run dev:browser` | Start the optional local browser sidecar used for console-log inspection |
| `bun run build` | Build SpaceDO and the Vite application |
| `bun run typecheck` | Run TypeScript type checking |
| `bun run lint` | Run ESLint |
| `bun run test` | Run the root Vitest suite (does not include SDK tests) |
| `bun run --cwd sdk test` | Run SDK unit tests |
| `bun run test:watch` | Run tests in watch mode |
| `bun run deploy` | Build, migrate, and deploy using `.prod.vars` |

`bun run build` does not typecheck; run `bun run typecheck` separately. Root linting does not lint every workspace/package or test file. See [the developer guide](docs/development-guide.md#verification) for the right checks by package.

## Security and isolation

- **Project isolation**: Each build session has an agent Durable Object and SpaceDO workspace; generated applications have their own Facet. Artifacts repositories are used when the optional binding is enabled.
- **Tool boundaries**: Think uses explicit workspace and product tools; workspace bash access is disabled.
- **Application data isolation**: Each generated application stores its data in its own SQLite-backed Durable Object Facet.
- **Preview authorization**: Preview URLs use signed, branch-scoped access.
- **Secret handling**: Provider and platform credentials flow through configured Cloudflare services and bindings.
- **Reversible changes**: Restore points make deployed changes recoverable without rewriting history, using the configured SpaceDO history backend.

## Troubleshooting

- **Preview does not resolve**: Confirm the wildcard DNS record is proxied, allow time for DNS propagation, and verify any required Advanced Certificate Manager configuration.
- **AI Gateway authentication fails**: Confirm the gateway and token are configured, the token has Run permission, and the selected provider has valid credentials or stored keys.
- **Database migrations fail**: Check D1 access and API-token permissions, then retry after newly provisioned resources become available.
- **Required variables are missing**: Verify `JWT_SECRET`, Cloudflare account credentials, AI Gateway settings, and credentials for every enabled provider or integration.

More diagnostics are available in the [setup guide](docs/setup.md). For repository issues, use [Masidy's GitHub issues](https://github.com/masidyai/vibesdk-production/issues).

## Contributing

1. Fork and clone the repository.
2. Run `bun install` and `bun run setup`.
3. Read [`AGENTS.md`](AGENTS.md) and the [developer guide](docs/development-guide.md).
4. Make a focused change and update directly related documentation.
5. Run checks for every package you changed, as described in the [verification guide](docs/development-guide.md#verification).
6. Open a pull request describing the change and how you validated it.

## Resources

- [Masidy](https://masidy.dev)
- [Masidy setup guide](docs/setup.md)
- [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- [Cloudflare Agents](https://developers.cloudflare.com/agents/)
- [Durable Objects](https://developers.cloudflare.com/durable-objects/)
- [AI Gateway](https://developers.cloudflare.com/ai-gateway/)
- [Cloudflare Developer Platform Discord](https://discord.gg/cloudflaredev)
- [Cloudflare Community](https://community.cloudflare.com/)

## License

Masidy is available under the [MIT License](LICENSE).
