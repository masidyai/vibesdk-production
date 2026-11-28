export interface ScrollFrame {
	scrollU: number;
	time: number;
	deltaSeconds: number;
}

type ScrollSubscriber = (frame: ScrollFrame) => void;

const subscribers = new Set<ScrollSubscriber>();
let animationFrame: number | undefined;
let previousTime = 0;

function readScrollU(): number {
	const root = document.documentElement;
	const scrollRange = root.scrollHeight - window.innerHeight;
	return scrollRange > 0 ? Math.max(0, Math.min(1, window.scrollY / scrollRange)) : 0;
}

function writeScrollU(): void {
	document.documentElement.style.setProperty(
		'--design-library-scroll-u',
		String(readScrollU()),
	);
}

function scheduleFrame(): void {
	if (animationFrame === undefined && subscribers.size > 0) {
		animationFrame = window.requestAnimationFrame(publishFrame);
	}
}

function publishFrame(time: number): void {
	animationFrame = undefined;
	if (subscribers.size === 0) return;
	const frame = {
		scrollU: readScrollU(),
		time,
		deltaSeconds: previousTime === 0 ? 0 : Math.max(0, (time - previousTime) / 1000),
	};
	previousTime = time;
	for (const subscriber of [...subscribers]) subscriber(frame);
	scheduleFrame();
}

function handleScroll(): void {
	writeScrollU();
	scheduleFrame();
}

export function subscribeScrollLoop(subscriber: ScrollSubscriber): () => void {
	const isFirstSubscriber = subscribers.size === 0;
	subscribers.add(subscriber);
	if (isFirstSubscriber) {
		previousTime = 0;
		writeScrollU();
		window.addEventListener('scroll', handleScroll, { passive: true });
		window.addEventListener('resize', handleScroll);
	}
	scheduleFrame();

	return () => {
		subscribers.delete(subscriber);
		if (subscribers.size === 0) {
			window.removeEventListener('scroll', handleScroll);
			window.removeEventListener('resize', handleScroll);
			if (animationFrame !== undefined) {
				window.cancelAnimationFrame(animationFrame);
				animationFrame = undefined;
			}
			previousTime = 0;
		}
	};
}
