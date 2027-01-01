/**
 * SQL for the title a listing is called by in a list of other records
 * (bookings, reviews, promotions).
 *
 * One parameter: the reader's language code, or `null`. The title comes in
 * that language, else in the default one, else in the first there is.
 *
 * A scalar subquery, not a join: a join gives one row per translation,
 * which repeats the record for every language the listing is written in.
 *
 * @param {string} listingIdColumn - a trusted reference, e.g. `b.listing_id`
 */
export function listingTitleIn(listingIdColumn) {
  return `(SELECT title_lt.title FROM listing_translations title_lt
     JOIN languages title_lang ON title_lang.id = title_lt.language_id
     WHERE title_lt.listing_id = ${listingIdColumn} AND title_lt.title <> ''
     ORDER BY title_lang.code = ? DESC, title_lang.is_default DESC, title_lang.id ASC
     LIMIT 1)`;
}

export default listingTitleIn;
