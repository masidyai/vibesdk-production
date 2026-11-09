import { Tabs } from '@cloudflare/kumo';
import { GlobeIcon, LockIcon, SparkleIcon } from '@phosphor-icons/react';
import { useLocalization } from '@/lib/use-localization';

interface VisibilityFilterProps {
	value: string;
	onChange: (value: string) => void;
	className?: string;
}

export function VisibilityFilter({
	value,
	onChange,
	className,
}: VisibilityFilterProps) {
	const { t } = useLocalization();
	const visibilityOptions = [
		{ value: 'all', label: t('visibilityAll'), icon: SparkleIcon },
		{ value: 'public', label: t('visibilityPublic'), icon: GlobeIcon },
		{ value: 'private', label: t('visibilityPrivate'), icon: LockIcon },
	] as const;
	return (
		<Tabs
			value={value}
			onValueChange={onChange}
			size="sm"
			className={className}
			tabs={visibilityOptions.map((option) => {
				const Icon = option.icon;
				return {
					value: option.value,
					label: (
						<span className="inline-flex items-center gap-1.5">
							<span className="h-lh flex items-center">
								<Icon className="size-3" weight="duotone" />
							</span>
							{option.label}
						</span>
					),
				};
			})}
		/>
	);
}
