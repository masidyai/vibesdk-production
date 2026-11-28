# Design Library

The Design Library is an opt-in catalog of reusable, text-source assets. The
Think agent's `search_design_library` and `apply_design_template` tools are
registered only when `ENABLE_DESIGN_LIBRARY="true"`. There is no admin upload
endpoint. Published manifests are seeded by an operator from the local
`design-library/` directory.

## Manifest format

Each `.json` file under `design-library/` contains one manifest:

```json
{
  "id": "cinematic-home",
  "slug": "cinematic-home",
  "name": "Cinematic Home",
  "kind": "template",
  "version": "1.0.0",
  "description": "A scroll-driven product landing page.",
  "tags": ["cinematic", "landing-page"],
  "industry": ["technology"],
  "style": ["editorial"],
  "engineVersion": "1.0.0",
  "sourceFiles": [
    {
      "path": "src/pages/Home.tsx",
      "content": "export default function Home() { return <main />; }"
    }
  ],
  "specSchema": {
    "type": "object",
    "properties": {
      "headline": { "type": "string", "minLength": 1, "maxLength": 100 },
      "durationSeconds": { "type": "integer", "minimum": 1, "maximum": 30 }
    },
    "required": ["headline"]
  },
  "media": [
    {
      "id": "hero-frame-sequence",
      "url": "https://assets.example.com/0000000000000000000000000000000000000000000000000000000000000000/hero.webp",
      "sha256": "0000000000000000000000000000000000000000000000000000000000000000",
      "bytes": 24576,
      "contentType": "image/webp"
    }
  ],
  "license": {
    "type": "CC-BY-4.0",
    "commercialUse": true,
    "provenance": "Original studio work"
  },
  "checks": {
    "viewports": [390, 768, 1280, 1920],
    "scrollPoints": [0, 50, 100]
  },
  "status": "published"
}
```

Validation rules:

- `id` is stable; `slug` is lowercase alphanumeric words separated by hyphens.
- `version` and `engineVersion` use SemVer.
- `kind` is `template`, `component`, `section`, `motion`, `scene3d`, `shader`,
  or `sequence`.
- `sourceFiles` are UTF-8 text only, at most 40 entries and 200 KiB per file.
  Every path must be under `src/`; traversal, backslashes, duplicate paths, and
  the reserved `src/design-library/spec.json` path are rejected.
- Applying a template also rejects any existing symlink along a destination
  path, so source writes cannot follow links outside the project.
- `specSchema` is a strict JSON-schema-like subset. It supports object,
  array, string, number, integer, and boolean types; properties, required
  fields, enums, numeric/string/array bounds, string patterns, and
  `additionalProperties`.
  The root must be an object; unknown schema keywords are rejected.
- `media` contains metadata and URLs only, never file bytes. URLs must use
  HTTPS, an exact hostname in `DESIGN_ASSETS_HOST`, have no credentials/query/
  fragment, and include the declared lowercase SHA-256 digest in the path.
  Hosts must serve assets publicly and immutably; the seeder does not fetch
  remote objects to verify their bytes or caching policy.
- `checks.viewports` must be exactly `[390, 768, 1280, 1920]`.
  `scrollPoints` are unique integer percentages from 0 to 100.
- `license` records type, commercial-use permission, and provenance.
- The seed script ignores valid `draft` manifests and inserts only `published`
  versions. A duplicate `(id, version)` is rejected by the immutable version
  key; do not edit an already-published version.

## Cinematic frame sequences

The manifest validator has no `media` entry-count cap, so a sequence can list
all 481 frame objects individually. Every frame and the generated index must
use a public HTTPS URL whose path contains its lowercase SHA-256; each hostname
must be in `DESIGN_ASSETS_HOST`. The uploader emits a normal manifest media
entry for every frame plus one for `sequence-index.json`; it does not change
the manifest schema or upload any files.

The script accepts a flat folder of `.avif`, `.jpeg`, `.jpg`, `.png`, or
`.webp` files. It writes the JSON index only when not in dry-run mode and an
`--output` path is provided. It always prints the object keys and manifest
media block for the operator to upload with their own tooling:

```powershell
$env:DESIGN_ASSETS_HOST = "assets.example.com"
bun run scripts/upload-design-media.ts .\frames `
  --base-url https://assets.example.com/cinematic `
  --output .\sequence-index.json `
  --dry-run
```

Remove `--dry-run` to write the index JSON to the specified output path. The
script still never uploads files and contains no credentials.

Add the generated `sequence-index` URL and SHA-256 to a template spec as:

```json
{
  "media": {
    "indexUrl": "https://assets.example.com/cinematic/<index-sha256>/sequence-index.json",
    "indexSha256": "<index-sha256>"
  }
}
```

The reusable sequence modules are
[sequence-index.ts](../design-library/sequence-index.ts),
[cinematic-sequence-engine.ts](../design-library/cinematic-sequence-engine.ts),
[remap.ts](../design-library/remap.ts), and
[scroll-loop.ts](../design-library/scroll-loop.ts). A template can compose
these modules in its own stage component and include the needed source files
under `src/design-library/` in its manifest. The engine fetches and verifies
only the index; frame images load with ordinary image requests and are drawn
to a display-only canvas (which is not read back or exported). The scroll loop
keeps at most eight decoded images cached. When `spec.media` is absent, the
engine renders an original procedural fallback instead.
`apply_design_template` accepts `spec.media` only when its index URL and
digest match the manifest's `sequence-index` entry. Public asset hosting must
allow cross-origin fetches for the index; image responses do not need CORS
headers when the page only displays/draws them and does not read canvas pixels.

The library source has a permanent typecheck:

```powershell
bun run typecheck:design-library
```

## Original flagship: Morrow Atelier

The first new template is an original architecture-studio site, not a clone of
Scrolltide or its showcased work. Its page uses React, Framer Motion, Three.js,
and Lenis through exact-version ESM imports; the Three.js scene is procedural
and contains no third-party imagery. Vite serves the local authoring preview,
while deployed projects still use the existing Worker Bundler pipeline.

The manifest is generated and validated from the template source:

```powershell
bun run scripts/build-design-manifest.ts
bun run typecheck:design-library
bun run vite --config design-library/morrow-studio/vite.config.ts --host 0.0.0.0 --port 5187 --strictPort
```

It remains a `draft` until visual QA is complete. Do not seed it as published
or present its ESM CDN dependencies as Worker-Bundler-tested: the local
Worker-Bundler dependency probe is blocked by its current esbuild-wasm
initialization failure.

## Seeding and migrations

Add validated JSON manifests under `design-library/`. Configure
`DESIGN_ASSETS_HOST` as a comma-separated list of exact hostnames in the
environment that runs the seeder. The default command writes to local D1:

```powershell
bun run scripts/seed-design-library.ts
```

Use `bun run scripts/seed-design-library.ts --remote` only when intentionally
seeding the configured remote D1 database. The script calls Wrangler D1, stores
the complete text manifest in `design_asset_versions.manifest_json`, and does
not upload media.

After changing the D1 schema, generate and review a migration, then apply it
locally:

```powershell
bun run db:generate
bun run db:migrate:local
```

Set `ENABLE_DESIGN_LIBRARY="true"` and `DESIGN_ASSETS_HOST` in the Cloudflare
dashboard to enable production tools. For local work, put the values in
`.dev.vars`; feature settings do not belong in Wrangler `vars`.

## Agent behavior and asset boundaries

- Search results are compact and capped at eight in the Think tool.
- The initial apply tool applies published `template` manifests only. It writes
  only manifest source files plus the fixed `src/design-library/spec.json`.
- Existing paths are reported and not overwritten unless the user-facing agent
  explicitly retries with `overwrite: true`.
- Heavy assets remain at public immutable URLs. The agent must never download
  them, copy them into SpaceDO, accept arbitrary R2 keys, or add npm dependencies
  to a generated app.
