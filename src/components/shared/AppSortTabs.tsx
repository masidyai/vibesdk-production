import { Tabs } from '@cloudflare/kumo';
import { ClockIcon, TrendUpIcon, StarIcon } from '@phosphor-icons/react';
import type { AppSortOption } from '@/api-types';
import { useLocalization } from '@/lib/use-localization';

interface SortOption {
	value: AppSortOption;
	label: string;
	icon: React.ComponentType<{
		className?: string;
		weight?: 'duotone' | 'regular';
	}>;
}

interface AppSortTabsProps {
	value: AppSortOption;
	onValueChange: (value: AppSortOption) => void;
	availableSorts?: AppSortOption[];
	className?: string;
}

export function AppSortTabs({
	value,
	onValueChange,
	availableSorts = ['recent', 'popular', 'trending'],
	className,
}: AppSortTabsProps) {
	const { t } = useLocalization();
	const sortLabels: Record<AppSortOption, string> = {
		recent: t('sortRecent'),
		popular: t('sortPopular'),
		trending: t('sortTrending'),
		starred: t('sortStarred'),
	};
	const sortIcons: Record<AppSortOption, SortOption['icon']> = {
		recent: ClockIcon,
		popular: TrendUpIcon,
		trending: TrendUpIcon,
		starred: StarIcon,
	};

	return (
		<Tabs
			value={value}
			onValueChange={(next) => onValueChange(next as AppSortOption)}
			className={className}
			tabs={availableSorts.map((sortKey) => {
				const Icon = sortIcons[sortKey];
				return {
					value: sortKey,
					label: (
						<span className="inline-flex items-center gap-1.5">
							<span className="h-lh flex items-center">
								<Icon className="size-3.5" weight="duotone" />
							</span>
							{sortLabels[sortKey]}
						</span>
					),
				};
			})}
		/>
	);
}
