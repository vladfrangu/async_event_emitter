import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src/index';

async function settle(fn: () => unknown) {
	try {
		await fn();
		return 'accepted';
	} catch (error) {
		const { name, code, message } = error as Error & { code?: string };
		return { name, code, message };
	}
}

// Polyfilled or cross-realm signal
const duckTyped = () => ({ aborted: false, addEventListener() {}, removeEventListener() {} });

describe('signal validation', () => {
	test.each([
		['undefined', () => undefined],
		['a duck-typed signal', duckTyped],
		['null', () => null],
		['0', () => 0],
		["''", () => ''],
		['true', () => true],
		['an object without aborted', () => ({})],
		['a function with aborted', () => Object.assign(() => {}, { aborted: false })],
	])('GIVEN %s as the signal THEN once and on match Node', async (_, makeSignal) => {
		const run = (target: typeof EventEmitter, method: 'on' | 'once') =>
			settle(async () => {
				const emitter = new target();
				const result = target[method](emitter, 'ping', { signal: makeSignal() as any });
				emitter.emit('ping');
				if (method === 'once') await result;
			});

		for (const method of ['once', 'on'] as const) {
			expect(await run(AsyncEventEmitter as unknown as typeof EventEmitter, method)).toEqual(
				await run(EventEmitter, method),
			);
		}
	});
});
