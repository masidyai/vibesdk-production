import { ModelSize, type AIModelConfig } from '../inferutils/config.types';

// GLM 5.3 - Workers AI, supports structured tool calls
export const THINK_MODEL_ID = 'workers-ai/@cf/zai-org/glm-5.3';

// Internal quota weight follows the model's $1.40/M input-token price at 4 credits/$1.
export const THINK_MODEL_CONFIG: AIModelConfig = {
	name: 'GLM 5.3',
	size: ModelSize.REGULAR,
	provider: 'workers-ai',
	creditCost: 5.6,
	contextSize: 1048576,
};
