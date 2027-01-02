import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as partnersApi from '../../../../api/partners.js';
import EmployeeCompanyContent from './EmployeeCompanyContent.jsx';

vi.mock('../../../../api/partners.js');

const PROFILE = {
  partner_id: COMPANY_ID,
  slug: 'ararat-travel',
  display_name: 'Ararat Travel',
  standing: 'ACTIVE',
  email: 'hello@ararat.example',
  phone: '+37411000000',
};
const OWNER = {
  id: 1,
  first_name: 'Ani',
  last_name: 'Petrosyan',
  email: 'ani@ararat.example',
  role: 'OWNER',
};

const open = () =>
  renderPartnerPage(<EmployeeCompanyContent />, {
    workspace: 'employee',
    path: '/company',
  });

describe('EmployeeCompanyContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    partnersApi.getMyCompanyProfile.mockResolvedValue({ data: PROFILE });
    partnersApi.getPartnerStaff.mockResolvedValue({ data: [OWNER] });
  });

  test('gives the details of the company and its colleagues, to read', async () => {
    open();
    expect(
      await screen.findByRole('link', { name: 'hello@ararat.example' }),
    ).toHaveAttribute('href', 'mailto:hello@ararat.example');
    expect(await screen.findByText('Ani Petrosyan')).toBeInTheDocument();
    expect(screen.getByText(hy.partner.staff.roles.OWNER)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'ani@ararat.example' }),
    ).toHaveAttribute('href', 'mailto:ani@ararat.example');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  test.each([
    ['ACTIVE', 1],
    ['NOT_APPROVED', 0],
  ])(
    'links to the public page only while there is one (%s)',
    async (standing, links) => {
      partnersApi.getMyCompanyProfile.mockResolvedValue({
        data: { ...PROFILE, standing },
      });
      open();
      await screen.findByRole('link', { name: 'hello@ararat.example' });
      expect(
        screen.queryAllByRole('link', {
          name: hy.partner.profile.viewPublicProfile,
        }),
      ).toHaveLength(links);
    },
  );

  test('the colleagues wait for the details, which would push them down', async () => {
    partnersApi.getMyCompanyProfile.mockReturnValue(new Promise(() => {}));
    open();
    await waitFor(() => expect(partnersApi.getPartnerStaff).toHaveBeenCalled());
    expect(
      screen.queryByText(hy.employee.company.colleagues),
    ).not.toBeInTheDocument();
  });

  test('either half that failed can be tried again without the other', async () => {
    partnersApi.getPartnerStaff.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    open();
    await user.click(
      await screen.findByRole('button', { name: hy.workspace.common.retry }),
    );
    expect(await screen.findByText('Ani Petrosyan')).toBeInTheDocument();
    expect(partnersApi.getMyCompanyProfile).toHaveBeenCalledTimes(1);
  });
});
