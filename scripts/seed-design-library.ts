import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import {
	parseDesignAssetsHost,
	validateDesignAssetManifest,
	type DesignAssetManifest,
} from '../shared/design-library/manifest';

function sqlString(value: string): string {
	return `'${value.replace(/'/g, "''")}'`;
}

async function findManifestFiles(directory: string): Promise<string[]> {
	const entries = await readdir(directory, { withFileTypes: true });
	const nested = await Promise.all(entries.map(async (entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return findManifestFiles(path);
		if (
			entry.isFile() &&
			entry.name.endsWith('.json') &&
			!(entry.name === 'spec.json' && basename(directory) === 'design-library')
		) {
			return [path];
		}
		return [];
	}));
	return nested.flat().sort();
}

function compareVersions(left: string, right: string): number {
	const parse = (version: string) => {
		const withoutBuild = version.split('+', 1)[0];
		const [core, prerelease = ''] = withoutBuild.split('-', 2);
		const [major, minor, patch] = core.split('.').map(Number);
		return { core: [major, minor, patch], prerelease: prerelease.split('.') };
	};
	const a = parse(left);
	const b = parse(right);
	for (let index = 0; index < a.core.length; index += 1) {
		if (a.core[index] !== b.core[index]) return a.core[index] - b.core[index];
	}
	if (!a.prerelease[0] && b.prerelease[0]) return 1;
	if (a.prerelease[0] && !b.prerelease[0]) return -1;
	for (let index = 0; index < Math.max(a.prerelease.length, b.prerelease.length); index += 1) {
		const aPart = a.prerelease[index];
		const bPart = b.prerelease[index];
		if (aPart === undefined) return -1;
		if (bPart === undefined) return 1;
		if (aPart === bPart) continue;
		const aNumber = /^\d+$/.test(aPart);
		const bNumber = /^\d+$/.test(bPart);
		if (aNumber && bNumber) return Number(aPart) - Number(bPart);
		if (aNumber !== bNumber) return aNumber ? -1 : 1;
		return aPart.localeCompare(bPart);
	}
	return 0;
}

function buildInsertStatements(manifest: DesignAssetManifest): string[] {
	const previewUrl = manifest.media.find((media) => media.contentType.startsWith('image/'))?.url ?? null;
	const specFields = Object.keys(manifest.specSchema.properties ?? {});
	const statements = [
		`INSERT INTO design_assets (id, slug, name, kind, description, status, latest_version, tags, preview_url, spec_fields)
		 VALUES (${sqlString(manifest.id)}, ${sqlString(manifest.slug)}, ${sqlString(manifest.name)},
		 ${sqlString(manifest.kind)}, ${sqlString(manifest.description)}, 'published',
		 ${sqlString(manifest.version)}, ${sqlString(JSON.stringify(manifest.tags))},
		 ${previewUrl === null ? 'NULL' : sqlString(previewUrl)}, ${sqlString(JSON.stringify(specFields))})
		 ON CONFLICT(id) DO NOTHING;`,
		`INSERT INTO design_asset_versions (asset_id, version, manifest_json)
		 VALUES (${sqlString(manifest.id)}, ${sqlString(manifest.version)},
		 ${sqlString(JSON.stringify(manifest))});`,
		`UPDATE design_assets SET slug = ${sqlString(manifest.slug)},
		 name = ${sqlString(manifest.name)}, kind = ${sqlString(manifest.kind)},
		 description = ${sqlString(manifest.description)}, status = 'published',
		 latest_version = ${sqlString(manifest.version)}, tags = ${sqlString(JSON.stringify(manifest.tags))},
		 preview_url = ${previewUrl === null ? 'NULL' : sqlString(previewUrl)},
		 spec_fields = ${sqlString(JSON.stringify(specFields))}, updated_at = CURRENT_TIMESTAMP
		 WHERE id = ${sqlString(manifest.id)};`,
		`DELETE FROM design_asset_tags WHERE asset_id = ${sqlString(manifest.id)};`,
	];
	for (const [facet, values] of [
		['tag', manifest.tags],
		['industry', manifest.industry],
		['style', manifest.style],
	] as const) {
		for (const value of values) {
			statements.push(
				`INSERT INTO design_asset_tags (asset_id, facet, value) VALUES
				 (${sqlString(manifest.id)}, ${sqlString(facet)}, ${sqlString(value.toLowerCase())});`,
			);
		}
	}
	return statements;
}

async function loadPublishedManifests(): Promise<DesignAssetManifest[]> {
	const directory = resolve('design-library');
	const files = await findManifestFiles(directory);
	if (files.length === 0) {
		throw new Error(`No JSON manifests found under ${directory}`);
	}

	const allowedHosts = parseDesignAssetsHost(process.env.DESIGN_ASSETS_HOST);
	const manifests: DesignAssetManifest[] = [];
	for (const path of files) {
		const input: unknown = JSON.parse(await readFile(path, 'utf8'));
		const manifest = validateDesignAssetManifest(input, allowedHosts);
		if (manifest.status === 'published') manifests.push(manifest);
	}

	const versionKeys = new Set<string>();
	const slugsById = new Map<string, string>();
	const idsBySlug = new Map<string, string>();
	for (const manifest of manifests) {
		const versionKey = `${manifest.id}@${manifest.version}`;
		if (versionKeys.has(versionKey)) {
			throw new Error(`Duplicate design asset version in seed input: ${versionKey}`);
		}
		versionKeys.add(versionKey);
		const existingSlug = slugsById.get(manifest.id);
		if (existingSlug && existingSlug !== manifest.slug) {
			throw new Error(`Design asset "${manifest.id}" has multiple slugs in seed input`);
		}
		slugsById.set(manifest.id, manifest.slug);
		const existingId = idsBySlug.get(manifest.slug);
		if (existingId && existingId !== manifest.id) {
			throw new Error(`Design asset slug "${manifest.slug}" is used by multiple ids`);
		}
		idsBySlug.set(manifest.slug, manifest.id);
	}

	return manifests.sort((left, right) =>
		left.id.localeCompare(right.id) || compareVersions(left.version, right.version),
	);
}

async function seed(): Promise<void> {
	const args = process.argv.slice(2).filter((argument) => argument !== '--');
	if (args.some((argument) => argument !== '--remote')) {
		throw new Error('Usage: bun run scripts/seed-design-library.ts [--remote]');
	}
	const remote = args.includes('--remote');
	const manifests = await loadPublishedManifests();
	if (manifests.length === 0) {
		console.info('No published design-library manifests to seed.');
		return;
	}

	const sql = manifests.flatMap(buildInsertStatements).join('\n');
	const tempDirectory = await mkdtemp(join(tmpdir(), 'vibesdk-design-library-'));
	const sqlFile = join(tempDirectory, 'seed.sql');
	try {
		await writeFile(sqlFile, sql, 'utf8');
		const result = spawnSync(process.execPath, [
			'x',
			'wrangler',
			'd1',
			'execute',
			'vibesdk-db',
			'--config',
			'wrangler.jsonc',
			remote ? '--remote' : '--local',
			'--file',
			sqlFile,
		], { stdio: 'inherit' });
		if (result.error) throw result.error;
		if (result.status !== 0) {
			throw new Error(`Wrangler D1 seed exited with status ${result.status ?? 'unknown'}`);
		}
		console.info(`Seeded ${manifests.length} published design-library version(s).`);
	} finally {
		await rm(tempDirectory, { recursive: true, force: true });
	}
}

await seed();
