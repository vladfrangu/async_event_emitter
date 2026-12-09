import { EventEmitter } from 'node:events';
import { AsyncEventEmitter } from '../src';

describe('AsyncEventEmitter.once with an EventTarget', () => {
	test('resolves with the dispatched event, like node:events', async () => {
		const target = new EventTarget();
		const event = new Event('ping');

		const ours = AsyncEventEmitter.once(target, 'ping');
		const nodes = EventEmitter.once(target, 'ping');
		target.dispatchEvent(event);

		expect(await ours).toStrictEqual(await nodes);
		expect((await ours)[0]).toBe(event);
	});

	test('an "error" event does not reject, like node:events', async () => {
		const target = new EventTarget();

		const ours = AsyncEventEmitter.once(target, 'ping');
		const nodes = EventEmitter.once(target, 'ping');
		target.dispatchEvent(new Event('error'));
		target.dispatchEvent(new Event('ping'));

		expect((await ours)[0].type).toBe('ping');
		expect((await nodes)[0].type).toBe('ping');
	});

	test('aborting rejects and removes the listener from the target', async () => {
		const target = new EventTarget();
		const removeSpy = vi.spyOn(target, 'removeEventListener');
		const controller = new AbortController();

		const promise = AsyncEventEmitter.once(target, 'ping', { signal: controller.signal });
		controller.abort();

		await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
		expect(removeSpy).toHaveBeenCalledWith('ping', expect.any(Function), undefined);
	});
});
