---
name: cinematic-website
description: Use the published Design Library when creating a cinematic landing page, scroll-driven sequence, motion-led story, or visual template.
---

# Cinematic website workflow

1. Search the published library with `search_design_library`. Prefer a matching template over recreating its visual system from scratch.
2. Ask no more than two blocking questions with `ask_questions`. Infer ordinary copy, color, and layout choices when they are not blocking.
3. Read the selected template's description and spec field names. Fill only its declared spec fields with project-specific copy, timing, colors, and options.
4. Call `apply_design_template` with the returned asset id, version, and spec. If it reports existing files, review the listed paths before deciding whether `overwrite=true` is appropriate.
5. For a cinematic frame sequence, set `spec.media.indexUrl` and `spec.media.indexSha256` to the exact `sequence-index` URL and digest returned by that template's manifest. Never invent or modify either value. Never copy media into the workspace, download it, or add binary assets to the project.
6. Do not add npm dependencies for a generated app. Use the template's included source and browser-native capabilities.
7. Call `deploy_space`, then call `get_browser_console_logs` for the deployed preview and resolve any errors before reporting completion.

Only use media URLs supplied by a published manifest. Do not invent URLs, accept arbitrary storage keys, or change the asset host.
