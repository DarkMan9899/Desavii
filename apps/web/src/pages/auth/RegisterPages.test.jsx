import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import hy from '../../../public/locales/hy/common.json';
import RegisterPage from './RegisterPage.jsx';
import PartnerRegisterPage from './PartnerRegisterPage.jsx';

// The steps have their own suite (`RegistrationFlow.test.jsx`); here only the
// page structure matters.
const FORM = 'registration form';
vi.mock('../../modules/auth/index.js', () => ({
  // eslint-disable-next-line react/prop-types -- local test stub
  RegistrationFlow: ({ children }) => (
    <>
      {children}
      <form aria-label={FORM} />
    </>
  ),
}));

describe('registration pages (Phase 1.2, TD-005 registration part)', () => {
  test.each([
    ['customer registration', RegisterPage, hy.auth.register.title],
    [
      'partner registration',
      PartnerRegisterPage,
      hy.auth.partnerRegister.title,
    ],
  ])(
    '%s is one main landmark holding the page heading and the form',
    (_page, Page, title) => {
      render(<Page />);

      const [main, ...others] = screen.getAllByRole('main');
      expect(others).toHaveLength(0);
      expect(
        within(main).getByRole('heading', { level: 1, name: title }),
      ).toBeInTheDocument();
      expect(
        within(main).getByRole('form', { name: FORM }),
      ).toBeInTheDocument();
    },
  );
});
