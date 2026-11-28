import { describe, expect, it } from 'vitest';
import manifest from './manifest.json';
import { validateDesignAssetManifest, validateDesignSpec } from '../../shared/design-library/manifest';
import { DEFAULT_SPEC, renderPage } from './src/design-library/morrow-renderer';

describe('Morrow Atelier template', () => {
	it('escapes spec text before embedding it in the document', () => {
		const html = renderPage({
			...DEFAULT_SPEC,
			brand: '</script><img src=x onerror=alert(1)>',
		});

		expect(html).toContain('\\u003c/script>');
		expect(html).not.toContain('</script><img src=x');
	});

	it('ships a manifest that passes the shared validator', () => {
		const validated = validateDesignAssetManifest(manifest, []);
		expect(validated.status).toBe('draft');
		expect(validated.sourceFiles).toHaveLength(2);
		expect(validateDesignSpec(validated.specSchema, DEFAULT_SPEC)).toEqual({ valid: true });
	});

	it('rejects copy that exceeds the declared headline limit', () => {
		const validated = validateDesignAssetManifest(manifest, []);
		const result = validateDesignSpec(validated.specSchema, {
			...DEFAULT_SPEC,
			headline: ['A'.repeat(37), 'A calm place.'],
		});

		expect(result.valid).toBe(false);
	});
});
