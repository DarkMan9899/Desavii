import { describe, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import renderPartnerPage from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import EmployeeAccountContent from './EmployeeAccountContent.jsx';

// The settings themselves are the profile module's own tests.
vi.mock('../../../profile/index.js', () => ({
  AccountSettings: () => <form aria-label="settings" />,
}));

describe('EmployeeAccountContent', () => {
  test("opens the account's settings inside the workspace, with the way to the profile", () => {
    renderPartnerPage(<EmployeeAccountContent />, {
      workspace: 'employee',
      path: '/account',
    });
    expect(
      screen.getByRole('heading', { level: 1, name: hy.employee.nav.account }),
    ).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'settings' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: hy.employee.account.profile }),
    ).toHaveAttribute('href', '/hy/account/profile');
  });
});
