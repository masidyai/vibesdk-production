import { describe, expect, it } from 'vitest';
import { matchesDesignLibrarySearch } from './search';

const record = {
	name: 'Cinematic Product Launch',
	slug: 'cinematic-product-launch',
	description: 'An editorial scroll-driven product story.',
	kind: 'template' as const,
	tags: ['cinematic', 'editorial'],
	industry: ['technology', 'retail'],
	style: ['editorial', 'high-contrast'],
};

describe('matchesDesignLibrarySearch', () => {
	it('matches text, kind, and any value within a facet while combining facets with AND', () => {
		expect(matchesDesignLibrarySearch(record, {
			query: 'scroll-driven',
			kind: 'template',
			tags: ['product', 'cinematic'],
			industry: ['health', 'technology'],
			style: ['editorial'],
		})).toBe(true);

		expect(matchesDesignLibrarySearch(record, { kind: 'component' })).toBe(false);
		expect(matchesDesignLibrarySearch(record, { tags: ['portfolio'] })).toBe(false);
		expect(matchesDesignLibrarySearch(record, { industry: ['health'] })).toBe(false);
		expect(matchesDesignLibrarySearch(record, { style: ['minimal'] })).toBe(false);
	});

	it('searches asset tags and does not interpret SQL wildcard characters as patterns', () => {
		expect(matchesDesignLibrarySearch(record, { query: 'cinematic' })).toBe(true);
		expect(matchesDesignLibrarySearch(record, { query: 'cin_ema' })).toBe(false);
	});
});
