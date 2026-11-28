export type ThinkPromptFamily =
	| 'beast'
	| 'codex'
	| 'gpt'
	| 'gemini'
	| 'anthropic'
	| 'trinity'
	| 'code-generation'
	| 'default';

export function selectThinkPromptFamily(modelId: string): ThinkPromptFamily {
	const id = modelId.toLowerCase();
	if (id.includes('gpt-4') || id.includes('o1') || id.includes('o3')) return 'beast';
	if (id.includes('gpt')) return id.includes('codex') ? 'codex' : 'gpt';
	if (id.includes('gemini-') || id.includes('gemini/')) return 'gemini';
	if (id.includes('claude')) return 'anthropic';
	if (id.includes('trinity')) return 'trinity';
	if (id.includes('kimi') || id.includes('glm-5.3')) return 'code-generation';
	return 'default';
}
