import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src/index';

// Expectations are hardcoded from Node 26, since Node 20 does not validate `options`
const invalid = [
	['a string', 'nope', "Received type string ('nope')"],
	['null', null, 'Received null'],
	['an array', [], 'Received an instance of Array'],
	['a number', 1, 'Received type number (1)'],
] as const;

describe('options validation of the static once and on', () => {
	test.each(invalid)('GIVEN %s as options THEN once rejects like Node', async (_, options, received) => {
		await expect(AsyncEventEmitter.once(new AsyncEventEmitter(), 'ping', options as any)).rejects.toMatchObject({
			name: 'TypeError',
			code: 'ERR_INVALID_ARG_TYPE',
			message: `The "options" argument must be of type object. ${received}`,
		});
	});

	test.each(invalid)('GIVEN %s as options THEN on throws synchronously like Node', (_, options, received) => {
		expect(() => AsyncEventEmitter.on(new AsyncEventEmitter(), 'ping', options as any)).toThrowError(
			expect.objectContaining({
				name: 'TypeError',
				code: 'ERR_INVALID_ARG_TYPE',
				message: `The "options" argument must be of type object. ${received}`,
			}),
		);
	});

	test('GIVEN undefined as options THEN once and on accept it', async () => {
		const emitter = new AsyncEventEmitter();
		const promise = AsyncEventEmitter.once(emitter, 'ping', undefined);
		emitter.emit('ping', 1);

		await expect(promise).resolves.toEqual([1]);
		await AsyncEventEmitter.on(emitter, 'ping', undefined).return();
	});
});
