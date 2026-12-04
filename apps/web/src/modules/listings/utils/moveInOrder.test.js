import { describe, test, expect } from 'vitest';
import { moveInOrder } from './moveInOrder.js';

describe('moveInOrder', () => {
  test('moves an id one place up', () => {
    expect(moveInOrder([1, 2, 3], 2, -1)).toEqual([2, 1, 3]);
  });

  test('moves an id one place down', () => {
    expect(moveInOrder([1, 2, 3], 2, 1)).toEqual([1, 3, 2]);
  });

  test('never mutates the given order', () => {
    const ids = [1, 2, 3];
    moveInOrder(ids, 1, 1);
    expect(ids).toEqual([1, 2, 3]);
  });

  test('refuses a move past either end of the list', () => {
    expect(moveInOrder([1, 2, 3], 1, -1)).toBeNull();
    expect(moveInOrder([1, 2, 3], 3, 1)).toBeNull();
  });

  test('refuses an id that is not in the list', () => {
    expect(moveInOrder([1, 2, 3], 9, 1)).toBeNull();
  });
});
