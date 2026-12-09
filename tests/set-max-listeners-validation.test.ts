import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src/index';

function catchError(fn: () => unknown) {
	try {
		fn();
	} catch (error) {
		return error as Error & { code?: string };
	}

	throw new Error('Expected the callback to throw');
}

describe('setMaxListeners validation', () => {
	test.each([['1'], [-1], [Number.NaN], [null], [undefined], [{}], [1n]])(
		'GIVEN %o THEN it throws the same error as Node',
		(value) => {
			const ours = catchError(() => new AsyncEventEmitter().setMaxListeners(value as number));
			const nodes = catchError(() => new EventEmitter().setMaxListeners(value as number));

			expect([ours.name, ours.code, ours.message]).toEqual([nodes.name, nodes.code, nodes.message]);
		},
	);

	test.each([[0], [1.5], [Number.POSITIVE_INFINITY]])('GIVEN %o THEN it is accepted', (value) => {
		expect(new AsyncEventEmitter().setMaxListeners(value).getMaxListeners()).toBe(value);
	});
});
