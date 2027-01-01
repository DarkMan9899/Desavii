import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderModeratorPage, {
  COMPANY,
  address,
  pageOf,
} from '../../../../../tests/moderatorFixtures.jsx';
import * as partnersApi from '../../../../api/partners.js';
import CompanyQueueContent from './CompanyQueueContent.jsx';

vi.mock('../../../../api/partners.js');

const texts = hy.moderator.companies;
const open = () =>
  renderModeratorPage(<CompanyQueueContent />, { path: '/companies' });

describe('CompanyQueueContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    partnersApi.getAdminPartners.mockResolvedValue(pageOf(COMPANY));
  });

  test('opens on the waiting applications and reaches all the others', async () => {
    open();
    expect(
      await screen.findByRole('link', { name: 'Ararat Travel' }),
    ).toHaveAttribute('href', '/hy/moderator/companies/3');
    expect(partnersApi.getAdminPartners.mock.lastCall[0]).toMatchObject({
      verificationStatus: 'PENDING',
      sort: 'oldest',
    });
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.filters }),
    );
    await user.click(screen.getByRole('combobox', { name: texts.application }));
    await user.click(
      screen.getByRole('option', { name: texts.allApplications }),
    );
    expect(address()).toBe('/hy/moderator/companies?verificationStatus=');
  });

  test('an empty queue says that nothing waits', async () => {
    partnersApi.getAdminPartners.mockResolvedValue(pageOf());
    open();
    expect(await screen.findByText(texts.empty)).toBeInTheDocument();
  });
});
