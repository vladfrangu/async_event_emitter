import { EventEmitter } from 'node:events';
import { describe, expect, test, vi } from 'vitest';
import { AsyncEventEmitter } from '../src';

describe.each([
	['node:events', EventEmitter],
	['AsyncEventEmitter', AsyncEventEmitter],
])('on() with an EventTarget using %s', (_, Emitter: any) => {
	test('yields dispatched events, buffered and pending', async () => {
		const target = new EventTarget();
		const iterator = Emitter.on(target, 'ping');

		const buffered = new Event('ping');
		target.dispatchEvent(buffered);
		expect(await iterator.next()).toEqual({ value: [buffered], done: false });

		const pending = iterator.next();
		const awaited = new Event('ping');
		target.dispatchEvent(awaited);
		expect(await pending).toEqual({ value: [awaited], done: false });
	});

	test('only listens to the requested event and removes that listener on return()', async () => {
		const target = new EventTarget();
		const add = vi.spyOn(target, 'addEventListener');
		const remove = vi.spyOn(target, 'removeEventListener');

		const iterator = Emitter.on(target, 'ping');
		expect(add.mock.calls.map(([name]) => name)).toEqual(['ping']);

		await iterator.return();
		expect(remove).toHaveBeenCalledWith('ping', add.mock.calls[0][1], undefined);

		target.dispatchEvent(new Event('ping'));
		expect(await iterator.next()).toEqual({ value: undefined, done: true });
	});

	test('rejects the pending next() when the signal aborts', async () => {
		const target = new EventTarget();
		const controller = new AbortController();
		const iterator = Emitter.on(target, 'ping', { signal: controller.signal });

		const pending = iterator.next();
		controller.abort();

		await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
		expect(await iterator.next()).toEqual({ value: undefined, done: true });
	});
});
