import { ModelSize, type AIModelConfig } from '../inferutils/config.types';
import {
	DEFAULT_MODEL_TIER,
	MODEL_TIERS,
	resolveModelTier,
	type ModelTier,
} from 'shared/constants/model-tiers';

export function getThinkModelForTier(tier?: ModelTier | string): {
	modelId: string;
	modelConfig: AIModelConfig;
} {
	const resolved = resolveModelTier(tier);
	const cfg = MODEL_TIERS[resolved];
	return {
		modelId: cfg.modelId,
		modelConfig: {
			name: cfg.modelName,
			size: resolved === 'high' ? ModelSize.LARGE : ModelSize.REGULAR,
			provider: 'workers-ai',
			creditCost: cfg.creditCost,
			contextSize: cfg.contextSize,
		},
	};
}

const defaultTier = getThinkModelForTier(DEFAULT_MODEL_TIER);

export const THINK_MODEL_ID = defaultTier.modelId;
export const THINK_MODEL_CONFIG: AIModelConfig = defaultTier.modelConfig;
