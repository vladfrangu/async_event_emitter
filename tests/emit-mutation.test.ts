import { EventEmitter } from 'node:events';
import { AsyncEventEmitter } from '../src/index';

type AnyEmitter = AsyncEventEmitter<any> | EventEmitter;
type Scenario = (ee: AnyEmitter, log: string[]) => void;

function run(ee: AnyEmitter, scenario: Scenario) {
	const log: string[] = [];
	scenario(ee, log);
	return log;
}

const scenarios: Record<string, Scenario> = {
	'listener added during emit runs on the next emit': (ee, log) => {
		ee.on('ping', () => {
			log.push('a');
			ee.on('ping', () => log.push('added'));
		});
		ee.on('ping', () => log.push('b'));

		ee.emit('ping');
		log.push('--');
		ee.emit('ping');
	},
	'listener prepended during emit runs on the next emit': (ee, log) => {
		ee.once('ping', () => {
			log.push('a');
			ee.prependListener('ping', () => log.push('prepended'));
		});
		ee.on('ping', () => log.push('b'));

		ee.emit('ping');
		log.push('--');
		ee.emit('ping');
	},
	'listener removed during emit still runs in that emit': (ee, log) => {
		const c = () => log.push('c');
		ee.on('ping', () => {
			log.push('a');
			ee.off('ping', c);
		});
		ee.on('ping', () => log.push('b'));
		ee.on('ping', c);

		ee.emit('ping');
		log.push('--');
		ee.emit('ping');
	},
	'removeAllListeners during emit does not cut the emit short': (ee, log) => {
		ee.on('removeListener', (name) => log.push(`removed ${String(name)}`));
		ee.on('ping', () => {
			log.push('a');
			ee.removeAllListeners('ping');
		});
		ee.on('ping', () => log.push('b'));
		ee.on('ping', () => log.push('c'));

		ee.emit('ping');
		log.push('--');
		log.push(String(ee.emit('ping')));
	},
	'nested emit sees mutations made by the outer emit': (ee, log) => {
		let depth = 0;
		const c = () => log.push(`c${depth}`);

		ee.on('ping', () => {
			log.push(`a${depth}`);
			if (depth === 0) {
				ee.off('ping', c);
				ee.on('ping', () => log.push(`added${depth}`));
				depth++;
				ee.emit('ping');
				depth--;
			} else if (depth === 1) {
				ee.on('ping', () => log.push(`nested-added${depth}`));
			}
		});
		ee.on('ping', () => log.push(`b${depth}`));
		ee.on('ping', c);

		ee.emit('ping');
		log.push('--');
		depth = 2;
		ee.emit('ping');
	},
	'once listeners re-emitting the same event each run once': (ee, log) => {
		ee.once('ping', () => {
			log.push('a');
			ee.emit('ping');
		});
		ee.once('ping', () => log.push('b'));
		ee.on('ping', () => log.push('c'));

		ee.emit('ping');
		log.push('--');
		ee.emit('ping');
	},
};

describe('mutating listeners during emit', () => {
	test.each(Object.entries(scenarios))('%s (matches node:events)', (_, scenario) => {
		const actual = run(new AsyncEventEmitter(), scenario);

		expect(actual).toStrictEqual(run(new EventEmitter(), scenario));
	});

	test('the listener array is only copied while an emit is running', () => {
		const ee = new AsyncEventEmitter();
		const list = () => Reflect.get(ee, '_events').ping as unknown[];

		ee.on('ping', () => {});
		ee.on('ping', () => {});
		const idle = list();

		ee.on('ping', () => {});
		expect(list()).toBe(idle);

		ee.once('ping', () => {
			ee.on('ping', () => {});
			throw new Error('boom');
		});
		expect(() => ee.emit('ping')).toThrow('boom');

		// The throwing emit must not leave its array marked as emitting
		const afterThrow = list();
		expect(afterThrow).not.toBe(idle);
		ee.on('ping', () => {});
		expect(list()).toBe(afterThrow);
		expect(idle).toHaveLength(4);
		ee.on('ping', () => {});
		expect(idle).toHaveLength(4);
	});

	test('max listeners warning is not repeated after a copy during emit', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const ee = new AsyncEventEmitter();
		ee.setMaxListeners(1);

		ee.on('ping', () => ee.on('ping', () => {}));
		ee.on('ping', () => {});
		expect(warn).toHaveBeenCalledTimes(1);

		ee.emit('ping');
		expect(warn).toHaveBeenCalledTimes(1);

		warn.mockRestore();
	});
});
