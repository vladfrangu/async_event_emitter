import { EventEmitter } from 'node:events';
import { AsyncEventEmitter } from '../src/index';

describe('AsyncEventEmitter.getEventListeners', () => {
	test('matches Node for on, once and missing events', () => {
		const onPing = () => {};
		const oncePing = () => {};

		const results = [EventEmitter, AsyncEventEmitter].map((Emitter) => {
			const emitter = new Emitter();
			emitter.on('ping', onPing);
			emitter.once('ping', oncePing);

			return [Emitter.getEventListeners(emitter, 'ping'), Emitter.getEventListeners(emitter, 'missing')];
		});

		expect(results[1]).toStrictEqual(results[0]);
		expect(results[1]).toStrictEqual([[onPing, oncePing], []]);
	});

	test('returns a copy', () => {
		const emitter = new AsyncEventEmitter();
		emitter.on('ping', () => {});

		AsyncEventEmitter.getEventListeners(emitter, 'ping').length = 0;

		expect(emitter.listenerCount('ping')).toBe(1);
	});

	test('works with any emitter that has a listeners function', () => {
		const emitter = new EventEmitter();
		const onPing = () => {};
		emitter.on('ping', onPing);

		expect(AsyncEventEmitter.getEventListeners(emitter as any, 'ping')).toStrictEqual([onPing]);
	});

	// Node reads these through internal symbols, which no other runtime exposes
	test.each([new EventTarget(), null, {}])('throws a TypeError for %o', (value) => {
		expect(() => AsyncEventEmitter.getEventListeners(value as any, 'ping')).toThrow(TypeError);
	});
});
