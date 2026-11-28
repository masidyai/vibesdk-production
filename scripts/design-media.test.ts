import { describe, expect, it } from 'vitest';
import { buildDesignMediaBundle } from './design-media';

describe('buildDesignMediaBundle', () => {
	it('hashes frame bytes and creates content-addressed frame and index entries', async () => {
		const result = await buildDesignMediaBundle(
			[
				{
					filename: 'frame-2.webp',
					bytes: new Uint8Array([0, 128, 255]),
				},
				{
					filename: 'frame-1.webp',
					bytes: new TextEncoder().encode('abc'),
				},
			],
			'https://assets.example.com/cinematic',
			['assets.example.com'],
		);

		expect(result.index.frames.map((frame) => frame.filename)).toEqual([
			'frame-1.webp',
			'frame-2.webp',
		]);
		expect(result.index.frames[0]?.sha256).toBe(
			'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
		);
		expect(result.index.frames[1]?.sha256).toBe(
			'5240672d7b51756b829ad0ef8d9468b7a078afa2f410484fd3892dab47becb72',
		);
		expect(result.objects.map((object) => object.key)).toEqual([
			`${result.index.frames[0]?.sha256}/frame-1.webp`,
			`${result.index.frames[1]?.sha256}/frame-2.webp`,
			`${result.indexSha256}/sequence-index.json`,
		]);
		expect(result.media).toHaveLength(3);
		expect(result.media.at(-1)).toMatchObject({
			id: 'sequence-index',
			url: `https://assets.example.com/cinematic/${result.indexSha256}/sequence-index.json`,
			sha256: result.indexSha256,
			contentType: 'application/json',
		});
		expect(JSON.parse(result.indexJson)).toEqual(result.index);
	});

	it('rejects unsafe frame names, empty frames, invalid hosts, and invalid fps', async () => {
		await expect(
			buildDesignMediaBundle(
				[{ filename: '../frame.webp', bytes: new Uint8Array([1]) }],
				'https://assets.example.com',
				['assets.example.com'],
			),
		).rejects.toThrow('Unsafe frame filename');
		await expect(
			buildDesignMediaBundle(
				[{ filename: 'frame.webp', bytes: new Uint8Array() }],
				'https://assets.example.com',
				['assets.example.com'],
			),
		).rejects.toThrow('Frame is empty');
		await expect(
			buildDesignMediaBundle(
				[{ filename: 'frame.webp', bytes: new Uint8Array([1]) }],
				'https://other.example.com',
				['assets.example.com'],
			),
		).rejects.toThrow('not in DESIGN_ASSETS_HOST');
		await expect(
			buildDesignMediaBundle(
				[{ filename: 'frame.webp', bytes: new Uint8Array([1]) }],
				'https://assets.example.com',
				['assets.example.com'],
				0,
			),
		).rejects.toThrow('FPS must be an integer');
	});
});
