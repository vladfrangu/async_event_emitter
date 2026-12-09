import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src';

describe('on() close option', () => {
	test.each([
		['node:events', EventEmitter],
		['AsyncEventEmitter', AsyncEventEmitter],
	] as const)('%s ends the iteration after the buffered events and removes its listeners', async (_, Emitter) => {
		const emitter = new Emitter();
		const iterator = (Emitter as typeof EventEmitter).on(emitter as EventEmitter, 'data', {
			close: ['end', 'finish'],
		});

		emitter.emit('data', 1);
		emitter.emit('end');
		emitter.emit('data', 2);

		const received: unknown[] = [];
		for await (const [value] of iterator) received.push(value);

		expect(received).toEqual([1]);
		expect(emitter.eventNames()).toEqual([]);
	});

	test('return() removes the close listeners', async () => {
		const emitter = new AsyncEventEmitter();
		const iterator = AsyncEventEmitter.on(emitter, 'data', { close: ['end'] });

		expect(emitter.listenerCount('end')).toBe(1);
		await iterator.return();
		expect(emitter.eventNames()).toEqual([]);
	});
});
