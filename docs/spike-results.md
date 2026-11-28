# Design Library Runtime Spike Results

**Status:** Inconclusive. The requested runtime checks did not reach a successful deploy or browser request. No result below should be read as evidence that binary files, public R2 URLs, GSAP, or Three.js do or do not work in a deployed preview.

**Isolation:** Work was performed on the disposable branch `spike/design-library-runtime-2026-11-23`, based on `main` at `cc0d56d`. No commit or merge was made. `.prod.vars` was not read or used, and no production deployment or R2 write/configuration change was attempted. The staging configuration points at the production `vibesdk-templates` bucket, so it was not used for writes.

## Results

| Question | Result | Go/no-go |
|---|---|---|
| Does `deploy_space` preserve binary static-file bytes? | **Untested.** The binary preview test failed before deploy: `SpaceDO.deploy` returned `Build failed` with `esbuild.initialize is not a function`. No response bytes or SHA-256 comparison were obtained. | **NO-GO pending a usable test runtime.** This is not a finding of corruption. |
| Does a public R2 URL load in preview, and what headers are required? | **Untested.** There was no accessible public object URL, the browser did not run, and the R2 read-only CLI checks failed with Cloudflare API authentication error `10000`. No CSP, CORS, or COEP response was observed. | **NO-GO pending public test URL and authorized read access.** |
| Does `deploy_space` bundle `gsap` and `three`? | **Untested.** The dependency test failed at the same `esbuild.initialize is not a function` build error. No module bundle or bundle size was produced. | **NO-GO pending a usable test runtime.** This is not evidence that either dependency fails to bundle. |
| Does the published/dispatch path preserve binary bytes? | **Untested.** No staging/published deployment was run; deployment credentials and an isolated dispatch target were not verified. | **NO-GO pending an isolated deployment target.** |

## What was run and observed

Commands and requests issued during the spike:

1. `bun x vitest run --config vitest.spike.config.ts`
   - Started two temporary tests: a deterministic binary PNG preview/hash check and a generated-app build with `gsap@3.13.0` and `three@0.180.0`.
   - Both stopped at `SpaceDO.deploy` with `Build failed` / `esbuild.initialize is not a function`.
   - Vitest warned that the runtime did not support the configured `worker_loaders` field and fell back from the requested compatibility date.
   - Neither test produced a successful deployment or a byte/hash/module-size result.
2. `bun run dev`
   - Failed to start; observed error: `spawn UNKNOWN`.
3. `bun x wrangler dev`
   - Failed to start locally; observed error: `spawn UNKNOWN`.
4. `bun x wrangler dev --remote --config wrangler.spike.jsonc --ip 127.0.0.1 --port 8787 --log-level info --show-interactive-dev-session=false`
   - Failed with `spawn UNKNOWN`; Wrangler also printed that SQLite in Durable Objects is only supported in local mode. No server started.
5. HTTP probe: `GET http://127.0.0.1:8787`
   - Connection failed because the remote-dev server was not running.
6. Direct `createApp` experiments:
   - Bun failed because `wasmModule` was not a `WebAssembly.Module`.
   - Node failed resolving `gojs` from the `.wasm` asset.
7. Direct `workerd.exe --version`
   - Failed with `spawn UNKNOWN`.
8. Read-only Wrangler R2 checks using `wrangler.staging.jsonc`:
   - `r2 bucket dev-url get` and `r2 bucket domain list` failed with Cloudflare API authentication error `10000`.
   - No bucket configuration was changed and no object was written.

The temporary test harness generated its PNG in memory (roughly 20 KB), intended to write it to `/public/sample.png`, deploy branch `main`, fetch the preview path, and compare SHA-256. The dependency case intended to capture the deployment bundle's module and static-asset sizes. These intended assertions were not reached successfully, so there are no measured asset hashes or bundle sizes to report.

## What is needed to complete the spike

- A working Cloudflare Workers test runtime compatible with the project's Worker Loader, Durable Objects, and bundler setup, or a supported isolated remote test setup.
- An isolated staging/development dispatch namespace with credentials, separate from production resources.
- A known public R2 test object URL and read permissions. To assess browser policy behavior, the object must be fetched from the preview in a browser and its response/request headers and console/network errors captured.
- After runtime access is available, rerun the binary SHA-256 comparison, browser image and `fetch()` checks, GSAP/Three.js deployment and bundle-size measurement, then repeat binary delivery through the isolated published path.
