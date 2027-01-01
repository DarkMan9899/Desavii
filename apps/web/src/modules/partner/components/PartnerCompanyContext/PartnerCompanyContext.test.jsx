import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as partnersApi from '../../../../api/partners.js';
import PartnerCompanyContext from './PartnerCompanyContext.jsx';

vi.mock('../../../../api/partners.js');

const texts = hy.partner.companySwitcher;
const OTHER_ID = 8;
const SEVERAL = [
  { partner_id: COMPANY_ID, display_name: 'Ararat Travel', role: 'MANAGER' },
  { partner_id: OTHER_ID, display_name: 'Sevan Tours', role: 'OWNER' },
];
const selector = () => screen.queryByRole('combobox', { name: texts.label });

function open(url, options = {}) {
  const setActivePartnerId = vi.fn();
  renderPartnerPage(<PartnerCompanyContext />, {
    path: '/*',
    url,
    role: 'MANAGER',
    setActivePartnerId,
    ...options,
  });
  return setActivePartnerId;
}

describe('PartnerCompanyContext', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    partnersApi.getMyCompanyProfile.mockResolvedValue({
      data: { is_verified: true, logo_url: null },
    });
  });

  test('names the company and the role in it; one company has nothing to choose', async () => {
    open('/bookings');
    const company = screen.getByRole('link', { name: /Ararat Travel/ });
    expect(company).toHaveAttribute('href', '/hy/partner/profile');
    expect(company).toHaveTextContent(hy.partner.staff.roles.MANAGER);
    expect(
      await screen.findByText(hy.companies.card.verified),
    ).toBeInTheDocument();
    expect(selector()).not.toBeInTheDocument();
  });

  // Filters and records may be the previous company's.
  test.each([
    ['/bookings?listingId=12&status=CONFIRMED', '/hy/partner/bookings'],
    ['/bookings/7', '/hy/partner/bookings'],
    ['/listings/12/edit?listingId=12&step=media', '/hy/partner/listings'],
    ['/analytics/listings/12?range=7', '/hy/partner/analytics'],
    ['/messages/99', '/hy/partner/messages'],
  ])('another company chosen on %s opens %s', async (url, destination) => {
    const setActivePartnerId = open(url, { partnerships: SEVERAL });
    const user = userEvent.setup();
    await user.click(selector());
    await user.click(screen.getByRole('option', { name: 'Sevan Tours' }));
    expect(setActivePartnerId).toHaveBeenCalledExactlyOnceWith(OTHER_ID);
    expect(address()).toBe(destination);
  });

  test('choosing the same company changes nothing', async () => {
    const setActivePartnerId = open('/bookings/7', { partnerships: SEVERAL });
    const user = userEvent.setup();
    await user.click(selector());
    await user.click(screen.getByRole('option', { name: 'Ararat Travel' }));
    expect(setActivePartnerId).not.toHaveBeenCalled();
    expect(address()).toBe('/hy/partner/bookings/7');
  });
});
