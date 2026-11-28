import { z } from 'zod';

export const DESIGN_ASSET_KINDS = [
	'template',
	'component',
	'section',
	'motion',
	'scene3d',
	'shader',
	'sequence',
] as const;

export const DESIGN_ASSET_VIEWPORTS = [390, 768, 1280, 1920] as const;
export const MAX_DESIGN_ASSET_SOURCE_FILES = 40;
export const MAX_DESIGN_ASSET_SOURCE_FILE_BYTES = 200 * 1024;
export const DESIGN_ASSET_SPEC_PATH = 'src/design-library/spec.json';

export type DesignSpecSchema = {
	type: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean';
	properties?: Record<string, DesignSpecSchema>;
	items?: DesignSpecSchema;
	required?: string[];
	additionalProperties?: boolean;
	enum?: Array<string | number | boolean | null>;
	pattern?: string;
	minimum?: number;
	maximum?: number;
	minLength?: number;
	maxLength?: number;
	minItems?: number;
	maxItems?: number;
};

const SEMVER_PATTERN =
	/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

const NonEmptyLabelSchema = z.string().trim().min(1).max(100);

function isHttpsUrl(value: string): boolean {
	try {
		return new URL(value).protocol === 'https:';
	} catch {
		return false;
	}
}

const SpecSchemaDefinitionSchema: z.ZodType<DesignSpecSchema> = z.lazy(() =>
	z
		.object({
			type: z.enum(['object', 'array', 'string', 'number', 'integer', 'boolean']),
			properties: z.record(z.string().min(1), SpecSchemaDefinitionSchema).optional(),
			items: SpecSchemaDefinitionSchema.optional(),
			required: z.array(z.string().min(1)).optional(),
			additionalProperties: z.boolean().optional(),
			enum: z
				.array(z.union([z.string(), z.number().finite(), z.boolean(), z.null()]))
				.min(1)
				.optional(),
			pattern: z.string().min(1).max(128).optional(),
			minimum: z.number().finite().optional(),
			maximum: z.number().finite().optional(),
			minLength: z.number().int().nonnegative().optional(),
			maxLength: z.number().int().nonnegative().optional(),
			minItems: z.number().int().nonnegative().optional(),
			maxItems: z.number().int().nonnegative().optional(),
		})
		.strict(),
);

function isSourcePathAllowed(path: string): boolean {
	if (!path.startsWith('src/') || path.includes('\\')) return false;
	if (path === DESIGN_ASSET_SPEC_PATH) return false;
	return path.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

const SourceFileSchema = z
	.object({
		path: z.string().min(1).refine(isSourcePathAllowed, {
			message: 'Source paths must be unique files under src/ and may not contain traversal segments',
		}),
		content: z.string().refine(
			(content) => new TextEncoder().encode(content).byteLength <= MAX_DESIGN_ASSET_SOURCE_FILE_BYTES,
			`Source files must be at most ${MAX_DESIGN_ASSET_SOURCE_FILE_BYTES} UTF-8 bytes`,
		),
	})
	.strict();

export const DesignAssetManifestSchema = z
	.object({
		id: z.string().trim().min(1).max(128),
		slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
		name: z.string().trim().min(1).max(160),
		kind: z.enum(DESIGN_ASSET_KINDS),
		version: z.string().regex(SEMVER_PATTERN, 'Version must be valid SemVer'),
		description: z.string().trim().min(1).max(4000),
		tags: z.array(NonEmptyLabelSchema),
		industry: z.array(NonEmptyLabelSchema),
		style: z.array(NonEmptyLabelSchema),
		engineVersion: z.string().regex(SEMVER_PATTERN, 'engineVersion must be valid SemVer'),
		sourceFiles: z.array(SourceFileSchema).max(MAX_DESIGN_ASSET_SOURCE_FILES),
		specSchema: SpecSchemaDefinitionSchema,
		media: z
			.array(
				z
					.object({
						id: z.string().trim().min(1).max(128),
						url: z.string().url().refine(isHttpsUrl, {
							message: 'Media URLs must use HTTPS',
						}),
						sha256: z.string().regex(/^[a-f0-9]{64}$/),
						bytes: z.number().int().positive().safe(),
						contentType: z.string().trim().min(3).max(128).refine((value) => value.includes('/')),
					})
					.strict(),
			),
		license: z
			.object({
				type: z.string().trim().min(1).max(100),
				commercialUse: z.boolean(),
				provenance: z.string().trim().min(1).max(2048),
			})
			.strict(),
		checks: z
			.object({
				viewports: z.tuple([
					z.literal(DESIGN_ASSET_VIEWPORTS[0]),
					z.literal(DESIGN_ASSET_VIEWPORTS[1]),
					z.literal(DESIGN_ASSET_VIEWPORTS[2]),
					z.literal(DESIGN_ASSET_VIEWPORTS[3]),
				]),
				scrollPoints: z
					.array(z.number().int().min(0).max(100))
					.max(101)
					.refine((points) => new Set(points).size === points.length, {
						message: 'Scroll points must be unique percentages',
					}),
			})
			.strict(),
		status: z.enum(['draft', 'published']),
	})
	.strict()
	.superRefine((manifest, context) => {
		const specSchemaIssues: string[] = [];
		if (manifest.specSchema.type !== 'object') {
			specSchemaIssues.push('root type must be object');
		} else {
			validateSpecSchemaDefinition(manifest.specSchema, 'specSchema', specSchemaIssues);
		}
		for (const issue of specSchemaIssues) {
			context.addIssue({
				code: 'custom',
				path: ['specSchema'],
				message: issue,
			});
		}

		const sourcePaths = new Set<string>();
		for (const [index, file] of manifest.sourceFiles.entries()) {
			if (sourcePaths.has(file.path)) {
				context.addIssue({
					code: 'custom',
					path: ['sourceFiles', index, 'path'],
					message: `Duplicate source path: ${file.path}`,
				});
			}
			sourcePaths.add(file.path);
		}

		for (const [field, values] of Object.entries({
			tags: manifest.tags,
			industry: manifest.industry,
			style: manifest.style,
		})) {
			if (new Set(values).size !== values.length) {
				context.addIssue({
					code: 'custom',
					path: [field],
					message: `${field} values must be unique`,
				});
			}
		}

		const mediaIds = new Set<string>();
		for (const [index, item] of manifest.media.entries()) {
			if (mediaIds.has(item.id)) {
				context.addIssue({
					code: 'custom',
					path: ['media', index, 'id'],
					message: `Duplicate media id: ${item.id}`,
				});
			}
			mediaIds.add(item.id);
			let url: URL;
			try {
				url = new URL(item.url);
			} catch {
				continue;
			}
			if (url.username || url.password || url.search || url.hash) {
				context.addIssue({
					code: 'custom',
					path: ['media', index, 'url'],
					message: 'Media URLs must be public, unsigned, and have no query or fragment',
				});
			}
			if (!url.pathname.toLowerCase().includes(item.sha256)) {
				context.addIssue({
					code: 'custom',
					path: ['media', index, 'url'],
					message: 'The immutable media URL path must contain its SHA-256 digest',
				});
			}
		}
	});

export type DesignAssetManifest = z.infer<typeof DesignAssetManifestSchema>;
export type DesignAssetKind = (typeof DESIGN_ASSET_KINDS)[number];
export type DesignAssetStatus = DesignAssetManifest['status'];
export type DesignAssetMedia = DesignAssetManifest['media'][number];

export function parseDesignAssetsHost(value?: string): string[] {
	return [...new Set(
		(value ?? '')
			.split(',')
			.map((host) => host.trim().toLowerCase().replace(/\.$/, ''))
			.filter(Boolean),
	)];
}

function validateSpecSchemaDefinition(
	schema: DesignSpecSchema,
	path: string,
	issues: string[],
	depth = 0,
): void {
	if (depth > 16) {
		issues.push(`${path}: specSchema nesting cannot exceed 16 levels`);
		return;
	}
	const hasObjectFields =
		schema.properties !== undefined ||
		schema.required !== undefined ||
		schema.additionalProperties !== undefined;
	const hasArrayFields =
		schema.items !== undefined ||
		schema.minItems !== undefined ||
		schema.maxItems !== undefined;
	const hasStringFields =
		schema.minLength !== undefined ||
		schema.maxLength !== undefined ||
		schema.pattern !== undefined;
	const hasNumberFields = schema.minimum !== undefined || schema.maximum !== undefined;

	if (schema.type === 'object') {
		if (!schema.properties) issues.push(`${path}: object schemas require properties`);
		if (hasArrayFields || hasStringFields || hasNumberFields) {
			issues.push(`${path}: object schema contains constraints for another type`);
		}
		for (const required of schema.required ?? []) {
			if (!schema.properties || !Object.hasOwn(schema.properties, required)) {
				issues.push(`${path}: required property "${required}" is not defined`);
			}
		}
		if (schema.required && new Set(schema.required).size !== schema.required.length) {
			issues.push(`${path}: required property names must be unique`);
		}
		if (schema.enum !== undefined) issues.push(`${path}: object schemas cannot define enum`);
		for (const [key, child] of Object.entries(schema.properties ?? {})) {
			validateSpecSchemaDefinition(child, `${path}.${key}`, issues, depth + 1);
		}
	} else if (schema.type === 'array') {
		if (!schema.items) issues.push(`${path}: array schemas require items`);
		if (hasObjectFields || hasStringFields || hasNumberFields) {
			issues.push(`${path}: array schema contains constraints for another type`);
		}
		if (schema.enum !== undefined) issues.push(`${path}: array schemas cannot define enum`);
		if (
			schema.minItems !== undefined &&
			schema.maxItems !== undefined &&
			schema.minItems > schema.maxItems
		) {
			issues.push(`${path}: minItems cannot exceed maxItems`);
		}
		if (schema.items) validateSpecSchemaDefinition(schema.items, `${path}[]`, issues, depth + 1);
	} else {
		if (hasObjectFields || hasArrayFields) {
			issues.push(`${path}: primitive schema contains constraints for another type`);
		}
		if (
			schema.type !== 'string' &&
			(schema.minLength !== undefined || schema.maxLength !== undefined)
		) {
			issues.push(`${path}: length constraints are only valid for strings`);
		}
		if (
			schema.type !== 'number' &&
			schema.type !== 'integer' &&
			(schema.minimum !== undefined || schema.maximum !== undefined)
		) {
			issues.push(`${path}: numeric constraints require a number or integer type`);
		}
		if (
			schema.minLength !== undefined &&
			schema.maxLength !== undefined &&
			schema.minLength > schema.maxLength
		) {
			issues.push(`${path}: minLength cannot exceed maxLength`);
		}
		if (schema.pattern !== undefined && schema.type !== 'string') {
			issues.push(`${path}: pattern constraints are only valid for strings`);
		}
		if (schema.pattern !== undefined) {
			try {
				new RegExp(schema.pattern);
			} catch {
				issues.push(`${path}: pattern must be a valid regular expression`);
			}
		}
		if (
			schema.minimum !== undefined &&
			schema.maximum !== undefined &&
			schema.minimum > schema.maximum
		) {
			issues.push(`${path}: minimum cannot exceed maximum`);
		}
		if (schema.enum && schema.enum.some((value) => {
			const typeMatches = schema.type === 'integer' || schema.type === 'number'
				? typeof value === 'number'
				: typeof value === schema.type;
			return !typeMatches ||
				(schema.type === 'integer' && typeof value === 'number' && !Number.isInteger(value));
		})) {
			issues.push(`${path}: enum values must match the schema type`);
		}
	}
}

export function validateDesignAssetManifest(
	input: unknown,
	allowedHosts: readonly string[],
): DesignAssetManifest {
	const manifest = DesignAssetManifestSchema.parse(input);
	const issues: string[] = [];

	const normalizedHosts = new Set(allowedHosts.map((host) => host.toLowerCase().replace(/\.$/, '')));
	for (const [index, media] of manifest.media.entries()) {
		const hostname = new URL(media.url).hostname.toLowerCase().replace(/\.$/, '');
		if (!normalizedHosts.has(hostname)) {
			issues.push(`media[${index}].url: host "${hostname}" is not in DESIGN_ASSETS_HOST`);
		}
	}

	if (issues.length > 0) {
		throw new Error(`Invalid design asset manifest: ${issues.join('; ')}`);
	}
	return manifest;
}

export type DesignSpecValidationResult =
	| { valid: true }
	| { valid: false; errors: string[] };

export function validateDesignSpec(
	schema: DesignSpecSchema,
	value: unknown,
): DesignSpecValidationResult {
	const errors: string[] = [];
	validateSpecValue(schema, value, '$', errors);
	return errors.length === 0 ? { valid: true } : { valid: false, errors };
}

function validateSpecValue(
	schema: DesignSpecSchema,
	value: unknown,
	path: string,
	errors: string[],
): void {
	if (schema.enum && !schema.enum.some((entry) => Object.is(entry, value))) {
		errors.push(`${path}: value is not an allowed enum member`);
		return;
	}

	if (schema.type === 'object') {
		if (typeof value !== 'object' || value === null || Array.isArray(value)) {
			errors.push(`${path}: expected object`);
			return;
		}
		const record = value as Record<string, unknown>;
		for (const required of schema.required ?? []) {
			if (!Object.hasOwn(record, required)) errors.push(`${path}.${required}: required`);
		}
		for (const key of Object.keys(record)) {
			const child = schema.properties?.[key];
			if (!child) {
				if (schema.additionalProperties !== true) errors.push(`${path}.${key}: additional property`);
				continue;
			}
			validateSpecValue(child, record[key], `${path}.${key}`, errors);
		}
		return;
	}

	if (schema.type === 'array') {
		if (!Array.isArray(value)) {
			errors.push(`${path}: expected array`);
			return;
		}
		if (schema.minItems !== undefined && value.length < schema.minItems) {
			errors.push(`${path}: expected at least ${schema.minItems} items`);
		}
		if (schema.maxItems !== undefined && value.length > schema.maxItems) {
			errors.push(`${path}: expected at most ${schema.maxItems} items`);
		}
		if (schema.items) {
			value.forEach((item, index) => validateSpecValue(schema.items!, item, `${path}[${index}]`, errors));
		}
		return;
	}

	if (schema.type === 'string') {
		if (typeof value !== 'string') {
			errors.push(`${path}: expected string`);
			return;
		}
		if (schema.minLength !== undefined && value.length < schema.minLength) {
			errors.push(`${path}: string is shorter than minLength`);
		}
		if (schema.maxLength !== undefined && value.length > schema.maxLength) {
			errors.push(`${path}: string is longer than maxLength`);
		}
		if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) {
			errors.push(`${path}: string does not match pattern`);
		}
		return;
	}

	if (schema.type === 'boolean') {
		if (typeof value !== 'boolean') errors.push(`${path}: expected boolean`);
		return;
	}

	if (typeof value !== 'number' || !Number.isFinite(value)) {
		errors.push(`${path}: expected finite number`);
		return;
	}
	if (schema.type === 'integer' && !Number.isInteger(value)) {
		errors.push(`${path}: expected integer`);
	}
	if (schema.minimum !== undefined && value < schema.minimum) {
		errors.push(`${path}: value is below minimum`);
	}
	if (schema.maximum !== undefined && value > schema.maximum) {
		errors.push(`${path}: value is above maximum`);
	}
}
