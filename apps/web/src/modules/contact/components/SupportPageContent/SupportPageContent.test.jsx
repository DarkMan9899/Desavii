import { describe, test, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderAccountPage, {
  CUSTOMER,
} from '../../../../../tests/renderAccountPage.jsx';
import { submitContactInquiry } from '../../../../api/contact.js';
import SupportPageContent from './SupportPageContent.jsx';

vi.mock('../../../../api/contact.js', () => ({
  submitContactInquiry: vi.fn(),
}));

const { form } = hy.cms.contact;

const renderPage = () =>
  renderAccountPage(<SupportPageContent />, { path: '/support' });

async function write(user) {
  await user.type(
    screen.getByLabelText(new RegExp(form.subjectLabel)),
    'Late arrival',
  );
  await user.type(
    screen.getByLabelText(new RegExp(form.messageLabel)),
    'We land at midnight.',
  );
  await user.click(screen.getByRole('button', { name: form.submitAction }));
}

describe('SupportPageContent', () => {
  beforeEach(() => vi.resetAllMocks());

  test('sends the message as the signed-in person, without asking who they are', async () => {
    submitContactInquiry.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();
    expect(
      screen.queryByLabelText(new RegExp(`^${form.emailLabel}`)),
    ).not.toBeInTheDocument();

    await write(user);

    expect(await screen.findByText(form.successTitle)).toBeInTheDocument();
    expect(submitContactInquiry.mock.calls[0][0]).toEqual({
      inquiryType: 'BOOKING_SUPPORT',
      name: 'Ana Smith',
      email: CUSTOMER.email,
      subject: 'Late arrival',
      message: 'We land at midnight.',
    });
  });

  test('a message that was not sent stays in the form', async () => {
    submitContactInquiry.mockRejectedValue(new Error('down'));
    const user = userEvent.setup();
    renderPage();
    await write(user);
    expect(await screen.findByText(form.errorTitle)).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(form.messageLabel))).toHaveValue(
      'We land at midnight.',
    );
  });

  test('an empty message is not sent', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: form.submitAction }));
    expect(
      await screen.findByText(form.validation.messageRequired),
    ).toBeInTheDocument();
    expect(submitContactInquiry).not.toHaveBeenCalled();
  });

  test('points to the quicker ways first', () => {
    renderPage();
    const answers = screen.getByRole('navigation', {
      name: hy.contact.support.answers,
    });
    expect(
      [...answers.querySelectorAll('a')].map((link) =>
        link.getAttribute('href'),
      ),
    ).toEqual(['/hy/account/bookings', '/hy/faq', '/hy/help']);
  });
});
