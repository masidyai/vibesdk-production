# Design Library Runtime Spike 2

**Branch:** `spike/design-library-runtime-2026-11-23`
**Scope:** Read-only source/header audit, one temporary plain-Node unit test, and local environment inventory. No existing files were changed. The test file was removed after it passed.

## 1. Response-header audit

### SpaceDO previews

The preview endpoint calls `servePreview`, then strips only `Service-Worker-Allowed`, `Service-Worker-Navigation-Preload`, and `Clear-Site-Data`, and finally rewrites root-relative HTML URLs. It does not add CSP, X-Frame-Options, COEP, COOP, or Cache-Control itself. Static responses are produced by `handleAssetRequest`; its runtime-generated headers were not exercised here. ( `space/src/space/durable-object.ts:687-705, 871-882, 903-922`; `space/src/space/preview-headers.ts:1-38` )

| Header | SpaceDO preview behavior |
|---|---|
| `Content-Security-Policy` | No platform policy is set in the preview path. A generated app's CSP response header is not among the stripped headers and is preserved. No CSP meta tag is injected by the preview handler. |
| `X-Frame-Options` / `frame-ancestors` | No platform value is set by the preview path. A generated app's response header is preserved and may block embedding. |
| `Cross-Origin-Embedder-Policy` / `Cross-Origin-Opener-Policy` | No platform value is set by the preview path. Generated-app values are preserved. |
| CORS | The main Worker wrapper reflects the request `Origin` only when it matches the configured custom domain or preview domain (or in development); it also sets `Access-Control-Allow-Credentials: true` and appends `Vary: Origin`. It does not grant arbitrary origins. (`worker/index.ts:65-82`) |
| `Cache-Control` | No value is set by the SpaceDO preview handler or response-rewrite helper. Actual asset-handler/runtime behavior is **UNVERIFIED**. |
| CSP meta | No platform CSP meta tag is injected. The generated app can include its own HTML meta policy. |

### Published apps served through the dispatcher

The dispatcher path returns the generated Worker's response body/status and preserves its headers, adding dispatcher-identification and origin-control headers. The subdomain proxy likewise forwards the dispatched response. Neither path applies the main app's Hono secure-header middleware to the generated app response. (`worker/index.ts:202-220`; `worker/middleware/subdomain-router.ts:12-24`; the early subdomain route is in `worker/app.ts:22-37`.)

| Header | Published dispatcher behavior |
|---|---|
| `Content-Security-Policy` | No platform policy is added by the dispatcher wrapper. A policy set by the generated Worker is preserved. Generated HTML may include its own CSP meta tag. |
| `X-Frame-Options` / `frame-ancestors` | No platform value is added by the dispatcher wrapper; generated response values are preserved. |
| `Cross-Origin-Embedder-Policy` / `Cross-Origin-Opener-Policy` | No platform values are added by the dispatcher wrapper; generated response values are preserved. |
| CORS | For the dispatcher route in `worker/index.ts`, `Access-Control-Allow-Origin` is added only when `isOriginAllowed` accepts the request origin; `Vary: Origin` and `Access-Control-Expose-Headers: X-Preview-Type` are also added. No `Access-Control-Allow-Credentials` is added on this path. Allowed origins come from the configured platform domain(s), not arbitrary external sites. (`worker/index.ts:50-52, 202-220`; `worker/config/security.ts:43-61`) The separate subdomain proxy in `worker/middleware/subdomain-router.ts:12-24` adds no CORS headers itself.
| `Cache-Control` | No value is set by the dispatcher wrapper or generated upload-entry routing. Static asset-runtime defaults and deployed Worker behavior are **UNVERIFIED**. |
| CSP meta | No platform injection was found in the dispatcher path. Any meta policy belongs to generated HTML. |

### Main Masidy app

There are two distinct response paths:

1. The main frontend's static files are returned directly through `env.ASSETS.fetch(request)` (`worker/index.ts:303-310`); Wrangler config points at `dist/client` and does not specify an `assets.headers` policy (`wrangler.jsonc:37-45`, `wrangler.staging.jsonc:37-45`). This path does not pass through `createApp`'s `secureHeaders` middleware.
2. Requests handled by the Hono app (notably `/api/*`) do pass through `secureHeaders(getSecureHeadersConfig(env))` (`worker/app.ts:40-54`). Its configured production policy and headers are below. Environment-dependent directives are noted.

The frontend's root [index.html](../index.html) contains a CSP meta policy at line 26:

```text
default-src 'self';
script-src 'self' 'unsafe-inline' blob: https://cdnjs.cloudflare.com https://cdn.tailwindcss.com https://esm.sh https://static.cloudflareinsights.com;
style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com;
font-src 'self';
img-src 'self' data: https:;
connect-src 'self' wss: ws: http: https:;
frame-src 'self' http://*.localhost:* https://*
```

This meta policy is the source-controlled CSP for the main SPA document. No additional CSP meta-injection code was found. The static route's actual edge-generated response headers are **UNVERIFIED**; source code does not set Cache-Control, X-Frame-Options, COEP, or COOP on that route.

For Hono responses, `getSecureHeadersConfig` configures:

- CSP: `default-src 'self'`; `script-src 'self' 'strict-dynamic'` (plus `'unsafe-eval'` in development); `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`; `font-src 'self' https://fonts.gstatic.com data:`; `img-src 'self' data: blob: https://avatars.githubusercontent.com https://lh3.googleusercontent.com https://*.cloudflare.com`; `connect-src 'self' ws://localhost:* wss://localhost:* wss://<CUSTOM_DOMAIN-or-*> https://api.github.com https://api.cloudflare.com` (plus `wss://<previewDomain>` when a separate preview domain is configured); `frame-src 'none'`; `object-src 'none'`; `media-src 'self'`; `worker-src 'self' blob:`; `form-action 'self'`; `frame-ancestors 'none'`; `base-uri 'self'`; `manifest-src 'self'`; and production `upgrade-insecure-requests`. (`worker/config/security.ts:177-216`)
- `X-Frame-Options: DENY` (`worker/config/security.ts:223-224`)
- `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, and `Cross-Origin-Opener-Policy: same-origin` (`worker/config/security.ts:235-238`)
- No explicit Cache-Control default in this configuration.
- API CORS is configured only for `/api/*`: allowed platform origins, methods `GET, POST, PUT, DELETE, OPTIONS, PATCH`, a limited request-header allowlist, `Access-Control-Allow-Credentials: true`, and max age 86400 seconds (`worker/app.ts:56-57`; `worker/config/security.ts:80-98`).
- Other explicit response-cache headers in main-Worker routes are endpoint-specific, not defaults for the SPA: agent SSE uses `no-cache, no-store, must-revalidate, no-transform` (`worker/api/controllers/agent/controller.ts:278`); Git protocol responses use `no-cache` (`worker/api/handlers/git-protocol.ts:200, 222, 247, 303, 323`); screenshot and avatar responses use `public, max-age=21600` and `public, max-age=86400` respectively (`worker/api/controllers/screenshots/controller.ts:101`; `worker/api/controllers/avatar/controller.ts:62`); `CacheService` uses `public, max-age=${options.ttlSeconds}` (`worker/services/cache/CacheService.ts:40`).
- The agent-browser file server has a separate permissive CORS response: preflight uses `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, OPTIONS`, `Access-Control-Allow-Headers: *`, and `Access-Control-Max-Age: 86400`; its file response uses the same first three values and `Cache-Control: no-cache, no-store, must-revalidate` (`worker/agents/core/codingAgent.ts:768-773, 870-875`). This is not the main SPA's `/api/*` CORS policy.

### External-origin image, fetch, and canvas behavior

For `https://assets.example.com/a.webp`, assuming the resource is public and the generated document does not add stricter policy:

| Document | `<img>` | `fetch()` | Draw to `<canvas>` |
|---|---|---|---|
| SpaceDO preview | Not blocked by a platform CSP. A generated app's own CSP can block it with `img-src`. If that app emits `COEP: require-corp`, the image also needs a compatible CORS or `Cross-Origin-Resource-Policy` response. | No platform CSP block. JavaScript-readable cross-origin fetch still requires the R2 response to pass browser CORS; the preview wrapper's CORS headers do not apply to the R2 origin. A generated `connect-src` can block it. | It can generally be drawn if the image loads, but the canvas is tainted unless loaded CORS-enabled and the asset response supplies an appropriate `Access-Control-Allow-Origin`. |
| Published app | No dispatcher CSP block. The generated app may set an `img-src` policy or COEP. | No dispatcher CSP block. Cross-origin readable fetch still requires R2 CORS; a generated `connect-src` may block it. | Same canvas-origin restriction: loading/drawing alone does not grant pixel-read access; CORS-enabled image loading and a matching ACAO response are needed. |
| Main SPA static HTML | Allowed by its meta `img-src https:`. | Allowed by its meta `connect-src https:`, but readable response data still requires R2 CORS. | Can draw the HTTPS image, but pixel reads taint the canvas unless the image is loaded CORS-enabled and R2 returns suitable ACAO. |

The Hono secure-header CSP is stricter than the SPA's meta CSP: if an HTML response were served through that middleware, `img-src` would block this host (no matching source), `connect-src` would block fetches to it, and `frame-ancestors 'none'` / `X-Frame-Options: DENY` would prevent framing. The main SPA static route bypasses that middleware, so those header values should not be attributed to its HTML response.

## 2. Binary round-trip test

Ran one native Node test (not Vitest and not the Workers pool):

```text
node --test spike-assets-roundtrip.test.mjs
```

Result: **1 passed, 0 failed**.

The temporary test used bytes `[00 80 FF 7F 01 C3 28 00]`, including NUL and bytes above `0x7f`. It copied the relevant pure logic from:

- `space/src/space/deploy-engine.ts:349-359` (`serializeAssets`)
- `worker/services/deployer/think-user-deploy.ts:94-99` (asset path normalization, `TextEncoder.encode(content)`, and `Buffer.from(bytes)`)
- `space/src/space/durable-object.ts:871-882, 903-922` and `space/src/space/preview-headers.ts:16-38` (preview response header stripping and non-HTML pass-through)
- `space/src/space/durable-object.ts:687-705` (static asset response returned from `handleAssetRequest`)

Observed:

```text
serialized asset text: AID/fwHDKAA=
upload-prepared / preview payload size: 12 bytes
original SHA-256: 61aa0f630e5904a92fea07e26bd58e97d197838eb2c2b42a07ec5d2853337431
final SHA-256:    ae38de0c9d7d8ffcecd625b9b96ef7855fd95c0f47fbf5a3bf08e81074be440b
```

**The round trip is not byte-identical.** `serializeAssets` converts the binary into valid, reversible base64 text. The corruption occurs in upload preparation: `TextEncoder.encode(content)` UTF-8-encodes the base64 characters rather than decoding them to the original bytes. The preview path then serves the resulting static asset, and its response wrapper leaves non-HTML bodies unchanged. The final bytes are the 12 ASCII/UTF-8 bytes of `AID/fwHDKAA=`, not the original 8 bytes.

This is a pure-function/unit-level finding: the test did not invoke `handleAssetRequest`, Worker Bundler, Cloudflare upload APIs, or workerd. It proves the serialization-to-upload transformation changes the payload in the copied production logic; runtime delivery remains untested.

## 3. Environment facts

| Item | Observed |
|---|---|
| OS | `Microsoft Windows 10.0.26200` as reported by .NET runtime |
| OS/process architecture | `X64` |
| CPU | `12th Gen Intel(R) Core(TM) i5-12450H` |
| Node | `v24.13.0` |
| Bun | `1.4.3` |
| Wrangler | `4.90.0` |
| `@cloudflare/vitest-pool-workers` | `0.8.71` |
| `@cloudflare/worker-bundler` | `0.0.4` |
| `workerd` package | `1.20260507.1` |
| `workerd.exe` | Exists at `node_modules/.bin/workerd.exe` (8,192 bytes); PE machine field `0x8664`, x86-64/AMD64. This is the installed shim, not evidence that it launches successfully. Its prior `--version` attempt failed with `spawn UNKNOWN`. |

## Go/no-go

- **Binary files in the workspace: NO-GO for the current bundle-to-publish path.** The tested upload-preparation code converts serialized base64 text into literal UTF-8 asset bytes. Binary assets will not survive this path byte-for-byte until the consumer decodes the serialized representation (or the serialization contract changes consistently).
- **External R2 assets from generated apps: NO-GO as a verified capability; technically plausible with conditions.** The source-level policies do not generally impose the main SPA's CSP on generated preview/published apps, and the main SPA meta policy allows HTTPS images and connections. However, no live R2/browser check was possible. Public access plus suitable R2 CORS headers are required for readable `fetch()` responses and non-tainted canvas use; app-emitted CSP/COEP can impose additional restrictions.
