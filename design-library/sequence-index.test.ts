import { describe, expect, it, vi } from 'vitest';
import { loadCinematicSequenceIndex } from './sequence-index';

async function digestText(value: string): Promise<string> {
	const bytes = new TextEncoder().encode(value);
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, '0'),
	).join('');
}

function sequenceIndex() {
	const frameSha256 = 'a'.repeat(64);
	return {
		version: 1 as const,
		fps: 24,
		frameCount: 1,
		frames: [
			{
				filename: 'frame-0001.webp',
				sha256: frameSha256,
				bytes: 100,
				contentType: 'image/webp',
				url: `https://assets.example.com/${frameSha256}/frame-0001.webp`,
			},
		],
	};
}

describe('loadCinematicSequenceIndex', () => {
	it('returns no index when media is missing', async () => {
		await expect(
			loadCinematicSequenceIndex(undefined),
		).resolves.toBeUndefined();
	});

	it('verifies the content-addressed index and its frame entries', async () => {
		const json = JSON.stringify(sequenceIndex());
		const indexSha256 = await digestText(json);
		const fetcher = vi.fn(async () => new Response(json));

		await expect(
			loadCinematicSequenceIndex(
				{
					indexUrl: `https://assets.example.com/${indexSha256}/sequence-index.json`,
					indexSha256,
				},
				fetcher,
			),
		).resolves.toEqual(sequenceIndex());
		expect(fetcher).toHaveBeenCalledOnce();
	});

	it('rejects a mismatched index digest and an unaddressed frame URL', async () => {
		const json = JSON.stringify(sequenceIndex());
		await expect(
			loadCinematicSequenceIndex(
				{
					indexUrl: `https://assets.example.com/${'b'.repeat(64)}/sequence-index.json`,
					indexSha256: 'b'.repeat(64),
				},
				async () => new Response(json),
			),
		).rejects.toThrow('SHA-256 does not match');

		const invalidIndex = sequenceIndex();
		invalidIndex.frames[0]!.url = 'https://assets.example.com/latest.webp';
		const invalidJson = JSON.stringify(invalidIndex);
		const invalidSha256 = await digestText(invalidJson);
		await expect(
			loadCinematicSequenceIndex(
				{
					indexUrl: `https://assets.example.com/${invalidSha256}/sequence-index.json`,
					indexSha256: invalidSha256,
				},
				async () => new Response(invalidJson),
			),
		).rejects.toThrow('not content-addressed HTTPS');
	});
});
