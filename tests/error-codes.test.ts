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

describe('error codes', () => {
	test.each([
		['an invalid listener', (ee: EventEmitter) => ee.on('ping', 'nope' as any)],
		['a negative max listener count', (ee: EventEmitter) => ee.setMaxListeners(-1)],
		["an unhandled non-Error 'error' emit", (ee: EventEmitter) => ee.emit('error', 'nope')],
	])('GIVEN %s THEN the error has the same name and code as in Node', (_, call) => {
		const ours = catchError(() => call(new AsyncEventEmitter() as unknown as EventEmitter));
		const nodes = catchError(() => call(new EventEmitter()));

		expect([ours.name, ours.code]).toEqual([nodes.name, nodes.code]);
		expect(ours.code).toBeDefined();
	});
});
