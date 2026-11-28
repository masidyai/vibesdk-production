const CACHE_NAME = 'masidy-pwa-v1';
const PRECACHE_URLS = [
	'/site.webmanifest',
	'/icon-192.png',
	'/icon-512.png',
	'/apple-touch-icon.png',
	'/favicon.ico',
];

const BYPASS_PREFIXES = ['/api/', '/ws', '/space/', '/oauth/', '/auth/'];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE_NAME)
			.then((cache) => cache.addAll(PRECACHE_URLS))
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys
						.filter((key) => key !== CACHE_NAME)
						.map((key) => caches.delete(key)),
				),
			)
			.then(() => self.clients.claim()),
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;
	if (BYPASS_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;
	if (url.searchParams.has('wallet') || url.searchParams.has('session_id')) return;

	// Immutable hashed assets, fonts, and static icons: cache-first
	if (
		url.pathname.startsWith('/assets/') ||
		url.pathname.startsWith('/fonts/') ||
		PRECACHE_URLS.includes(url.pathname)
	) {
		event.respondWith(
			caches.match(request).then(
				(cached) =>
					cached ||
					fetch(request).then((response) => {
						if (response.ok) {
							const copy = response.clone();
							void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
						}
						return response;
					}),
			),
		);
		return;
	}

	// HTML navigations: network-first so users always get fresh deployments, with offline fallback
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request)
				.then((response) => {
					if (response.ok) {
						const copy = response.clone();
						void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
					}
					return response;
				})
				.catch(() => caches.match(request).then((cached) => cached || caches.match('/'))),
		);
	}
});
