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
  fields, enums, numeric/string/array bounds, and `additionalProperties`.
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
