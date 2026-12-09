import { describe, expect, test } from 'vitest';
import { AsyncEventEmitter } from '../src';

const trailers = (stack: string | undefined) => stack?.match(/Emitted 'error' event/g)?.length ?? 0;

function emitUnhandled(emitter: AsyncEventEmitter, error: Error) {
	expect(() => emitter.emit('error', error)).toThrow(error);
}

describe('unhandled error stack', () => {
	test('emitting the same error twice appends a single trailer', () => {
		const emitter = new AsyncEventEmitter();
		const error = new Error('boom');
		const original = error.stack!;

		emitUnhandled(emitter, error);
		emitUnhandled(emitter, error);

		expect(error.stack!.startsWith(`${original}\nEmitted 'error' event`)).toBe(true);
		expect(trailers(error.stack)).toBe(1);
	});

	test('re-emitting after the stack was read rebuilds the trailer from the original stack', () => {
		class Custom extends AsyncEventEmitter {}
		const error = new Error('boom');

		emitUnhandled(new AsyncEventEmitter(), error);
		expect(trailers(error.stack)).toBe(1);

		emitUnhandled(new Custom(), error);
		expect(error.stack).toContain("Emitted 'error' event on Custom instance at:");
		expect(trailers(error.stack)).toBe(1);
	});

	test('the stack stays assignable after an unhandled emit', () => {
		const error = new Error('boom');
		emitUnhandled(new AsyncEventEmitter(), error);

		error.stack = 'replaced';
		expect(error.stack).toBe('replaced');
		expect(Object.getOwnPropertyDescriptor(error, 'stack')).toHaveProperty('value', 'replaced');
	});

	test('a frozen error is thrown untouched', () => {
		const error = Object.freeze(new Error('boom'));
		const original = error.stack;

		emitUnhandled(new AsyncEventEmitter(), error);
		expect(error.stack).toBe(original);
	});
});
