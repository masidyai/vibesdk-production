import { DurableObject } from 'cloudflare:workers';
import spec from './design-library/spec.json';
import { renderPage } from './design-library/morrow-renderer';

export class App extends DurableObject {
	async fetch(): Promise<Response> {
		return new Response(renderPage(spec), {
			headers: { 'Content-Type': 'text/html; charset=utf-8' },
		});
	}
}
