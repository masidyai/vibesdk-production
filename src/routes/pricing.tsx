import { useEffect, useState } from 'react';
import { Button, cn } from '@cloudflare/kumo';
import { useNavigate, useSearchParams } from 'react-router';
import { apiClient } from '@/lib/api-client';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/auth-context';
import { Wallet } from 'lucide-react';
import { MarketingFooter } from '@/components/marketing-footer';
import { useLocalization } from '@/lib/use-localization';
import { WALLET_TOP_UP_AMOUNTS_CENTS } from '@/api-types';

export default function PricingPage() {
	const { user } = useAuth();
	const navigate = useNavigate();
	const [searchParams, setSearchParams] = useSearchParams();
	const [loadingAmount, setLoadingAmount] = useState<number | null>(null);
	const { t, locale } = useLocalization();

	useEffect(() => {
		const walletStatus = searchParams.get('wallet');
		if (!walletStatus) return;

		if (walletStatus === 'cancelled') {
			toast.info(t('walletTopUpCancelled'));
		}

		const next = new URLSearchParams(searchParams);
		next.delete('wallet');
		setSearchParams(next, { replace: true });
	}, [searchParams, setSearchParams, t]);

	const handleTopUp = async (amountCents: number) => {
		if (!user) {
			navigate('/?signin=1');
			return;
		}

		setLoadingAmount(amountCents);
		try {
			const response = await apiClient.createCheckoutSession(amountCents);
			if (response.success && response.data?.url) {
				window.location.href = response.data.url;
				return;
			}
			toast.error(response.error?.message ?? t('checkoutFailed'));
		} catch {
			toast.error(t('tryAgain'));
		} finally {
			setLoadingAmount(null);
		}
	};

	const formatUsd = (amountCents: number) =>
		new Intl.NumberFormat(locale, {
			style: 'currency',
			currency: 'USD',
			maximumFractionDigits: 0,
		}).format(amountCents / 100);

	return (
		<div className="min-h-screen overflow-x-hidden bg-kumo-canvas">
			<title>{t('footerPricing')} - Masidy</title>
			<main className="container mx-auto max-w-5xl px-4 py-10 sm:py-16">
				<div className="mx-auto mb-10 max-w-2xl text-center">
					<div className="mb-4 flex justify-center">
						<div className="rounded-full bg-brand/10 p-3 text-brand">
							<Wallet className="size-6" aria-hidden="true" />
						</div>
					</div>
					<h1 className="mb-3 text-3xl font-bold text-kumo-strong sm:text-4xl">
						{t('walletTopUpTitle')}
					</h1>
					<p className="text-base leading-relaxed text-kumo-subtle">
						{t('walletTopUpDescription')}
					</p>
				</div>

				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{WALLET_TOP_UP_AMOUNTS_CENTS.map((amountCents, index) => {
						const amount = formatUsd(amountCents);
						return (
							<div
								key={amountCents}
								className={cn(
									'flex flex-col gap-5 rounded-2xl bg-kumo-base p-6 ring-1 ring-kumo-line',
									index === 2 && 'ring-brand shadow-lg shadow-brand/10',
								)}
							>
								<div>
									<p className="text-sm font-medium text-kumo-subtle">{t('walletTopUpOnce')}</p>
									<p className="mt-2 text-4xl font-bold tabular-nums text-kumo-strong">{amount}</p>
								</div>
								<p className="flex-1 text-sm leading-relaxed text-kumo-subtle">
									{t('walletTopUpUse')}
								</p>
								<Button
									variant={index === 2 ? 'primary' : 'secondary'}
									className="w-full"
									onClick={() => handleTopUp(amountCents)}
									loading={loadingAmount === amountCents}
								>
									{t('walletAddFunds').replace('{amount}', amount)}
								</Button>
							</div>
						);
					})}
				</div>

				<p className="mt-8 text-center text-sm text-kumo-subtle">
					{t('walletNoSubscription')}
				</p>

				<section className="mx-auto mt-14 max-w-4xl border-t border-kumo-line pt-10 sm:mt-16 sm:pt-12">
					<h2 className="mb-6 text-center text-2xl font-semibold tracking-tight text-kumo-strong">
						{t('pricingFaqTitle')}
					</h2>
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<div className="rounded-2xl border border-kumo-line bg-kumo-base p-5">
							<h3 className="text-sm font-semibold text-kumo-strong">
								{t('pricingFaqCreditQuestion')}
							</h3>
							<p className="mt-2 text-sm leading-relaxed text-kumo-subtle">
								{t('pricingFaqCreditAnswer')}
							</p>
						</div>
						<div className="rounded-2xl border border-kumo-line bg-kumo-base p-5">
							<h3 className="text-sm font-semibold text-kumo-strong">
								{t('pricingFaqRolloverQuestion')}
							</h3>
							<p className="mt-2 text-sm leading-relaxed text-kumo-subtle">
								{t('pricingFaqRolloverAnswer')}
							</p>
						</div>
						<div className="rounded-2xl border border-kumo-line bg-kumo-base p-5">
							<h3 className="text-sm font-semibold text-kumo-strong">
								{t('pricingFaqFeaturesQuestion')}
							</h3>
							<p className="mt-2 text-sm leading-relaxed text-kumo-subtle">
								{t('pricingFaqFeaturesAnswer')}
							</p>
						</div>
						<div className="rounded-2xl border border-kumo-line bg-kumo-base p-5">
							<h3 className="text-sm font-semibold text-kumo-strong">
								{t('pricingFaqCancelQuestion')}
							</h3>
							<p className="mt-2 text-sm leading-relaxed text-kumo-subtle">
								{t('pricingFaqCancelAnswer')}
							</p>
						</div>
					</div>
				</section>
			</main>
			<MarketingFooter />
		</div>
	);
}
