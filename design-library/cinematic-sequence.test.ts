import { describe, expect, it, vi } from 'vitest';
import { mountCinematicSequence } from './cinematic-sequence-engine';

describe('mountCinematicSequence', () => {
	it('uses the procedural canvas when the spec has no media', async () => {
		const gradient = { addColorStop: vi.fn() };
		const context = {
			setTransform: vi.fn(),
			clearRect: vi.fn(),
			createRadialGradient: vi.fn(() => gradient),
			createLinearGradient: vi.fn(() => gradient),
			fillRect: vi.fn(),
			beginPath: vi.fn(),
			roundRect: vi.fn(),
			arc: vi.fn(),
			ellipse: vi.fn(),
			fill: vi.fn(),
			save: vi.fn(),
			restore: vi.fn(),
			translate: vi.fn(),
			scale: vi.fn(),
			rotate: vi.fn(),
			stroke: vi.fn(),
		} as unknown as CanvasRenderingContext2D;
		const canvas = {
			width: 0,
			height: 0,
			getContext: vi.fn(() => context),
			getBoundingClientRect: () => ({ width: 800, height: 600 }),
		} as unknown as HTMLCanvasElement;
		const subscribe = vi.fn((callback: (frame: {
			scrollU: number;
			time: number;
			deltaSeconds: number;
		}) => void) => {
			callback({ scrollU: 0.5, time: 100, deltaSeconds: 0 });
			return () => {};
		});
		const cleanup = await mountCinematicSequence(
			canvas,
			{},
			{
				subscribe,
				getScrollProgress: () => 0.5,
			},
		);

		expect(context.createRadialGradient).toHaveBeenCalledTimes(2);
		expect(context.fillRect).toHaveBeenCalledOnce();
		expect(context.arc).toHaveBeenCalled();
		cleanup();
	});
});
