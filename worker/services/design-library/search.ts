import type { DesignAssetKind } from 'shared/design-library/manifest';

export interface DesignLibrarySearchOptions {
	query?: string;
	kind?: DesignAssetKind;
	tags?: string[];
	industry?: string[];
	style?: string[];
	limit?: number;
}

export interface DesignLibrarySearchResult {
	id: string;
	name: string;
	version: string;
	kind: DesignAssetKind;
	tags: string[];
	description: string;
	previewUrl: string | null;
	specFieldNames: string[];
}

function normalizeSearchText(value: string): string {
	return value.trim().replace(/[%_]/g, ' ').replace(/\s+/g, ' ').slice(0, 120);
}

function normalizeFacetValues(values: string[] | undefined): string[] {
	return [...new Set((values ?? []).map((value) => value.trim().toLowerCase()).filter(Boolean))];
}

export function matchesDesignLibrarySearch(
	result: Pick<DesignLibrarySearchResult, 'name' | 'description' | 'tags' | 'kind'> & {
		slug: string;
		industry: string[];
		style: string[];
	},
	options: DesignLibrarySearchOptions,
): boolean {
	if (options.kind && result.kind !== options.kind) return false;
	const query = normalizeSearchText(options.query ?? '').toLowerCase();
	if (
		query &&
		![result.name, result.slug, result.description, ...result.tags]
			.some((value) => value.toLowerCase().includes(query))
	) {
		return false;
	}

	for (const optionKey of ['tags', 'industry', 'style'] as const) {
		const expected = normalizeFacetValues(options[optionKey]);
		if (!expected.length) continue;
		const actualValues = optionKey === 'tags'
			? result.tags
			: optionKey === 'industry'
				? result.industry
				: result.style;
		const actual = actualValues.map((value) => value.toLowerCase());
		if (!expected.some((value) => actual.includes(value))) return false;
	}
	return true;
}
