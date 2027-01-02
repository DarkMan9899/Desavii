# Module: favorites

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules, and the
corresponding `API_SPECIFICATION.md` module for the endpoints it will
consume.

## What it does

The heart on every listing card (`FavoriteButton`), the saved listings page (`FavoritesPageContent`) and the card for one saved listing (`FavoriteListingCard`, built on the shared `ListingCard`). The list is asked for, and cached, per page language, and the count of saved places comes from the server (`meta.total`). `SavedPlacesPanel` shows the latest three on the account's Overview. `FavoritesGrid` gives the cards the colors of the public pages: the card itself is the marketplace's own and has no dark version.

## Folder contents (per FRONTEND_ARCHITECTURE.md §3.2 / §6.2)

- `components/` — module-owned UI, composing `@desavii/ui` primitives
- `hooks/` — module-specific custom hooks
- `queries/` — React Query query definitions (Ch. 14)
- `mutations/` — React Query mutation definitions (Ch. 14)
- `schemas/` — React Hook Form validation schemas (Ch. 15)
- `utils/` — module-specific pure helpers
- `constants/` — module-specific enums/constants
- `index.js` — this module's public export surface (Ch. 6.2) — the ONLY
  entry point other modules may import from (Ch. 6.3's cross-module rule)
