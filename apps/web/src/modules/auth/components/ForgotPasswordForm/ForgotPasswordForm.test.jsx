import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import hy from '../../../../../public/locales/hy/common.json';
import ApiError from '../../../../api/ApiError.js';
import ForgotPasswordForm from './ForgotPasswordForm.jsx';
import { useRequestPasswordResetMutation } from '../../mutations/useRequestPasswordResetMutation.js';

vi.mock('../../mutations/useRequestPasswordResetMutation.js', () => ({
  useRequestPasswordResetMutation: vi.fn(),
  default: vi.fn(),
}));

function renderForm() {
  return render(
    <MemoryRouter initialEntries={['/hy/auth/forgot-password']}>
      <Routes>
        <Route
          path="/:locale/auth/forgot-password"
          element={<ForgotPasswordForm />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ForgotPasswordForm (apps/web/src/modules/auth)', () => {
  beforeEach(() => {
    useRequestPasswordResetMutation.mockReset();
  });

  test('submitting a valid email calls the mutation and shows the same generic success message every time', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ requested: true });
    useRequestPasswordResetMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
      error: null,
    });
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/Էլ\. փոստ/), 'someone@example.com');
    await user.click(screen.getByRole('button', { name: 'Ուղարկել հղումը' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      email: 'someone@example.com',
      locale: 'hy',
    });
    expect(
      await screen.findByText(
        'Եթե այդ էլ. հասցեով հաշիվ գոյություն ունի, մենք ուղարկել ենք գաղտնաբառի վերականգնման հղում։ Ստուգեք ձեր էլ. փոստը։',
      ),
    ).toBeInTheDocument();
  });

  test.each([
    ['a lost connection', 'NETWORK_ERROR', hy.apiErrors.summary.network],
    [
      'a server that cannot send emails',
      'EMAIL_DELIVERY_UNAVAILABLE',
      hy.apiErrors.codes.EMAIL_DELIVERY_UNAVAILABLE,
    ],
  ])('%s is explained and never called a success', async (_c, code, text) => {
    const failure = new ApiError({ code, message: 'server text', status: 503 });
    const mutateAsync = vi.fn().mockRejectedValue(failure);
    useRequestPasswordResetMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
      error: failure,
    });
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/Էլ\. փոստ/), 'someone@example.com');
    await user.click(screen.getByRole('button', { name: 'Ուղարկել հղումը' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByText(hy.auth.forgotPassword.success)).toBeNull();
    expect(screen.getByLabelText(/Էլ\. փոստ/)).toHaveFocus();
  });
});
