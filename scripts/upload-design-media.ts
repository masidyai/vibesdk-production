import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDesignAssetsHost } from '../shared/design-library/manifest';
import {
	buildDesignMediaBundle,
	type DesignMediaInputFile,
} from './design-media';

interface UploadOptions {
	framesDirectory: string;
	baseUrl: string;
	outputPath?: string;
	fps: number;
	dryRun: boolean;
}

function usage(): string {
	return [
		'Usage: bun run scripts/upload-design-media.ts <frames-directory>',
		'  --base-url <https://allowed-host/prefix>',
		'  [--fps <1-60>] [--output <index-file>] [--dry-run]',
		'',
		'The script never uploads files. --dry-run prints the plan without writing the index file.',
	].join('\n');
}

function parseArgs(args: string[]): UploadOptions {
	const positional: string[] = [];
	const options = new Map<string, string>();
	let dryRun = false;
	for (let index = 0; index < args.length; index += 1) {
		const argument = args[index];
		if (argument === '--dry-run') {
			dryRun = true;
			continue;
		}
		if (!argument?.startsWith('--')) {
			if (!argument) continue;
			positional.push(argument);
			continue;
		}
		if (!['--base-url', '--fps', '--output'].includes(argument)) {
			throw new Error(`Unknown option: ${argument}\n${usage()}`);
		}
		const value = args[index + 1];
		if (!value || value.startsWith('--'))
			throw new Error(`Missing value for ${argument}`);
		options.set(argument, value);
		index += 1;
	}
	if (positional.length !== 1) throw new Error(usage());
	const baseUrl = options.get('--base-url');
	if (!baseUrl) throw new Error(`--base-url is required\n${usage()}`);
	const fpsText = options.get('--fps') ?? '24';
	const fps = Number(fpsText);
	if (!Number.isInteger(fps) || fps < 1 || fps > 60) {
		throw new Error('--fps must be an integer from 1 to 60');
	}
	const outputPath = options.get('--output');
	if (!dryRun && !outputPath) {
		throw new Error('--output is required unless --dry-run is set');
	}
	return {
		framesDirectory: resolve(positional[0]!),
		baseUrl,
		outputPath: outputPath ? resolve(outputPath) : undefined,
		fps,
		dryRun,
	};
}

async function readFrameFiles(
	directory: string,
): Promise<DesignMediaInputFile[]> {
	const entries = await readdir(directory, { withFileTypes: true });
	const nested = entries.filter((entry) => entry.isDirectory());
	if (nested.length > 0) {
		throw new Error(
			`Frame directories must be flat; found: ${nested.map(({ name }) => name).join(', ')}`,
		);
	}
	const files = entries.filter(
		(entry) => entry.isFile() && !entry.name.startsWith('.'),
	);
	if (files.length === 0)
		throw new Error(`No frame files found in ${directory}`);
	return Promise.all(
		files.map(async (entry) => ({
			filename: entry.name,
			bytes: new Uint8Array(
				await readFile(resolve(directory, entry.name)),
			),
		})),
	);
}

async function run(): Promise<void> {
	const options = parseArgs(process.argv.slice(2));
	const allowedHosts = parseDesignAssetsHost(process.env.DESIGN_ASSETS_HOST);
	if (allowedHosts.length === 0) {
		throw new Error(
			'DESIGN_ASSETS_HOST must contain the allowed asset hostname(s)',
		);
	}
	const files = await readFrameFiles(options.framesDirectory);
	const bundle = await buildDesignMediaBundle(
		files,
		options.baseUrl,
		allowedHosts,
		options.fps,
	);
	if (!options.dryRun && options.outputPath) {
		await writeFile(options.outputPath, bundle.indexJson, 'utf8');
	}

	console.info(
		JSON.stringify(
			{
				dryRun: options.dryRun,
				indexOutput: options.dryRun ? null : options.outputPath,
				objectKeysToUpload: bundle.objects.map(({ key }) => key),
				manifestMedia: bundle.media,
				sequenceIndex: bundle.index,
			},
			null,
			2,
		),
	);
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	run().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}
