/* eslint-disable @typescript-eslint/ban-types */
/* eslint-disable @typescript-eslint/dot-notation */
import { inspect } from 'node-inspect-extracted';
import { FixedQueue } from './FixedQueue';

// Inspired from https://github.com/nodejs/node/blob/v26.15.0/lib/internal/errors.js
const kTypes = ['string', 'function', 'number', 'object', 'Function', 'Object', 'boolean', 'bigint', 'symbol'];
const classRegExp = /^(?:[A-Z][\da-z]*)+$/;

function formatList(list: string[]) {
	if (list.length < 3) {
		return list.join(' or ');
	}

	return `${list.slice(0, -1).join(', ')}, or ${list[list.length - 1]}`;
}

function determineSpecificType(value: unknown) {
	if (value === null || value === undefined) {
		return String(value);
	}

	if (typeof value === 'function') {
		return `function ${value.name}`;
	}

	if (typeof value === 'object') {
		const name: unknown = value.constructor?.name;
		return typeof name === 'string' && name !== '' ? `an instance of ${name}` : inspect(value, { depth: -1 });
	}

	if (typeof value === 'string') {
		const truncated = value.length > 28 ? `${value.slice(0, 25)}...` : value;
		return `type string (${truncated.includes("'") ? JSON.stringify(truncated) : `'${truncated}'`})`;
	}

	return `type ${typeof value} (${inspect(value)})`;
}

function invalidArgTypeMessage(name: string, expected: string[] | string, actual: unknown) {
	const types: string[] = [];
	const instances: string[] = [];
	const other: string[] = [];

	for (const value of Array.isArray(expected) ? expected : [expected]) {
		if (kTypes.includes(value)) {
			types.push(value.toLowerCase());
		} else if (classRegExp.test(value)) {
			instances.push(value);
		} else {
			other.push(value);
		}
	}

	// Outline the difference between plain objects and the allowed instances
	if (instances.length > 0 && types.includes('object')) {
		types.splice(types.indexOf('object'), 1);
		instances.push('Object');
	}

	const parts: string[] = [];
	if (types.length > 0) {
		parts.push(`${types.length > 1 ? 'one of type' : 'of type'} ${formatList(types)}`);
	}

	if (instances.length > 0) {
		parts.push(`an instance of ${formatList(instances)}`);
	}

	if (other.length > 1) {
		parts.push(`one of ${formatList(other)}`);
	} else if (other.length === 1) {
		parts.push(`${other[0].toLowerCase() === other[0] ? '' : 'an '}${other[0]}`);
	}

	const subject = name.endsWith(' argument') ? name : `"${name}" ${name.includes('.') ? 'property' : 'argument'}`;

	return `The ${subject} must be ${parts.join(' or ')}. Received ${determineSpecificType(actual)}`;
}

function addNumericalSeparator(value: string) {
	let res = '';
	let i = value.length;
	const start = value.startsWith('-') ? 1 : 0;
	for (; i >= start + 4; i -= 3) {
		res = `_${value.slice(i - 3, i)}${res}`;
	}

	return `${value.slice(0, i)}${res}`;
}

function outOfRangeMessage(name: string, range: string, input: unknown) {
	let received: string;
	if (Number.isInteger(input) && Math.abs(input as number) > 2 ** 32) {
		received = addNumericalSeparator(String(input));
	} else if (typeof input === 'bigint') {
		received = input > 2n ** 32n || input < -(2n ** 32n) ? addNumericalSeparator(String(input)) : String(input);
		received += 'n';
	} else {
		received = inspect(input);
	}

	return `The value of "${name}" is out of range. It must be ${range}. Received ${received}`;
}

// The messages default to Node's; pass `message` to override them
class InvalidArgTypeError extends TypeError {
	public readonly code = 'ERR_INVALID_ARG_TYPE';

	public constructor(
		name: string,
		expected: string[] | string,
		actual: unknown,
		message = invalidArgTypeMessage(name, expected, actual),
	) {
		super(message);
	}
}

class OutOfRangeError extends RangeError {
	public readonly code = 'ERR_OUT_OF_RANGE';

	public constructor(name: string, range: string, input: unknown, message = outOfRangeMessage(name, range, input)) {
		super(message);
	}
}

class UnhandledError extends Error {
	public readonly code = 'ERR_UNHANDLED_ERROR';

	/**
	 * The value that was emitted as the `'error'` event
	 */
	public context: unknown;

	public constructor(
		stringifiedError?: string,
		message = stringifiedError === undefined ? 'Unhandled error.' : `Unhandled error. (${stringifiedError})`,
	) {
		super(message);
	}
}

function validateListener(input: unknown): asserts input is (...args: unknown[]) => void {
	if (typeof input !== 'function') {
		throw new InvalidArgTypeError(
			'listener',
			'function',
			input,
			`The listener argument must be a function. Received ${typeof input}`,
		);
	}
}

function validateNumber(input: unknown, name: string, min: number): asserts input is number {
	if (typeof input !== 'number') {
		throw new InvalidArgTypeError(name, 'number', input);
	}

	if (input < min || Number.isNaN(input)) {
		throw new OutOfRangeError(name, `>= ${min}`, input);
	}
}

function validateObject(input: unknown, name: string): asserts input is object {
	if (input === null || typeof input !== 'object' || Array.isArray(input)) {
		throw new InvalidArgTypeError(name, 'Object', input);
	}
}

function validateAbortSignal(input: unknown): asserts input is AbortSignal | undefined {
	// Duck-typed like Node, so polyfilled and cross-realm signals pass
	if (input !== undefined && (input === null || typeof input !== 'object' || !('aborted' in input))) {
		throw new InvalidArgTypeError('options.signal', 'AbortSignal', input);
	}
}

function validateWatermark(input: unknown, name: string): asserts input is number {
	if (typeof input !== 'number') {
		throw new InvalidArgTypeError(name, 'number', input);
	}

	if (!Number.isInteger(input)) {
		throw new OutOfRangeError(name, 'an integer', input);
	}

	if (input < 1 || input > Number.MAX_SAFE_INTEGER) {
		throw new OutOfRangeError(name, `>= 1 && <= ${Number.MAX_SAFE_INTEGER}`, input);
	}
}

// Inspired from https://github.com/nodejs/node/blob/42ad967d68137df1a80a877e7b5ad56403fc157f/lib/internal/util.js#L397
function spliceOne(list: unknown[], index: number) {
	for (; index + 1 < list.length; index++) {
		list[index] = list[index + 1];
	}

	list.pop();
}

// Inspired from https://github.com/nodejs/node/blob/42ad967d68137df1a80a877e7b5ad56403fc157f/lib/events.js#L889
function arrayClone<T extends unknown[]>(arr: T): T {
	// At least since V8 8.3, this implementation is faster than the previous
	// which always used a simple for-loop
	switch (arr.length) {
		case 2:
			return [arr[0], arr[1]] as T;
		case 3:
			return [arr[0], arr[1], arr[2]] as T;
		case 4:
			return [arr[0], arr[1], arr[2], arr[3]] as T;
		case 5:
			return [arr[0], arr[1], arr[2], arr[3], arr[4]] as T;
		case 6:
			return [arr[0], arr[1], arr[2], arr[3], arr[4], arr[5]] as T;
	}

	return arr.slice() as T;
}

// Inspired from https://github.com/nodejs/node/blob/42ad967d68137df1a80a877e7b5ad56403fc157f/lib/events.js#L427-L475
function identicalSequenceRange(a: unknown[], b: unknown[]): [number, number] {
	for (let i = 0; i < a.length - 3; i++) {
		// Find the first entry of b that matches the current entry of a.
		const pos = b.indexOf(a[i]);
		if (pos !== -1) {
			const rest = b.length - pos;
			if (rest > 3) {
				let len = 1;
				const maxLen = Math.min(a.length - i, rest);
				// Count the number of consecutive entries.
				while (maxLen > len && a[i + len] === b[pos + len]) {
					len++;
				}
				if (len > 3) {
					return [len, i];
				}
			}
		}
	}

	return [0, 0];
}

function enhanceStackTrace(this: AsyncEventEmitter<any>, stack: string, own: Error) {
	let ctorInfo = '';
	try {
		const { name } = this.constructor;
		if (name !== 'AsyncEventEmitter') ctorInfo = ` on ${name} instance`;
	} catch {
		// Continue regardless of error.
	}
	const sep = `\nEmitted 'error' event${ctorInfo} at:\n`;

	const errStack = stack.split('\n').slice(1);
	const ownStack = own.stack!.split('\n').slice(1);

	const { 0: len, 1: off } = identicalSequenceRange(ownStack, errStack);
	if (len > 0) {
		ownStack.splice(off + 1, len - 2, '    [... lines matching original stack trace ...]');
	}

	return stack + sep + ownStack.join('\n');
}

interface StackState {
	emitter: AsyncEventEmitter<any>;
	enhanced?: string;
	get: () => unknown;
	original: () => unknown;
	own: Error;
}

const stackStates = new WeakMap<Error, StackState>();

// Node enhances the stack only when the error goes uncaught. That hook is internal to Node,
// so the trailer is built the first time `stack` is read instead.
function deferStackEnhancement(emitter: AsyncEventEmitter<any>, err: Error, own: Error) {
	const previous = stackStates.get(err);
	const descriptor = Object.getOwnPropertyDescriptor(err, 'stack');

	// Emitted again before anyone read the stack: the latest emit wins
	if (previous && descriptor?.get === previous.get) {
		previous.emitter = emitter;
		previous.own = own;
		return;
	}

	let original: () => unknown;
	if (previous?.enhanced !== undefined && descriptor?.value === previous.enhanced) {
		// Already enhanced by an earlier emit: start over from the original stack
		({ original } = previous);
	} else if (descriptor?.get) {
		// Recent V8 exposes `stack` as an own accessor, which keeps the original stack unformatted
		original = descriptor.get.bind(err);
	} else {
		const { stack } = err;
		original = () => stack;
	}

	const define = (value: unknown) =>
		Object.defineProperty(err, 'stack', { value, writable: true, configurable: true });

	const state: StackState = {
		emitter,
		own,
		original,
		get: () => {
			let stack = original();
			if (typeof stack === 'string') {
				try {
					state.enhanced = enhanceStackTrace.call(state.emitter, stack, state.own);
					stack = state.enhanced;
				} catch {
					// Continue regardless of error
				}
			}

			define(stack);
			return stack;
		},
	};

	Object.defineProperty(err, 'stack', { get: state.get, set: define, configurable: true });
	stackStates.set(err, state);
}

interface InternalEventMap extends Array<Listener> {
	/**
	 * Number of `emit` calls currently iterating this array
	 */
	_emitting: number;
	_hasWarnedAboutMaxListeners?: boolean;
}

// Inspired from https://github.com/nodejs/node/blob/v26.15.0/lib/events.js#L907
function ensureMutableListenerArray(
	events: Record<PropertyKey, Listener | InternalEventMap>,
	eventName: PropertyKey,
	handlers: InternalEventMap,
): InternalEventMap {
	if (handlers._emitting === 0) {
		return handlers;
	}

	// A running emit is iterating this array, so mutate a copy instead
	const copy = arrayClone(handlers);
	copy._emitting = 0;
	if (handlers._hasWarnedAboutMaxListeners) {
		copy._hasWarnedAboutMaxListeners = true;
	}

	events[eventName] = copy;

	return copy;
}

type InternalGetAsyncEventEmitterEventParameters<
	EE extends AsyncEventEmitter<any>,
	EventName extends PropertyKey,
	Events extends Record<PropertyKey, unknown[]> = EE extends AsyncEventEmitter<infer Events> ? Events
	:	Record<PropertyKey, unknown[]>,
> =
	EventName extends keyof AsyncEventEmitterPredefinedEvents ?
		EventName extends keyof Events ?
			AsyncEventEmitterPredefinedEvents[EventName] | (Events & Record<PropertyKey, unknown[]>)[EventName]
		:	AsyncEventEmitterPredefinedEvents[EventName]
	: EventName extends keyof Events ? (Events & Record<PropertyKey, unknown[]>)[EventName]
	: any[];

export type GetAsyncEventEmitterEventParameters<
	EE extends AsyncEventEmitter<any>,
	EventName extends PropertyKey | keyof AsyncEventEmitterPredefinedEvents,
> = InternalGetAsyncEventEmitterEventParameters<EE, EventName>;

type InternalAsyncEventEmitterInternalListenerForEvent<
	EE extends AsyncEventEmitter<any>,
	EventName extends PropertyKey,
	Events extends Record<PropertyKey, unknown[]> = EE extends AsyncEventEmitter<infer Events> ? Events
	:	Record<PropertyKey, unknown[]>,
> =
	EventName extends keyof AsyncEventEmitterPredefinedEvents ?
		EventName extends keyof Events ?
			Listener<
				AsyncEventEmitterPredefinedEvents[EventName] | (Events & Record<PropertyKey, unknown[]>)[EventName]
			>
		:	Listener<AsyncEventEmitterPredefinedEvents[EventName]>
	: EventName extends keyof Events ? Listener<(Events & Record<PropertyKey, unknown[]>)[EventName]>
	: Listener<any[]>;

export type AsyncEventEmitterInternalListenerForEvent<
	EE extends AsyncEventEmitter<any>,
	EventName extends PropertyKey | keyof AsyncEventEmitterPredefinedEvents,
> = InternalAsyncEventEmitterInternalListenerForEvent<EE, EventName>;

export type AsyncEventEmitterListenerForEvent<
	EE extends AsyncEventEmitter<any>,
	EventName extends PropertyKey | keyof AsyncEventEmitterPredefinedEvents,
> = Exclude<AsyncEventEmitterInternalListenerForEvent<EE, EventName>['listener'], undefined>;

const brandSymbol = Symbol.for('async-event-emitter.ts-brand');

const kCapturePromiseRejections = Symbol.for('async-event-emitter.ts-capture-promise-rejections');

let defaultMaxListeners = 10;

// Registry symbol, so duplicate copies of the package (CJS + ESM) share it. Node's own symbol is not shareable.
const kErrorMonitor: unique symbol = Symbol.for('async-event-emitter.ts-error-monitor');

const kRejection = Symbol.for('nodejs.rejection');

let defaultCaptureRejections = true;

export interface AsyncEventEmitterOptions {
	/**
	 * Whether rejections from async listeners are caught and routed to the {@link AsyncEventEmitter.captureRejectionSymbol} method,
	 * or to the `error` event when the emitter has no such method.
	 * When `false`, returned promises are left untouched, so {@link AsyncEventEmitter.waitForAllListenersToComplete} does not track them.
	 *
	 * @default AsyncEventEmitter.captureRejections
	 */
	captureRejections?: boolean | undefined;
}

export class AsyncEventEmitter<Events extends {} = {}> {
	/**
	 * The default `captureRejections` value for new emitters. Unlike Node.js, this defaults to `true`.
	 */
	public static get captureRejections(): boolean {
		return defaultCaptureRejections;
	}

	public static set captureRejections(value: boolean) {
		validateBoolean(value, 'AsyncEventEmitter.captureRejections');
		defaultCaptureRejections = value;
	}

	/**
	 * This field doesn't actually exist, it's just a way to make TS properly infer the events from classes that extend AsyncEventEmitter
	 */
	protected readonly [brandSymbol]!: Events;

	private _events: Record<string | symbol, Listener | InternalEventMap> = {
		__proto__: null,
	} as Record<keyof Events | keyof AsyncEventEmitterPredefinedEvents, Listener | InternalEventMap>;

	private _eventsCount = 0;
	private _maxListeners?: number;
	private _internalPromiseMap: Map<string, Promise<void>> = new Map();
	private _wrapperId = 0n;

	private [kCapturePromiseRejections]: boolean;

	public constructor(options?: AsyncEventEmitterOptions) {
		const capture = options?.captureRejections;

		if (capture === undefined) {
			this[kCapturePromiseRejections] = defaultCaptureRejections;
		} else {
			validateBoolean(capture, 'options.captureRejections');
			this[kCapturePromiseRejections] = capture;
		}
	}

	/**
	 * When defined and `captureRejections` is on, called with a listener's rejection instead of emitting `error`.
	 */
	public [kRejection]?(error: unknown, eventName: string | symbol, ...args: any[]): void;

	public addListener<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public addListener<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public addListener<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this {
		validateListener(listener);

		const wrapped = this._wrapListener(eventName, listener, false);

		this._addListener(eventName, wrapped, false);

		return this;
	}

	public once<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public once<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public once<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this {
		validateListener(listener);

		// Registers through `on`, like Node, so subclass overrides see it
		this.on(eventName, this._wrapListener(eventName, listener, true) as typeof listener);

		return this;
	}

	public removeListener<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public removeListener<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public removeListener<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this {
		validateListener(listener);

		const events = this._events;
		let eventList = events[eventName];

		if (eventList === undefined) {
			return this;
		}

		if (eventList === listener || (eventList as Listener).listener === listener) {
			if (--this._eventsCount === 0) {
				this._events = { __proto__: null } as Record<
					keyof Events | keyof AsyncEventEmitterPredefinedEvents,
					Listener | InternalEventMap
				>;
			} else {
				delete events[eventName];
				if (events.removeListener) {
					this.emit(
						'removeListener',
						eventName as string,
						((eventList as Listener).listener ?? eventList) as (...args: any[]) => void,
					);
				}
			}
		} else if (typeof eventList !== 'function') {
			eventList = ensureMutableListenerArray(events, eventName, eventList);
			let position = -1;

			for (let i = eventList.length - 1; i >= 0; i--) {
				if (eventList[i] === listener || (eventList[i] as Listener).listener === listener) {
					position = i;
					break;
				}
			}

			if (position < 0) {
				return this;
			}

			if (position === 0) {
				eventList.shift();
			} else {
				spliceOne(eventList, position);
			}

			if (eventList.length === 0) {
				delete events[eventName];
				--this._eventsCount;
			} else if (eventList.length === 1) {
				[events[eventName]] = eventList;
			}

			if (events.removeListener !== undefined) {
				this.emit('removeListener', eventName, listener);
			}
		}

		return this;
	}

	public removeAllListeners<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(event: K): this;

	public removeAllListeners<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		event?: K | undefined,
	): this;

	public removeAllListeners(event: string | symbol): this;

	public removeAllListeners(event?: string | symbol | undefined): this;

	public removeAllListeners(event: string | symbol): this {
		const events = this._events;
		// Like Node, only a call with no arguments removes everything, an explicit undefined is an event name
		const removeAll = arguments.length === 0;

		// Not listening for removeListener, no need to emit
		if (events.removeListener === undefined) {
			if (removeAll) {
				this._events = { __proto__: null } as Record<
					keyof Events | keyof AsyncEventEmitterPredefinedEvents,
					InternalEventMap
				>;
				this._eventsCount = 0;
			} else if (events[event] !== undefined) {
				if (--this._eventsCount === 0) {
					this._events = { __proto__: null } as Record<
						keyof Events | keyof AsyncEventEmitterPredefinedEvents,
						InternalEventMap
					>;
				} else {
					delete events[event];
				}
			}

			return this;
		}

		// Emit removeListener for all listeners on all events
		if (removeAll) {
			for (const key of Reflect.ownKeys(events) as (keyof Events | keyof AsyncEventEmitterPredefinedEvents)[]) {
				if (key === 'removeListener') {
					continue;
				}
				this.removeAllListeners(key);
			}

			this.removeAllListeners('removeListener');
			this._events = { __proto__: null } as Record<
				keyof Events | keyof AsyncEventEmitterPredefinedEvents,
				InternalEventMap
			>;
			this._eventsCount = 0;

			return this;
		}

		const listeners = events[event];

		if (typeof listeners === 'function') {
			this.removeListener(event, listeners as any);
		} else if (listeners !== undefined) {
			// LIFO order
			for (let i = listeners.length - 1; i >= 0; i--) {
				this.removeListener(event, listeners[i] as any);
			}
		}

		return this;
	}

	public setMaxListeners(n: number): this {
		validateNumber(n, 'setMaxListeners', 0);

		this._maxListeners = n;

		return this;
	}

	public getMaxListeners(): number {
		return this._maxListeners ?? defaultMaxListeners;
	}

	public listeners<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
	): AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>[];

	public listeners<K extends string | symbol>(
		eventName: K,
	): AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>[];

	public listeners<K extends string | symbol>(
		eventName: K,
	): AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>[] {
		const eventList = this._events[eventName];

		if (eventList === undefined) {
			return [];
		}

		if (typeof eventList === 'function') {
			return [eventList.listener ?? eventList] as AsyncEventEmitterListenerForEvent<
				AsyncEventEmitter<Events>,
				K
			>[];
		}

		const ret = arrayClone(eventList) as AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>[];

		for (let i = 0; i < ret.length; ++i) {
			const orig = (ret[i] as Listener).listener;
			if (typeof orig === 'function') {
				ret[i] = orig as AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>;
			}
		}

		return ret;
	}

	public rawListeners<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
	): AsyncEventEmitterInternalListenerForEvent<AsyncEventEmitter<Events>, K>[];

	public rawListeners<K extends string | symbol>(
		eventName: K,
	): AsyncEventEmitterInternalListenerForEvent<AsyncEventEmitter<Events>, K>[];

	public rawListeners<K extends string | symbol>(
		eventName: K,
	): AsyncEventEmitterInternalListenerForEvent<AsyncEventEmitter<Events>, K>[] {
		const eventList = this._events[eventName];

		if (eventList === undefined) {
			return [];
		}

		if (typeof eventList === 'function') {
			return [eventList] as AsyncEventEmitterInternalListenerForEvent<AsyncEventEmitter<Events>, K>[];
		}

		return arrayClone(eventList) as AsyncEventEmitterInternalListenerForEvent<AsyncEventEmitter<Events>, K>[];
	}

	public emit<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		...args: GetAsyncEventEmitterEventParameters<AsyncEventEmitter<Events>, K>
	): boolean;

	public emit<K extends string | symbol>(
		eventName: K,
		...args: GetAsyncEventEmitterEventParameters<AsyncEventEmitter<Events>, K>
	): boolean;

	public emit<K extends string | symbol>(
		eventName: K,
		...args: GetAsyncEventEmitterEventParameters<AsyncEventEmitter<Events>, K>
	): boolean {
		let doError = eventName === 'error';

		const events = this._events;
		if (events !== undefined) {
			if (doError && events[kErrorMonitor] !== undefined) {
				(this as AsyncEventEmitter<any>).emit(kErrorMonitor, ...args);
			}

			doError = doError && events.error === undefined;
		} else if (!doError) {
			return false;
		}

		if (doError) {
			let er: unknown;

			if (args.length > 0) {
				// eslint-disable-next-line prefer-destructuring
				er = args[0];
			}

			if (er instanceof Error) {
				try {
					const capture = {};
					// eslint-disable-next-line @typescript-eslint/unbound-method
					Error.captureStackTrace(capture, AsyncEventEmitter.prototype.emit);
					deferStackEnhancement(this, er, capture as Error);
				} catch {
					// Continue regardless of error
				}

				throw er; // Unhandled 'error' event
			}

			let stringifiedError: string;
			try {
				stringifiedError = inspect(er);
			} catch {
				stringifiedError = String(er);
			}

			// Give some error to user
			const err = new UnhandledError(stringifiedError);
			err.context = er;

			throw err; // Unhandled 'error' event
		}

		const handlers = events[eventName];

		if (handlers === undefined) {
			return false;
		}

		if (typeof handlers === 'function') {
			const result = handlers.apply(this, args);

			if (result !== undefined && result !== null) {
				handleMaybeAsync(this, result, eventName, args);
			}
		} else {
			// on/removeListener copy the array while this is above 0, so it is safe to iterate it directly
			const len = handlers.length;
			handlers._emitting++;
			try {
				for (let i = 0; i < len; ++i) {
					// We call all listeners regardless of the result, as we already handle possible error emits in the wrapped func
					const result = handlers[i].apply(this, args);

					if (result !== undefined && result !== null) {
						handleMaybeAsync(this, result, eventName, args);
					}
				}
			} finally {
				handlers._emitting--;
			}
		}

		return true;
	}

	public listenerCount<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		listener?: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): number;

	public listenerCount(eventName: string | symbol, listener?: (...args: any[]) => void): number;

	public listenerCount(eventName: string | symbol, listener?: (...args: any[]) => void): number {
		const events = this._events;

		if (events === undefined) {
			return 0;
		}

		const eventListeners = events[eventName];

		if (eventListeners === undefined) {
			return 0;
		}

		const list = typeof eventListeners === 'function' ? [eventListeners] : eventListeners;

		if (listener === undefined || listener === null) {
			return list.length;
		}

		let matching = 0;

		for (const registered of list) {
			if (registered === listener || registered.listener === listener) {
				matching++;
			}
		}

		return matching;
	}

	public prependListener<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public prependListener<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public prependListener<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this {
		validateListener(listener);

		const wrapped = this._wrapListener(eventName, listener, false);

		this._addListener(eventName, wrapped, true);

		return this;
	}

	public prependOnceListener<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public prependOnceListener<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	public prependOnceListener<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this {
		validateListener(listener);

		this.prependListener(eventName, this._wrapListener(eventName, listener, true) as typeof listener);

		return this;
	}

	public eventNames(): (string | symbol)[] & (keyof AsyncEventEmitterPredefinedEvents)[] & (keyof Events)[] {
		return this._eventsCount > 0 ?
				(Reflect.ownKeys(this._events) as (string | symbol)[] &
					(keyof AsyncEventEmitterPredefinedEvents)[] &
					(keyof Events)[])
			:	[];
	}

	public async waitForAllListenersToComplete() {
		const promises = [...this._internalPromiseMap.values()];

		if (promises.length === 0) {
			return false;
		}

		await Promise.all(promises);

		return true;
	}

	private _addListener(eventName: PropertyKey, wrappedListener: Listener, prepend: boolean) {
		// Emit newListener first in the event someone is listening for it
		if (this._events.newListener !== undefined) {
			// Thanks TypeScript for the cast... now with more what the fuck
			this.emit(
				'newListener',
				eventName as string | symbol,
				((wrappedListener as Listener).listener ?? wrappedListener) as (...args: any[]) => void,
			);
		}

		let existing = this._events[eventName];

		if (existing === undefined) {
			// eslint-disable-next-line no-multi-assign
			existing = this._events[eventName] = wrappedListener;
			++this._eventsCount;
		} else if (typeof existing === 'function') {
			// Adding the second element, need to change to array.
			const list = (prepend ? [wrappedListener, existing] : [existing, wrappedListener]) as InternalEventMap;
			list._emitting = 0;
			// eslint-disable-next-line no-multi-assign
			existing = this._events[eventName] = list;
			// If we've already got an array, just append.
		} else {
			existing = ensureMutableListenerArray(this._events, eventName, existing);
			if (prepend) {
				existing.unshift(wrappedListener);
			} else {
				existing.push(wrappedListener);
			}
		}

		// A lone listener is stored as a function, whose length is its arity
		if (typeof existing === 'function') {
			return;
		}

		const existingWarnedAboutMaxListeners = Reflect.get(existing, '_hasWarnedAboutMaxListeners') as boolean;

		const maxListeners = this._maxListeners ?? defaultMaxListeners;

		if (maxListeners > 0 && existing.length > maxListeners && !existingWarnedAboutMaxListeners) {
			Reflect.set(existing, '_hasWarnedAboutMaxListeners', true);
			const warningMessage = [
				`Possible AsyncEventEmitter memory leak detected. ${existing.length} ${String(
					eventName,
				)} listeners added to ${this.constructor.name}.`,
				`Use emitter.setMaxListeners() to increase the limit.`,
			].join(' ');
			console.warn(warningMessage);
		}
	}

	private _wrapListener(eventName: PropertyKey, listener: (...args: any[]) => void, once: boolean): Listener {
		if (!once) {
			return listener as Listener;
		}

		const state = {
			fired: false,
			wrapFn: undefined!,
			eventEmitter: this,
			eventName,
			listener,
		} as WrappedOnceState<any[]>;

		const aliased = onceWrapper<any[]>;

		const wrapped = aliased.bind(state) as Listener<any[]>;
		wrapped.listener = listener as Listener<any[]>;
		state.wrapFn = wrapped;

		return wrapped as Listener;
	}

	/**
	 * The max listeners limit of every emitter that hasn't called `setMaxListeners`
	 */
	public static get defaultMaxListeners(): number {
		return defaultMaxListeners;
	}

	public static set defaultMaxListeners(n: number) {
		validateNumber(n, 'defaultMaxListeners', 0);
		defaultMaxListeners = n;
	}

	/**
	 * Listeners for this event see every `'error'` emit before the regular `'error'` listeners run.
	 * They do not count as error handlers, so an `'error'` emit without a regular listener still throws.
	 */
	public static readonly errorMonitor: typeof kErrorMonitor = kErrorMonitor;

	/**
	 * `Symbol.for('nodejs.rejection')`, the same symbol Node.js uses.
	 */
	public static readonly captureRejectionSymbol: typeof kRejection = kRejection;

	/**
	 * Sets the max listeners limit on every given emitter, or the default limit when no emitters are given.
	 * Unlike Node.js, `EventTarget`s are not supported and throw a `TypeError`
	 */
	public static setMaxListeners(
		n: number = defaultMaxListeners,
		...emitters: { setMaxListeners(n: number): unknown }[]
	): void {
		validateNumber(n, 'setMaxListeners', 0);

		if (emitters.length === 0) {
			defaultMaxListeners = n;
			return;
		}

		for (const emitter of emitters) {
			if (typeof emitter?.setMaxListeners !== 'function') {
				throw new InvalidArgTypeError(
					'eventTargets',
					'EventEmitter',
					emitter,
					`Expected every target of "setMaxListeners" to be an emitter with a "setMaxListeners" method. EventTargets are not supported`,
				);
			}

			emitter.setMaxListeners(n);
		}
	}

	/**
	 * Returns the max listeners limit of an emitter.
	 * Unlike Node.js, `EventTarget`s are not supported, as they have no such limit outside of Node.js
	 */
	public static getMaxListeners(emitter: { getMaxListeners(): number }): number {
		if (typeof emitter?.getMaxListeners !== 'function') {
			throw new InvalidArgTypeError(
				'emitter',
				'EventEmitter',
				emitter,
				'The "emitter" argument must be an event emitter with a "getMaxListeners" method',
			);
		}

		return emitter.getMaxListeners();
	}

	public static listenerCount<
		EventMap extends {},
		EventName extends PropertyKey = keyof EventMap | keyof AsyncEventEmitterPredefinedEvents,
	>(emitter: AsyncEventEmitter<EventMap>, eventName: EventName | keyof AsyncEventEmitterPredefinedEvents): number;

	public static listenerCount(emitter: AsyncEventEmitter<any>, eventName: string | symbol): number;

	public static listenerCount(emitter: AsyncEventEmitter<any>, eventName: string | symbol) {
		return emitter.listenerCount(eventName);
	}

	public static getEventListeners<
		EventMap extends {},
		EventName extends keyof EventMap | keyof AsyncEventEmitterPredefinedEvents,
	>(
		emitter: AsyncEventEmitter<EventMap>,
		eventName: EventName,
	): AsyncEventEmitterListenerForEvent<AsyncEventEmitter<EventMap>, EventName>[];

	public static getEventListeners<EventMap extends {}, EventName extends string | symbol>(
		emitter: AsyncEventEmitter<EventMap>,
		eventName: EventName,
	): AsyncEventEmitterListenerForEvent<AsyncEventEmitter<EventMap>, EventName>[];

	public static getEventListeners(emitter: AsyncEventEmitter<any>, eventName: string | symbol) {
		// Unlike Node, EventTargets are rejected: their listeners are only reachable through Node internals
		if (typeof emitter?.listeners !== 'function') {
			throw new InvalidArgTypeError(
				'emitter',
				'EventEmitter',
				emitter,
				`The "emitter" argument must be an emitter with a listeners() method. EventTarget is not supported, as its listeners cannot be read. Received ${inspect(emitter)}`,
			);
		}

		return emitter.listeners(eventName);
	}

	public static async once<
		EventMap extends {},
		EventName extends PropertyKey = keyof EventMap | keyof AsyncEventEmitterPredefinedEvents,
	>(
		emitter: AsyncEventEmitter<EventMap>,
		eventName: EventName,
		options?: AbortableMethods,
	): Promise<GetAsyncEventEmitterEventParameters<AsyncEventEmitter<EventMap>, EventName>>;

	public static async once(
		emitter: AsyncEventEmitter<any>,
		eventName: string | symbol,
		options?: AbortableMethods,
	): Promise<any[]>;

	public static async once(emitter: EventTargetLike, eventName: string, options?: AbortableMethods): Promise<any[]>;

	public static async once(
		// Loosely typed so the emitter-only error listener needs no narrowing
		emitter: any,
		eventName: string | symbol,
		options: AbortableMethods = {},
	) {
		validateObject(options, 'options');
		const signal = options?.signal;
		validateAbortSignal(signal);

		if (signal?.aborted) {
			throw new AbortError(undefined, { cause: getReason(signal) });
		}

		return new Promise<any[]>((resolve, reject) => {
			const errorListener = (err: unknown) => {
				emitter.removeListener(eventName, resolver);

				if (signal) {
					eventTargetAgnosticRemoveListener(signal, 'abort', abortListener);
				}

				reject(err);
			};

			const resolver = (...args: any[]) => {
				if (typeof emitter.removeListener === 'function') {
					emitter.removeListener('error', errorListener);
				}

				if (signal) {
					eventTargetAgnosticRemoveListener(signal, 'abort', abortListener);
				}

				resolve(args as any[]);
			};

			if (typeof emitter.once === 'function') {
				emitter.once(eventName, resolver);
				if (eventName !== 'error') {
					emitter.once('error', errorListener);
				}
			} else {
				// An EventTarget has no 'error' semantics, so only the event itself is listened to
				emitter.addEventListener(eventName, resolver, { once: true });
			}

			const abortListener = () => {
				eventTargetAgnosticRemoveListener(emitter, eventName, resolver);
				eventTargetAgnosticRemoveListener(emitter, 'error', errorListener);
				reject(new AbortError(undefined, { cause: getReason(signal) }));
			};

			if (signal) {
				eventTargetAgnosticAddListener(signal, 'abort', abortListener, { once: true });
			}
		});
	}

	public static on<
		EventMap extends {},
		EventName extends PropertyKey = keyof EventMap | keyof AsyncEventEmitterPredefinedEvents,
	>(
		emitter: AsyncEventEmitter<EventMap>,
		eventName: EventName,
		options?: AsyncEventEmitterOnOptions,
	): AsyncEventEmitterOnIterator<GetAsyncEventEmitterEventParameters<AsyncEventEmitter<EventMap>, EventName>>;

	public static on(
		emitter: AsyncEventEmitter<any>,
		eventName: string | symbol,
		options?: AsyncEventEmitterOnOptions,
	): AsyncEventEmitterOnIterator<any[]>;

	public static on(
		emitter: EventTargetLike,
		eventName: string,
		options?: AsyncEventEmitterOnOptions,
	): AsyncEventEmitterOnIterator<any[]>;

	public static on(
		emitter: AsyncEventEmitter<any> | EventTargetLike,
		eventName: string | symbol,
		options: AsyncEventEmitterOnOptions = {},
	): AsyncEventEmitterOnIterator<any[]> {
		validateObject(options, 'options');
		const signal = options?.signal;
		validateAbortSignal(signal);

		if (signal?.aborted) {
			throw new AbortError(undefined, { cause: getReason(signal) });
		}

		const highWaterMark = options?.highWaterMark ?? Number.MAX_SAFE_INTEGER;
		validateWatermark(highWaterMark, 'options.highWaterMark');
		const lowWaterMark = options?.lowWaterMark ?? 1;
		validateWatermark(lowWaterMark, 'options.lowWaterMark');

		// Only emitters that implement pause() and resume() support watermarks, same as Node
		const pausable = emitter as unknown as { pause(): void; resume(): void };

		const unconsumedEvents = new FixedQueue<unknown[]>();
		const unconsumedPromises = new FixedQueue<{
			reject(reason?: unknown): void;
			resolve(value?: unknown): void;
		}>();
		let error: unknown = null;
		let finished = false;
		let paused = false;
		let size = 0;
		const closeEvents = options?.close ?? [];

		const abortListener = () => {
			errorHandler(new AbortError(undefined, { cause: getReason(signal) }));
		};

		const eventHandler = (...args: unknown[]) => {
			const promise = unconsumedPromises.shift();
			if (promise) {
				promise.resolve(createIterResult(args, false));
			} else {
				size++;
				if (!paused && size > highWaterMark) {
					paused = true;
					pausable.pause();
				}

				unconsumedEvents.push(args);
			}
		};

		const closeHandler = () => {
			eventTargetAgnosticRemoveListener(emitter, eventName, eventHandler);
			eventTargetAgnosticRemoveListener(emitter, 'error', errorHandler);
			for (const closeEvent of closeEvents) {
				eventTargetAgnosticRemoveListener(emitter, closeEvent, closeEventHandler);
			}

			if (signal) {
				eventTargetAgnosticRemoveListener(signal, 'abort', abortListener);
			}

			finished = true;
			paused = false;

			const doneResult = createIterResult(undefined, true);
			while (!unconsumedPromises.isEmpty()) {
				unconsumedPromises.shift()!.resolve(doneResult);
			}

			return Promise.resolve(doneResult);
		};

		const closeEventHandler = () => {
			void closeHandler();
		};

		const errorHandler = (err: unknown) => {
			const toError = unconsumedPromises.shift();

			if (toError) {
				toError.reject(err);
			} else {
				error = err;
			}

			void closeHandler();
		};

		const iterator: AsyncEventEmitterOnIterator<any[]> = Object.setPrototypeOf(
			{
				next() {
					// First, we consume all unread events
					const value = unconsumedEvents.shift();
					if (value) {
						size--;
						if (paused && size < lowWaterMark) {
							pausable.resume();
							paused = false;
						}

						return Promise.resolve(createIterResult(value, false));
					}

					// Then we error, if an error happened
					// This happens one time if at all, because after 'error'
					// we stop listening
					if (error) {
						const p = Promise.reject(error);
						// Only the first element errors
						error = null;
						return p;
					}

					// If the iterator is finished, resolve to done
					if (finished) {
						return Promise.resolve(createIterResult(undefined, true));
					}

					// Wait until an event happens
					return new Promise((resolve, reject) => {
						unconsumedPromises.push({ resolve, reject });
					});
				},

				return() {
					return closeHandler();
				},

				throw(err: unknown) {
					if (!err || !(err instanceof Error)) {
						throw new TypeError(
							`Expected Error instance to be thrown in AsyncEventEmitter.AsyncIterator. Got ${err}`,
						);
					}

					errorHandler(err);
				},

				[Symbol.asyncIterator]() {
					return this;
				},

				[kWatermarkData]: {
					get size() {
						return size;
					},
					get low() {
						return lowWaterMark;
					},
					get high() {
						return highWaterMark;
					},
					get isPaused() {
						return paused;
					},
				},
			},
			AsyncIteratorPrototype,
		);

		eventTargetAgnosticAddListener(emitter, eventName, eventHandler);
		// An EventTarget has no 'error' semantics, so only emitters get the listener
		if (eventName !== 'error' && typeof (emitter as AsyncEventEmitter<any>).on === 'function') {
			eventTargetAgnosticAddListener(emitter, 'error', errorHandler);
		}

		for (const closeEvent of closeEvents) {
			eventTargetAgnosticAddListener(emitter, closeEvent, closeEventHandler);
		}

		if (signal) {
			eventTargetAgnosticAddListener(signal, 'abort', abortListener);
		}

		return iterator;
	}
}

// Like Node, `on` and `off` are the same functions as `addListener` and `removeListener`
export interface AsyncEventEmitter<Events extends {} = {}> {
	on<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	on<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	off<K extends keyof Events | keyof AsyncEventEmitterPredefinedEvents>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;

	off<K extends string | symbol>(
		eventName: K,
		listener: AsyncEventEmitterListenerForEvent<AsyncEventEmitter<Events>, K>,
	): this;
}

/* eslint-disable @typescript-eslint/unbound-method */
AsyncEventEmitter.prototype.on = AsyncEventEmitter.prototype.addListener;
AsyncEventEmitter.prototype.off = AsyncEventEmitter.prototype.removeListener;
/* eslint-enable @typescript-eslint/unbound-method */

export interface AsyncEventEmitterPredefinedEvents {
	newListener: [eventName: string | symbol, listener: (...args: any[]) => void];
	removeListener: [eventName: string | symbol, listener: (...args: any[]) => void];
	[kErrorMonitor]: [error: any, ...args: any[]];
}

interface WrappedOnceState<Args extends unknown[] = unknown[]> {
	listener: (...args: Args) => void;
	fired: boolean;
	eventName: string | symbol;
	eventEmitter: AsyncEventEmitter<any>;
	wrapFn: (...args: Args) => void;
}

export interface Listener<Args extends any[] = any[]> {
	(...args: Args): void;
	listener?: (...args: Args) => void;
	// _hasWarnedAboutMaxListeners?: boolean;
}

/**
 * Structural type for a web `EventTarget`, so the package does not depend on DOM or Node typings
 */
export interface EventTargetLike {
	addEventListener(type: string, listener: (...args: any[]) => void, options?: { once?: boolean }): any;
	removeEventListener(type: string, listener: (...args: any[]) => void): any;
}

export interface AbortableMethods {
	signal?: AbortSignal;
}

/**
 * The subset of `EventTarget` the static `on` relies on
 */
export interface EventTargetLike {
	addEventListener(type: string, listener: (...args: any[]) => void, options?: { once?: boolean }): void;
	removeEventListener(type: string, listener: (...args: any[]) => void): void;
}

export interface AsyncEventEmitterOnOptions extends AbortableMethods {
	/**
	 * Names of events that end the iteration
	 */
	close?: readonly (string | symbol)[];
	/**
	 * The emitter's `pause()` is called once more than this many events are buffered.
	 * Only supported on emitters that implement `pause()` and `resume()`.
	 * @default Number.MAX_SAFE_INTEGER
	 */
	highWaterMark?: number;
	/**
	 * The emitter's `resume()` is called once fewer than this many events are buffered.
	 * Only supported on emitters that implement `pause()` and `resume()`.
	 * @default 1
	 */
	lowWaterMark?: number;
}

/**
 * The key under which the iterator returned by {@link AsyncEventEmitter.on} exposes its buffer state.
 * Same symbol as Node's `events.on`.
 */
export const kWatermarkData: unique symbol = Symbol.for('nodejs.watermarkData') as any;

export interface AsyncEventEmitterWatermarkData {
	/** The number of buffered, unread events */
	readonly size: number;
	/** The low watermark */
	readonly low: number;
	/** The high watermark */
	readonly high: number;
	/** Whether the emitter is currently paused by the watermark controller */
	readonly isPaused: boolean;
}

export interface AsyncEventEmitterOnIterator<Value> extends AsyncGenerator<Value, void> {
	readonly [kWatermarkData]: AsyncEventEmitterWatermarkData;
}

// @ts-ignore Not all paths returning is fine just fine:tm:
function onceWrapper<Args extends any[] = any[]>(this: WrappedOnceState<Args>) {
	if (!this.fired) {
		this.eventEmitter.removeListener(this.eventName, this.wrapFn);
		this.fired = true;
		// eslint-disable-next-line @typescript-eslint/dot-notation
		if (arguments.length === 0) {
			// @ts-expect-error Types can be hell
			return this.listener.call(this.eventEmitter);
		}

		// eslint-disable-next-line prefer-rest-params
		return this.listener.apply(this.eventEmitter, arguments as unknown as Args);
	}
}

/**
 * A TypeScript not-compliant way of accessing AbortSignal#reason
 * Because DOM types have it, NodeJS types don't. -w-
 */
function getReason(signal: any) {
	return signal?.reason;
}

function eventTargetAgnosticRemoveListener(
	emitter: any,
	name: PropertyKey,
	listener: (...args: unknown[]) => any,
	flags?: InternalAgnosticFlags,
) {
	if (typeof emitter.off === 'function') {
		emitter.off(name, listener);
	} else if (typeof emitter.removeEventListener === 'function') {
		emitter.removeEventListener(name, listener, flags);
	}
}

function eventTargetAgnosticAddListener(
	emitter: any,
	name: string | symbol,
	listener: (...args: unknown[]) => any,
	flags?: InternalAgnosticFlags,
) {
	if (typeof emitter.on === 'function') {
		if (flags?.once) {
			emitter.once!(name, listener);
		} else {
			emitter.on(name, listener);
		}
	} else if (typeof emitter.addEventListener === 'function') {
		emitter.addEventListener(name, listener, flags);
	}
}

interface InternalAgnosticFlags {
	once?: boolean;
}

// eslint-disable-next-line func-names, @typescript-eslint/no-empty-function
const AsyncIteratorPrototype = Object.getPrototypeOf(Object.getPrototypeOf(async function* () {}).prototype);

function createIterResult(value: unknown, done: boolean) {
	return { value, done };
}

export interface AbortErrorOptions {
	cause?: unknown;
}

export class AbortError extends Error {
	public readonly code = 'ABORT_ERR';
	public override readonly name = 'AbortError';

	public constructor(message = 'The operation was aborted', options: AbortErrorOptions | undefined = undefined) {
		if (options !== undefined && typeof options !== 'object') {
			throw new TypeError(`Failed to create AbortError: options is not an object or undefined`);
		}

		super(message, options);
	}
}

function validateBoolean(value: unknown, name: string): asserts value is boolean {
	if (typeof value !== 'boolean') {
		throw new InvalidArgTypeError(name, 'boolean', value);
	}
}

function handleMaybeAsync(emitter: AsyncEventEmitter<any>, result: any, eventName: string | symbol, args: any[]) {
	if (!emitter[kCapturePromiseRejections]) {
		return;
	}

	try {
		const the = result.then;
		const fin = result.finally;

		let handledPromise = result;

		if (typeof the === 'function') {
			handledPromise = the.call(result, undefined, (error: any) => {
				// Emit on next tick
				emitErrorFromRejectionHandler(emitter, error, eventName, args);
			});
		}

		if (typeof fin === 'function') {
			const promiseId = String(++emitter['_wrapperId']);
			emitter['_internalPromiseMap'].set(promiseId, handledPromise);
			fin.call(handledPromise, function final() {
				emitter['_internalPromiseMap'].delete(promiseId);
			});
		}
	} catch (err) {
		emitter.emit('error', err);
	}
}

function emitErrorFromRejectionHandler(
	emitter: AsyncEventEmitter<any>,
	error: any,
	eventName: string | symbol,
	args: any[],
) {
	// Emit on next tick
	setTimeout(() => {
		if (typeof emitter[kRejection] === 'function') {
			emitter[kRejection](error, eventName, ...args);
			return;
		}

		const previous = emitter[kCapturePromiseRejections];
		try {
			emitter[kCapturePromiseRejections] = false;
			emitter.emit('error', error);
		} finally {
			emitter[kCapturePromiseRejections] = previous;
		}
	}, 0);
}

// The statics never read `this`
// eslint-disable-next-line @typescript-eslint/unbound-method
export const { once, on, listenerCount } = AsyncEventEmitter;
