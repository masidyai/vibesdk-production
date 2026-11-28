import { Button, LayerCard } from '@cloudflare/kumo';
import { useLimitsContext } from '@/contexts/limits-context';
import { useNavigate } from 'react-router';
import { Wallet } from 'lucide-react';
import { useLocalization } from '@/lib/use-localization';

export function UsageCard() {
	const { t, locale } = useLocalization();
	const { data, loading, error, refetch } = useLimitsContext();
	const navigate = useNavigate();

	const formatUsd = (amount: number) => new Intl.NumberFormat(locale, {
		style: 'currency',
		currency: 'USD',
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	}).format(amount);

	return (
		<LayerCard>
			<LayerCard.Secondary className="font-funky-mono tracking-tighter">
				<div className="flex items-center gap-2">
					<Wallet className="size-4" aria-hidden="true" />
					<span>{t('walletBalance')}</span>
				</div>
			</LayerCard.Secondary>
			<LayerCard.Primary>
				{error && !data ? (
					<div className="flex items-center justify-between gap-4">
						<p className="text-sm text-kumo-subtle">{t('tryAgain')}</p>
						<Button variant="secondary" onClick={() => void refetch()}>
							{t('tryAgain')}
						</Button>
					</div>
				) : loading ? (
					<div className="h-12 flex items-center">
						<span className="text-sm text-kumo-subtle">{t('loadingUsage')}</span>
					</div>
				) : (
					<div className="flex flex-wrap items-center justify-between gap-4">
						<div className="grid gap-1">
							<p className="text-3xl font-semibold tabular-nums text-kumo-strong">
								{formatUsd(data?.wallet.balanceUsd ?? 0)}
							</p>
							<p className="text-sm text-kumo-subtle">
								{t('walletSpentThisMonth')}: {formatUsd(data?.wallet.spentThisMonthUsd ?? 0)}
							</p>
						</div>
						<Button variant="primary" onClick={() => navigate('/pricing')}>
							{t('walletManage')}
						</Button>
					</div>
				)}
			</LayerCard.Primary>
		</LayerCard>
	);
}
