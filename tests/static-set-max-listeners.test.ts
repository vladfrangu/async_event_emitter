import { EventEmitter } from 'node:events';
import { AsyncEventEmitter } from '../src';

describe('AsyncEventEmitter.setMaxListeners', () => {
	const original = AsyncEventEmitter.defaultMaxListeners;
	const nodeOriginal = EventEmitter.defaultMaxListeners;

	afterEach(() => {
		AsyncEventEmitter.defaultMaxListeners = original;
		EventEmitter.defaultMaxListeners = nodeOriginal;
	});

	test('sets the limit on every given emitter and leaves the default alone, like node', () => {
		const emitters = [new AsyncEventEmitter(), new AsyncEventEmitter()];
		const nodeEmitters = [new EventEmitter(), new EventEmitter()];

		AsyncEventEmitter.setMaxListeners(5, ...emitters);
		EventEmitter.setMaxListeners(5, ...nodeEmitters);

		expect(emitters.map((emitter) => emitter.getMaxListeners())).toEqual(
			nodeEmitters.map((emitter) => emitter.getMaxListeners()),
		);
		expect(AsyncEventEmitter.defaultMaxListeners).toBe(EventEmitter.defaultMaxListeners);
	});

	test('sets the default when no emitters are given, like node', () => {
		AsyncEventEmitter.setMaxListeners(42);
		EventEmitter.setMaxListeners(42);

		expect(AsyncEventEmitter.defaultMaxListeners).toBe(EventEmitter.defaultMaxListeners);
		expect(new AsyncEventEmitter().getMaxListeners()).toBe(new EventEmitter().getMaxListeners());
	});

	test.each([-1, Number.NaN, '5'])('rejects %p before touching any emitter, like node', (value) => {
		const emitter = new AsyncEventEmitter();
		const nodeEmitter = new EventEmitter();

		expect(() => EventEmitter.setMaxListeners(value as number, nodeEmitter)).toThrow();
		expect(() => AsyncEventEmitter.setMaxListeners(value as number, emitter)).toThrow(
			typeof value === 'number' ? RangeError : TypeError,
		);
		expect(emitter.getMaxListeners()).toBe(nodeEmitter.getMaxListeners());
	});

	// Node accepts EventTargets here; this package cannot enforce a limit on them
	test('throws a TypeError for an EventTarget', () => {
		// @ts-expect-error EventTargets are not accepted
		expect(() => AsyncEventEmitter.setMaxListeners(5, new EventTarget())).toThrow(TypeError);
	});
});
