/* eslint-disable @typescript-eslint/unbound-method */
import { AsyncEventEmitter, listenerCount, on, once } from '../src/index';

describe('named exports', () => {
	test('are the same functions as the statics', () => {
		expect(once).toBe(AsyncEventEmitter.once);
		expect(on).toBe(AsyncEventEmitter.on);
		expect(listenerCount).toBe(AsyncEventEmitter.listenerCount);
	});

	test('keep the typed overloads', async () => {
		const ee = new AsyncEventEmitter<{ ping: [value: number] }>();

		const promise = once(ee, 'ping');
		expectTypeOf(promise).toEqualTypeOf<Promise<[value: number]>>();
		expectTypeOf(on(ee, 'ping')).toEqualTypeOf<AsyncGenerator<[value: number], void>>();
		expectTypeOf(listenerCount(ee, 'ping')).toEqualTypeOf<number>();

		ee.emit('ping', 1);
		await expect(promise).resolves.toEqual([1]);
	});
});
