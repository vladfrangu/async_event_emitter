import { EventEmitter } from 'node:events';
import { describe, expect, test, vi } from 'vitest';
import { AsyncEventEmitter } from '../src/index';

const tick = async () => new Promise((resolve) => setTimeout(resolve, 10));

describe('captureRejectionSymbol', () => {
	test('is the same symbol as Node.js', () => {
		expect(AsyncEventEmitter.captureRejectionSymbol).toBe(EventEmitter.captureRejectionSymbol);
	});

	test('handler receives the same arguments as with Node.js and error is not emitted', async () => {
		const run = async (Base: typeof AsyncEventEmitter | typeof EventEmitter) => {
			const handler = vi.fn();
			const errorHandler = vi.fn();

			class MyEmitter extends (Base as typeof AsyncEventEmitter) {
				public override [AsyncEventEmitter.captureRejectionSymbol](...received: unknown[]) {
					handler(this, ...received);
				}
			}

			const ee = new MyEmitter({ captureRejections: true });
			const error = new Error('boom');

			ee.on('error', errorHandler);
			ee.on('ping', async () => Promise.reject(error));
			ee.emit('ping', 1, 2);
			await tick();

			expect(handler).toHaveBeenCalledTimes(1);
			expect(handler).toHaveBeenCalledWith(ee, error, 'ping', 1, 2);
			expect(errorHandler).not.toHaveBeenCalled();
		};

		await run(EventEmitter);
		await run(AsyncEventEmitter);
	});

	test('handler is not called when captureRejections is off', async () => {
		const handler = vi.fn();
		const ee = new AsyncEventEmitter({ captureRejections: false });
		ee[AsyncEventEmitter.captureRejectionSymbol] = handler;

		const rejection = Promise.reject(new Error('boom'));
		// Keep the test process free of unhandled rejections
		rejection.catch(() => {});

		ee.on('ping', () => rejection);
		ee.emit('ping');
		await tick();

		expect(handler).not.toHaveBeenCalled();
	});
});
