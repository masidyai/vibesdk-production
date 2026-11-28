import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
	useMutation,
	useQuery,
	useQueryClient,
} from '@tanstack/react-query';
import {
	Smartphone,
	Trash2,
	Key,
	Lock,
	Settings,
	Copy,
	Check,
	Eye,
	EyeOff,
} from 'lucide-react';
import type { ActiveSessionsData, ApiKeysData } from '@/api-types';
import {
	Button,
	DeleteResource,
	Dialog,
	DialogClose,
	DialogDescription,
	DialogRoot,
	DialogTitle,
	DialogTrigger,
	LayerCard,
	Input,
	Table,
} from '@cloudflare/kumo';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/auth-context';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard';
import { CloudflareAccountSelector } from '@/components/cloudflare-account-selector';
import { UsageCard } from '@/components/usage-card';
import { useLimitsContext } from '@/contexts/limits-context';
import { ConnectedAccounts } from '@/components/connected-accounts';
import { BiohazardIcon, TrashIcon } from '@phosphor-icons/react';
import { useLocalization } from '@/lib/use-localization';

type CreatedApiKey = {
	key: string;
	keyPreview: string;
	name: string;
};

function getFallbackActiveSessions(): ActiveSessionsData {
	return {
		sessions: [
			{
				id: 'current',
				userAgent:
					typeof navigator === 'undefined'
						? null
						: navigator.userAgent,
				ipAddress: 'Current location',
				lastActivity: new Date(),
				createdAt: new Date(),
				isCurrent: true,
			},
		],
	};
}

async function fetchActiveSessions(): Promise<ActiveSessionsData> {
	try {
		const response = await apiClient.getActiveSessions();
		return response.data ?? getFallbackActiveSessions();
	} catch (error) {
		console.error('Error loading active sessions:', error);
		return getFallbackActiveSessions();
	}
}

async function fetchApiKeys(): Promise<ApiKeysData> {
	const response = await apiClient.getApiKeys();
	if (!response.success) {
		throw new Error(response.error?.message || 'Failed to load API keys');
	}
	return { keys: response.data?.keys ?? [] };
}

export default function SettingsPage() {
	const { t, locale } = useLocalization();
	const { user, logout } = useAuth();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [searchParams, setSearchParams] = useSearchParams();

	useEffect(() => {
		const status = searchParams.get('cloudflare');
		if (!status) return;

		if (status === 'connected') {
			toast.success(t('cloudflareConnected'));
		} else {
			const reason = searchParams.get('reason');
			const messages: Record<string, string> = {
				connect_endpoint_changed: t('connectCloudflareAgain'),
				session_mismatch: t('cloudflareSessionChanged'),
				missing_verifier: t('cloudflareConnectionExpired'),
				invalid_state: t('cloudflareVerificationFailed'),
			};
			toast.error(messages[reason ?? ''] ?? t('cloudflareConnectFailed'));
		}

		const next = new URLSearchParams(searchParams);
		next.delete('cloudflare');
		next.delete('reason');
		next.delete('accounts');
		setSearchParams(next, { replace: true });
	}, [searchParams, setSearchParams, t]);

	useEffect(() => {
		const walletStatus = searchParams.get('wallet');
		if (!walletStatus) return;

		const sessionId = searchParams.get('session_id');

		const next = new URLSearchParams(searchParams);
		next.delete('wallet');
		next.delete('session_id');
		setSearchParams(next, { replace: true });

		if (walletStatus === 'success') {
			void (async () => {
				if (sessionId) {
					try {
						await apiClient.confirmCheckoutSession(sessionId);
					} catch {
						// Webhook will still credit asynchronously if confirm fails
					}
				}
				toast.success(t('walletTopUpSucceeded'));
				await queryClient.invalidateQueries({
					queryKey: queryKeys.account.limits.all(),
				});
			})();
		}
	}, [searchParams, setSearchParams, queryClient, t]);
	const activeSessionsQuery = useQuery({
		queryKey: queryKeys.account.settings.activeSessions(user?.id),
		queryFn: fetchActiveSessions,
		enabled: !!user,
	});
	const apiKeysQuery = useQuery({
		queryKey: queryKeys.account.settings.apiKeys(user?.id),
		queryFn: fetchApiKeys,
		enabled: !!user,
	});
	const [createKeyOpen, setCreateKeyOpen] = useState(false);
	const [newKeyName, setNewKeyName] = useState('');
	const [createdKey, setCreatedKey] = useState<CreatedApiKey | null>(null);
	const [showCreatedKey, setShowCreatedKey] = useState(true);
	const [keyToRevoke, setKeyToRevoke] = useState<
		ApiKeysData['keys'][number] | null
	>(null);
	const [revokeError, setRevokeError] = useState<string>();
	const [pwCurrent, setPwCurrent] = useState('');
	const [pwNew, setPwNew] = useState('');
	const [pwConfirm, setPwConfirm] = useState('');
	const [pwLoading, setPwLoading] = useState(false);
	const {
		copied: copiedCreatedKey,
		copy: copyCreatedKey,
		reset: resetCreatedKeyCopy,
	} = useCopyToClipboard();
	const apiKeysError = apiKeysQuery.error;
	const activeSessions = activeSessionsQuery.data?.sessions ?? [];
	const apiKeys = apiKeysQuery.data?.keys ?? [];

	const handleDeleteAccount = async () => {
		try {
			await apiClient.deleteAccount();
			await logout();
			navigate('/');
			toast.success(t('accountDeleted'));
		} catch (_err) {
			toast.error(t('accountDeleteFailed'));
		}
	};

	const revokeSessionMutation = useMutation({
		mutationFn: async (sessionId: string) => {
			const response = await apiClient.revokeSession(sessionId);
			if (!response.success) {
				throw new Error(
					response.error?.message || 'Failed to revoke session',
				);
			}
		},
		onSuccess: () => {
			toast.success(t('sessionRevoked'));
			void queryClient.invalidateQueries({
				queryKey: queryKeys.account.settings.activeSessions(user?.id),
			});
		},
		onError: (error) => {
			console.error('Error revoking session:', error);
			toast.error(t('sessionRevokeFailed'));
		},
	});

	const createApiKeyMutation = useMutation({
		mutationFn: async (name: string) => {
			const response = await apiClient.createApiKey({ name });
			if (!response.success || !response.data) {
				throw new Error(
					response.error?.message || 'Failed to create API key',
				);
			}
			return response.data;
		},
		onSuccess: (data) => {
			setCreatedKey({
				key: data.key,
				keyPreview: data.keyPreview,
				name: data.name,
			});
			setShowCreatedKey(true);
			resetCreatedKeyCopy();
			toast.success(t('apiKeyCreated'));
			void queryClient.invalidateQueries({
				queryKey: queryKeys.account.settings.apiKeys(user?.id),
			});
			setNewKeyName('');
		},
		onError: (error) => {
			console.error('Error creating API key:', error);
			toast.error(t('apiKeyCreateFailed'));
		},
	});

	const revokeApiKeyMutation = useMutation({
		mutationFn: async (keyId: string) => {
			const response = await apiClient.revokeApiKey(keyId);
			if (!response.success) {
				throw new Error(
					response.error?.message || 'Failed to revoke API key',
				);
			}
		},
		onSuccess: () => {
			toast.success(t('apiKeyRevoked'));
			setKeyToRevoke(null);
			setRevokeError(undefined);
			void queryClient.invalidateQueries({
				queryKey: queryKeys.account.settings.apiKeys(user?.id),
			});
		},
		onError: (error) => {
			console.error('Error revoking API key:', error);
			setRevokeError(
				error instanceof Error
					? error.message
					: t('apiKeyRevokeFailed'),
			);
		},
	});

	const creatingKey = createApiKeyMutation.isPending;
	const revokingKey = revokeApiKeyMutation.isPending;
	const apiKeysLoading = !!user && apiKeysQuery.isLoading;
	const activeSessionsLoading = !!user && activeSessionsQuery.isLoading;

	const handleChangePassword = async () => {
		if (!pwNew || !pwCurrent) return;
		if (pwNew !== pwConfirm) { toast.error(t('passwordsDoNotMatch')); return; }
		if (pwNew.length < 8) { toast.error(t('passwordMinLength')); return; }
		setPwLoading(true);
		try {
			const res = await apiClient.changePassword({ currentPassword: pwCurrent, newPassword: pwNew, confirmPassword: pwConfirm });
			if (res.success) {
				toast.success(t('passwordChanged'));
				setPwCurrent(''); setPwNew(''); setPwConfirm('');
			} else {
				toast.error(res.error?.message ?? t('passwordChangeFailed'));
			}
		} catch (_e) { toast.error(t('passwordChangeFailed')); }
		finally { setPwLoading(false); }
	};

	const { data: limitsData } = useLimitsContext();
	const cloudflareConnectEnabled = limitsData?.cloudflareConnectEnabled ?? true;

	const handleRevokeSession = (sessionId: string) => {
		revokeSessionMutation.mutate(sessionId);
	};

	const handleCreateApiKey = () => {
		const name = newKeyName.trim();
		if (!name || creatingKey) return;
		createApiKeyMutation.mutate(name);
	};

	const handleRevokeApiKey = async () => {
		if (!keyToRevoke || revokingKey) return;
		setRevokeError(undefined);
		await revokeApiKeyMutation.mutateAsync(keyToRevoke.id);
	};

	useEffect(() => {
		if (!apiKeysError) return;
		console.error('Error loading API keys:', apiKeysError);
		toast.error(t('failedLoadApiKeys'));
	}, [apiKeysError, t]);

	return (
		<div className="relative">
			<title>{t('settings')} - Masidy</title>
			<main className="container mx-auto px-4 py-8 sm:py-16 max-w-4xl pb-24 sm:pb-48">
				<div className="grid gap-8">
					{/* Page Header */}
					<div className="grid gap-1.5 mb-4">
						<h1 className="text-2xl sm:text-4xl font-semibold font-funky-mono text-kumo-default">
							{t('settings')}
						</h1>
						<p className="text-sm text-kumo-subtle font-funky-mono">
							{t('settingsDescription')}
						</p>
					</div>
					<UsageCard />

				{/* Advanced: own Cloudflare account — hidden when feature not configured */}
				{cloudflareConnectEnabled && <details className="group">
						<summary className="cursor-pointer list-none">
							<LayerCard className="hover:ring-kumo-brand/30 transition-shadow">
								<LayerCard.Secondary className="font-funky-mono tracking-tighter flex items-center justify-between">
									<span>{t('advancedCloudflare')}</span>
									<span className="text-xs font-normal text-kumo-subtle group-open:hidden">{t('expand')}</span>
									<span className="text-xs font-normal text-kumo-subtle hidden group-open:inline">{t('collapse')}</span>
								</LayerCard.Secondary>
								<LayerCard.Primary>
									<p className="text-sm text-kumo-subtle">{t('cloudflareAdvancedDescription')}</p>
								</LayerCard.Primary>
							</LayerCard>
						</summary>
						<div className="mt-2">
							<CloudflareAccountSelector />
						</div>
				</details>}

					{/* Developer API Keys - collapsed by default */}
			<details className="group">
				<summary className="cursor-pointer list-none">
					<LayerCard className="hover:ring-kumo-brand/30 transition-shadow">
						<LayerCard.Secondary className="font-funky-mono tracking-tighter flex items-center justify-between">
							<div className="flex items-center gap-2"><Key className="size-4" /><span>{t('developerApiKeys')}</span></div>
							<span className="text-xs font-normal text-kumo-subtle group-open:hidden">{t('expand')}</span>
							<span className="text-xs font-normal text-kumo-subtle hidden group-open:inline">{t('collapse')}</span>
						</LayerCard.Secondary>
						<LayerCard.Primary><p className="text-sm text-kumo-subtle">{t('apiKeysDescription')}</p></LayerCard.Primary>
					</LayerCard>
				</summary>
				<div className="mt-2">
					<LayerCard id="api-keys">
						<LayerCard.Secondary className="font-funky-mono tracking-tighter">
							<div className="flex items-center gap-2">
								<span className="flex items-center">
									<Key className="size-4" />
								</span>
								<span>{t('apiKeys')}</span>
							</div>
						</LayerCard.Secondary>
						<LayerCard.Primary>
							<div className="grid gap-6">
								<div className="flex items-start justify-between gap-4">
									<div className="grid gap-1.5">
										<h4 className="text-sm font-medium text-kumo-default">
											{t('masidyApiKeys')}
										</h4>
										<p className="text-sm text-kumo-subtle">
											{t('apiKeysDetails')}
										</p>
									</div>

									<DialogRoot
										open={createKeyOpen}
										onOpenChange={(open) => {
											setCreateKeyOpen(open);
											if (!open) {
												setNewKeyName('');
												setCreatedKey(null);
												setShowCreatedKey(true);
												resetCreatedKeyCopy();
											}
										}}
									>
										<DialogTrigger
											render={(p) => (
												<Button
													{...p}
													variant="primary"
													size="sm"
													className="gap-2"
												>
													<Key className="size-4" />
													{t('createApiKey')}
												</Button>
											)}
										/>
										<Dialog className="p-8">
											<div className="mb-4 grid gap-1.5">
												<DialogTitle className="text-xl font-semibold">
													{createdKey
														? t('newApiKey')
														: t('createApiKey')}
												</DialogTitle>
												<DialogDescription className="text-kumo-subtle">
													{createdKey
														? t('copyKeyNow')
														: t('nameKeyDescription')}
												</DialogDescription>
											</div>

											{!createdKey ? (
												<div className="grid gap-4">
													<div className="grid gap-1.5">
														<p className="text-sm font-medium text-kumo-default">
															{t('keyName')}
														</p>
														<Input
															value={newKeyName}
															onChange={(e) =>
																setNewKeyName(
																	e.target
																		.value,
																)
															}
															placeholder={t('keyNamePlaceholder')}
															autoFocus
														/>
													</div>

													<div className="rounded-lg bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 p-3">
														<p className="text-sm text-amber-800 dark:text-amber-200">
															<strong>
																{t('important')}
															</strong>{' '}
															{t('apiKeyWarning')}
														</p>
													</div>
												</div>
											) : (
												<div className="grid gap-4">
													<div className="grid gap-1.5">
														<p className="text-sm font-medium text-kumo-default">
															{t('apiKey')}
														</p>
														<div className="relative">
															<Input
																type={
																	showCreatedKey
																		? 'text'
																		: 'password'
																}
																value={
																	createdKey.key
																}
																readOnly
																className="font-mono text-sm pr-20"
															/>
															<div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
																<Button
																	size="sm"
																	shape="square"
																	variant="ghost"
																	aria-label={
																		showCreatedKey
																			? t('hideApiKey')
																			: t('showApiKey')
																	}
																	onClick={() =>
																		setShowCreatedKey(
																			!showCreatedKey,
																		)
																	}
																	icon={
																		showCreatedKey ? (
																			<EyeOff className="size-4" />
																		) : (
																			<Eye className="size-4" />
																		)
																	}
																/>
																<Button
																	size="sm"
																	shape="square"
																	variant="ghost"
																	aria-label={
																		copiedCreatedKey
																			? t('copied')
																			: t('copyApiKey')
																	}
																	onClick={() =>
																		copyCreatedKey(
																			createdKey.key,
																		)
																	}
																	icon={
																		copiedCreatedKey ? (
																			<Check className="size-4 text-green-500" />
																		) : (
																			<Copy className="size-4" />
																		)
																	}
																/>
															</div>
														</div>
													</div>

													<div className="rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 grid gap-1.5">
														<p className="text-xs font-medium text-slate-700 dark:text-slate-300">
															{t('sdkUsage')}
														</p>
														<code className="text-xs text-slate-600 dark:text-slate-400 block font-mono text-[0.9em]">
															MASIDY_API_KEY=
															{
																createdKey.keyPreview
															}
														</code>
													</div>
												</div>
											)}

											<div className="mt-8 flex justify-end gap-2">
												{!createdKey ? (
													<Button
														variant="primary"
														onClick={
															handleCreateApiKey
														}
														disabled={
															!newKeyName.trim() ||
															creatingKey
														}
														loading={creatingKey}
														className="gap-2"
													>
														{t('createApiKey')}
													</Button>
												) : (
													<DialogClose
														render={(props) => (
															<Button
																variant="secondary"
																{...props}
															>
																{t('done')}
															</Button>
														)}
													/>
												)}
											</div>
										</Dialog>
									</DialogRoot>
								</div>

								{apiKeysLoading ? (
									<div className="flex items-center gap-3">
										<Settings className="size-4 animate-spin text-kumo-subtle" />
										<span className="text-sm text-kumo-subtle">
											{t('loadingApiKeys')}
										</span>
									</div>
								) : apiKeys.length === 0 ? (
									<div className="rounded-lg ring ring-kumo-line border-dashed px-5 py-4">
										<div className="flex items-start gap-3">
											<span className="h-lh flex items-center">
												<Key className="size-4 text-kumo-subtle" />
											</span>
											<div className="grid gap-1.5">
												<p className="text-sm font-medium text-kumo-default">
													{t('noApiKeys')}
												</p>
												<p className="text-sm text-kumo-subtle">
													{t('createApiKeyDescription')}
												</p>
											</div>
										</div>
									</div>
								) : (
									<>
										<p className="mb-2 text-sm text-kumo-subtle">
											{t('activeSdkKeys')}
										</p>
										<LayerCard className="overflow-x-auto p-0">
											<Table>
												<Table.Header>
													<Table.Row>
														<Table.Head>{t('name')}</Table.Head>
														<Table.Head>{t('preview')}</Table.Head>
														<Table.Head>{t('createdDate')}</Table.Head>
														<Table.Head>{t('lastUsed')}</Table.Head>
														<Table.Head>{t('status')}</Table.Head>
														<Table.Head className="text-right">
															{t('actions')}
														</Table.Head>
													</Table.Row>
												</Table.Header>
												<Table.Body>
													{apiKeys.map((k) => (
														<Table.Row key={k.id}>
															<Table.Cell className="font-medium">
																{k.name}
															</Table.Cell>
															<Table.Cell className="font-mono text-[0.9em] text-kumo-subtle">
																{k.keyPreview}
															</Table.Cell>
															<Table.Cell className="text-kumo-subtle">
																{k.createdAt
																	? new Date(
																			k.createdAt,
																		).toLocaleDateString(locale)
																	: '—'}
															</Table.Cell>
															<Table.Cell className="text-kumo-subtle">
																{k.lastUsed
																	? new Date(
																			k.lastUsed,
																		).toLocaleDateString(locale)
																	: '—'}
															</Table.Cell>
															<Table.Cell>
																{k.isActive ? (
																	<Badge
																		variant="secondary"
																		className="bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200"
																	>
																		{t('active')}
																	</Badge>
																) : (
																	<Badge variant="secondary">
																		{t('revoked')}
																	</Badge>
																)}
															</Table.Cell>
															<Table.Cell className="text-right">
																<Button
																	variant="secondary-destructive"
																	size="sm"
																	disabled={
																		!k.isActive
																	}
																onClick={() => {
																	setRevokeError(
																		undefined,
																	);
																	setKeyToRevoke(
																		k,
																	);
																}}
																	className="gap-2"
																>
																	<Trash2 className="size-4" />
																	{t('revoke')}
																</Button>
															</Table.Cell>
														</Table.Row>
													))}
												</Table.Body>
											</Table>
										</LayerCard>

									{keyToRevoke && (
										<DeleteResource
											open={!!keyToRevoke}
											onOpenChange={(open) => {
												if (!open) {
													setKeyToRevoke(null);
													setRevokeError(undefined);
												}
											}}
											resourceType={t('apiKey')}
											resourceName={keyToRevoke.name}
											onDelete={handleRevokeApiKey}
											isDeleting={revokingKey}
											errorMessage={revokeError}
											deleteButtonText={t('revokeApiKey')}
											className="sm:w-[32rem]"
										/>
									)}
									</>
								)}
							</div>
						</LayerCard.Primary>
					</LayerCard>
				</div>
			</details>

					{/* Security Section */}
					<LayerCard id="security">
						<LayerCard.Secondary className="font-funky-mono tracking-tighter">
							<div className="flex items-center gap-2">
								<span className="h-lh flex items-center">
									<Lock className="size-4" />
								</span>
								<span>{t('security')}</span>
							</div>
						</LayerCard.Secondary>
						<LayerCard.Primary>
							<div className="grid gap-6">
								{user?.provider === 'email' && (
								<div className="grid gap-4">
									<h4 className="text-sm font-medium text-kumo-default">{t('changePassword')}</h4>
									<div className="grid gap-3">
										<Input label={t('currentPassword')} type="password" value={pwCurrent} onChange={e => setPwCurrent(e.target.value)} autoComplete="current-password" />
										<Input label={t('newPassword')} type="password" value={pwNew} onChange={e => setPwNew(e.target.value)} autoComplete="new-password" />
										<Input label={t('confirmNewPassword')} type="password" value={pwConfirm} onChange={e => setPwConfirm(e.target.value)} autoComplete="new-password" />
										<div>
											<Button variant="primary" size="sm" onClick={handleChangePassword} loading={pwLoading} disabled={!pwCurrent || !pwNew || !pwConfirm || pwLoading}>
												{t('changePassword')}
											</Button>
										</div>
									</div>
									<Separator />
								</div>
							)}
							<ConnectedAccounts />

								<Separator />

								<div className="grid gap-4">
									<h4 className="text-sm font-medium text-kumo-default">
										Active sessions
									</h4>
									{activeSessionsLoading ? (
										<div className="flex items-center gap-3">
											<Settings className="size-4 animate-spin text-kumo-subtle" />
											<span className="text-sm text-kumo-subtle">
												{t('loadingSessions')}
											</span>
										</div>
									) : (
										activeSessions.map(
											(session) => (
												<div
													key={session.id}
													className="flex items-center justify-between gap-4"
												>
													<div className="flex items-start gap-2">
														<span className="h-lh flex items-center">
															<Smartphone className="size-4 text-kumo-subtle" />
														</span>
														<div className="grid gap-1.5">
															<p className="text-sm font-medium text-kumo-default">
																{session.isCurrent
																	? t('currentSession')
																	: t('otherSession')}
															</p>
															<p className="text-sm text-kumo-subtle">
																{
																	session.ipAddress === 'Current location'
																		? t('invalidCurrentLocation')
																		: session.ipAddress
																}{' '}
																•{' '}
																{new Date(
																	session.lastActivity,
																).toLocaleDateString(locale)}
															</p>
														</div>
													</div>
													<div className="flex items-center gap-2">
														{session.isCurrent ? (
															<div className="bg-green-400 size-3 rounded-full ring-2 ring-green-200 animate-pulse" />
														) : (
															<Button
																variant="secondary"
																size="sm"
																onClick={() =>
																	handleRevokeSession(
																		session.id,
																	)
																}
															>
																{t('revoke')}
															</Button>
														)}
													</div>
												</div>
											),
										)
									)}
								</div>
							</div>
						</LayerCard.Primary>
					</LayerCard>

					<LayerCard id="danger-zone">
						<LayerCard.Secondary className="font-funky-mono tracking-tighter">
							<div className="flex items-center gap-2 text-kumo-danger">
								<span className="h-lh flex items-center">
									<BiohazardIcon weight="duotone" className="size-4" />
								</span>
								{t('dangerZone')}
							</div>
						</LayerCard.Secondary>
						<LayerCard.Primary>
							<div className="flex items-center justify-between gap-4">
								<div className="grid gap-1.5">
									<p className="text-sm font-medium text-kumo-default">
										{t('deleteAccount')}
									</p>
									<p className="text-sm text-kumo-subtle">
										{t('deleteAccountDescription')}
									</p>
								</div>

								<DialogRoot role="alertdialog">
									<DialogTrigger
										render={(p) => (
											<Button
												{...p}
												variant="destructive"
												className="gap-2"
											>
												<TrashIcon
													weight="duotone"
													className="size-4"
												/>
												{t('deleteAccount')}
											</Button>
										)}
									/>
									<Dialog className="p-8">
										<div className="mb-4 grid gap-1.5">
											<DialogTitle className="text-xl font-semibold">
												{t('deleteAccountConfirm')}
											</DialogTitle>
											<DialogDescription className="text-kumo-subtle">
												{t('deleteAccountWarning')}
											</DialogDescription>
										</div>
										<div className="mt-8 flex justify-end gap-2">
											<DialogClose
												render={(props) => (
													<Button
														variant="secondary"
														{...props}
													>
														{t('cancel')}
													</Button>
												)}
											/>
											<DialogClose
												render={(props) => (
													<Button
														variant="destructive"
														{...props}
														onClick={(e) => {
															props.onClick?.(e);
															void handleDeleteAccount();
														}}
													>
														{t('deleteAccount')}
													</Button>
												)}
											/>
										</div>
									</Dialog>
								</DialogRoot>
							</div>
						</LayerCard.Primary>
					</LayerCard>
				</div>
			</main>
		</div>
	);
}
