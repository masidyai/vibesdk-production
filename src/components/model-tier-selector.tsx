import { cn } from '@cloudflare/kumo';
import { MODEL_TIERS, type ModelTier } from 'shared/constants/model-tiers';

interface ModelTierSelectorProps {
	value: ModelTier;
	onChange: (tier: ModelTier) => void;
	disabled?: boolean;
	compact?: boolean;
}

const TIER_ORDER: ModelTier[] = ['economic', 'balanced', 'high'];

export function ModelTierSelector({
	value,
	onChange,
	disabled = false,
	compact = false,
}: ModelTierSelectorProps) {
	return (
		<div
			className={cn(
				'inline-flex items-center rounded-lg border border-border-primary bg-bg-3/70 p-0.5',
				compact ? 'gap-0.5' : 'gap-1',
			)}
			role="radiogroup"
			aria-label="Model quality tier"
		>
			{TIER_ORDER.map((tierId) => {
				const tier = MODEL_TIERS[tierId];
				const active = value === tierId;
				return (
					<button
						key={tierId}
						type="button"
						role="radio"
						aria-checked={active}
						disabled={disabled}
						onClick={() => onChange(tierId)}
						title={`${tier.label} (${tier.modelName}) — ${tier.shortDesc}`}
						className={cn(
							'rounded-md font-medium transition-colors whitespace-nowrap disabled:opacity-50',
							compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
							active
								? 'bg-kumo-elevated text-text-primary shadow-xs ring-1 ring-border-primary'
								: 'text-text-tertiary hover:text-text-primary',
						)}
					>
						{tier.label}
					</button>
				);
			})}
		</div>
	);
}
