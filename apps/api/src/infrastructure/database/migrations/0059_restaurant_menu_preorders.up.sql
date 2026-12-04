-- Phase B5 closure: a restaurant chooses, menu by menu, whether guests may
-- pre-order its dishes when they reserve a table. Turned off, the menu stays
-- published and browsable (the same dishes, prices and photos) but is
-- display-only: no dish of it can be requested with a reservation, and the
-- table reservation itself is untouched. A restaurant that turns it off on
-- every menu takes reservations without any advance ordering.
--
-- Defaults to 1 so every existing menu keeps exactly the behaviour it has
-- today (pre-order allowed since 0057); no row is rewritten beyond the new
-- column's default, and historical pre-order snapshots are never read here.
ALTER TABLE restaurant_menus
  ADD COLUMN accepts_preorders TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active;
