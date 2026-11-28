import { describe, expect, it } from 'vitest';
import {
	DESIGN_ASSET_SPEC_PATH,
	validateDesignAssetManifest,
	type DesignAssetManifest,
} from 'shared/design-library/manifest';
import {
	applyDesignTemplate,
	type DesignLibraryToolDependencies,
} from './design-library-tools';

function template(): DesignAssetManifest {
	return validateDesignAssetManifest({
		id: 'cinematic-home',
		slug: 'cinematic-home',
		name: 'Cinematic Home',
		kind: 'template',
		version: '1.0.0',
		description: 'A cinematic landing page.',
		tags: ['cinematic'],
		industry: ['technology'],
		style: ['editorial'],
		engineVersion: '1.0.0',
		sourceFiles: [{ path: 'src/pages/Home.tsx', content: 'export default function Home() {}' }],
		specSchema: {
			type: 'object',
			properties: { headline: { type: 'string', minLength: 1 } },
			required: ['headline'],
		},
		media: [],
		license: { type: 'CC-BY-4.0', commercialUse: true, provenance: 'Original work' },
		checks: { viewports: [390, 768, 1280, 1920], scrollPoints: [0, 100] },
		status: 'published',
	}, []);
}

function templateWithSequenceIndex(): DesignAssetManifest {
	const digest = 'a'.repeat(64);
	return validateDesignAssetManifest({
		...template(),
		specSchema: {
			type: 'object',
			properties: {
				headline: { type: 'string', minLength: 1 },
				media: {
					type: 'object',
					properties: {
						indexUrl: { type: 'string', minLength: 1 },
						indexSha256: { type: 'string', minLength: 64, maxLength: 64 },
					},
					required: ['indexUrl', 'indexSha256'],
				},
			},
			required: ['headline'],
		},
		media: [{
			id: 'sequence-index',
			url: `https://assets.example.com/${digest}/sequence-index.json`,
			sha256: digest,
			bytes: 512,
			contentType: 'application/json',
		}],
	}, ['assets.example.com']);
}

function dependencies(options?: {
	manifest?: DesignAssetManifest;
	existingPaths?: string[];
	symlinkPaths?: string[];
	allowedHosts?: string[];
}) {
	const written: Array<{ path: string; content: string }> = [];
	const applied: Array<{ appId: string; assetId: string; version: string }> = [];
	const existingPaths = new Set(options?.existingPaths ?? []);
	const deps: DesignLibraryToolDependencies = {
		allowedHosts: options?.allowedHosts ?? [],
		appId: 'app-123',
		getStub: () => ({
			lstat: async (path) => options?.symlinkPaths?.includes(path) ? { type: 'symlink' } : null,
			stat: async (path) => existingPaths.has(path) ? { path } : null,
			writeFile: async (path, content) => {
				written.push({ path, content });
			},
		}),
		search: async () => [],
		getVersion: async () => options?.manifest ?? template(),
		recordAppliedAsset: async (appId, assetId, version) => {
			applied.push({ appId, assetId, version });
		},
	};
	return { deps, written, applied };
}

describe('applyDesignTemplate', () => {
	it('refuses manifest paths outside src/ before writing anything', async () => {
		const unsafeManifest: DesignAssetManifest = {
			...template(),
			sourceFiles: [{ path: 'src/../outside.ts', content: 'unsafe' }],
		};
		const state = dependencies({ manifest: unsafeManifest });
		await expect(applyDesignTemplate({
			id: unsafeManifest.id,
			spec: { headline: 'Hello' },
		}, state.deps)).rejects.toThrow();
		expect(state.written).toEqual([]);
		expect(state.applied).toEqual([]);
	});

	it('refuses to write through a symlinked workspace path', async () => {
		const state = dependencies({ symlinkPaths: ['src/pages'] });
		await expect(applyDesignTemplate({
			id: 'cinematic-home',
			spec: { headline: 'Hello' },
		}, state.deps)).rejects.toThrow('Refusing to write through symbolic link: src/pages');
		expect(state.written).toEqual([]);
		expect(state.applied).toEqual([]);
	});

	it('lists all existing paths and writes nothing unless overwrite is true', async () => {
		const sourcePath = 'src/pages/Home.tsx';
		const specPath = 'src/design-library/spec.json';
		const state = dependencies({ existingPaths: [sourcePath, specPath] });
		const result = JSON.parse(await applyDesignTemplate({
			id: 'cinematic-home',
			spec: { headline: 'Hello' },
		}, state.deps)) as { ok: boolean; code: string; paths: string[]; message: string };

		expect(result).toEqual({
			ok: false,
			code: 'overwrite_required',
			paths: [sourcePath, specPath],
			message: 'These project files already exist. Set overwrite=true to replace them.',
		});
		expect(state.written).toEqual([]);
		expect(state.applied).toEqual([]);
	});

	it('rejects invalid spec values without writing or recording an application', async () => {
		const state = dependencies();
		const result = JSON.parse(await applyDesignTemplate({
			id: 'cinematic-home',
			spec: { headline: 42, unexpected: true },
		}, state.deps)) as { ok: boolean; code: string; errors: string[] };

		expect(result.ok).toBe(false);
		expect(result.code).toBe('invalid_spec');
		expect(result.errors.length).toBeGreaterThan(0);
		expect(state.written).toEqual([]);
		expect(state.applied).toEqual([]);
	});

	it('accepts only the manifest sequence-index URL and digest in spec.media', async () => {
		const manifest = templateWithSequenceIndex();
		const state = dependencies({
			manifest,
			allowedHosts: ['assets.example.com'],
		});
		const index = manifest.media[0]!;
		const result = JSON.parse(await applyDesignTemplate({
			id: manifest.id,
			spec: {
				headline: 'A new story',
				media: { indexUrl: index.url, indexSha256: index.sha256 },
			},
		}, state.deps)) as { ok: boolean };
		expect(result.ok).toBe(true);

		const invalidState = dependencies({
			manifest,
			allowedHosts: ['assets.example.com'],
		});
		const invalidResult = JSON.parse(await applyDesignTemplate({
			id: manifest.id,
			spec: {
				headline: 'A new story',
				media: {
					indexUrl: 'https://attacker.example.com/arbitrary.json',
					indexSha256: index.sha256,
				},
			},
		}, invalidState.deps)) as { ok: boolean; code: string };
		expect(invalidResult).toMatchObject({
			ok: false,
			code: 'invalid_media_reference',
		});
		expect(invalidState.written).toEqual([]);
		expect(invalidState.applied).toEqual([]);
	});

	it('writes only template source and spec text and records the applied version', async () => {
		const state = dependencies();
		const result = JSON.parse(await applyDesignTemplate({
			id: 'cinematic-home',
			spec: { headline: 'A new story' },
		}, state.deps)) as {
			ok: boolean;
			writtenPaths: string[];
			mediaUrls: string[];
		};

		expect(result.ok).toBe(true);
		expect(result.writtenPaths).toEqual([
			'src/pages/Home.tsx',
			'src/design-library/spec.json',
		]);
		expect(result.mediaUrls).toEqual([]);
		expect(state.written[1].content).toContain('"headline": "A new story"');
		expect(state.applied).toEqual([{
			appId: 'app-123',
			assetId: 'cinematic-home',
			version: '1.0.0',
		}]);
	});

});
