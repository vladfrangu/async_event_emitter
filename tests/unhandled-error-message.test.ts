import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src/index';

function catchError(fn: () => unknown) {
	try {
		fn();
	} catch (error) {
		return error as Error & { context?: unknown };
	}

	throw new Error('Expected the callback to throw');
}

describe("unhandled 'error' with a non-Error value", () => {
	test.each([
		['an object', [{ reason: 'nope' }]],
		['a string', ['nope']],
		['a number', [42]],
		['null', [null]],
		['no value', []],
		['a symbol', [Symbol('x')]],
		['a nested object', [{ a: { b: { c: { d: 1 } } } }]],
		['an array', [[1, 'two']]],
	])('GIVEN %s THEN the message and context match Node', (_, args) => {
		const ours = catchError(() => new AsyncEventEmitter().emit('error', ...args));
		const nodes = catchError(() => new EventEmitter().emit('error', ...args));

		expect(ours.message).toBe(nodes.message);
		expect(ours.context).toEqual(nodes.context);
	});

	test('GIVEN an object THEN the message is the one Node 26 produces', () => {
		const ours = catchError(() => new AsyncEventEmitter().emit('error', { reason: 'nope' }));

		expect(ours.message).toBe("Unhandled error. ({ reason: 'nope' })");
	});
});
