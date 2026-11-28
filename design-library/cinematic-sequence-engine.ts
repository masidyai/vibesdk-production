import {
	loadCinematicSequenceIndex,
	type CinematicSequenceIndex,
	type CinematicSequenceSpec,
} from './sequence-index';
import { subscribeScrollLoop, type ScrollFrame } from './scroll-loop';

const MAX_CACHED_FRAMES = 8;
const DEFAULT_PRELOAD_TIMEOUT_MS = 6000;

export interface CinematicSequenceEngineOptions {
	fetcher?: typeof fetch;
	getScrollProgress?: () => number;
	onError?: (error: Error) => void;
	onReady?: () => void;
	preloadTimeoutMs?: number;
	reducedMotion?: boolean;
	focal?: { x: number; y: number };
	zoom?: number;
	fallbackColors?: {
		paper: string;
		ink: string;
		accent: string;
		muted: string;
	};
	subscribe?: (subscriber: (frame: ScrollFrame) => void) => () => void;
}

function setCanvasSize(
	canvas: HTMLCanvasElement,
	context: CanvasRenderingContext2D,
): { width: number; height: number } {
	const bounds = canvas.getBoundingClientRect();
	const width = Math.max(1, bounds.width);
	const height = Math.max(1, bounds.height);
	const pixelRatio =
		typeof window === 'undefined'
			? 1
			: Math.min(window.devicePixelRatio || 1, 2);
	const pixelWidth = Math.round(width * pixelRatio);
	const pixelHeight = Math.round(height * pixelRatio);
	if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
		canvas.width = pixelWidth;
		canvas.height = pixelHeight;
	}
	context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
	return { width, height };
}

function drawCover(
	context: CanvasRenderingContext2D,
	image: HTMLImageElement,
	width: number,
	height: number,
	options: CinematicSequenceEngineOptions,
): void {
	const focalX = Math.max(0, Math.min(1, options.focal?.x ?? 0.5));
	const focalY = Math.max(0, Math.min(1, options.focal?.y ?? 0.5));
	const zoom = Math.max(1, Math.min(1.5, options.zoom ?? 1));
	const scale = Math.max(
		width / image.naturalWidth,
		height / image.naturalHeight,
	) * zoom;
	const drawWidth = image.naturalWidth * scale;
	const drawHeight = image.naturalHeight * scale;
	context.clearRect(0, 0, width, height);
	context.drawImage(
		image,
		width / 2 - drawWidth * focalX,
		height / 2 - drawHeight * focalY,
		drawWidth,
		drawHeight,
	);
}

function loadImage(url: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () =>
			reject(new Error(`Unable to load sequence frame: ${url}`));
		image.src = url;
	});
}

function reportError(options: CinematicSequenceEngineOptions, error: unknown): void {
	const failure = error instanceof Error ? error : new Error(String(error));
	if (options.onError) options.onError(failure);
	else console.error(failure);
}

async function preloadCoarseFrames(
	index: CinematicSequenceIndex,
	options: CinematicSequenceEngineOptions,
): Promise<Map<number, HTMLImageElement>> {
	const last = index.frameCount - 1;
	const sampleIndexes = [...new Set([0, Math.round(last * 0.25), Math.round(last * 0.5), Math.round(last * 0.75), last])];
	const loaded = new Map<number, HTMLImageElement>();
	let timeout: number | undefined;
	await Promise.race([
		Promise.all(sampleIndexes.map(async (frameIndex) => {
			const frame = index.frames[frameIndex];
			if (!frame) return;
			try {
				loaded.set(frameIndex, await loadImage(frame.url));
			} catch (error) {
				reportError(options, error);
			}
		})),
		new Promise<void>((resolve) => {
			timeout = window.setTimeout(resolve, options.preloadTimeoutMs ?? DEFAULT_PRELOAD_TIMEOUT_MS);
		}),
	]);
	if (timeout !== undefined) window.clearTimeout(timeout);
	return loaded;
}

function drawProceduralScene(
	context: CanvasRenderingContext2D,
	width: number,
	height: number,
	time: number,
	progress: number,
	options: CinematicSequenceEngineOptions,
): void {
	const colors = options.fallbackColors ?? {
		paper: '#f3eee3',
		ink: '#17231d',
		accent: '#c78053',
		muted: '#7a8d80',
	};
	const phase = time / 1800 + progress * Math.PI * 2;
	const lightX = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(phase));
	const wash = context.createRadialGradient(
		width * lightX,
		height * 0.32,
		0,
		width * 0.5,
		height * 0.5,
		Math.max(width, height),
	);
	wash.addColorStop(0, colors.muted);
	wash.addColorStop(0.4, colors.ink);
	wash.addColorStop(1, '#0c1110');
	context.fillStyle = wash;
	context.fillRect(0, 0, width, height);

	context.save();
	context.translate(width / 2, height / 2);
	context.scale(options.zoom ?? 1.04, options.zoom ?? 1.04);
	const unit = Math.min(width, height) * 0.38;
	const product = Math.min(2, Math.floor(progress * 3));
	context.save();
	context.rotate(-0.12);
	context.strokeStyle = 'rgba(244, 240, 231, 0.13)';
	context.lineWidth = 1;
	context.beginPath();
	context.ellipse(0, 0, unit * 1.45, unit * 0.53, 0, 0, Math.PI * 2);
	context.stroke();
	context.rotate(0.36);
	context.strokeStyle = 'rgba(194, 119, 81, 0.24)';
	context.beginPath();
	context.ellipse(0, 0, unit * 1.2, unit * 0.42, 0, 0, Math.PI * 2);
	context.stroke();
	context.restore();

	const platform = context.createLinearGradient(0, unit * 0.55, 0, unit * 1.08);
	platform.addColorStop(0, 'rgba(244, 240, 231, 0.2)');
	platform.addColorStop(1, 'rgba(16, 21, 20, 0)');
	context.fillStyle = platform;
	context.beginPath();
	context.ellipse(0, unit * 0.8, unit * 0.94, unit * 0.2, 0, 0, Math.PI * 2);
	context.fill();

	context.shadowColor = 'rgba(0, 0, 0, 0.38)';
	context.shadowBlur = unit * 0.16;
	context.shadowOffsetY = unit * 0.1;

	if (product === 0) {
		const cupGradient = context.createLinearGradient(-unit * 0.7, 0, unit * 0.7, unit * 0.5);
		cupGradient.addColorStop(0, colors.paper);
		cupGradient.addColorStop(0.18, '#c8b7a0');
		cupGradient.addColorStop(0.52, colors.ink);
		cupGradient.addColorStop(1, colors.muted);
		context.fillStyle = cupGradient;
		context.beginPath();
		context.roundRect(-unit * 0.72, -unit * 0.11, unit * 0.28, unit * 0.76, unit * 0.12);
		context.roundRect(unit * 0.44, -unit * 0.11, unit * 0.28, unit * 0.76, unit * 0.12);
		context.fill();
		context.shadowColor = 'transparent';
		context.fillStyle = 'rgba(244, 240, 231, 0.24)';
		context.beginPath();
		context.roundRect(-unit * 0.65, -unit * 0.03, unit * 0.06, unit * 0.55, unit * 0.03);
		context.roundRect(unit * 0.59, -unit * 0.03, unit * 0.06, unit * 0.55, unit * 0.03);
		context.fill();

		const bandGradient = context.createLinearGradient(-unit * 0.62, 0, unit * 0.62, 0);
		bandGradient.addColorStop(0, colors.muted);
		bandGradient.addColorStop(0.35, colors.paper);
		bandGradient.addColorStop(0.7, '#c8b7a0');
		bandGradient.addColorStop(1, colors.muted);
		context.beginPath();
		context.arc(0, -unit * 0.16, unit * 0.61, Math.PI, 0);
		context.lineWidth = unit * 0.13;
		context.lineCap = 'round';
		context.strokeStyle = bandGradient;
		context.stroke();
		context.shadowColor = 'transparent';
		context.beginPath();
		context.arc(0, -unit * 0.16, unit * 0.53, Math.PI, 0);
		context.lineWidth = unit * 0.012;
		context.strokeStyle = 'rgba(255, 255, 255, 0.7)';
		context.stroke();
	} else if (product === 1) {
		const shellGradient = context.createLinearGradient(-unit * 0.62, 0, unit * 0.62, unit * 0.8);
		shellGradient.addColorStop(0, '#f7f2e8');
		shellGradient.addColorStop(0.35, colors.paper);
		shellGradient.addColorStop(0.7, '#c8b7a0');
		shellGradient.addColorStop(1, colors.muted);
		context.fillStyle = shellGradient;
		context.beginPath();
		context.roundRect(-unit * 0.62, -unit * 0.72, unit * 1.24, unit * 1.44, unit * 0.2);
		context.fill();
		context.shadowColor = 'transparent';
		context.fillStyle = 'rgba(23, 34, 30, 0.9)';
		context.beginPath();
		context.arc(0, -unit * 0.04, unit * 0.43, 0, Math.PI * 2);
		context.fill();
		context.strokeStyle = 'rgba(244, 240, 231, 0.42)';
		context.lineWidth = unit * 0.018;
		context.beginPath();
		context.arc(0, -unit * 0.04, unit * 0.37, 0, Math.PI * 2);
		context.stroke();
		const coneGradient = context.createRadialGradient(-unit * 0.1, -unit * 0.18, unit * 0.03, 0, -unit * 0.04, unit * 0.32);
		coneGradient.addColorStop(0, '#d7c7b1');
		coneGradient.addColorStop(0.3, colors.muted);
		coneGradient.addColorStop(0.75, colors.ink);
		coneGradient.addColorStop(1, '#18201d');
		context.fillStyle = coneGradient;
		context.beginPath();
		context.arc(0, -unit * 0.04, unit * 0.31, 0, Math.PI * 2);
		context.fill();
		context.fillStyle = colors.accent;
		context.beginPath();
		context.arc(0, -unit * 0.04, unit * 0.065, 0, Math.PI * 2);
		context.fill();
		context.fillStyle = 'rgba(255, 255, 255, 0.7)';
		context.beginPath();
		context.arc(-unit * 0.17, -unit * 0.24, unit * 0.025, 0, Math.PI * 2);
		context.fill();
	} else {
		const caseGradient = context.createLinearGradient(0, -unit * 0.38, 0, unit * 0.38);
		caseGradient.addColorStop(0, '#f8f3e8');
		caseGradient.addColorStop(0.45, colors.paper);
		caseGradient.addColorStop(1, '#b8a993');
		context.fillStyle = caseGradient;
		context.beginPath();
		context.roundRect(-unit * 0.92, -unit * 0.34, unit * 1.84, unit * 0.68, unit * 0.2);
		context.fill();
		context.shadowColor = 'transparent';
		context.fillStyle = 'rgba(23, 34, 30, 0.93)';
		context.beginPath();
		context.roundRect(-unit * 0.56, -unit * 0.21, unit * 0.78, unit * 0.42, unit * 0.08);
		context.fill();
		const screenGradient = context.createLinearGradient(-unit * 0.5, -unit * 0.2, unit * 0.2, unit * 0.2);
		screenGradient.addColorStop(0, 'rgba(140, 151, 130, 0.48)');
		screenGradient.addColorStop(1, 'rgba(140, 151, 130, 0.08)');
		context.fillStyle = screenGradient;
		context.beginPath();
		context.roundRect(-unit * 0.51, -unit * 0.17, unit * 0.68, unit * 0.08, unit * 0.03);
		context.fill();
		context.fillStyle = colors.accent;
		context.beginPath();
		context.arc(unit * 0.48, 0, unit * 0.09, 0, Math.PI * 2);
		context.fill();
		context.strokeStyle = 'rgba(23, 34, 30, 0.42)';
		context.lineWidth = unit * 0.012;
		context.beginPath();
		context.arc(unit * 0.48, 0, unit * 0.14, 0, Math.PI * 2);
		context.stroke();
	}
	context.restore();
}

function mountProceduralFallback(
	canvas: HTMLCanvasElement,
	context: CanvasRenderingContext2D,
	options: CinematicSequenceEngineOptions,
): () => void {
	const draw = (time: number, progress: number) => {
		const { width, height } = setCanvasSize(canvas, context);
		drawProceduralScene(
			context,
			width,
			height,
			time,
			Math.max(0, Math.min(1, progress)),
			options,
		);
	};
	if (options.reducedMotion) {
		draw(0, options.getScrollProgress?.() ?? 0);
		options.onReady?.();
		return () => {};
	}
	options.onReady?.();
	return (options.subscribe ?? subscribeScrollLoop)(({ time, scrollU }) =>
		draw(time, options.getScrollProgress?.() ?? scrollU),
	);
}

export async function mountCinematicSequence(
	canvas: HTMLCanvasElement,
	spec: CinematicSequenceSpec,
	options: CinematicSequenceEngineOptions = {},
): Promise<() => void> {
	const context = canvas.getContext('2d');
	if (!context) throw new Error('Cinematic sequence requires a 2D canvas context');

	const index = await loadCinematicSequenceIndex(spec.media, options.fetcher);
	if (!index) return mountProceduralFallback(canvas, context, options);
	const preloaded = await preloadCoarseFrames(index, options);
	options.onReady?.();

	if (options.reducedMotion) {
		let poster = preloaded.get(0);
		if (!poster) poster = await loadImage(index.frames[0]!.url);
		const { width, height } = setCanvasSize(canvas, context);
		drawCover(context, poster, width, height, options);
		return () => {};
	}

	const cachedImages = new Map(preloaded);
	while (cachedImages.size > MAX_CACHED_FRAMES) {
		const oldest = cachedImages.keys().next().value;
		if (oldest === undefined) break;
		cachedImages.delete(oldest);
	}
	let targetFrame = 0;
	let loading = false;
	let disposed = false;

	const drawTarget = () => {
		const cached = cachedImages.get(targetFrame);
		if (cached) {
			const { width, height } = setCanvasSize(canvas, context);
			drawCover(context, cached, width, height, options);
			return;
		}
		if (loading || disposed) return;
		loading = true;
		const requestedFrame = targetFrame;
		const frame = index.frames[requestedFrame];
		if (!frame) {
			loading = false;
			return;
		}
		void loadImage(frame.url).then((image) => {
			loading = false;
			cachedImages.set(requestedFrame, image);
			while (cachedImages.size > MAX_CACHED_FRAMES) {
				const oldest = cachedImages.keys().next().value;
				if (oldest === undefined) break;
				cachedImages.delete(oldest);
			}
			if (!disposed) drawTarget();
		}).catch((error: unknown) => {
			loading = false;
			reportError(options, error);
			if (!disposed && targetFrame !== requestedFrame) drawTarget();
		});
	};

	const unsubscribe = (options.subscribe ?? subscribeScrollLoop)((frame) => {
		if (disposed) return;
		targetFrame = Math.round(
			Math.max(0, Math.min(1, options.getScrollProgress?.() ?? frame.scrollU)) *
				(index.frameCount - 1),
		);
		drawTarget();
	});

	return () => {
		disposed = true;
		unsubscribe();
		cachedImages.clear();
	};
}
