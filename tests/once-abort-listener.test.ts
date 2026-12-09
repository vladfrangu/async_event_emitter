import { EventEmitter, getEventListeners } from 'node:events';
import { AsyncEventEmitter } from '../src';

describe('static once abort listener cleanup', () => {
	test.each([
		['node:events', EventEmitter],
		['AsyncEventEmitter', AsyncEventEmitter],
	])('%s removes the abort listener when rejecting through "error"', async (_name, Emitter) => {
		const emitter = new Emitter();
		const controller = new AbortController();

		const promise = Emitter.once(emitter as any, 'ping', { signal: controller.signal });
		emitter.emit('error', new Error('boom'));

		await expect(promise).rejects.toThrow('boom');
		expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0);
	});
});
