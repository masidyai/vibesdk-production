import { describe, expect, it } from 'vitest';
import {
	calculateRetailChargeMicroUsd,
	estimateInputTokens,
	isSupportedBillingModel,
} from './ai-pricing';

describe('PAYG AI pricing', () => {
	it('charges twice the provider cost including the unified-billing fee', () => {
		expect(calculateRetailChargeMicroUsd('@cf/zai-org/glm-5.3', {
			promptTokens: 1_000_000,
			completionTokens: 1_000_000,
		})).toBe(12_180_000);
	});

	it('uses the cached input rate when cached-token usage is reported', () => {
		expect(calculateRetailChargeMicroUsd('workers-ai/@cf/zai-org/glm-5.3', {
			promptTokens: 1_000_000,
			cachedPromptTokens: 1_000_000,
			completionTokens: 0,
		})).toBe(546_000);
	});

	it('does not silently price models missing from the rate card', () => {
		expect(isSupportedBillingModel('openai/unknown-model')).toBe(false);
		expect(() => calculateRetailChargeMicroUsd('openai/unknown-model', {
			promptTokens: 1,
			completionTokens: 1,
		})).toThrow('PAYG pricing is not configured');
	});

	it('bounds input estimates to the model context window', () => {
		expect(estimateInputTokens('x'.repeat(100), 32)).toBe(32);
	});
});
