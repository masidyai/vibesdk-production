import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateDesignAssetManifest, parseDesignAssetsHost } from '../shared/design-library/manifest';

async function findSourceFiles(root: string, directory: string): Promise<string[]> {
	const entries = await readdir(directory, { withFileTypes: true });
	const files = await Promise.all(entries.map(async (entry) => {
		const fullPath = path.join(directory, entry.name);
		if (entry.isDirectory()) return findSourceFiles(root, fullPath);
		if (!entry.isFile() || !/\.(ts|tsx)$/.test(entry.name)) return [];
		if (path.relative(root, fullPath).replace(/\\/g, '/') === 'src/design-library/spec.json') return [];
		return [fullPath];
	}));
	return files.flat().sort();
}

async function buildManifest(directory: string): Promise<void> {
	const root = path.resolve(directory);
	const configPath = path.join(root, 'manifest.config.json');
	const config = JSON.parse(await readFile(configPath, 'utf8')) as unknown;
	const validatedConfig = validateDesignAssetManifest(config, parseDesignAssetsHost(process.env.DESIGN_ASSETS_HOST));
	const localFiles = await findSourceFiles(root, path.join(root, 'src'));
	const sourceFiles = await Promise.all(localFiles.map(async (filePath) => ({
		path: `src/${path.relative(path.join(root, 'src'), filePath).replace(/\\/g, '/')}`,
		content: await readFile(filePath, 'utf8'),
	})));
	const manifest = validateDesignAssetManifest(
		{ ...validatedConfig, sourceFiles },
		parseDesignAssetsHost(process.env.DESIGN_ASSETS_HOST),
	);
	const outputPath = path.join(root, 'manifest.json');
	await writeFile(outputPath, `${JSON.stringify(manifest, null, '\t')}\n`, 'utf8');
	console.log(`Built ${outputPath}: ${sourceFiles.length} source files, ${sourceFiles.reduce((sum, file) => sum + Buffer.byteLength(file.content), 0)} source bytes.`);
}

const directory = process.argv[2] ?? 'design-library/morrow-studio';
await buildManifest(directory);
