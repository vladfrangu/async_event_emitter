import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src/index';

function run(Emitter: typeof AsyncEventEmitter | typeof EventEmitter, withErrorListener: boolean) {
	const emitter = new Emitter();
	const calls: unknown[][] = [];
	let thrown: unknown;
	let returned: boolean | undefined;

	emitter.on(Emitter.errorMonitor, (...args: unknown[]) => calls.push(['monitor', ...args]));
	if (withErrorListener) {
		emitter.on('error', (...args: unknown[]) => calls.push(['error', ...args]));
	}

	const error = new Error('boom');
	try {
		returned = emitter.emit('error', error, 'extra');
	} catch (caught) {
		thrown = caught;
	}

	return { calls, returned, threw: thrown === error, error };
}

describe('errorMonitor', () => {
	test.each([true, false])('matches node:events (error listener: %s)', (withErrorListener) => {
		const ours = run(AsyncEventEmitter, withErrorListener);
		const nodes = run(EventEmitter, withErrorListener);

		expect(ours.calls).toEqual(
			nodes.calls.map((call) => call.map((arg) => (arg === nodes.error ? ours.error : arg))),
		);
		expect(ours.returned).toBe(nodes.returned);
		expect(ours.threw).toBe(nodes.threw);
		// Guard against both sides being wrong in the same way
		expect(ours.calls[0]).toEqual(['monitor', ours.error, 'extra']);
		expect(ours.threw).toBe(!withErrorListener);
	});
});
