import { EventEmitter } from 'node:events';
import { AsyncEventEmitter } from '../src/index';

describe('listenerCount(eventName, listener)', () => {
	test.each([
		['a single listener', 1],
		['multiple listeners', 3],
	])('matches node:events with %s registered', (_, others) => {
		const target = () => {};
		const unrelated = () => {};

		const counts = [new EventEmitter(), new AsyncEventEmitter()].map((emitter) => {
			const before = emitter.listenerCount('ping', target);

			emitter.on('ping', target);
			const single = [emitter.listenerCount('ping', target), emitter.listenerCount('ping', unrelated)];
			emitter.off('ping', target);

			emitter.once('ping', target);
			const onceOnly = emitter.listenerCount('ping', target);

			for (let i = 1; i < others; i++) {
				emitter.on('ping', i % 2 ? target : unrelated);
			}

			return [
				before,
				single,
				onceOnly,
				emitter.listenerCount('ping'),
				emitter.listenerCount('ping', target),
				emitter.listenerCount('ping', unrelated),
				emitter.listenerCount('ping', null as never),
			];
		});

		expect(counts[1]).toStrictEqual(counts[0]);
	});
});
