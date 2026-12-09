import { EventEmitter } from 'node:events';
import { AsyncEventEmitter } from '../src/index';

describe('AsyncEventEmitter.getMaxListeners', () => {
	test('returns the same limits as node for emitters', () => {
		const results = [AsyncEventEmitter, EventEmitter].map((Emitter) => [
			Emitter.getMaxListeners(new Emitter()),
			Emitter.getMaxListeners(new Emitter().setMaxListeners(3)),
		]);

		expect(results[0]).toStrictEqual([AsyncEventEmitter.defaultMaxListeners, 3]);
		expect(results[0]).toStrictEqual(results[1]);
	});

	test('accepts a node EventEmitter', () => {
		expect(AsyncEventEmitter.getMaxListeners(new EventEmitter().setMaxListeners(7))).toBe(7);
	});

	test.each([undefined, null, {}, 'emitter'])('throws a TypeError like node for %j', (value) => {
		expect(() => EventEmitter.getMaxListeners(value as never)).toThrow(TypeError);
		expect(() => AsyncEventEmitter.getMaxListeners(value as never)).toThrow(TypeError);
	});

	// Node reads an internal limit here, which does not exist outside of Node
	test('throws a TypeError for an EventTarget', () => {
		expect(() => AsyncEventEmitter.getMaxListeners(new EventTarget() as never)).toThrow(TypeError);
	});
});
