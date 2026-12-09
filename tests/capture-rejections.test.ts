import { afterEach, describe, expect, test, vi } from 'vitest';
import { AsyncEventEmitter } from '../src/index';

const tick = async () => new Promise((resolve) => setTimeout(resolve, 10));

function emitRejection(ee: AsyncEventEmitter) {
	const errorHandler = vi.fn();
	const rejection = Promise.reject(new Error('boom'));
	// Keep the test process free of unhandled rejections
	rejection.catch(() => {});

	ee.on('error', errorHandler);
	ee.on('ping', () => rejection);
	ee.emit('ping');

	return errorHandler;
}

describe('captureRejections', () => {
	afterEach(() => {
		AsyncEventEmitter.captureRejections = true;
	});

	test('captures by default', async () => {
		expect(AsyncEventEmitter.captureRejections).toBe(true);

		const errorHandler = emitRejection(new AsyncEventEmitter());
		await tick();

		expect(errorHandler).toHaveBeenCalledTimes(1);
	});

	test('option false leaves rejections alone', async () => {
		const ee = new AsyncEventEmitter({ captureRejections: false });
		const errorHandler = emitRejection(ee);

		expect(await ee.waitForAllListenersToComplete()).toBe(false);
		await tick();

		expect(errorHandler).not.toHaveBeenCalled();
	});

	test('static sets the default for new emitters only, and the option wins', async () => {
		const before = new AsyncEventEmitter();
		AsyncEventEmitter.captureRejections = false;

		const handlers = [
			emitRejection(before),
			emitRejection(new AsyncEventEmitter()),
			emitRejection(new AsyncEventEmitter({ captureRejections: true })),
		];
		await tick();

		expect(handlers.map((handler) => handler.mock.calls.length)).toEqual([1, 0, 1]);
	});

	test('rejects non-boolean values', () => {
		// @ts-expect-error Invalid on purpose
		expect(() => new AsyncEventEmitter({ captureRejections: 'yes' })).toThrow(TypeError);
		expect(() => {
			// @ts-expect-error Invalid on purpose
			AsyncEventEmitter.captureRejections = 0;
		}).toThrow(TypeError);
		expect(AsyncEventEmitter.captureRejections).toBe(true);
	});
});
