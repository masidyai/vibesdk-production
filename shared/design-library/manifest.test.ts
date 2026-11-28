import { describe, expect, it } from 'vitest';
import {
	DesignAssetManifestSchema,
	validateDesignAssetManifest,
	validateDesignSpec,
	type DesignSpecSchema,
} from './manifest';

const digest = 'a'.repeat(64);

function validManifest() {
	return {
		id: 'cinematic-home',
		slug: 'cinematic-home',
		name: 'Cinematic Home',
		kind: 'template',
		version: '1.2.3',
		description: 'A scroll-driven landing page.',
		tags: ['cinematic', 'landing-page'],
		industry: ['technology'],
		style: ['editorial'],
		engineVersion: '1.0.0',
		sourceFiles: [{ path: 'src/pages/Home.tsx', content: 'export default function Home() {}' }],
		specSchema: {
			type: 'object',
			properties: {
				headline: { type: 'string', minLength: 1, maxLength: 100 },
				duration: { type: 'number', minimum: 1, maximum: 30 },
			},
			required: ['headline'],
		},
		media: [{
			id: 'hero-sequence',
			url: `https://assets.example.com/${digest}.webp`,
			sha256: digest,
			bytes: 2048,
			contentType: 'image/webp',
		}],
		license: { type: 'CC-BY-4.0', commercialUse: true, provenance: 'Original studio work' },
		checks: { viewports: [390, 768, 1280, 1920], scrollPoints: [0, 50, 100] },
		status: 'published',
	};
}

function mutateManifest(
	mutate: (manifest: Record<string, unknown>) => void,
): Record<string, unknown> {
	const manifest = structuredClone(validManifest()) as Record<string, unknown>;
	mutate(manifest);
	return manifest;
}

function mediaOf(manifest: Record<string, unknown>): Record<string, unknown> {
	return (manifest.media as Array<Record<string, unknown>>)[0];
}

describe('DesignAssetManifestSchema', () => {
	it('accepts a manifest within the source and media constraints', () => {
		expect(validateDesignAssetManifest(validManifest(), ['assets.example.com']).id)
			.toBe('cinematic-home');
	});

	it.each([
		['empty id', (manifest) => { manifest.id = ''; }],
		['invalid slug', (manifest) => { manifest.slug = 'Not A Slug'; }],
		['empty name', (manifest) => { manifest.name = ''; }],
		['unsupported kind', (manifest) => { manifest.kind = 'page'; }],
		['invalid semver', (manifest) => { manifest.version = '1.2'; }],
		['empty description', (manifest) => { manifest.description = ''; }],
		['empty tag', (manifest) => { manifest.tags = ['']; }],
		['duplicate tags', (manifest) => { manifest.tags = ['motion', 'motion']; }],
		['invalid engine version', (manifest) => { manifest.engineVersion = 'latest'; }],
		['unknown manifest field', (manifest) => { manifest.extra = true; }],
		['missing required field', (manifest) => { delete manifest.name; }],
	] satisfies Array<[string, (manifest: Record<string, unknown>) => void]>)(
		'rejects %s',
		(_name, mutate) => {
			expect(() => validateDesignAssetManifest(mutateManifest(mutate), ['assets.example.com']))
				.toThrow();
		},
	);

	it.each([
		['outside src/', 'public/image.webp'],
		['traversal segment', 'src/../outside.ts'],
		['absolute path', '/src/pages/Home.tsx'],
		['Windows absolute path', 'C:/src/pages/Home.tsx'],
		['backslash path', 'src\\outside.ts'],
		['reserved spec path', 'src/design-library/spec.json'],
	])('rejects source paths with %s', (_name, path) => {
		const input = mutateManifest((manifest) => {
			manifest.sourceFiles = [{ path, content: 'text only' }];
		});
		expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
	});

	it('rejects duplicate source paths', () => {
		const input = mutateManifest((manifest) => {
			manifest.sourceFiles = [
				{ path: 'src/a.ts', content: 'a' },
				{ path: 'src/a.ts', content: 'b' },
			];
		});
		expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
	});

	it('rejects more than 40 source files', () => {
		const input = mutateManifest((manifest) => {
			manifest.sourceFiles = Array.from({ length: 41 }, (_, index) => ({
				path: `src/file-${index}.ts`,
				content: '',
			}));
		});
		expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
	});

	it('measures the 200 KB source limit in UTF-8 bytes', () => {
		const input = mutateManifest((manifest) => {
			manifest.sourceFiles = [{
				path: 'src/large.txt',
				content: 'é'.repeat(102_401),
			}];
		});
		expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
	});

	it('rejects malformed or non-object spec schemas', () => {
		const invalidDefinition = mutateManifest((manifest) => {
			manifest.specSchema = {
				type: 'object',
				properties: { title: { type: 'string' } },
				required: ['missing'],
			};
		});
		const invalidResult = DesignAssetManifestSchema.safeParse(invalidDefinition);
		expect(invalidResult.success).toBe(false);
		if (!invalidResult.success) {
			expect(invalidResult.error.issues[0]?.message)
				.toContain('required property "missing" is not defined');
		}

		const nonObjectRoot = mutateManifest((manifest) => {
			manifest.specSchema = { type: 'array', items: { type: 'string' } };
		});
		const nonObjectResult = DesignAssetManifestSchema.safeParse(nonObjectRoot);
		expect(nonObjectResult.success).toBe(false);
		if (!nonObjectResult.success) {
			expect(nonObjectResult.error.issues[0]?.message).toContain('root type must be object');
		}
	});

	it('rejects media URLs that are not HTTPS, allowlisted, public, and content-addressed', () => {
		for (const setUrl of [
			(url: Record<string, unknown>) => { url.url = `http://assets.example.com/${digest}.webp`; },
			(url: Record<string, unknown>) => { url.url = `https://other.example.com/${digest}.webp`; },
			(url: Record<string, unknown>) => { url.url = `https://assets.example.com/${digest}.webp?token=x`; },
			(url: Record<string, unknown>) => { url.url = 'https://assets.example.com/latest.webp'; },
		]) {
			const input = mutateManifest((manifest) => setUrl(mediaOf(manifest)));
			expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
		}
	});

	it.each([
		['invalid digest', (media: Record<string, unknown>) => { media.sha256 = 'abc'; }],
		['non-positive byte size', (media: Record<string, unknown>) => { media.bytes = 0; }],
		['fractional byte size', (media: Record<string, unknown>) => { media.bytes = 1.5; }],
		['invalid content type', (media: Record<string, unknown>) => { media.contentType = 'webp'; }],
	])('rejects media with %s', (_name, mutate) => {
		const input = mutateManifest((manifest) => mutate(mediaOf(manifest)));
		expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
	});

	it('rejects duplicate media ids', () => {
		const input = mutateManifest((manifest) => {
			manifest.media = [
				{
					id: 'duplicate',
					url: `https://assets.example.com/${digest}.webp`,
					sha256: digest,
					bytes: 1,
					contentType: 'image/webp',
				},
				{
					id: 'duplicate',
					url: `https://assets.example.com/${digest}.webp`,
					sha256: digest,
					bytes: 1,
					contentType: 'image/webp',
				},
			];
		});
		expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
	});

	it('accepts 481 content-addressed frames plus an index without a media-count cap', () => {
		const input = mutateManifest((manifest) => {
			manifest.media = [
				...Array.from({ length: 481 }, (_, index) => ({
					id: `frame-${index}`,
					url: `https://assets.example.com/${digest}/frame-${index}.webp`,
					sha256: digest,
					bytes: 2048,
					contentType: 'image/webp',
				})),
				{
					id: 'sequence-index',
					url: `https://assets.example.com/${digest}/sequence-index.json`,
					sha256: digest,
					bytes: 4096,
					contentType: 'application/json',
				},
			];
		});
		expect(validateDesignAssetManifest(input, ['assets.example.com']).media)
			.toHaveLength(482);
	});

	it('requires the license metadata and exact QA viewport set', () => {
		const missingLicense = mutateManifest((manifest) => {
			delete manifest.license;
		});
		expect(() => validateDesignAssetManifest(missingLicense, ['assets.example.com'])).toThrow();

		const invalidViewports = mutateManifest((manifest) => {
			manifest.checks = { viewports: [390, 768, 1024, 1920], scrollPoints: [] };
		});
		expect(() => validateDesignAssetManifest(invalidViewports, ['assets.example.com'])).toThrow();
	});

	it.each([
		['out-of-range scroll point', [0, 101]],
		['duplicate scroll point', [0, 50, 50]],
	])('rejects checks with %s', (_name, scrollPoints) => {
		const input = mutateManifest((manifest) => {
			manifest.checks = { viewports: [390, 768, 1280, 1920], scrollPoints };
		});
		expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
	});

	it('rejects an invalid status', () => {
		const input = mutateManifest((manifest) => {
			manifest.status = 'archived';
		});
		expect(() => validateDesignAssetManifest(input, ['assets.example.com'])).toThrow();
	});
});

describe('validateDesignSpec', () => {
	const schema: DesignSpecSchema = {
		type: 'object',
		properties: {
			headline: { type: 'string', minLength: 1 },
			duration: { type: 'integer', minimum: 1, maximum: 60 },
		},
		required: ['headline'],
	};

	it('accepts valid values and rejects missing, extra, and mistyped values', () => {
		expect(validateDesignSpec(schema, { headline: 'Make it move', duration: 12 }).valid).toBe(true);
		expect(validateDesignSpec(schema, { headline: '' }).valid).toBe(false);
		expect(validateDesignSpec(schema, { duration: 1 }).valid).toBe(false);
		expect(validateDesignSpec(schema, { headline: 'Hello', extra: true }).valid).toBe(false);
		expect(validateDesignSpec(schema, { headline: 'Hello', duration: 1.5 }).valid).toBe(false);
	});

	it('rejects additional spec-schema keywords', () => {
		const input = mutateManifest((manifest) => {
			manifest.specSchema = {
				type: 'object',
				properties: {},
				$ref: '#/definitions/anything',
			};
		});
		expect(() => DesignAssetManifestSchema.parse(input)).toThrow();
	});

	it('validates string patterns and rejects patterns on non-string schemas', () => {
		expect(validateDesignSpec({
			type: 'string',
			pattern: '^#[0-9A-Fa-f]{6}$',
		}, '#A4C8E1').valid).toBe(true);
		expect(validateDesignSpec({
			type: 'string',
			pattern: '^#[0-9A-Fa-f]{6}$',
		}, 'A4C8E1').valid).toBe(false);

		const invalidPattern = mutateManifest((manifest) => {
			manifest.specSchema = {
				type: 'object',
				properties: { color: { type: 'string', pattern: '[' } },
			};
		});
		expect(DesignAssetManifestSchema.safeParse(invalidPattern).success).toBe(false);

		const numberPattern = mutateManifest((manifest) => {
			manifest.specSchema = {
				type: 'object',
				properties: { count: { type: 'number', pattern: '^[0-9]+$' } },
			};
		});
		expect(DesignAssetManifestSchema.safeParse(numberPattern).success).toBe(false);
	});
});
