import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { DEFAULT_SPEC, renderPage } from './src/design-library/morrow-renderer';

const root = dirname(fileURLToPath(import.meta.url));

function designLibraryPreview(): Plugin {
	return {
		name: 'morrow-studio-preview',
		configureServer(server) {
			server.middlewares.use((request, response, next) => {
				if (request.method !== 'GET' || request.url?.split('?')[0] !== '/') {
					next();
					return;
				}
				response.statusCode = 200;
				response.setHeader('Content-Type', 'text/html; charset=utf-8');
				response.end(renderPage(DEFAULT_SPEC));
			});
		},
	};
}

export default defineConfig({
	root,
	plugins: [designLibraryPreview()],
	server: {
		host: '0.0.0.0',
		strictPort: true,
		allowedHosts: ['host.docker.internal'],
	},
});
