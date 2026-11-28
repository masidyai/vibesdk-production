import { describe, expect, it } from 'vitest';
import { selectThinkPromptFamily } from './prompt-family';

describe('selectThinkPromptFamily', () => {
	it('routes GLM 5.3 to the existing code-generation prompt', () => {
		expect(selectThinkPromptFamily('workers-ai/@cf/zai-org/glm-5.3')).toBe('code-generation');
	});

	it('preserves Kimi routing and other prompt-family defaults', () => {
		expect(selectThinkPromptFamily('google-vertex-ai/moonshotai/kimi-k2-thinking-maas')).toBe('code-generation');
		expect(selectThinkPromptFamily('workers-ai/@cf/google/gemma-4-26b-a4b-it')).toBe('default');
	});
});
