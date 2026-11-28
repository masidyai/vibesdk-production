import { describe, expect, it } from 'vitest';
import {
	shouldBlockBuildForMonthlyLimit,
	shouldRecordBuildCredit,
} from './UsageService';

describe('shouldBlockBuildForMonthlyLimit', () => {
	it('blocks a new project after the monthly build allowance is exhausted', () => {
		expect(shouldBlockBuildForMonthlyLimit(false, false)).toBe(true);
	});

	describe('shouldRecordBuildCredit', () => {
		it('records the first credit after a generated project has a successful preview', () => {
			expect(shouldRecordBuildCredit(false, true, true)).toBe(true);
		});

		it('does not charge failed or incomplete builds', () => {
			expect(shouldRecordBuildCredit(false, false, true)).toBe(false);
			expect(shouldRecordBuildCredit(false, true, false)).toBe(false);
		});

		it('does not charge refinements after the project credit was consumed', () => {
			expect(shouldRecordBuildCredit(true, true, true)).toBe(false);
		});
	});

	it('allows refinements to an existing project after the allowance is exhausted', () => {
		expect(shouldBlockBuildForMonthlyLimit(false, true)).toBe(false);
	});

	it('allows new projects while the monthly allowance remains', () => {
		expect(shouldBlockBuildForMonthlyLimit(true, false)).toBe(false);
	});
});
