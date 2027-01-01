/**
 * The editor of one part of a listing that has a page of its own beside
 * the wizard: its units, menu, catalog or opening hours. The page around it
 * belongs to the workspace.
 *
 * The three offering editors load on demand: this file is re-exported by
 * the module's `index.js`, which every listing page imports, so a static
 * import would put them into the first bundle of the site.
 */

import { lazy, Suspense } from 'react';
import PropTypes from 'prop-types';
import { useParams } from 'react-router-dom';
import { Skeleton } from '@desavii/ui/components/feedback-overlays';
import { useBookableUnitProfile } from '../../hooks/useBookableUnitProfile.js';
import BookableUnitsManager from '../BookableUnitsManager/BookableUnitsManager.jsx';

const PartnerMenuManager = lazy(
  () => import('../PartnerMenuManager/PartnerMenuManager.jsx'),
);
const PartnerCatalogManager = lazy(
  () => import('../PartnerCatalogManager/PartnerCatalogManager.jsx'),
);
const PartnerOpeningHoursEditor = lazy(
  () => import('../PartnerOpeningHoursEditor/PartnerOpeningHoursEditor.jsx'),
);

const SKELETON_HEIGHT = 400;

export const LISTING_SECTIONS = Object.freeze({
  UNITS: 'units',
  MENU: 'menu',
  CATALOG: 'catalog',
  OPENING_HOURS: 'openingHours',
});

const listingShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  category_ids: PropTypes.arrayOf(PropTypes.number),
});
const editorShape = {
  listing: listingShape.isRequired,
  isCompact: PropTypes.bool.isRequired,
};

function UnitsEditor({ listing, isCompact }) {
  const profile = useBookableUnitProfile(listing);
  return (
    <BookableUnitsManager
      listingId={listing.id}
      categoryId={listing.category_ids?.[0] ?? null}
      profile={profile}
      isCompact={isCompact}
    />
  );
}
UnitsEditor.propTypes = editorShape;

function MenuEditor({ listing }) {
  const { locale } = useParams();
  return <PartnerMenuManager listingId={listing.id} defaultLocale={locale} />;
}
MenuEditor.propTypes = { listing: listingShape.isRequired };

function CatalogEditor({ listing }) {
  return <PartnerCatalogManager listingId={listing.id} />;
}
CatalogEditor.propTypes = { listing: listingShape.isRequired };

function OpeningHoursEditor({ listing, isCompact }) {
  return (
    <PartnerOpeningHoursEditor listingId={listing.id} isCompact={isCompact} />
  );
}
OpeningHoursEditor.propTypes = editorShape;

const EDITORS = {
  [LISTING_SECTIONS.UNITS]: UnitsEditor,
  [LISTING_SECTIONS.MENU]: MenuEditor,
  [LISTING_SECTIONS.CATALOG]: CatalogEditor,
  [LISTING_SECTIONS.OPENING_HOURS]: OpeningHoursEditor,
};

export default function ListingSectionEditor({
  section,
  listing,
  isCompact = false,
}) {
  const Editor = EDITORS[section];
  return (
    <Suspense fallback={<Skeleton variant="rect" height={SKELETON_HEIGHT} />}>
      <Editor listing={listing} isCompact={isCompact} />
    </Suspense>
  );
}

ListingSectionEditor.propTypes = {
  section: PropTypes.oneOf(Object.values(LISTING_SECTIONS)).isRequired,
  listing: listingShape.isRequired,
  // More of the units or the week in sight at once (Partner Workspace).
  isCompact: PropTypes.bool,
};
