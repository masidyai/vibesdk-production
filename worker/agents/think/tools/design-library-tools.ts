import { tool, type Tool } from 'ai';
import { z } from 'zod';
import {
	DESIGN_ASSET_SPEC_PATH,
	DESIGN_ASSET_KINDS,
	validateDesignAssetManifest,
	validateDesignSpec,
	type DesignAssetManifest,
} from 'shared/design-library/manifest';
import type {
	DesignLibrarySearchOptions,
	DesignLibrarySearchResult,
} from '../../../services/design-library/DesignLibraryService';

interface DesignLibraryWorkspace {
	stat(path: string): Promise<unknown | null>;
	lstat(path: string): Promise<{ type: string } | null>;
	writeFile(path: string, content: string): Promise<unknown>;
}

export interface DesignLibraryToolDependencies {
	allowedHosts: string[];
	appId: string;
	getStub: () => DesignLibraryWorkspace;
	search: (options: DesignLibrarySearchOptions) => Promise<DesignLibrarySearchResult[]>;
	getVersion: (id: string, version?: string) => Promise<DesignAssetManifest | null>;
	recordAppliedAsset: (appId: string, assetId: string, version: string) => Promise<void>;
}

export interface ApplyDesignTemplateInput {
	id: string;
	version?: string;
	spec: Record<string, unknown>;
	overwrite?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const SearchInputSchema = z.object({
	query: z.string().trim().max(120).optional(),
	kind: z.enum(DESIGN_ASSET_KINDS).optional(),
	tags: z.array(z.string().trim().min(1).max(100)).max(12).optional(),
	industry: z.array(z.string().trim().min(1).max(100)).max(12).optional(),
	style: z.array(z.string().trim().min(1).max(100)).max(12).optional(),
}).strict();

const ApplyInputSchema = z.object({
	id: z.string().trim().min(1).max(128),
	version: z.string().trim().min(1).max(100).optional(),
	spec: z.record(z.string(), z.unknown()),
	overwrite: z.boolean().optional(),
}).strict();

export async function applyDesignTemplate(
	input: ApplyDesignTemplateInput,
	dependencies: DesignLibraryToolDependencies,
): Promise<string> {
	const storedManifest = await dependencies.getVersion(input.id, input.version);
	if (!storedManifest) {
		return JSON.stringify({ ok: false, code: 'not_found', message: 'Published design template not found.' });
	}

	const manifest = validateDesignAssetManifest(storedManifest, dependencies.allowedHosts);
	if (manifest.kind !== 'template' || manifest.status !== 'published') {
		return JSON.stringify({
			ok: false,
			code: 'not_a_published_template',
			message: 'Only published template assets can be applied with this tool.',
		});
	}

	const specResult = validateDesignSpec(manifest.specSchema, input.spec);
	if (!specResult.valid) {
		return JSON.stringify({
			ok: false,
			code: 'invalid_spec',
			errors: specResult.errors,
		});
	}

	if (input.spec.media !== undefined) {
		const sequenceIndex = manifest.media.find((media) => media.id === 'sequence-index');
		const mediaReference = input.spec.media;
		if (
			!sequenceIndex ||
			sequenceIndex.contentType !== 'application/json' ||
			!isRecord(mediaReference) ||
			mediaReference.indexUrl !== sequenceIndex.url ||
			mediaReference.indexSha256 !== sequenceIndex.sha256
		) {
			return JSON.stringify({
				ok: false,
				code: 'invalid_media_reference',
				message: 'spec.media must exactly reference the content-addressed sequence-index entry in this manifest.',
			});
		}
	}

	const files = [
		...manifest.sourceFiles,
		{ path: DESIGN_ASSET_SPEC_PATH, content: JSON.stringify(input.spec, null, 2) },
	];
	const stub = dependencies.getStub();
	for (const file of files) {
		const pathParts = file.path.split('/');
		for (let index = 1; index <= pathParts.length; index += 1) {
			const path = pathParts.slice(0, index).join('/');
			if ((await stub.lstat(path))?.type === 'symlink') {
				throw new Error(`Refusing to write through symbolic link: ${path}`);
			}
		}
	}
	const existingPaths = (
		await Promise.all(files.map(async (file) => (
			await stub.stat(file.path) ? file.path : null
		)))
	).filter((path): path is string => path !== null);
	if (existingPaths.length > 0 && input.overwrite !== true) {
		return JSON.stringify({
			ok: false,
			code: 'overwrite_required',
			paths: existingPaths,
			message: 'These project files already exist. Set overwrite=true to replace them.',
		});
	}

	for (const file of files) {
		await stub.writeFile(file.path, file.content);
	}
	await dependencies.recordAppliedAsset(dependencies.appId, manifest.id, manifest.version);

	return JSON.stringify({
		ok: true,
		id: manifest.id,
		version: manifest.version,
		writtenPaths: files.map((file) => file.path),
		overwrittenPaths: existingPaths,
		mediaUrls: manifest.media.map((media) => media.url),
	});
}

export function createDesignLibraryTools(
	dependencies: DesignLibraryToolDependencies,
): Record<'search_design_library' | 'apply_design_template', Tool> {
	return {
		search_design_library: tool({
			description: [
				'Search the published design library for reusable templates and visual assets.',
				'Returns at most 8 compact results; use an asset id and version with apply_design_template.',
			].join(' '),
			inputSchema: SearchInputSchema,
			execute: async (args) => {
				const results = await dependencies.search({ ...args, limit: 8 });
				return JSON.stringify({
					ok: true,
					results: results.slice(0, 8).map((result) => ({
						id: result.id,
						name: result.name,
						version: result.version,
						kind: result.kind,
						tags: result.tags,
						description: result.description,
						previewUrl: result.previewUrl,
						specFieldNames: result.specFieldNames,
					})),
				});
			},
		}),
		apply_design_template: tool({
			description: [
				'Apply a published template by manifest id and optional version.',
				'Only manifest source files under src/ and src/design-library/spec.json are written.',
				'Media remains at its public immutable URLs and is never copied into the workspace.',
				'If spec.media is supplied, its URL and digest must match the manifest sequence-index entry.',
				'If existing files would be replaced, first call again with overwrite=true only after deciding to replace them.',
			].join(' '),
			inputSchema: ApplyInputSchema,
			execute: async (args) => applyDesignTemplate(args, dependencies),
		}),
	};
}
