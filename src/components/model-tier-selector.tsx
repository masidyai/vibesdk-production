import { cn } from '@cloudflare/kumo';
import { MODEL_TIERS, type ModelTier } from 'shared/constants/model-tiers';
import { useLocalization } from '@/lib/use-localization';
import type { MessageKey } from '@/lib/localization';

interface ModelTierSelectorProps {
	value: ModelTier;
	onChange: (tier: ModelTier) => void;
	disabled?: boolean;
	compact?: boolean;
}

const TIER_ORDER: ModelTier[] = ['economic', 'balanced', 'high'];

const TIER_LABEL_KEYS: Record<ModelTier, MessageKey> = {
	economic: 'modelTierEconomic',
	balanced: 'modelTierBalanced',
	high: 'modelTierHigh',
};

export function ModelTierSelector({
	value,
	onChange,
	disabled = false,
	compact = false,
}: ModelTierSelectorProps) {
	const { t } = useLocalization();

	return (
		<>
			<select
				value={value}
				disabled={disabled}
				aria-label={t('modelTierLabel')}
				onChange={(e) => onChange(e.target.value as ModelTier)}
				className="sm:hidden h-7 max-w-[104px] shrink-0 rounded-lg border border-border-primary bg-bg-3/80 px-2 text-[11px] font-medium text-text-primary outline-none disabled:opacity-50"
			>
				{TIER_ORDER.map((tierId) => (
					<option key={tierId} value={tierId}>
						{t(TIER_LABEL_KEYS[tierId])}
					</option>
				))}
			</select>

			<div
				className={cn(
					'hidden sm:inline-flex items-center rounded-lg border border-border-primary bg-bg-3/70 p-0.5',
					compact ? 'gap-0.5' : 'gap-1',
				)}
				role="radiogroup"
				aria-label={t('modelTierLabel')}
			>
				{TIER_ORDER.map((tierId) => {
					const tier = MODEL_TIERS[tierId];
					const label = t(TIER_LABEL_KEYS[tierId]);
					const active = value === tierId;
					return (
						<button
							key={tierId}
							type="button"
							role="radio"
							aria-checked={active}
							disabled={disabled}
							onClick={() => onChange(tierId)}
							title={`${label} (${tier.modelName}) — ${tier.shortDesc}`}
							className={cn(
								'rounded-md font-medium transition-colors whitespace-nowrap disabled:opacity-50',
								compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
								active
									? 'bg-kumo-elevated text-text-primary shadow-xs ring-1 ring-border-primary'
									: 'text-text-tertiary hover:text-text-primary',
							)}
						>
							{label}
						</button>
					);
				})}
			</div>
		</>
	);
}
