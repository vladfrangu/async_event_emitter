import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src/index';

describe('method aliasing', () => {
	test('on and off are the same functions as addListener and removeListener', () => {
		/* eslint-disable @typescript-eslint/unbound-method */
		expect(AsyncEventEmitter.prototype.on).toBe(AsyncEventEmitter.prototype.addListener);
		expect(AsyncEventEmitter.prototype.off).toBe(AsyncEventEmitter.prototype.removeListener);
		/* eslint-enable @typescript-eslint/unbound-method */
	});

	test('subclass overrides of on and prependListener see the same registrations as in Node', () => {
		function record(Base: typeof AsyncEventEmitter | typeof EventEmitter) {
			const calls: unknown[][] = [];
			const listener = () => {};

			class Spy extends (Base as typeof EventEmitter) {
				public override on(eventName: string, fn: (...args: any[]) => void) {
					calls.push(['on', eventName, fn === listener, (fn as any).listener === listener]);
					return super.on(eventName, fn);
				}

				public override prependListener(eventName: string, fn: (...args: any[]) => void) {
					calls.push(['prependListener', eventName, fn === listener, (fn as any).listener === listener]);
					return super.prependListener(eventName, fn);
				}
			}

			const spy = new Spy();
			spy.once('once', listener);
			spy.prependOnceListener('prependOnce', listener);
			spy.addListener('addListener', listener);

			return { calls, counts: spy.eventNames().map((name) => [name, spy.listenerCount(name)]) };
		}

		const expected = record(EventEmitter);

		expect(expected.calls).toHaveLength(2);
		expect(record(AsyncEventEmitter)).toStrictEqual(expected);
	});
});
