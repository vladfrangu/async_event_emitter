import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src';

function storedShape(emitter: object) {
	const stored = (emitter as { _events: Record<string, unknown> })._events.ping;
	return Array.isArray(stored) ? `array of ${stored.length}` : typeof stored;
}

describe('removeListener collapses a one-element array', () => {
	test.each([
		['last', 1],
		['first', 0],
	])('removing the %s of two listeners stores the same shape as node:events', (_, index) => {
		const listeners = [() => {}, () => {}];
		const shapes = [new EventEmitter(), new AsyncEventEmitter()].map((emitter) => {
			emitter.on('ping', listeners[0]);
			emitter.on('ping', listeners[1]);
			emitter.off('ping', listeners[index]);

			expect(emitter.listeners('ping')).toEqual([listeners[1 - index]]);
			return storedShape(emitter);
		});

		expect(shapes).toEqual(['function', 'function']);
	});

	test('a once wrapper left alone still unwraps, fires once and can be removed', () => {
		const emitter = new AsyncEventEmitter();
		const kept = () => {};
		let calls = 0;
		const once = () => void calls++;

		emitter.once('ping', once);
		emitter.on('ping', kept);
		emitter.off('ping', kept);

		expect(storedShape(emitter)).toBe('function');
		expect(emitter.listeners('ping')).toEqual([once]);

		emitter.emit('ping');
		emitter.emit('ping');
		expect(calls).toBe(1);
		expect(emitter.eventNames()).toEqual([]);
	});
});
