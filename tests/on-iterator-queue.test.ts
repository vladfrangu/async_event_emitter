import { AsyncEventEmitter } from '../src';

// The queue behind `on()` links buffers of 2048 slots, these tests cross that boundary
describe('AsyncEventEmitter.on queue', () => {
	test('a backlog spanning several buffers is read in order', async () => {
		const ee = new AsyncEventEmitter<{ test: [number] }>();
		const iterator = AsyncEventEmitter.on(ee, 'test');
		const size = 5_000;

		for (let i = 0; i < size; i++) ee.emit('test', i);

		const received = [];
		for (let i = 0; i < size; i++) received.push((await iterator.next()).value![0]);

		expect(received).toEqual(Array.from({ length: size }, (_, i) => i));
		await iterator.return();
	});

	test('interleaved writes and reads stay in order while the buffers wrap around', async () => {
		const ee = new AsyncEventEmitter<{ test: [number] }>();
		const iterator = AsyncEventEmitter.on(ee, 'test');
		const received = [];
		let emitted = 0;

		// The backlog grows by 2 per round, so the buffers wrap and a second one gets linked
		for (let round = 0; round < 1_500; round++) {
			for (let i = 0; i < 5; i++) ee.emit('test', emitted++);
			for (let i = 0; i < 3; i++) received.push((await iterator.next()).value![0]);
		}

		while (received.length < emitted) received.push((await iterator.next()).value![0]);

		expect(received).toEqual(Array.from({ length: emitted }, (_, i) => i));
		await iterator.return();
	});

	test('pending next() calls spanning several buffers are resolved in order, the rest by return()', async () => {
		const ee = new AsyncEventEmitter<{ test: [number] }>();
		const iterator = AsyncEventEmitter.on(ee, 'test');
		const size = 5_000;
		const pending = Array.from({ length: size }, async () => iterator.next());

		for (let i = 0; i < size - 2; i++) ee.emit('test', i);
		await iterator.return();

		const results = await Promise.all(pending);
		expect(results.slice(0, size - 2).map((result) => result.value![0])).toEqual(
			Array.from({ length: size - 2 }, (_, i) => i),
		);
		expect(results.slice(size - 2)).toEqual([
			{ value: undefined, done: true },
			{ value: undefined, done: true },
		]);
	});
});
