/**
 * Phase B5 — one step of a keyboard-friendly reorder: the ids with `id`
 * moved one place up (`-1`) or down (`+1`). Returns `null` when the move
 * would leave the list (the caller's button is disabled there anyway).
 */
export function moveInOrder(ids, id, delta) {
  const index = ids.indexOf(id);
  const target = index + delta;
  if (index === -1 || target < 0 || target >= ids.length) return null;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export default moveInOrder;
