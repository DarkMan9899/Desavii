import { describe, expect, test, vi } from 'vitest';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import PartnerListingCreationContent from './PartnerListingCreationContent.jsx';

const wizardProps = vi.fn();
vi.mock('../../../listings/index.js', async () => ({
  ...(await vi.importActual('../../../listings/index.js')),
  PartnerListingWizard: (props) => {
    wizardProps(props);
    return null;
  },
}));

const company = (id, role) => ({
  partner_id: id,
  display_name: `Company ${id}`,
  role,
});
const open = (partnerships, search = '') =>
  renderPartnerPage(<PartnerListingCreationContent />, {
    path: '/listings/new',
    url: `/listings/new${search}`,
    partnerships,
  });

describe('PartnerListingCreationContent (Phase 1.5, multi-company)', () => {
  test('offers only companies where the member may create listings, the active one chosen', () => {
    open([
      company(1, 'OWNER'),
      company(COMPANY_ID, 'MANAGER'),
      company(4, 'BOOKING_MANAGER'),
      company(5, 'EDITOR'),
      company(6, 'ANALYTICS_VIEWER'),
    ]);
    const props = wizardProps.mock.lastCall[0];
    expect(props.partnerships.map(({ partner_id: id }) => id)).toEqual([
      1,
      COMPANY_ID,
    ]);
    expect(props.defaultPartnerId).toBe(COMPANY_ID);
  });

  test('a link that already names a listing opens its editor, at the same step', () => {
    open([company(COMPANY_ID, 'OWNER')], '?listingId=12&step=media');
    expect(address()).toBe(
      '/hy/partner/listings/12/edit?listingId=12&step=media',
    );
  });

  test.each(['abc', '-1', '0', '1.5'])(
    'listingId=%s names no listing',
    (listingId) => {
      open([company(COMPANY_ID, 'OWNER')], `?listingId=${listingId}`);
      expect(address()).toBe(`/hy/partner/listings/new?listingId=${listingId}`);
    },
  );
});
