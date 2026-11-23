/**
 * Skill catalog for the Think agent. The skill `SKILL.md` files are owned by
 * the agent (`worker/agents/think/skills/`) and are the single source of truth;
 * the space build's skill manifest sources the same files. Each file is inlined
 * here at build time (`?raw`), parsed with the `agents/skills` frontmatter
 * parser, and exposed as an in-memory `SkillSource` via `fromManifest`.
 * `ThinkAgent.getSkills()` returns this source; Think then injects the skill
 * catalog into the system prompt and registers the skill-loading tool
 * automatically.
 */
import { fromManifest, parseSkillMarkdown } from 'agents/skills';
import type { SkillManifest, SkillManifestEntry, SkillSource } from 'agents/skills';

import APP_FILE_STRUCTURE from './skills/app-file-structure/SKILL.md?raw';
import APP_AI_BINDING from './skills/app-ai-binding/SKILL.md?raw';
import FRONTEND_DESIGN from './skills/frontend-design/SKILL.md?raw';
import FRONTEND_DESIGN_LANDING_PAGE from './skills/frontend-design-landing-page/SKILL.md?raw';
import FRONTEND_DESIGN_SAAS from './skills/frontend-design-saas/SKILL.md?raw';
import CINEMATIC_WEBSITE from './skills/cinematic-website/SKILL.md?raw';

/** Raw `SKILL.md` contents keyed by their source directory name. */
const RAW_SKILLS: Record<string, string> = {
	'app-file-structure': APP_FILE_STRUCTURE,
	'app-ai-binding': APP_AI_BINDING,
	'frontend-design': FRONTEND_DESIGN,
	'frontend-design-landing-page': FRONTEND_DESIGN_LANDING_PAGE,
	'frontend-design-saas': FRONTEND_DESIGN_SAAS,
	'cinematic-website': CINEMATIC_WEBSITE,
};

function buildEntries(includeDesignLibrary: boolean): SkillManifestEntry[] {
	const entries: SkillManifestEntry[] = [];
	for (const [dir, raw] of Object.entries(RAW_SKILLS)) {
		if (dir === 'cinematic-website' && !includeDesignLibrary) continue;
		const parsed = parseSkillMarkdown(raw);
		if (!parsed) continue;
		entries.push({
			name: parsed.name || dir,
			description: parsed.description || dir,
			body: parsed.body,
			rawContent: raw,
			...(parsed.compatibility ? { compatibility: parsed.compatibility } : {}),
			...(parsed.license ? { license: parsed.license } : {}),
			...(parsed.allowedTools ? { allowedTools: parsed.allowedTools } : {}),
			...(parsed.metadata ? { metadata: parsed.metadata } : {}),
		});
	}
	return entries;
}

/** In-memory skill source consumed by `ThinkAgent.getSkills()`. */
export function createThinkSkillSource(includeDesignLibrary = false): SkillSource {
	const entries = buildEntries(includeDesignLibrary);
	const fingerprint = entries.map((entry) => `${entry.name}:${entry.rawContent?.length ?? 0}`).join('|');
	const manifest: SkillManifest = {
		id: 'vibesdk-think-skills',
		fingerprint,
		skills: entries,
	};
	return fromManifest(manifest);
}
