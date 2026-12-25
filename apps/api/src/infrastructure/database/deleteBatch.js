/**
 * Deletes at most `limit` rows that match `where`. They are looked up
 * without locks and deleted by key: a delete over a range of dates also
 * locks the first row outside it, and would deadlock with that row's use.
 *
 * `key` is the table's primary key, and the hint makes the delete use it.
 * `table`, `key` and `where` are written into the statement: constants of
 * the calling repository only, never input.
 *
 * @returns {Promise<number>} how many rows were found; 0 when none is left
 */
export async function deleteBatch(
  pool,
  { table, key = 'id', where, params, limit },
) {
  const [rows] = await pool.query(
    `SELECT ${key} AS value FROM ${table} WHERE ${where} ORDER BY ${key} LIMIT ?`,
    [...params, limit],
  );
  if (rows.length === 0) return 0;
  await pool.query(
    `DELETE /*+ INDEX(${table} PRIMARY) */ FROM ${table} WHERE ${key} IN (?) AND ${where}`,
    [rows.map((row) => row.value), ...params],
  );
  return rows.length;
}

export default deleteBatch;
