import { describe, expect, it } from 'vitest';
import { chasePlayhead, createMonotoneRemap, type RemapBeat } from './remap';

describe('createMonotoneRemap', () => {
	const beats: RemapBeat[] = [
		{ scrollU: 0, filmSeconds: 0 },
		{ scrollU: 0.18, filmSeconds: 1.5 },
		{ scrollU: 0.62, filmSeconds: 14 },
		{ scrollU: 1, filmSeconds: 20 },
	];

	it('never decreases between non-decreasing beats', () => {
		const remap = createMonotoneRemap(beats);
		let previous = remap(0);
		for (let step = 1; step <= 1000; step += 1) {
			const value = remap(step / 1000);
			expect(value).toBeGreaterThanOrEqual(previous);
			previous = value;
		}
	});

	it('hits every beat exactly and clamps outside the beat range', () => {
		const remap = createMonotoneRemap(beats);
		for (const beat of beats) expect(remap(beat.scrollU)).toBe(beat.filmSeconds);
		expect(remap(-1)).toBe(beats[0]!.filmSeconds);
		expect(remap(2)).toBe(beats.at(-1)!.filmSeconds);
	});

	it('rejects decreasing film times and non-increasing scroll coordinates', () => {
		expect(() => createMonotoneRemap([
			{ scrollU: 0, filmSeconds: 1 },
			{ scrollU: 0.5, filmSeconds: 0 },
		])).toThrow('must not decrease');
		expect(() => createMonotoneRemap([
			{ scrollU: 0.5, filmSeconds: 0 },
			{ scrollU: 0.5, filmSeconds: 1 },
		])).toThrow('strictly increase');
	});
});

describe('chasePlayhead', () => {
	it('chases in both directions at no less than real-time speed', () => {
		expect(chasePlayhead(1, 10, 0.25)).toBe(7);
		expect(chasePlayhead(10, 1, 0.25)).toBe(4);
		expect(chasePlayhead(9.5, 10, 1)).toBe(10);
	});
});
