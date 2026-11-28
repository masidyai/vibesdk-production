export interface CinematicSequenceFrame {
	filename: string;
	sha256: string;
	bytes: number;
	contentType: string;
	url: string;
}

export interface CinematicSequenceIndex {
	version: 1;
	fps: number;
	frameCount: number;
	frames: CinematicSequenceFrame[];
}

export interface CinematicSequenceMedia {
	indexUrl: string;
	indexSha256: string;
}

export interface CinematicSequenceSpec {
	media?: CinematicSequenceMedia | null;
}

const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function isContentAddressedUrl(value: string, sha256: string): boolean {
	try {
		const url = new URL(value);
		return (
			url.protocol === 'https:' &&
			!url.username &&
			!url.password &&
			!url.search &&
			!url.hash &&
			url.pathname.toLowerCase().includes(sha256)
		);
	} catch {
		return false;
	}
}

export function parseCinematicSequenceIndex(
	value: unknown,
): CinematicSequenceIndex {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new Error('Sequence index must be an object');
	}
	const index = value as Partial<CinematicSequenceIndex>;
	if (index.version !== 1)
		throw new Error('Unsupported sequence index version');
	if (!Number.isInteger(index.fps) || index.fps! < 1 || index.fps! > 60) {
		throw new Error('Sequence index fps must be an integer from 1 to 60');
	}
	if (!Number.isSafeInteger(index.frameCount) || index.frameCount! < 1) {
		throw new Error(
			'Sequence index frameCount must be a positive safe integer',
		);
	}
	if (
		!Array.isArray(index.frames) ||
		index.frames.length !== index.frameCount
	) {
		throw new Error('Sequence index frameCount must match its frames');
	}

	for (const [frameIndex, candidate] of index.frames.entries()) {
		if (!candidate || typeof candidate !== 'object') {
			throw new Error(`Sequence frame ${frameIndex} must be an object`);
		}
		const frame = candidate as Partial<CinematicSequenceFrame>;
		if (
			typeof frame.filename !== 'string' ||
			!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(frame.filename)
		) {
			throw new Error(
				`Sequence frame ${frameIndex} has an invalid filename`,
			);
		}
		if (
			typeof frame.sha256 !== 'string' ||
			!SHA256_PATTERN.test(frame.sha256)
		) {
			throw new Error(
				`Sequence frame ${frameIndex} has an invalid SHA-256`,
			);
		}
		if (!Number.isSafeInteger(frame.bytes) || frame.bytes! < 1) {
			throw new Error(
				`Sequence frame ${frameIndex} has an invalid byte size`,
			);
		}
		if (
			typeof frame.contentType !== 'string' ||
			!frame.contentType.startsWith('image/')
		) {
			throw new Error(
				`Sequence frame ${frameIndex} must have an image content type`,
			);
		}
		if (
			typeof frame.url !== 'string' ||
			!isContentAddressedUrl(frame.url, frame.sha256)
		) {
			throw new Error(
				`Sequence frame ${frameIndex} URL is not content-addressed HTTPS`,
			);
		}
	}

	return index as CinematicSequenceIndex;
}

export async function loadCinematicSequenceIndex(
	media: CinematicSequenceMedia | null | undefined,
	fetcher: typeof fetch = fetch,
): Promise<CinematicSequenceIndex | undefined> {
	if (!media) return undefined;
	if (
		!SHA256_PATTERN.test(media.indexSha256) ||
		!isContentAddressedUrl(media.indexUrl, media.indexSha256)
	) {
		throw new Error(
			'Sequence index URL must be HTTPS and contain its SHA-256',
		);
	}

	const response = await fetcher(media.indexUrl);
	if (!response.ok) {
		throw new Error(
			`Sequence index request failed with HTTP ${response.status}`,
		);
	}
	const bytes = await response.arrayBuffer();
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	const actualSha256 = Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, '0'),
	).join('');
	if (actualSha256 !== media.indexSha256) {
		throw new Error('Sequence index SHA-256 does not match its content');
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(new TextDecoder().decode(bytes));
	} catch {
		throw new Error('Sequence index is not valid JSON');
	}
	return parseCinematicSequenceIndex(parsed);
}
