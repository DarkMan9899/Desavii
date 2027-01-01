import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import renderPartnerPage, {
  address,
} from '../../../../../tests/renderPartnerPage.jsx';
import * as listingsApi from '../../../../api/listings.js';
import PartnerListingEditorContent from './PartnerListingEditorContent.jsx';

const wizardProps = vi.fn();
vi.mock('../../../../api/listings.js');
vi.mock('../../../listings/index.js', async () => ({
  ...(await vi.importActual('../../../listings/index.js')),
  PartnerListingWizard: (props) => {
    wizardProps(props);
    return null;
  },
}));

const open = (search = '') =>
  renderPartnerPage(<PartnerListingEditorContent />, {
    path: '/listings/:id/edit',
    url: `/listings/12/edit${search}`,
  });

describe('PartnerListingEditorContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listingsApi.getListing.mockResolvedValue({
      data: {
        id: 12,
        slug: 'ararat-hotel',
        listing_type: 'HOTEL',
        status: 'DRAFT',
        translations: [{ language_code: 'hy', title: 'Արարատ' }],
      },
    });
    listingsApi.getListingCompleteness.mockResolvedValue({
      data: { issues: [] },
    });
  });

  test.each([
    ['without a place', ''],
    ['naming another listing', '?listingId=99&step=media'],
  ])(
    'an address %s starts at the first step of its listing',
    async (_, search) => {
      open(search);
      await waitFor(() =>
        expect(address()).toBe(
          '/hy/partner/listings/12/edit?listingId=12&step=basicInfo',
        ),
      );
    },
  );

  test('an address with a step is kept, and leaving returns to the listing', async () => {
    open('?listingId=12&step=media');
    await screen.findByRole('heading', { name: 'Արարատ' });
    expect(address()).toBe(
      '/hy/partner/listings/12/edit?listingId=12&step=media',
    );
    await waitFor(() =>
      expect(wizardProps.mock.lastCall[0].exitPath).toBe(
        '/hy/partner/listings/12',
      ),
    );
  });

  test('the steps wait for what the listing lacks, so none looks fine by mistake', async () => {
    let answer;
    listingsApi.getListingCompleteness.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    open('?listingId=12&step=review');
    await screen.findByRole('heading', { name: 'Արարատ' });
    expect(wizardProps).not.toHaveBeenCalled();

    answer({ data: { issues: [] } });
    await waitFor(() => expect(wizardProps).toHaveBeenCalled());
  });

  test('the wizard still opens when the server cannot say what is missing', async () => {
    listingsApi.getListingCompleteness.mockRejectedValue(new Error('refused'));
    open('?listingId=12&step=review');
    await waitFor(() => expect(wizardProps).toHaveBeenCalled());
  });
});
