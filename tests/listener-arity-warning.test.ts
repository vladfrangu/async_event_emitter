import { AsyncEventEmitter } from '../src/index';

describe('max listeners warning', () => {
	test('a single listener never warns, whatever its arity', () => {
		const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const ee = new AsyncEventEmitter();
		ee.setMaxListeners(1);

		const listener = (_a: unknown, _b: unknown, _c: unknown) => {};
		ee.on('ping', listener);

		expect(consoleSpy).not.toHaveBeenCalled();
		expect(Object.keys(listener)).toStrictEqual([]);

		ee.on('ping', () => {});

		expect(consoleSpy).toHaveBeenCalledTimes(1);
		expect(consoleSpy.mock.calls[0][0]).toContain('2 ping listeners added');

		consoleSpy.mockRestore();
	});
});
