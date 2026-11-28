export interface RemapBeat {
	scrollU: number;
	filmSeconds: number;
}

const PLAYHEAD_CHASE_RATE = 24;

function endpointSlope(
	firstSpan: number,
	secondSpan: number,
	firstSecant: number,
	secondSecant: number,
): number {
	let slope =
		((2 * firstSpan + secondSpan) * firstSecant -
			firstSpan * secondSecant) /
		(firstSpan + secondSpan);
	if (slope <= 0) return 0;
	if (firstSecant === 0) return 0;
	if (secondSecant === 0 && slope > 3 * firstSecant) {
		slope = 3 * firstSecant;
	}
	return slope;
}

function getTangents(beats: readonly RemapBeat[]): number[] {
	const spans: number[] = [];
	const secants: number[] = [];
	for (let index = 0; index < beats.length - 1; index += 1) {
		const current = beats[index]!;
		const next = beats[index + 1]!;
		const span = next.scrollU - current.scrollU;
		const rise = next.filmSeconds - current.filmSeconds;
		if (span <= 0) throw new Error('Beat scrollU values must strictly increase');
		if (rise < 0) throw new Error('Beat filmSeconds values must not decrease');
		spans.push(span);
		secants.push(rise / span);
	}

	if (beats.length === 2) return [secants[0]!, secants[0]!];

	const tangents = new Array<number>(beats.length);
	tangents[0] = endpointSlope(spans[0]!, spans[1]!, secants[0]!, secants[1]!);
	const last = beats.length - 1;
	tangents[last] = endpointSlope(
		spans[last - 1]!,
		spans[last - 2]!,
		secants[last - 1]!,
		secants[last - 2]!,
	);

	for (let index = 1; index < last; index += 1) {
		const previous = secants[index - 1]!;
		const next = secants[index]!;
		if (previous === 0 || next === 0) {
			tangents[index] = 0;
			continue;
		}
		const previousSpan = spans[index - 1]!;
		const nextSpan = spans[index]!;
		const firstWeight = 2 * nextSpan + previousSpan;
		const secondWeight = nextSpan + 2 * previousSpan;
		tangents[index] =
			(firstWeight + secondWeight) /
			(firstWeight / previous + secondWeight / next);
	}

	for (let index = 0; index < secants.length; index += 1) {
		const secant = secants[index]!;
		if (secant === 0) {
			tangents[index] = 0;
			tangents[index + 1] = 0;
			continue;
		}
		const alpha = tangents[index]! / secant;
		const beta = tangents[index + 1]! / secant;
		const magnitude = alpha * alpha + beta * beta;
		if (magnitude > 9) {
			const scale = 3 / Math.sqrt(magnitude);
			tangents[index] = scale * alpha * secant;
			tangents[index + 1] = scale * beta * secant;
		}
	}

	return tangents;
}

export function createMonotoneRemap(
	beats: readonly RemapBeat[],
): (scrollU: number) => number {
	if (beats.length < 2) throw new Error('At least two remap beats are required');
	for (const beat of beats) {
		if (!Number.isFinite(beat.scrollU) || !Number.isFinite(beat.filmSeconds)) {
			throw new Error('Remap beats must contain finite values');
		}
	}
	const tangents = getTangents(beats);

	return (scrollU) => {
		if (!Number.isFinite(scrollU)) throw new Error('scrollU must be finite');
		if (scrollU <= beats[0]!.scrollU) return beats[0]!.filmSeconds;
		const last = beats.length - 1;
		if (scrollU >= beats[last]!.scrollU) return beats[last]!.filmSeconds;

		let index = 0;
		while (index < last - 1 && scrollU > beats[index + 1]!.scrollU) {
			index += 1;
		}
		const start = beats[index]!;
		const end = beats[index + 1]!;
		if (scrollU === start.scrollU) return start.filmSeconds;
		if (scrollU === end.scrollU) return end.filmSeconds;

		const span = end.scrollU - start.scrollU;
		const amount = (scrollU - start.scrollU) / span;
		const amountSquared = amount * amount;
		const amountCubed = amountSquared * amount;
		return (
			(2 * amountCubed - 3 * amountSquared + 1) * start.filmSeconds +
			(amountCubed - 2 * amountSquared + amount) * span * tangents[index]! +
			(-2 * amountCubed + 3 * amountSquared) * end.filmSeconds +
			(amountCubed - amountSquared) * span * tangents[index + 1]!
		);
	};
}

export function chasePlayhead(
	current: number,
	target: number,
	deltaSeconds: number,
): number {
	if (![current, target, deltaSeconds].every(Number.isFinite) || deltaSeconds < 0) {
		throw new Error('Playhead values and deltaSeconds must be finite and non-negative');
	}
	const distance = target - current;
	const step = deltaSeconds * PLAYHEAD_CHASE_RATE;
	if (Math.abs(distance) <= step) return target;
	return current + Math.sign(distance) * step;
}
