import { parseDesignAssetsHost } from '../shared/design-library/manifest';
import type { CinematicSequenceIndex } from '../design-library/sequence-index';

export interface DesignMediaInputFile {
	filename: string;
	bytes: Uint8Array;
}

export interface DesignMediaObject {
	key: string;
	bytes: Uint8Array;
}

export interface DesignMediaBundle {
	index: CinematicSequenceIndex;
	indexJson: string;
	indexSha256: string;
	objects: DesignMediaObject[];
	media: Array<{
		id: string;
		url: string;
		sha256: string;
		bytes: number;
		contentType: string;
	}>;
}

const CONTENT_TYPES: Record<string, string> = {
	'.avif': 'image/avif',
	'.jpeg': 'image/jpeg',
	'.jpg': 'image/jpeg',
	'.png': 'image/png',
	'.webp': 'image/webp',
};
const SAFE_FILENAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

async function sha256(bytes: Uint8Array): Promise<string> {
	const ownedBytes = new Uint8Array(bytes.byteLength);
	ownedBytes.set(bytes);
	const digest = await crypto.subtle.digest('SHA-256', ownedBytes.buffer);
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, '0'),
	).join('');
}

function resolveContentType(filename: string): string {
	const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
	const contentType = CONTENT_TYPES[extension];
	if (!contentType)
		throw new Error(`Unsupported frame extension: ${filename}`);
	return contentType;
}

function normalizeBaseUrl(
	baseUrl: string,
	allowedHosts: readonly string[],
): URL {
	let url: URL;
	try {
		url = new URL(baseUrl);
	} catch {
		throw new Error('Base URL must be a valid HTTPS URL');
	}
	if (
		url.protocol !== 'https:' ||
		url.username ||
		url.password ||
		url.search ||
		url.hash
	) {
		throw new Error(
			'Base URL must use HTTPS and cannot contain credentials, query, or fragment',
		);
	}
	const host = url.hostname.toLowerCase().replace(/\.$/, '');
	if (!parseDesignAssetsHost(allowedHosts.join(',')).includes(host)) {
		throw new Error(`Base URL host "${host}" is not in DESIGN_ASSETS_HOST`);
	}
	url.pathname = `${url.pathname.replace(/\/+$/, '')}/`;
	return url;
}

export async function buildDesignMediaBundle(
	files: readonly DesignMediaInputFile[],
	baseUrl: string,
	allowedHosts: readonly string[],
	fps = 24,
): Promise<DesignMediaBundle> {
	if (files.length === 0) throw new Error('At least one frame is required');
	if (!Number.isInteger(fps) || fps < 1 || fps > 60) {
		throw new Error('FPS must be an integer from 1 to 60');
	}
	const normalizedBaseUrl = normalizeBaseUrl(baseUrl, allowedHosts);
	const seenNames = new Set<string>();
	const sortedFiles = [...files].sort((left, right) =>
		left.filename.localeCompare(right.filename, undefined, {
			numeric: true,
		}),
	);
	const frames: CinematicSequenceIndex['frames'] = [];
	const objects: DesignMediaObject[] = [];
	const media: DesignMediaBundle['media'] = [];

	for (const [index, file] of sortedFiles.entries()) {
		if (
			!SAFE_FILENAME_PATTERN.test(file.filename) ||
			file.filename === '.' ||
			file.filename === '..'
		) {
			throw new Error(`Unsafe frame filename: ${file.filename}`);
		}
		if (seenNames.has(file.filename))
			throw new Error(`Duplicate frame filename: ${file.filename}`);
		seenNames.add(file.filename);
		if (file.bytes.byteLength === 0)
			throw new Error(`Frame is empty: ${file.filename}`);
		const contentType = resolveContentType(file.filename);
		const digest = await sha256(file.bytes);
		const key = `${digest}/${file.filename}`;
		const url = new URL(key, normalizedBaseUrl).toString();
		frames.push({
			filename: file.filename,
			sha256: digest,
			bytes: file.bytes.byteLength,
			contentType,
			url,
		});
		objects.push({ key, bytes: file.bytes });
		media.push({
			id: `frame-${String(index + 1).padStart(4, '0')}`,
			url,
			sha256: digest,
			bytes: file.bytes.byteLength,
			contentType,
		});
	}

	const index: CinematicSequenceIndex = {
		version: 1,
		fps,
		frameCount: frames.length,
		frames,
	};
	const indexJson = `${JSON.stringify(index, null, 2)}\n`;
	const indexBytes = new TextEncoder().encode(indexJson);
	const indexSha256 = await sha256(indexBytes);
	const indexKey = `${indexSha256}/sequence-index.json`;
	const indexUrl = new URL(indexKey, normalizedBaseUrl).toString();
	objects.push({ key: indexKey, bytes: indexBytes });
	media.push({
		id: 'sequence-index',
		url: indexUrl,
		sha256: indexSha256,
		bytes: indexBytes.byteLength,
		contentType: 'application/json',
	});

	return { index, indexJson, indexSha256, objects, media };
}
