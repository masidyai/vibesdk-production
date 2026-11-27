import { describe, expect, it } from 'vitest';
import { AI_MODEL_CONFIG, AIModels } from './config.types';
import { THINK_MODEL_CONFIG, THINK_MODEL_ID } from '../think/model-config';

describe('Workers AI replacement model configuration', () => {
	it('uses the replacement ids, pricing weights, and context windows', () => {
		expect(AIModels.WORKERS_AI_KIMI_CODE).toBe('workers-ai/@cf/zai-org/glm-5.3');
		expect(AI_MODEL_CONFIG[AIModels.WORKERS_AI_KIMI_CODE]).toMatchObject({
			name: 'GLM 5.3',
			creditCost: 5.6,
			contextSize: 1_048_576,
		});
		expect(THINK_MODEL_ID).toBe(AIModels.WORKERS_AI_KIMI_CODE);
		expect(THINK_MODEL_CONFIG).toMatchObject({
			name: 'GLM 5.3',
			creditCost: 5.6,
			contextSize: 1_048_576,
		});
		expect(AIModels.WORKERS_AI_DEEPSEEK_R1).toBe('workers-ai/@cf/deepseek-ai/deepseek-v4.1-flash-1017');
		expect(AIModels.WORKERS_AI_DEEPSEEK_FLASH).toBe('workers-ai/@cf/deepseek-ai/deepseek-v4.1-flash-1017');
		expect(AI_MODEL_CONFIG[AIModels.WORKERS_AI_DEEPSEEK_R1]).toMatchObject({
			creditCost: 1.2,
			contextSize: 1_000_000,
		});
		expect(AIModels.WORKERS_AI_LLAMA_8B).toBe('workers-ai/@cf/google/gemma-4-26b-a4b-it');
		expect(AI_MODEL_CONFIG[AIModels.WORKERS_AI_LLAMA_8B]).toMatchObject({
			creditCost: 0.4,
			contextSize: 256_000,
		});
	});
});
