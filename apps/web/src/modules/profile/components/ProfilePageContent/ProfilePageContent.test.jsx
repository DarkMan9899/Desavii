import { describe, test, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderAccountPage, {
  CUSTOMER,
} from '../../../../../tests/renderAccountPage.jsx';
import { updateProfile, uploadAvatar } from '../../../../api/users.js';
import ProfilePageContent from './ProfilePageContent.jsx';

vi.mock('../../../../api/users.js', () => ({
  updateProfile: vi.fn(),
  uploadAvatar: vi.fn(),
}));

const SAVE = { name: 'Պահպանել փոփոխությունները' };

const renderPage = (user = {}) =>
  renderAccountPage(<ProfilePageContent />, {
    path: '/profile',
    auth: { user: { ...CUSTOMER, ...user }, refreshUser: vi.fn() },
  });

describe('ProfilePageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    updateProfile.mockResolvedValue({ data: CUSTOMER });
    uploadAvatar.mockResolvedValue({ data: CUSTOMER });
  });

  test('saves the changes, says so, and has nothing left to save', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByRole('button', SAVE)).toBeDisabled();

    await user.type(screen.getByLabelText(/^Անուն/), 'x');
    await user.click(screen.getByRole('button', SAVE));

    expect(
      await screen.findByText('Ձեր անձնական տվյալները թարմացվել են։'),
    ).toBeInTheDocument();
    expect(updateProfile).toHaveBeenCalledWith(
      CUSTOMER.id,
      expect.objectContaining({ firstName: 'Anax', phone: CUSTOMER.phone }),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', SAVE)).toBeDisabled(),
    );
  });

  test('a failed save is told, and the change stays in the form', async () => {
    updateProfile.mockRejectedValue(new Error('network'));
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/^Անուն/), 'x');
    await user.click(screen.getByRole('button', SAVE));

    expect(
      await screen.findByText(
        'Չհաջողվեց պահպանել փոփոխությունները։ Խնդրում ենք կրկին փորձել։',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Անուն/)).toHaveValue('Anax');
    expect(screen.getByRole('button', SAVE)).toBeEnabled();
  });

  test('an emptied phone number is taken away', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.clear(screen.getByLabelText('Հեռախոս'));
    await user.click(screen.getByRole('button', SAVE));
    await waitFor(() =>
      expect(updateProfile).toHaveBeenCalledWith(
        CUSTOMER.id,
        expect.objectContaining({ phone: null }),
      ),
    );
  });

  test('a phone number too short is refused before it is sent', async () => {
    const user = userEvent.setup();
    renderPage();
    const phone = screen.getByLabelText('Հեռախոս');
    await user.clear(phone);
    await user.type(phone, '12');
    await user.click(screen.getByRole('button', SAVE));
    expect(
      await screen.findByText('Մուտքագրեք 3-ից 30 նիշ կամ թողեք դատարկ։'),
    ).toBeInTheDocument();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  test('shows the email address and that it is confirmed, without a field for it', () => {
    renderPage();
    expect(screen.getByText(CUSTOMER.email)).toBeInTheDocument();
    expect(screen.getByText('Հաստատված')).toBeInTheDocument();
    expect(screen.queryByDisplayValue(CUSTOMER.email)).not.toBeInTheDocument();
  });

  test('uploading a photo is confirmed', async () => {
    const user = userEvent.setup();
    renderPage();
    const file = new File(['x'], 'avatar.png', { type: 'image/png' });
    await user.upload(document.querySelector('input[type="file"]'), file);
    expect(
      await screen.findByText('Ձեր պրոֆիլի նկարը թարմացվել է։'),
    ).toBeInTheDocument();
    expect(uploadAvatar).toHaveBeenCalledWith(CUSTOMER.id, file);
  });
});
