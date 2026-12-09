import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter, kWatermarkData } from '../src';

describe.each([
	['node:events', EventEmitter],
	['AsyncEventEmitter', AsyncEventEmitter],
])('on() watermarks with %s', (_, Emitter: any) => {
	const setup = (options?: object) => {
		const calls: string[] = [];
		const emitter = new Emitter();
		emitter.pause = () => calls.push('pause');
		emitter.resume = () => calls.push('resume');

		const iterator = Emitter.on(emitter, 'data', options);
		return { calls, emitter, iterator, watermark: iterator[kWatermarkData] };
	};

	test('pauses above the high mark and resumes below the low mark', async () => {
		const { calls, emitter, iterator, watermark } = setup({ highWaterMark: 2, lowWaterMark: 1 });
		const log: unknown[] = [];
		const step = (action: string) => log.push([action, watermark.size, watermark.isPaused, [...calls]]);

		for (let i = 0; i < 4; i++) {
			emitter.emit('data', i);
			step('emit');
		}

		for (let i = 0; i < 4; i++) {
			await iterator.next();
			step('next');
		}

		emitter.emit('data', 4);
		step('emit');

		expect(log).toEqual([
			['emit', 1, false, []],
			['emit', 2, false, []],
			['emit', 3, true, ['pause']],
			['emit', 4, true, ['pause']],
			['next', 3, true, ['pause']],
			['next', 2, true, ['pause']],
			['next', 1, true, ['pause']],
			['next', 0, false, ['pause', 'resume']],
			['emit', 1, false, ['pause', 'resume']],
		]);
		expect([watermark.low, watermark.high]).toEqual([1, 2]);
	});

	test('events handed to a waiting next() are not counted', async () => {
		const { calls, emitter, iterator, watermark } = setup({ highWaterMark: 1 });

		for (let i = 0; i < 3; i++) {
			const pending = iterator.next();
			emitter.emit('data', i);
			await pending;
		}

		expect(watermark.size).toBe(0);
		expect(calls).toEqual([]);
	});

	test('defaults', () => {
		const { watermark } = setup();
		expect([watermark.low, watermark.high]).toEqual([1, Number.MAX_SAFE_INTEGER]);
	});

	test.each([
		['highWaterMark', 0, RangeError],
		['highWaterMark', 1.5, RangeError],
		['highWaterMark', '2', TypeError],
		['lowWaterMark', 0, RangeError],
		['lowWaterMark', Number.NaN, RangeError],
		['lowWaterMark', '2', TypeError],
	])('rejects %s: %j', (option, value, ErrorClass) => {
		expect(() => Emitter.on(new Emitter(), 'data', { [option]: value })).toThrow(ErrorClass);
	});

	test('throws from emit() when the emitter has no pause()', () => {
		const emitter = new Emitter();
		Emitter.on(emitter, 'data', { highWaterMark: 1 });

		emitter.emit('data', 0);
		expect(() => emitter.emit('data', 1)).toThrow(TypeError);
	});
});

// Node 20 and 22 leave isPaused set after closing, Node 24+ reset it
test('closing while paused clears isPaused without calling resume()', async () => {
	const calls: string[] = [];
	const emitter = new AsyncEventEmitter();
	Object.assign(emitter, { pause: () => calls.push('pause'), resume: () => calls.push('resume') });

	const iterator = AsyncEventEmitter.on(emitter, 'data', { highWaterMark: 1 });
	const watermark = iterator[kWatermarkData];

	emitter.emit('data', 0);
	emitter.emit('data', 1);
	expect(watermark.isPaused).toBe(true);

	await iterator.return();
	expect(watermark.isPaused).toBe(false);
	expect(calls).toEqual(['pause']);
});
