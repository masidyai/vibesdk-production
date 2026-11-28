import { useState } from 'react';
import { Button } from '@cloudflare/kumo';
import { CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { useLimitsContext } from '@/contexts/limits-context';
import { fetchLimitsUsage } from '@/hooks/use-limits';
import { useLocalization } from '@/lib/use-localization';
import { queryKeys } from '@/lib/query-keys';

export function BuildSuccessWalletCard({ appId }: { appId?: string }) {
	const { data, loading, error, refetch } = useLimitsContext();
	const { user } = useAuth();
	const { t, locale } = useLocalization();
	const navigate = useNavigate();
	const [dismissed, setDismissed] = useState(false);
	const projectUsage = useQuery({
		queryKey: queryKeys.account.limits.projectUsage(appId ?? '', user?.id),
		queryFn: () => fetchLimitsUsage(appId),
		enabled: !!appId && !!user,
	});
	const balanceLabel = new Intl.NumberFormat(locale, {
		style: 'currency',
		currency: 'USD',
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
	const turnDateLabel = new Intl.DateTimeFormat(locale, {
		dateStyle: 'medium',
		timeStyle: 'short',
	});
	const balance = balanceLabel.format(data?.wallet.balanceUsd ?? 0);
	const buildTurns = projectUsage.data?.wallet.projectBuildTurns ?? [];

	if (dismissed) return null;

	return (
		<section className="mx-4 rounded-xl border border-brand/20 bg-brand/5 p-4 shadow-sm">
			<div className="flex items-start gap-3">
				<CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
				<div className="min-w-0 flex-1">
					<h3 className="font-semibold text-kumo-strong">{t('walletBuildReady')}</h3>
					<p className="mt-1 text-sm text-kumo-default">
						{t('walletBuildContinue')}
					</p>
					<p className="mt-1 text-xs text-kumo-subtle">
						{t('walletBalance')}: {data
							? balance
							: loading
								? t('loadingUsage')
								: t('tryAgain')}
					</p>
					{error && !data && (
						<Button variant="secondary" size="sm" className="mt-2" onClick={() => void refetch()}>
							{t('tryAgain')}
						</Button>
					)}
					{appId && (
						<>
							<div className="mt-1 flex items-center gap-2 text-xs text-kumo-subtle">
								<span>
									{t('walletProjectSpent')}: {projectUsage.isLoading
										? t('loadingUsage')
										: projectUsage.data?.wallet.projectSpentUsd !== undefined
											? balanceLabel.format(projectUsage.data.wallet.projectSpentUsd)
											: t('tryAgain')}
								</span>
								{projectUsage.isError && (
									<Button
										variant="secondary"
										size="sm"
										onClick={() => void projectUsage.refetch()}
									>
										{t('tryAgain')}
									</Button>
								)}
							</div>
							{buildTurns.length > 0 && (
								<ul className="mt-2 space-y-1 text-xs text-kumo-subtle" aria-label={t('walletBuildTurn')}>
									{buildTurns.map((turn) => (
										<li key={turn.turnId} className="flex items-center justify-between gap-3">
											<span>
												{t('walletBuildTurn')} · {turnDateLabel.format(new Date(turn.createdAt))}
											</span>
											<span className="shrink-0 font-medium tabular-nums">
												{balanceLabel.format(turn.spentUsd)}
											</span>
										</li>
									))}
								</ul>
							)}
						</>
					)}
					<div className="mt-3 flex flex-wrap gap-2">
						<Button variant="primary" size="sm" onClick={() => navigate('/pricing')}>
							{t('walletManage')}
						</Button>
						<Button variant="secondary" size="sm" onClick={() => setDismissed(true)}>
							{t('dismissWalletOffer')}
						</Button>
					</div>
				</div>
			</div>
		</section>
	);
}
