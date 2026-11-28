import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_STORAGE_KEY = 'masidy-pwa-install-dismissed';

function checkStandalone(): boolean {
	if (typeof window === 'undefined') return false;
	const nav = window.navigator as Navigator & { standalone?: boolean };
	return (
		window.matchMedia('(display-mode: standalone)').matches ||
		nav.standalone === true
	);
}

function checkIsIos(): boolean {
	if (typeof window === 'undefined') return false;
	const ua = window.navigator.userAgent;
	return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
}

export function usePwaInstall() {
	const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
	const [isInstalled, setIsInstalled] = useState<boolean>(() => checkStandalone());
	const [isIos] = useState<boolean>(() => checkIsIos());
	const [showIosGuide, setShowIosGuide] = useState(false);
	const [dismissed, setDismissed] = useState<boolean>(() => {
		try {
			return localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
		} catch {
			return false;
		}
	});

	useEffect(() => {
		const onBeforeInstallPrompt = (event: Event) => {
			event.preventDefault();
			setDeferredPrompt(event as BeforeInstallPromptEvent);
		};
		const onAppInstalled = () => {
			setIsInstalled(true);
			setDeferredPrompt(null);
			setShowIosGuide(false);
		};
		window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
		window.addEventListener('appinstalled', onAppInstalled);
		return () => {
			window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
			window.removeEventListener('appinstalled', onAppInstalled);
		};
	}, []);

	const promptInstall = useCallback(async () => {
		if (deferredPrompt) {
			await deferredPrompt.prompt();
			const choice = await deferredPrompt.userChoice;
			if (choice.outcome === 'accepted') {
				setDeferredPrompt(null);
			}
			return;
		}
		if (isIos) {
			setShowIosGuide(true);
		}
	}, [deferredPrompt, isIos]);

	const dismiss = useCallback(() => {
		setDismissed(true);
		setShowIosGuide(false);
		try {
			localStorage.setItem(DISMISS_STORAGE_KEY, '1');
		} catch {
			// Ignore storage errors
		}
	}, []);

	const canInstall = !isInstalled && !dismissed && (Boolean(deferredPrompt) || isIos);

	return {
		canInstall,
		isIos,
		isInstalled,
		showIosGuide,
		setShowIosGuide,
		promptInstall,
		dismiss,
	};
}
