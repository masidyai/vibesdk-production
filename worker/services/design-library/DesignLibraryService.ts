import { and, asc, desc, eq } from 'drizzle-orm';
import { BaseService } from '../../database/services/BaseService';
import * as schema from '../../database/schema';
import {
	parseDesignAssetsHost,
	validateDesignAssetManifest,
	type DesignAssetKind,
	type DesignAssetManifest,
} from 'shared/design-library/manifest';
import {
	matchesDesignLibrarySearch,
	type DesignLibrarySearchOptions,
	type DesignLibrarySearchResult,
} from './search';

export type { DesignLibrarySearchOptions, DesignLibrarySearchResult } from './search';

export interface DesignLibraryAppAsset {
	assetId: string;
	name: string;
	version: string;
	kind: DesignAssetKind;
	appliedAt: Date | null;
}

export class DesignLibraryService extends BaseService {
	async search(options: DesignLibrarySearchOptions = {}): Promise<DesignLibrarySearchResult[]> {
		const requestedLimit = options.limit ?? 8;
		const limit = Number.isFinite(requestedLimit)
			? Math.min(50, Math.max(1, Math.floor(requestedLimit)))
			: 8;
		const [rows, facets] = await Promise.all([
			this.database
				.select({
					id: schema.designAssets.id,
					slug: schema.designAssets.slug,
					name: schema.designAssets.name,
					version: schema.designAssets.latestVersion,
					kind: schema.designAssets.kind,
					description: schema.designAssets.description,
					previewUrl: schema.designAssets.previewUrl,
					specFieldNames: schema.designAssets.specFields,
				})
				.from(schema.designAssets)
				.where(eq(schema.designAssets.status, 'published'))
				.orderBy(asc(schema.designAssets.name)),
			this.database
				.select()
				.from(schema.designAssetTags),
		]);

		const labels = new Map<string, { tag: string[]; industry: string[]; style: string[] }>();
		for (const facet of facets) {
			const current = labels.get(facet.assetId) ?? { tag: [], industry: [], style: [] };
			current[facet.facet].push(facet.value);
			labels.set(facet.assetId, current);
		}

		return rows
			.filter((row) => {
				const assetLabels = labels.get(row.id) ?? { tag: [], industry: [], style: [] };
				return matchesDesignLibrarySearch({
					...row,
					tags: assetLabels.tag,
					industry: assetLabels.industry,
					style: assetLabels.style,
				}, options);
			})
			.slice(0, limit)
			.map(({ slug: _slug, ...result }) => ({ ...result, tags: labels.get(result.id)?.tag ?? [] }));
	}

	async getVersion(id: string, version?: string): Promise<DesignAssetManifest | null> {
		const versionCondition = version
			? eq(schema.designAssetVersions.version, version)
			: eq(schema.designAssetVersions.version, schema.designAssets.latestVersion);
		const [row] = await this.database
			.select({
				manifestJson: schema.designAssetVersions.manifestJson,
			})
			.from(schema.designAssetVersions)
			.innerJoin(
				schema.designAssets,
				eq(schema.designAssetVersions.assetId, schema.designAssets.id),
			)
			.where(and(
				eq(schema.designAssets.id, id),
				eq(schema.designAssets.status, 'published'),
				versionCondition,
			))
			.limit(1);
		if (!row) return null;

		const manifest = validateDesignAssetManifest(
			JSON.parse(row.manifestJson) as unknown,
			parseDesignAssetsHost(this.env.DESIGN_ASSETS_HOST),
		);
		if (
			manifest.id !== id ||
			manifest.status !== 'published' ||
			(version !== undefined && manifest.version !== version)
		) {
			throw new Error(`Stored design asset version is inconsistent for "${id}"`);
		}
		return manifest;
	}

	async listForApp(appId: string): Promise<DesignLibraryAppAsset[]> {
		return this.database
			.select({
				assetId: schema.generationAssets.assetId,
				name: schema.designAssets.name,
				version: schema.generationAssets.version,
				kind: schema.designAssets.kind,
				appliedAt: schema.generationAssets.appliedAt,
			})
			.from(schema.generationAssets)
			.innerJoin(
				schema.designAssets,
				eq(schema.generationAssets.assetId, schema.designAssets.id),
			)
			.where(eq(schema.generationAssets.appId, appId))
			.orderBy(desc(schema.generationAssets.appliedAt));
	}

	async recordAppliedAsset(appId: string, assetId: string, version: string): Promise<void> {
		await this.database.insert(schema.generationAssets).values({ appId, assetId, version });
	}
}
