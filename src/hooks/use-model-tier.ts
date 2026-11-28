import { useCallback, useState } from 'react';
import {
	DEFAULT_MODEL_TIER,
	resolveModelTier,
	type ModelTier,
} from 'shared/constants/model-tiers';

const STORAGE_KEY = 'masidy-model-tier';

export function getStoredModelTier(): ModelTier {
	try {
		return resolveModelTier(localStorage.getItem(STORAGE_KEY));
	} catch {
		return DEFAULT_MODEL_TIER;
	}
}

export function useModelTier(initial?: ModelTier) {
	const [modelTier, setModelTierState] = useState<ModelTier>(() =>
		initial ? resolveModelTier(initial) : getStoredModelTier(),
	);

	const setModelTier = useCallback((tier: ModelTier) => {
		const resolved = resolveModelTier(tier);
		setModelTierState(resolved);
		try {
			localStorage.setItem(STORAGE_KEY, resolved);
		} catch {
			// Ignore storage errors
		}
	}, []);

	return { modelTier, setModelTier };
}
