import { describe, expect, test, vi } from 'vitest';
import { AsyncEventEmitter } from '../src';

describe('waitForAllListenersToComplete', () => {
	test('resolves when a listener rejects, and the error still reaches the error event', async () => {
		const emitter = new AsyncEventEmitter<{ ping: [] }>();
		const error = new Error('boom');
		const onError = vi.fn();

		emitter.on('error', onError);
		emitter.on('ping', () => Promise.reject(error));

		emitter.emit('ping');

		await expect(emitter.waitForAllListenersToComplete()).resolves.toBe(true);
		await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(error));
	});
});
