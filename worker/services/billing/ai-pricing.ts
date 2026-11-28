import { WALLET_GROSS_MARGIN_MULTIPLIER } from 'shared/constants/billing';

const TOKENS_PER_MILLION = 1_000_000;
const UNIFIED_BILLING_FEE_BPS = 500;

export interface TokenUsage {
	promptTokens: number;
	completionTokens: number;
	cachedPromptTokens?: number;
}

interface ModelPricing {
	inputMicroUsdPerMillion: number;
	outputMicroUsdPerMillion: number;
	cachedInputMicroUsdPerMillion?: number;
}

const MODEL_PRICING: Record<string, ModelPricing> = {
	'@cf/zai-org/glm-5.3': {
		inputMicroUsdPerMillion: 1_400_000,
		outputMicroUsdPerMillion: 4_400_000,
		cachedInputMicroUsdPerMillion: 260_000,
	},
	'@cf/deepseek-ai/deepseek-v4.1-flash-1017': {
		inputMicroUsdPerMillion: 300_000,
		outputMicroUsdPerMillion: 1_200_000,
		cachedInputMicroUsdPerMillion: 6_000,
	},
	'@cf/google/gemma-4-26b-a4b-it': {
		inputMicroUsdPerMillion: 100_000,
		outputMicroUsdPerMillion: 300_000,
	},
	'@cf/meta/llama-3.3-70b-instruct-fp8-fast': {
		inputMicroUsdPerMillion: 293_000,
		outputMicroUsdPerMillion: 2_253_000,
	},
	'@cf/meta/llama-3.2-11b-vision-instruct': {
		inputMicroUsdPerMillion: 48_500,
		outputMicroUsdPerMillion: 676_000,
	},
	'@cf/qwen/qwen2.5-coder-32b-instruct': {
		inputMicroUsdPerMillion: 660_000,
		outputMicroUsdPerMillion: 1_000_000,
	},
};

function getModelPricing(modelId: string): ModelPricing | null {
	const normalized = modelId.replace(/^workers-ai\//, '').replace(/\[.*?\]/, '');
	return MODEL_PRICING[normalized] ?? null;
}

export function calculateAiCostMicroUsd(modelId: string, usage: TokenUsage): number {
	const pricing = getModelPricing(modelId);
	if (!pricing) {
		throw new Error(`PAYG pricing is not configured for model "${modelId}"`);
	}

	const promptTokens = Math.max(0, Math.trunc(usage.promptTokens));
	const completionTokens = Math.max(0, Math.trunc(usage.completionTokens));
	const cachedPromptTokens = Math.min(
		promptTokens,
		Math.max(0, Math.trunc(usage.cachedPromptTokens ?? 0)),
	);
	const uncachedPromptTokens = promptTokens - cachedPromptTokens;
	const cachedRate = pricing.cachedInputMicroUsdPerMillion ?? pricing.inputMicroUsdPerMillion;

	const providerCost = Math.ceil(
		(
			uncachedPromptTokens * pricing.inputMicroUsdPerMillion
			+ cachedPromptTokens * cachedRate
			+ completionTokens * pricing.outputMicroUsdPerMillion
		) / TOKENS_PER_MILLION,
	);

	return Math.ceil(providerCost * (10_000 + UNIFIED_BILLING_FEE_BPS) / 10_000);
}

export function calculateRetailChargeMicroUsd(modelId: string, usage: TokenUsage): number {
	return calculateAiCostMicroUsd(modelId, usage) * WALLET_GROSS_MARGIN_MULTIPLIER;
}

export function estimateRetailChargeMicroUsd(
	modelId: string,
	inputTokens: number,
	maxOutputTokens: number,
): number {
	// A standard single turn typically outputs 1,500 - 4,000 tokens. Reserving the theoretical
	// maximum (e.g. 150,000 tokens) causes premature insufficient balance rejection even when
	// the user has several dollars left. Bound reservation to realistic upper limit of 4,000 output tokens.
	const realisticOutputTokens = Math.min(Math.max(1, maxOutputTokens), 4_000);
	return calculateRetailChargeMicroUsd(modelId, {
		promptTokens: inputTokens,
		completionTokens: realisticOutputTokens,
	});
}

export function estimateInputTokens(messages: unknown, contextSize: number): number {
	const serialized = JSON.stringify(messages);
	const prompt = serialized ?? '';
	const imageCount = (prompt.match(/data:image\//g) ?? []).length;
	const withoutImageData = prompt.replace(/data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/g, '[image]');
	const textBytes = new TextEncoder().encode(withoutImageData).length;
	const estimate = textBytes + imageCount * 12_000;
	return Math.min(Math.max(1, contextSize), estimate);
}

export function isSupportedBillingModel(modelId: string): boolean {
	return getModelPricing(modelId) !== null;
}
