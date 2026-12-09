import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src';

describe('removeAllListeners parity with node:events', () => {
	const calls: [name: string, args: unknown[]][] = [
		['no arguments', []],
		['empty string', ['']],
		['explicit undefined', [undefined]],
	];

	for (const withRemoveListener of [false, true]) {
		test.each(calls)(`%s (removeListener listener: ${withRemoveListener})`, (_, args) => {
			const results = [new EventEmitter(), new AsyncEventEmitter()].map((emitter: any) => {
				const removed: (string | symbol)[] = [];
				emitter.on('', () => {});
				emitter.on('undefined', () => {});
				emitter.on('other', () => {});

				if (withRemoveListener) {
					emitter.on('removeListener', (name: string | symbol) => removed.push(name));
				}

				emitter.removeAllListeners(...args);
				return { names: emitter.eventNames(), removed };
			});

			expect(results[1]).toEqual(results[0]);
		});
	}
});
