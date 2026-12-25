/** Phase 1.8 — changing the second factor from the account settings. */
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ApiError from '../../../../api/ApiError.js';
import * as accountSecurity from '../../../../api/accountSecurity.js';
import hy from '../../../../../public/locales/hy/common.json';
import TwoFactorSettings from './TwoFactorSettings.jsx';

vi.mock('../../../../api/accountSecurity.js');

const { twoFactor: TEXT } = hy.auth;
const ERRORS = hy.apiErrors.codes;
const OFF = { is_enabled: false, is_mandatory: false };
const ON = {
  is_enabled: true,
  is_mandatory: false,
  enabled_at: '2026-01-15T10:00:00.000Z',
  recovery_codes_remaining: 7,
};
const SETUP = {
  challenge_token: 'challenge-1',
  secret: 'ABCDEFGH',
  otpauth_uri: 'otpauth://totp/x?secret=A',
};

function renderSettings(status) {
  if (status) {
    accountSecurity.getTwoFactorStatus.mockResolvedValue({ data: status });
  }
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ToastProvider>
        <TwoFactorSettings />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const click = async (user, name) =>
  user.click(await screen.findByRole('button', { name }));
const typeIn = async (user, label, text) =>
  user.type(await screen.findByLabelText(new RegExp(label)), text);

beforeEach(() => vi.resetAllMocks());

describe('TwoFactorSettings', () => {
  test('turning it on: password, new app, recovery codes', async () => {
    const user = userEvent.setup();
    accountSecurity.startTwoFactorSetup.mockResolvedValue({ data: SETUP });
    accountSecurity.confirmTwoFactorSetup.mockResolvedValue({
      data: { recovery_codes: ['AAAA-1111'] },
    });
    renderSettings(OFF);

    await click(user, TEXT.settings.enable);
    expect(screen.queryByLabelText(new RegExp(TEXT.code))).toBeNull();
    await typeIn(user, TEXT.settings.password, 'my password');
    await click(user, TEXT.continue);
    expect(accountSecurity.startTwoFactorSetup).toHaveBeenCalledWith({
      password: 'my password',
      secondFactor: {},
    });

    await typeIn(user, TEXT.code, '123456');
    await click(user, TEXT.confirmSetup);
    expect(await screen.findByText('AAAA-1111')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox'));
    await click(user, TEXT.continue);

    expect(await screen.findByText(TEXT.settings.enabled)).toBeInTheDocument();
    expect(screen.queryByText('AAAA-1111')).toBeNull();
    expect(accountSecurity.getTwoFactorStatus).toHaveBeenCalledTimes(2);
  });

  test('turning it off needs the password and the current factor', async () => {
    const user = userEvent.setup();
    accountSecurity.disableTwoFactor.mockResolvedValue({ data: {} });
    renderSettings(ON);

    await click(user, TEXT.settings.disable);
    await typeIn(user, TEXT.settings.password, 'my password');
    await click(user, TEXT.settings.disable);
    expect(accountSecurity.disableTwoFactor).not.toHaveBeenCalled();
    expect(
      screen.getByLabelText(new RegExp(TEXT.code)),
    ).toHaveAccessibleDescription(hy.auth.validation.codeRequired);

    await typeIn(user, TEXT.code, '123456');
    await click(user, TEXT.settings.disable);
    expect(accountSecurity.disableTwoFactor).toHaveBeenCalledWith({
      password: 'my password',
      secondFactor: { code: '123456' },
    });
    expect(await screen.findByText(TEXT.settings.disabled)).toBeInTheDocument();
  });

  test('an account whose role requires it is told so and offered no way to turn it off', async () => {
    renderSettings({ ...ON, is_mandatory: true });
    expect(
      await screen.findByText(new RegExp(TEXT.settings.mandatory)),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: TEXT.settings.disable }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: TEXT.settings.replace }),
    ).toBeInTheDocument();
  });

  test('a wrong password and a wrong code are each shown on their own field', async () => {
    const user = userEvent.setup();
    renderSettings(ON);
    await click(user, TEXT.settings.regenerate);
    await typeIn(user, TEXT.settings.password, 'my password');

    accountSecurity.regenerateRecoveryCodes.mockRejectedValueOnce(
      new ApiError({ code: 'INVALID_CREDENTIALS', status: 401 }),
    );
    await typeIn(user, TEXT.code, '123456');
    await click(user, TEXT.continue);
    await waitFor(() =>
      expect(
        screen.getByLabelText(new RegExp(TEXT.settings.password)),
      ).toHaveAccessibleDescription(TEXT.settings.wrongPassword),
    );

    accountSecurity.regenerateRecoveryCodes.mockRejectedValueOnce(
      new ApiError({ code: 'TWO_FACTOR_CODE_INVALID', status: 401 }),
    );
    await click(user, TEXT.continue);
    await waitFor(() =>
      expect(
        screen.getByLabelText(new RegExp(TEXT.code)),
      ).toHaveAccessibleDescription(ERRORS.TWO_FACTOR_CODE_INVALID),
    );
  });

  test('an expired setup asks for the password again and says why', async () => {
    const user = userEvent.setup();
    accountSecurity.startTwoFactorSetup.mockResolvedValue({ data: SETUP });
    accountSecurity.confirmTwoFactorSetup.mockRejectedValue(
      new ApiError({ code: 'TWO_FACTOR_CHALLENGE_EXPIRED', status: 401 }),
    );
    renderSettings(OFF);
    await click(user, TEXT.settings.enable);
    await typeIn(user, TEXT.settings.password, 'my password');
    await click(user, TEXT.continue);
    await typeIn(user, TEXT.code, '123456');
    await click(user, TEXT.confirmSetup);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERRORS.TWO_FACTOR_CHALLENGE_EXPIRED,
    );
    expect(
      screen.getByLabelText(new RegExp(TEXT.settings.password)),
    ).toBeInTheDocument();
  });

  test('a failed load says so and can be repeated', async () => {
    const user = userEvent.setup();
    accountSecurity.getTwoFactorStatus
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ data: OFF });
    renderSettings();
    await click(user, hy.auth.sessions.retry);
    expect(
      await screen.findByRole('button', { name: TEXT.settings.enable }),
    ).toBeInTheDocument();
  });
});
