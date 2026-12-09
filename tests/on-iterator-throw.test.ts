import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src';

const settle = async (promise: Promise<unknown>) =>
	Promise.race([
		promise.then(
			(result) => ({ resolved: result }),
			(error: Error) => ({ rejected: error.message }),
		),
		new Promise((resolve) => {
			setTimeout(() => resolve('pending'), 50);
		}),
	]);

describe.each([
	['node:events', EventEmitter],
	['AsyncEventEmitter', AsyncEventEmitter],
])('on() iterator throw() with %s', (_, Emitter: any) => {
	test('rejects the pending next(), then reports done', async () => {
		const emitter = new Emitter();
		const iterator = Emitter.on(emitter, 'ping');

		const pending = iterator.next();
		iterator.throw(new Error('stop'));

		expect(await settle(pending)).toEqual({ rejected: 'stop' });
		expect(await settle(iterator.next())).toEqual({ resolved: { value: undefined, done: true } });
		expect(await settle(iterator.next())).toEqual({ resolved: { value: undefined, done: true } });
	});

	test('without a pending next(), the next call rejects once and listeners are removed', async () => {
		const emitter = new Emitter();
		const controller = new AbortController();
		const iterator = Emitter.on(emitter, 'ping', { signal: controller.signal });

		iterator.throw(new Error('stop'));

		expect(emitter.listenerCount('ping')).toBe(0);
		expect(emitter.listenerCount('error')).toBe(0);

		// The abort listener is gone, so aborting must not replace the stored error
		controller.abort();

		expect(await settle(iterator.next())).toEqual({ rejected: 'stop' });
		expect(await settle(iterator.next())).toEqual({ resolved: { value: undefined, done: true } });
	});
});
