// Ported from https://github.com/nodejs/node/blob/v26.15.0/lib/internal/fixed_queue.js, without the buffer pool
// Copyright Node.js contributors. All rights reserved. MIT licensed, see THIRD_PARTY_LICENSE.md

// Must be a power of two
const kSize = 2_048;
const kMask = kSize - 1;

// A circular buffer that wastes one slot, so `top === bottom` means empty and `top + 1 === bottom` means full
class FixedCircularBuffer<T extends object> {
	public bottom = 0;

	public top = 0;

	public list = new Array<T | undefined>(kSize).fill(undefined);

	public next: FixedCircularBuffer<T> | null = null;

	public isEmpty() {
		return this.top === this.bottom;
	}

	public isFull() {
		return ((this.top + 1) & kMask) === this.bottom;
	}

	public push(data: T) {
		this.list[this.top] = data;
		this.top = (this.top + 1) & kMask;
	}

	public shift(): T | null {
		const nextItem = this.list[this.bottom];
		if (nextItem === undefined) {
			return null;
		}

		this.list[this.bottom] = undefined;
		this.bottom = (this.bottom + 1) & kMask;
		return nextItem;
	}
}

/**
 * A FIFO queue with O(1) `push` and `shift`, built as a singly-linked list of fixed-size circular buffers.
 * Items are pushed to `head` and shifted from `tail`.
 */
export class FixedQueue<T extends object> {
	private head: FixedCircularBuffer<T>;

	private tail: FixedCircularBuffer<T>;

	public constructor() {
		this.head = new FixedCircularBuffer();
		this.tail = this.head;
	}

	public isEmpty() {
		return this.head.isEmpty();
	}

	public push(data: T) {
		if (this.head.isFull()) {
			const buffer = new FixedCircularBuffer<T>();
			this.head.next = buffer;
			this.head = buffer;
		}

		this.head.push(data);
	}

	public shift(): T | null {
		const { tail } = this;
		const next = tail.shift();
		if (tail.isEmpty() && tail.next !== null) {
			// The drained buffer is dropped and the next one becomes the tail
			this.tail = tail.next;
			tail.next = null;
		}

		return next;
	}
}
