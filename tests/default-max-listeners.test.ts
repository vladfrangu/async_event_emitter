import { EventEmitter } from 'node:events';
import { AsyncEventEmitter } from '../src/index';

describe('AsyncEventEmitter.defaultMaxListeners', () => {
	const original = AsyncEventEmitter.defaultMaxListeners;
	const nodeOriginal = EventEmitter.defaultMaxListeners;

	afterEach(() => {
		AsyncEventEmitter.defaultMaxListeners = original;
		EventEmitter.defaultMaxListeners = nodeOriginal;
	});

	test('starts at the same value as node', () => {
		expect(AsyncEventEmitter.defaultMaxListeners).toBe(EventEmitter.defaultMaxListeners);
	});

	test('emitters without their own limit follow the default like node, even after creation', () => {
		const results = [AsyncEventEmitter, EventEmitter].map((Emitter) => {
			const untouched = new Emitter();
			const customized = new Emitter().setMaxListeners(3);

			Emitter.defaultMaxListeners = 20;

			return [untouched.getMaxListeners(), customized.getMaxListeners(), new Emitter().getMaxListeners()];
		});

		expect(results[0]).toStrictEqual([20, 3, 20]);
		expect(results[0]).toStrictEqual(results[1]);
	});

	test('the max listeners warning uses the default', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const ee = new AsyncEventEmitter();

		AsyncEventEmitter.defaultMaxListeners = 1;
		ee.on('test', () => {});
		expect(warn).not.toHaveBeenCalled();

		ee.on('test', () => {});
		expect(warn).toHaveBeenCalledOnce();

		warn.mockRestore();
	});

	test.each([-1, Number.NaN])('rejects %s like node', (value) => {
		expect(() => {
			EventEmitter.defaultMaxListeners = value;
		}).toThrow(RangeError);
		expect(() => {
			AsyncEventEmitter.defaultMaxListeners = value;
		}).toThrow(RangeError);
		expect(AsyncEventEmitter.defaultMaxListeners).toBe(original);
	});
});
