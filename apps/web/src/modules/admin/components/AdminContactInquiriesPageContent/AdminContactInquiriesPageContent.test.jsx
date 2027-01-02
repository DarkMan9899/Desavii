import { describe, test, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import AdminContactInquiriesPageContent from './AdminContactInquiriesPageContent.jsx';
import {
  useAdminContactInquiriesQuery,
  useAdminContactInquiryDetailQuery,
  useResolveContactInquiryMutation,
} from '../../../contact/index.js';

vi.mock('../../../contact/index.js', () => ({
  useAdminContactInquiriesQuery: vi.fn(),
  useAdminContactInquiryDetailQuery: vi.fn(),
  useResolveContactInquiryMutation: vi.fn(),
}));

function renderPage(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/hy/admin/contact-inquiries${search}`]}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/contact-inquiries"
              element={<AdminContactInquiriesPageContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const INQUIRY = {
  id: 7,
  name: 'Ani Sargsyan',
  email: 'ani@example.test',
  subject: 'Question about a hotel booking',
  message: 'Is breakfast included?',
  type: 'BOOKING_SUPPORT',
  status: 'NEW',
  resolved_at: null,
  created_at: '2026-09-10T00:00:00.000Z',
  updated_at: '2026-09-10T00:00:00.000Z',
};

describe('AdminContactInquiriesPageContent (Sprint G)', () => {
  test('shows the empty state when there are no inquiries yet', () => {
    useAdminContactInquiriesQuery.mockReturnValue({
      data: { pages: [{ results: [] }] },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminContactInquiryDetailQuery.mockReturnValue({ data: undefined });
    useResolveContactInquiryMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();
    expect(screen.getByText('Դեռ հարցումներ չկան')).toBeInTheDocument();
  });

  test('renders each inquiry row with subject, type, email, and status', () => {
    useAdminContactInquiriesQuery.mockReturnValue({
      data: { pages: [{ results: [INQUIRY] }] },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminContactInquiryDetailQuery.mockReturnValue({ data: undefined });
    useResolveContactInquiryMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();
    expect(
      screen.getByText('Question about a hotel booking'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Ամրագրում / հաճախորդների աջակցություն'),
    ).toBeInTheDocument();
    expect(screen.getByText('ani@example.test')).toBeInTheDocument();
    expect(screen.getByText('Նոր')).toBeInTheDocument();
  });

  test('opening an inquiry shows it in full and resolving calls the mutation', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    useAdminContactInquiriesQuery.mockReturnValue({
      data: { pages: [{ results: [INQUIRY] }] },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminContactInquiryDetailQuery.mockReturnValue({ data: INQUIRY });
    useResolveContactInquiryMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Դիտել' }));
    expect(screen.getByText('Is breakfast included?')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Նշել որպես լուծված' }),
    );
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(7));
  });

  test('a RESOLVED inquiry does not show the resolve action', async () => {
    const resolvedInquiry = { ...INQUIRY, status: 'RESOLVED' };
    useAdminContactInquiriesQuery.mockReturnValue({
      data: { pages: [{ results: [resolvedInquiry] }] },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminContactInquiryDetailQuery.mockReturnValue({
      data: resolvedInquiry,
    });
    useResolveContactInquiryMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Դիտել' }));
    expect(
      screen.queryByRole('button', { name: 'Նշել որպես լուծված' }),
    ).not.toBeInTheDocument();
  });

  test('the status and the order come from the address', () => {
    useAdminContactInquiriesQuery.mockReturnValue({
      data: { pages: [{ results: [] }] },
      isPending: false,
      isError: false,
    });
    renderPage('?status=NEW&sort=oldest');
    expect(useAdminContactInquiriesQuery).toHaveBeenLastCalledWith({
      status: 'NEW',
      sort: 'oldest',
    });
  });

  test('a message that fails to load says so and can be asked for again', async () => {
    const refetch = vi.fn();
    useAdminContactInquiriesQuery.mockReturnValue({
      data: { pages: [{ results: [INQUIRY] }] },
      isPending: false,
      isError: false,
    });
    useAdminContactInquiryDetailQuery.mockReturnValue({
      isError: true,
      error: { status: 500 },
      refetch,
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Դիտել' }));
    await user.click(screen.getByRole('button', { name: 'Կրկին փորձել' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
