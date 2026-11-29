import React from 'react';
import {
	BookmarkSimpleIcon,
	CaretRightIcon,
	CompassIcon,
	GlobeHemisphereWestIcon,
	LockKeyIcon,
	MagnifyingGlassIcon,
	PlusIcon,
	SquaresFourIcon,
	UsersThreeIcon,
} from '@phosphor-icons/react';
import { isValid } from 'date-fns';
import { Link, useLocation, useNavigate } from 'react-router';
import {
	Button,

	InputGroup,
	Sidebar,
	cn,
	useSidebar,
} from '@cloudflare/kumo';
import { useAuth } from '@/contexts/auth-context';
import { useApps, useFavoriteApps, useRecentApps } from '@/hooks/use-apps';
import { AppActionsDropdown } from '@/components/shared/AppActionsDropdown';
import { MasidyLogo } from '@/components/icons/MasidyLogo';
import { OrangeButton } from '@/components/shared/OrangeButton';
import { AuthButton } from '@/components/auth/auth-button';
import { useUsageLimitsBadgeState } from '@/components/usage-limits-badge';
import { useLimitsContext } from '@/contexts/limits-context';
import { ThemeToggle } from '@/components/theme-toggle';
import { startCloudflareConnect } from '@/lib/cloudflare-connect';
import { useLocalization } from '@/lib/use-localization';
import { usePwaInstall } from '@/hooks/use-pwa-install';
import { Download } from 'lucide-react';

interface App {
	id: string;
	title: string;
	framework?: string | null;
	updatedAt: Date | string | null;
	updatedAtFormatted?: string;
	visibility: 'private' | 'team' | 'board' | 'public';
	userId?: string | null;
	isFavorite?: boolean;
}

interface Board {
	id: string;
	name: string;
	slug: string;
	memberCount: number;
	appCount: number;
	iconUrl?: string | null;
}

interface AppMenuItemProps {
	app: App;
	onClick: (id: string) => void;
	active?: boolean;
	variant?: 'recent' | 'bookmarked';
	showActions?: boolean;
	isCollapsed: boolean;
	getVisibilityIcon: (visibility: App['visibility']) => React.ReactNode;
	appPath: string;
}

function AppMenuItem({
	app,
	onClick,
	active = false,
	variant = 'recent',
	showActions = true,
	isCollapsed,
	getVisibilityIcon,
	appPath,
}: AppMenuItemProps) {
	const { locale, t } = useLocalization();
	const formatTimestamp = () => {
		const updatedAt =
			app.updatedAt instanceof Date
				? app.updatedAt
				: app.updatedAt
					? new Date(app.updatedAt)
					: null;

		if (updatedAt && isValid(updatedAt)) {
			const diffInSeconds = Math.floor(
				(Date.now() - updatedAt.getTime()) / 1000,
			);
			const relativeTime = new Intl.RelativeTimeFormat(locale, {
				numeric: 'auto',
			});

			if (diffInSeconds < 60) return relativeTime.format(0, 'second');
			if (diffInSeconds < 3600)
				return relativeTime.format(
					-Math.floor(diffInSeconds / 60),
					'minute',
				);
			if (diffInSeconds < 86400)
				return relativeTime.format(
					-Math.floor(diffInSeconds / 3600),
					'hour',
				);
			if (diffInSeconds < 604800)
				return relativeTime.format(
					-Math.floor(diffInSeconds / 86400),
					'day',
				);
			if (diffInSeconds < 2592000)
				return relativeTime.format(
					-Math.floor(diffInSeconds / 604800),
					'week',
				);
			if (diffInSeconds < 31536000)
				return relativeTime.format(
					-Math.floor(diffInSeconds / 2592000),
					'month',
				);
			return relativeTime.format(
				-Math.floor(diffInSeconds / 31536000),
				'year',
			);
		}
		if (app.updatedAtFormatted) return app.updatedAtFormatted;
		return t('recently');
	};

	return (
		<Sidebar.MenuItem className="group/app-item">
			<Sidebar.MenuButton
				active={active}
				href={appPath}
				tooltip={app.title}
				className="min-h-12 items-start py-2 pr-9 text-sm"
				onClick={(event) => {
					event.preventDefault();
					onClick(app.id);
				}}
			>
				<span className="flex min-w-0 flex-1 flex-col gap-1">
					<span className="flex min-w-0 items-center gap-1.5 text-kumo-default">
						{variant === 'bookmarked' && (
							<BookmarkSimpleIcon
								className="size-3.5 shrink-0"
								weight="duotone"
							/>
						)}
						<span className="truncate">{app.title}</span>
					</span>
					<span className="flex min-w-0 items-center gap-1.5 truncate text-xs font-normal text-kumo-subtle">
						<span className="shrink-0">
							{getVisibilityIcon(app.visibility)}
						</span>
						<span className="shrink-0">â€¢</span>
						<span className="truncate">{formatTimestamp()}</span>
					</span>
				</span>
			</Sidebar.MenuButton>

			{!isCollapsed && showActions && (
				<div className="absolute right-1.5 top-1/2 z-10 -translate-y-1/2 opacity-0 transition-opacity group-hover/app-item:opacity-100 focus-within:opacity-100">
					<AppActionsDropdown
						appId={app.id}
						appTitle={app.title}
						size="sm"
						className="size-7"
						showOnHover={false}
					/>
				</div>
			)}
		</Sidebar.MenuItem>
	);
}

export function AppSidebar() {
	const { t } = useLocalization();
	const { user } = useAuth();
	const { canInstall, showIosGuide, setShowIosGuide, promptInstall } = usePwaInstall();
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const [searchQuery, setSearchQuery] = React.useState('');
	const { state } = useSidebar();
	const isCollapsed = state === 'collapsed';
	const usageLimits = useUsageLimitsBadgeState();
	const { data: limitsData } = useLimitsContext();
	const wallet = limitsData?.wallet;
	// Show only when action is needed: not connected, or token without gateway.
	// Hide when configured even if cloudflareCredits is still null.
	const showCloudflareCta =
		Boolean(user) &&
		!usageLimits.hidden &&
		!usageLimits.loading &&
		(!usageLimits.hasUserToken || usageLimits.needsConfiguration);
	const cloudflareCtaLabel = usageLimits.needsConfiguration
		? t('configureAiGateway')
		: t('connectCloudflare');

	const handleCloudflareCta = () => {
		if (usageLimits.needsConfiguration) {
			navigate('/settings');
			return;
		}

		void startCloudflareConnect(
			window.location.pathname + window.location.search,
		);
	};

	const { apps: recentApps, moreAvailable } = useRecentApps();
	const { apps: favoriteApps, loading: favoriteAppsLoading } =
		useFavoriteApps();
	const { apps: allApps, loading: allAppsLoading } = useApps();
	const getAppPath = (app: App) =>
		app.userId === user?.id ? `/chat/${app.id}` : `/app/${app.id}`;

	const boards: Board[] = [];

	const normalizedSearchQuery = searchQuery.toLowerCase().trim();
	const trimmedSearchQuery = searchQuery.trim();
	const isSearching = normalizedSearchQuery.length > 0;

	const favoriteAppIds = React.useMemo(
		() => new Set(favoriteApps.map((app) => app.id)),
		[favoriteApps],
	);

	const favoriteSearchResults = React.useMemo(() => {
		if (!normalizedSearchQuery) return [];

		return favoriteApps.filter((app) =>
			app.title.toLowerCase().includes(normalizedSearchQuery),
		);
	}, [favoriteApps, normalizedSearchQuery]);

	const appSearchResults = React.useMemo(() => {
		if (!normalizedSearchQuery) return [];

		return allApps.filter(
			(app) =>
				!favoriteAppIds.has(app.id) &&
				!app.isFavorite &&
				app.title.toLowerCase().includes(normalizedSearchQuery),
		);
	}, [allApps, favoriteAppIds, normalizedSearchQuery]);

	const appsWithoutBookmarks = React.useMemo(
		() =>
			recentApps.filter(
				(app) => !favoriteAppIds.has(app.id) && !app.isFavorite,
			),
		[recentApps, favoriteAppIds],
	);

	const showBookmarksSection = favoriteApps.length > 0;

	const showAppsSection =
		isSearching || appsWithoutBookmarks.length > 0 || moreAvailable;

	const bookmarkSearchEmptyMessage = `${t('noBookmarksFound')} "${trimmedSearchQuery}"`;

	const appSearchEmptyMessage =
		allApps.length === 0
			? t('noAppsYet')
			: favoriteSearchResults.length > 0
				? `${t('noOtherAppsFound')} "${trimmedSearchQuery}"`
				: `${t('noAppsFound')} "${trimmedSearchQuery}"`;

	const getVisibilityIcon = (visibility: App['visibility']) => {
		switch (visibility) {
			case 'private':
				return <LockKeyIcon className="size-3.5" weight="duotone" />;
			case 'team':
				return <UsersThreeIcon className="size-3.5" weight="duotone" />;
			case 'board':
			case 'public':
				return (
					<GlobeHemisphereWestIcon
						className="size-3.5"
						weight="duotone"
					/>
				);
		}
	};

	return (
		<Sidebar className="[--sidebar-bg:var(--color-kumo-canvas)]">
			<Sidebar.Header
				className={cn(
					'h-12',
					isCollapsed ? 'justify-center px-0' : 'px-3',
				)}
			>
				{isCollapsed ? (
					<div className="relative flex size-9 items-center justify-center">
						<MasidyLogo className="size-7 shrink-0 transition-opacity group-hover/sidebar:opacity-0 group-focus-within/sidebar:opacity-0" />
						<Sidebar.Trigger
							aria-label={t('toggleSidebar')}
							className="absolute inset-0 flex size-9 items-center justify-center opacity-0 transition-opacity group-hover/sidebar:opacity-100 group-focus-within/sidebar:opacity-100"
						/>
					</div>
				) : (
					<div className="flex w-full min-w-0 items-center gap-2.5">
						<Link
							to="/"
							className="flex min-w-0 flex-1 items-center gap-2.5 text-kumo-strong"
						>
							<MasidyLogo className="size-7 shrink-0" />
							<span className="min-w-0 flex-1 truncate text-base font-black font-funky-mono uppercase tracking-wide">
								Masidy
							</span>
						</Link>
						<Sidebar.Trigger
							aria-label={t('toggleSidebar')}
							className="ml-auto shrink-0"
						/>
					</div>
				)}
			</Sidebar.Header>

			<div className="shrink-0 px-[11px] py-3 group-not-data-[state=collapsed]/sidebar:px-3.5">
				{isCollapsed ? (
					<div className="flex flex-col items-center gap-1">
						{pathname !== '/' && (
							<OrangeButton
								shape="square"
								aria-label={t('newApp')}
								title={t('newApp')}
								onClick={() => navigate('/')}
								className="size-8!"
								icon={
									<PlusIcon
										className="size-4"
										weight="bold"
									/>
								}
							/>
						)}
						<Button
							shape="square"
							size="base"
							variant="ghost"
							id="discover-link"
							aria-label={t('discover')}
							title={t('discover')}
							aria-current={
								pathname === '/discover' ? 'page' : undefined
							}
							onClick={() => navigate('/discover')}
							className={cn(
								'text-kumo-subtle hover:text-kumo-default',
								pathname === '/discover' &&
									'bg-(--sidebar-active-bg) text-kumo-default',
							)}
							icon={<CompassIcon className="size-4" />}
						/>
					</div>
				) : (
					<div className="flex flex-col gap-1.5">
						<Sidebar.Menu className="gap-y-1.5">
							{pathname !== '/' && (
								<OrangeButton
									icon={
										<PlusIcon
											className="size-4"
											weight="bold"
										/>
									}
									title={t('newApp')}
									onClick={() => {
										navigate('/');
									}}
									className="h-8! w-full justify-start text-sm"
								>
									{t('newApp')}
								</OrangeButton>
							)}

							<Sidebar.MenuButton
								active={pathname === '/discover'}
								icon={
									<CompassIcon
										weight="duotone"
										className="size-4 -mr-1"
									/>
								}
								id="discover-link"
								tooltip={t('discover')}
								onClick={() => navigate('/discover')}
							>
								{t('discover')}
							</Sidebar.MenuButton>

							{user && (
								<Sidebar.MenuButton
									active={pathname === '/apps'}
									icon={
										<SquaresFourIcon
											weight="duotone"
											className="size-4 -mr-1"
										/>
									}
									id="my-apps-link"
									tooltip={t('myAppsTitle')}
									onClick={() => navigate('/apps')}
								>
									{t('myAppsTitle')}
								</Sidebar.MenuButton>
							)}
						</Sidebar.Menu>

						{user && (
							<div className="px-0.5">
								<InputGroup>
									<InputGroup.Addon>
										<MagnifyingGlassIcon className="size-4 text-kumo-subtle" />
									</InputGroup.Addon>
									<InputGroup.Input
										aria-label={t('searchApps')}
										placeholder={t('searchApps')}
										value={searchQuery}
										onChange={(event) =>
											setSearchQuery(event.target.value)
										}
									/>
								</InputGroup>
							</div>
						)}
					</div>
				)}
			</div>

			<Sidebar.Content>
				{!isCollapsed && showBookmarksSection && (
					<Sidebar.Group>
						<Sidebar.GroupLabel>
							<span className="text-xs font-funky-mono">
								{t('bookmarked')}
							</span>
						</Sidebar.GroupLabel>
						<Sidebar.Menu>
							{isSearching ? (
								favoriteAppsLoading ? (
									<Sidebar.MenuItem>
										<div className="px-3 py-3 text-sm text-kumo-subtle">
											{t('searchingBookmarks')}
										</div>
									</Sidebar.MenuItem>
								) : favoriteSearchResults.length > 0 ? (
									favoriteSearchResults.map((app) => (
										<AppMenuItem
											key={app.id}
											app={app}
											appPath={getAppPath(app)}
											active={
												pathname === getAppPath(app)
											}
											onClick={() =>
												navigate(getAppPath(app))
											}
											variant="bookmarked"
											isCollapsed={isCollapsed}
											getVisibilityIcon={
												getVisibilityIcon
											}
										/>
									))
								) : (
									<Sidebar.MenuItem>
										<div className="px-3 py-3 text-sm text-kumo-subtle">
											{bookmarkSearchEmptyMessage}
										</div>
									</Sidebar.MenuItem>
								)
							) : (
								favoriteApps.map((app) => (
									<AppMenuItem
										key={app.id}
										app={app}
										appPath={getAppPath(app)}
										active={pathname === getAppPath(app)}
										onClick={() =>
											navigate(getAppPath(app))
										}
										variant="bookmarked"
										isCollapsed={isCollapsed}
										getVisibilityIcon={getVisibilityIcon}
									/>
								))
							)}
						</Sidebar.Menu>
					</Sidebar.Group>
				)}

				{!isCollapsed && showAppsSection && (
					<Sidebar.Group>
						<Sidebar.GroupLabel>
							<span className="text-xs font-funky-mono">
								{t('apps')}
							</span>
						</Sidebar.GroupLabel>
						<Sidebar.Menu>
							{isSearching ? (
								allAppsLoading ? (
									<Sidebar.MenuItem>
										<div className="px-3 py-3 text-sm text-kumo-subtle">
											{t('searchingApps')}
										</div>
									</Sidebar.MenuItem>
								) : appSearchResults.length > 0 ? (
									appSearchResults.map((app) => (
										<AppMenuItem
											key={app.id}
											app={app}
											appPath={getAppPath(app)}
											active={
												pathname === getAppPath(app)
											}
											onClick={() =>
												navigate(getAppPath(app))
											}
											isCollapsed={isCollapsed}
											getVisibilityIcon={
												getVisibilityIcon
											}
										/>
									))
								) : (
									<Sidebar.MenuItem>
										<div className="px-3 py-3 text-sm text-kumo-subtle">
											{appSearchEmptyMessage}
										</div>
									</Sidebar.MenuItem>
								)
							) : (
								<>
									{appsWithoutBookmarks.map((app) => (
										<AppMenuItem
											key={app.id}
											app={app}
											appPath={getAppPath(app)}
											active={
												pathname === getAppPath(app)
											}
											onClick={() =>
												navigate(getAppPath(app))
											}
											isCollapsed={isCollapsed}
											getVisibilityIcon={
												getVisibilityIcon
											}
										/>
									))}
									{moreAvailable && (
										<Sidebar.MenuButton
											active={pathname === '/apps'}
											icon={CaretRightIcon}
											tooltip={t('viewAllApps')}
											onClick={() => navigate('/apps')}
										>
											{t('viewAllApps')}
										</Sidebar.MenuButton>
									)}
								</>
							)}
						</Sidebar.Menu>
					</Sidebar.Group>
				)}

				{!isCollapsed && boards.length > 0 && (
					<>
						<Sidebar.Separator />
						<Sidebar.Group>
							<Sidebar.Menu>
								<Sidebar.MenuItem>
									<Sidebar.Collapsible defaultOpen>
										<Sidebar.CollapsibleTrigger
											render={
												<Sidebar.MenuButton
													icon={UsersThreeIcon}
												>
													{t('myBoards')}
													<Sidebar.MenuChevron />
												</Sidebar.MenuButton>
											}
										/>
										<Sidebar.CollapsibleContent>
											<Sidebar.MenuSub>
												{boards.map((board) => (
													<Sidebar.MenuSubButton
														key={board.id}
														onClick={() =>
															navigate(
																`/boards/${board.slug}`,
															)
														}
													>
														<span className="flex min-w-0 flex-col gap-0.5">
															<span className="truncate">
																{board.name}
															</span>
															<span className="truncate text-xs font-normal text-kumo-subtle">
																{
																	board.memberCount
																}{' '}
																members /{' '}
																{board.appCount}{' '}
																apps
															</span>
														</span>
													</Sidebar.MenuSubButton>
												))}
												<Sidebar.MenuSubButton
													onClick={() =>
														navigate('/boards')
													}
												>
													{t('browseAllBoards')}
												</Sidebar.MenuSubButton>
											</Sidebar.MenuSub>
										</Sidebar.CollapsibleContent>
									</Sidebar.Collapsible>
								</Sidebar.MenuItem>
							</Sidebar.Menu>
						</Sidebar.Group>
					</>
				)}
			</Sidebar.Content>

			<Sidebar.Footer className="h-auto p-3">
				<div className="flex w-full min-w-0 flex-col gap-2">
					{showCloudflareCta && (
						<OrangeButton
							onClick={handleCloudflareCta}
							aria-label={cloudflareCtaLabel}
							title={cloudflareCtaLabel}
							shape={isCollapsed ? 'square' : 'base'}
							className={cn(
								isCollapsed
									? 'size-8! shrink-0 self-center'
									: 'h-8! w-full justify-start gap-2 text-sm',
							)}
							icon={
								<MasidyLogo className="size-6 shrink-0" />
							}
						>
							{!isCollapsed ? (
								<span className="truncate text-xs">
									{cloudflareCtaLabel}
								</span>
							) : null}
						</OrangeButton>
					)}
					{canInstall && (
						<Button
							variant="secondary"
							size="sm"
							onClick={() => void promptInstall()}
							aria-label="Install Masidy app"
							title="Install Masidy on your device"
							className={cn(
								isCollapsed
									? 'size-8 shrink-0 self-center px-0'
									: 'h-8 w-full justify-start gap-2 text-xs',
							)}
						>
							<Download className="size-3.5 shrink-0" />
							{!isCollapsed && <span>Install App</span>}
						</Button>
					)}
					{showIosGuide && !isCollapsed && (
						<div className="rounded-lg border border-kumo-line bg-kumo-elevated p-2.5 text-[11px] text-kumo-subtle leading-relaxed">
							<div className="flex items-center justify-between font-medium text-kumo-default mb-1">
								<span>Install on iPhone / iPad</span>
								<button
									type="button"
									className="text-kumo-subtle hover:text-kumo-default"
									onClick={() => setShowIosGuide(false)}
									aria-label="Close install guide"
								>
									✕
								</button>
							</div>
							<p>Tap <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.</p>
						</div>
					)}
					{wallet && !isCollapsed && (
						<div className="flex items-center justify-between text-xs text-kumo-subtle px-1">
							<span>{t('walletBalance')}</span>
							<button
								type="button"
								className="font-mono font-medium text-kumo-default hover:text-brand"
								onClick={() => navigate('/pricing')}
								aria-label={`${t('walletManage')}: $${wallet.balanceUsd.toFixed(2)}`}
							>
								${wallet.balanceUsd.toFixed(2)}
							</button>
						</div>
					)}
					<div
						className={cn(
							'flex min-w-0 w-full items-center gap-2',
							isCollapsed && 'flex-col',
						)}
					>
						{user && (
							<div className="min-w-0 flex-1">
								<AuthButton
									display="sidebar"
									className={cn(
										'w-full',
										isCollapsed &&
											'size-9 flex-none justify-center px-0',
									)}
								/>
							</div>
						)}
						<ThemeToggle
							align="end"
							className="size-9 shrink-0 rounded-lg"
						/>
					</div>
				</div>
			</Sidebar.Footer>
		</Sidebar>
	);
}
