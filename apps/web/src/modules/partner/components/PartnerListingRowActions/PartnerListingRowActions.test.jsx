import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import PartnerListingRowActions from './PartnerListingRowActions.jsx';

// Same real, pure domain logic mocked the same way
// `PartnerListingsList.test.jsx` mocks it — this component imports it
// from the same `../../../listings/index.js` module.
vi.mock('../../../listings/index.js', () => {
  const PRESENTATION_GROUPS = Object.freeze({
    ACCOMMODATION: 'ACCOMMODATION',
    DINING: 'DINING',
    EXPERIENCE: 'EXPERIENCE',
    GENERIC: 'GENERIC',
  });
  // Pass 10 (Attraction vertical completion) — extended with DINING/
  // EXPERIENCE (mirroring the real `resolvePresentationGroup`'s own
  // HOTEL/PROPERTY->ACCOMMODATION, RESTAURANT->DINING, TOUR/ATTRACTION
  // ->EXPERIENCE mapping) so this component's own "Manage Opening Hours"
  // gating — which now checks for DINING or EXPERIENCE — is exercised by
  // real logic here, not silently short-circuited to GENERIC.
  const GROUP_BY_TYPE = {
    HOTEL: PRESENTATION_GROUPS.ACCOMMODATION,
    PROPERTY: PRESENTATION_GROUPS.ACCOMMODATION,
    RESTAURANT: PRESENTATION_GROUPS.DINING,
    TOUR: PRESENTATION_GROUPS.EXPERIENCE,
    ATTRACTION: PRESENTATION_GROUPS.EXPERIENCE,
  };
  return {
    PRESENTATION_GROUPS,
    resolvePresentationGroup: (code) =>
      GROUP_BY_TYPE[code] ?? PRESENTATION_GROUPS.GENERIC,
  };
});

function listing(overrides) {
  return {
    id: 7,
    listing_type: 'HOTEL',
    status: 'DRAFT',
    ...overrides,
  };
}

function renderActions(overrides = {}) {
  const props = {
    listing: listing(),
    isMutating: false,
    submissionMode: 'submit',
    isPublishing: false,
    isUnpublishing: false,
    isArchiving: false,
    isDeleting: false,
    onView: vi.fn(),
    onEdit: vi.fn(),
    onManageRooms: vi.fn(),
    onManageMenu: vi.fn(),
    onManageOpeningHours: vi.fn(),
    onPublish: vi.fn(),
    onUnpublish: vi.fn(),
    onArchive: vi.fn(),
    onDelete: vi.fn(),
    canRenew: false,
    onRenew: vi.fn(),
    canWithdraw: true,
    ...overrides,
  };
  render(
    <PartnerListingRowActions
      listing={props.listing}
      submissionMode={props.submissionMode}
      isMutating={props.isMutating}
      isPublishing={props.isPublishing}
      isUnpublishing={props.isUnpublishing}
      isArchiving={props.isArchiving}
      isDeleting={props.isDeleting}
      onView={props.onView}
      onEdit={props.onEdit}
      onManageRooms={props.onManageRooms}
      onManageMenu={props.onManageMenu}
      onManageOpeningHours={props.onManageOpeningHours}
      onPublish={props.onPublish}
      onUnpublish={props.onUnpublish}
      onArchive={props.onArchive}
      onDelete={props.onDelete}
      canRenew={props.canRenew}
      onRenew={props.onRenew}
      canWithdraw={props.canWithdraw}
    />,
  );
  return props;
}

describe('PartnerListingRowActions (apps/web/src/modules/partner)', () => {
  test('View and Edit call their own callbacks with the listing', async () => {
    const user = userEvent.setup();
    const props = renderActions();
    await user.click(screen.getByRole('button', { name: 'Դիտել' }));
    expect(props.onView).toHaveBeenCalledWith(props.listing);
    await user.click(screen.getByRole('button', { name: 'Խմբագրել' }));
    expect(props.onEdit).toHaveBeenCalledWith(props.listing);
  });

  test('the "More actions" trigger is disabled while a mutation on this row is in flight', () => {
    renderActions({ isMutating: true });
    expect(
      screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
    ).toBeDisabled();
  });

  test('a partner is offered Submit for review — never Publish — and the menu closes', async () => {
    const user = userEvent.setup();
    const props = renderActions();
    await user.click(
      screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
    );
    expect(
      screen.queryByRole('menuitem', {
        name: i18n.t('partner.listings.actions.publish'),
      }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('menuitem', {
        name: i18n.t('partner.listings.actions.submitForReview'),
      }),
    );
    expect(props.onPublish).toHaveBeenCalledWith(props.listing);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  test('an admin (publish mode) is offered Publish', async () => {
    const user = userEvent.setup();
    renderActions({ submissionMode: 'publish' });
    await user.click(
      screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
    );
    expect(
      screen.getByRole('menuitem', {
        name: i18n.t('partner.listings.actions.publish'),
      }),
    ).toBeInTheDocument();
  });

  describe('Pass 10 (Attraction vertical completion) — "Manage Opening Hours" gating', () => {
    test('is hidden for a HOTEL listing (ACCOMMODATION group never had it)', async () => {
      const user = userEvent.setup();
      renderActions({ listing: listing({ listing_type: 'HOTEL' }) });
      await user.click(
        screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
      );
      expect(
        screen.queryByRole('menuitem', {
          name: 'Կառավարել աշխատանքային ժամերը',
        }),
      ).not.toBeInTheDocument();
    });

    test('is offered for a RESTAURANT listing (unchanged)', async () => {
      const user = userEvent.setup();
      renderActions({ listing: listing({ listing_type: 'RESTAURANT' }) });
      await user.click(
        screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
      );
      expect(
        screen.getByRole('menuitem', { name: 'Կառավարել աշխատանքային ժամերը' }),
      ).toBeInTheDocument();
    });

    test('is now also offered for an ATTRACTION listing — the real "exists but partner cannot author" gap this pass closes', async () => {
      const user = userEvent.setup();
      const props = renderActions({
        listing: listing({ listing_type: 'ATTRACTION' }),
      });
      await user.click(
        screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
      );
      const item = screen.getByRole('menuitem', {
        name: 'Կառավարել աշխատանքային ժամերը',
      });
      expect(item).toBeInTheDocument();
      await user.click(item);
      expect(props.onManageOpeningHours).toHaveBeenCalledWith(props.listing);
    });
  });

  describe('Listing Lifetime / Renewal, Step B5 — Renew action', () => {
    test('is hidden when canRenew is false (the default)', () => {
      renderActions();
      expect(
        screen.queryByRole('button', { name: 'Երկարաձգել' }),
      ).not.toBeInTheDocument();
    });

    test('is a visible, always-shown button (not buried in the overflow menu) when canRenew is true, and calls onRenew with the listing', async () => {
      const user = userEvent.setup();
      const props = renderActions({ canRenew: true });
      const renewButton = screen.getByRole('button', { name: 'Երկարաձգել' });
      expect(renewButton).toBeInTheDocument();
      await user.click(renewButton);
      expect(props.onRenew).toHaveBeenCalledWith(props.listing);
    });
  });

  test('Delete is always offered, styled as a distinct danger item', async () => {
    const user = userEvent.setup();
    renderActions({ listing: listing({ status: 'ARCHIVED' }) });
    await user.click(
      screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
    );
    const deleteItem = screen.getByRole('menuitem', { name: 'Ջնջել' });
    expect(deleteItem).toBeInTheDocument();
    expect(deleteItem.className).toMatch(/menuItem--danger/);
  });

  // Phase 1.4 (D24): unpublish, archive and delete are the Owner-only
  // ARCHIVE_LISTINGS capability; a Manager still edits and submits.
  test('with canWithdraw, a published listing offers Unpublish, Archive and Delete', async () => {
    const user = userEvent.setup();
    renderActions({ listing: listing({ status: 'PUBLISHED' }) });
    await user.click(
      screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
    );
    expect(
      screen.getByRole('menuitem', { name: 'Հանել հրապարակումից' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: 'Արխիվացնել' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Ջնջել' })).toBeInTheDocument();
  });

  test('without canWithdraw, a published listing offers none of them but keeps View and Edit', async () => {
    const user = userEvent.setup();
    const props = renderActions({
      listing: listing({ status: 'PUBLISHED' }),
      canWithdraw: false,
    });
    await user.click(
      screen.getByRole('button', { name: 'Լրացուցիչ գործողություններ' }),
    );
    expect(
      screen.queryByRole('menuitem', { name: 'Հանել հրապարակումից' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: 'Արխիվացնել' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: 'Ջնջել' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Դիտել' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Խմբագրել' })).toBeEnabled();
    expect(props.onUnpublish).not.toHaveBeenCalled();
  });
});
