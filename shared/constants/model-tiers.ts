export type ModelTier = 'economic' | 'balanced' | 'high';

export const DEFAULT_MODEL_TIER: ModelTier = 'balanced';

export interface ModelTierConfig {
	id: ModelTier;
	label: string;
	shortDesc: string;
	modelId: string;
	modelName: string;
	creditCost: number;
	contextSize: number;
}

export const MODEL_TIERS: Record<ModelTier, ModelTierConfig> = {
	economic: {
		id: 'economic',
		label: 'Economic',
		shortDesc: 'Ultra-low cost ($0.20/M)',
		modelId: 'workers-ai/@cf/google/gemma-4-26b-a4b-it',
		modelName: 'Gemma 4 26B',
		creditCost: 0.4,
		contextSize: 131072,
	},
	balanced: {
		id: 'balanced',
		label: 'Balanced',
		shortDesc: 'Fast & smart (~5x cheaper)',
		modelId: 'workers-ai/@cf/deepseek-ai/deepseek-v4.1-flash-1017',
		modelName: 'DeepSeek V4.1 Flash',
		creditCost: 1.2,
		contextSize: 131072,
	},
	high: {
		id: 'high',
		label: 'High',
		shortDesc: 'Max reasoning (GLM 5.3)',
		modelId: 'workers-ai/@cf/zai-org/glm-5.3',
		modelName: 'GLM 5.3',
		creditCost: 5.6,
		contextSize: 1048576,
	},
};

export function isModelTier(value: unknown): value is ModelTier {
	return value === 'economic' || value === 'balanced' || value === 'high';
}

export function resolveModelTier(value: unknown): ModelTier {
	return isModelTier(value) ? value : DEFAULT_MODEL_TIER;
}
