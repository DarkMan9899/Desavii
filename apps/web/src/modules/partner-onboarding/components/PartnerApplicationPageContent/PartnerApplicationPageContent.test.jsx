import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import PartnerApplicationPageContent from './PartnerApplicationPageContent.jsx';
import AuthContext from '../../../../contexts/AuthContext.jsx';
import ApiError from '../../../../api/ApiError.js';
import hy from '../../../../../public/locales/hy/common.json';
import * as partnersApi from '../../../../api/partners.js';

vi.mock('../../../../api/partners.js', () => ({
  getMyApplications: vi.fn(),
  getPartnerApplication: vi.fn(),
  createPartnerApplication: vi.fn(),
  updatePartnerApplication: vi.fn(),
  submitPartnerApplication: vi.fn(),
}));

const VERIFIED = { email: 'ani@example.test', is_email_verified: true };

const refreshUser = vi.fn().mockResolvedValue({});

function renderPage(user = VERIFIED) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const auth = { user, partnerships: [], refreshUser };
  return render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/hy/partner/apply']}>
          <ToastProvider>
            <ConfirmProvider>
              <Routes>
                <Route
                  path="/:locale/partner/apply"
                  element={<PartnerApplicationPageContent />}
                />
                <Route
                  path="/:locale/partner"
                  element={<div>Partner Dashboard</div>}
                />
              </Routes>
            </ConfirmProvider>
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

describe('PartnerApplicationPageContent (apps/web/src/modules/partner-onboarding)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refreshUser.mockResolvedValue({});
  });

  test('shows the create form for a first-time applicant', async () => {
    partnersApi.getMyApplications.mockResolvedValue({ data: [] });
    renderPage();

    expect(
      await screen.findByLabelText(/Հանրային բիզնես անվանում/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Պահպանել սևագիրը' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Ուղարկել վերանայման' }),
    ).toBeInTheDocument();
  });

  test('offers a new application after every prior one was rejected', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 1,
          slug: 'old-co',
          display_name: 'Old Co',
          role: 'OWNER',
          verification_status: 'REJECTED',
        },
      ],
    });
    renderPage();

    expect(
      await screen.findByLabelText(/Հանրային բիզնես անվանում/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Ձեր նախորդ հայտը չի հաստատվել։ Կարող եք ներկայացնել նոր հայտ ստորև։',
      ),
    ).toBeInTheDocument();
  });

  test('shows the editable draft view when an in-progress application exists', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 2,
          slug: 'sunrise-tours',
          display_name: 'Sunrise Tours',
          role: 'OWNER',
          verification_status: 'DRAFT',
        },
      ],
    });
    partnersApi.getPartnerApplication.mockResolvedValue({
      data: {
        id: 2,
        slug: 'sunrise-tours',
        display_name: 'Sunrise Tours',
        legal_name: '',
        email: '',
        phone: '',
        website: '',
        description: '',
        verification_status: 'DRAFT',
        review_note: null,
      },
    });
    renderPage();

    expect(
      await screen.findByRole('button', { name: 'Պահպանել սևագիրը' }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue('Sunrise Tours')).toBeInTheDocument();
  });

  test('is read-only and shows a notice while PENDING', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 3,
          slug: 'ararat-adventures',
          display_name: 'Ararat Adventures',
          role: 'OWNER',
          verification_status: 'PENDING',
        },
      ],
    });
    partnersApi.getPartnerApplication.mockResolvedValue({
      data: {
        id: 3,
        slug: 'ararat-adventures',
        display_name: 'Ararat Adventures',
        legal_name: 'Ararat Adventures LLC',
        email: 'contact@ararat.example',
        phone: '+37400000000',
        website: '',
        description: '',
        verification_status: 'PENDING',
        review_note: null,
      },
    });
    renderPage();

    expect(
      await screen.findByText(
        'Ձեր հայտը գտնվում է վերանայման փուլում։ Կտեղեկացնենք որոշման կայացումից անմիջապես հետո։',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Պահպանել սևագիրը' }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText('Ararat Adventures LLC')).toBeVisible();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  test('shows the admin review note while NEEDS_CHANGES and allows resubmission', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 4,
          slug: 'dilijan-cabins',
          display_name: 'Dilijan Cabins',
          role: 'OWNER',
          verification_status: 'NEEDS_CHANGES',
        },
      ],
    });
    partnersApi.getPartnerApplication.mockResolvedValue({
      data: {
        id: 4,
        slug: 'dilijan-cabins',
        display_name: 'Dilijan Cabins',
        legal_name: 'Dilijan Cabins LLC',
        email: 'contact@dilijan.example',
        phone: '+37400000001',
        website: '',
        description: '',
        verification_status: 'NEEDS_CHANGES',
        review_note: 'Please add a valid business phone number.',
      },
    });
    renderPage();

    expect(
      await screen.findByText('Please add a valid business phone number.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Ուղարկել վերանայման' }),
    ).toBeEnabled();
  });

  // Phase 1.5 (owner decision "minimal unblock"): one account may own
  // several companies, so an approved owner is no longer sent away from
  // this page; with nothing in progress they get the same create form a
  // first-time applicant gets, without the "previous application was not
  // approved" notice, which is only true after a rejection.
  test('lets the owner of an approved company start another company', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 5,
          slug: 'yerevan-hosts',
          display_name: 'Yerevan Hosts',
          role: 'OWNER',
          verification_status: 'APPROVED',
        },
      ],
    });
    renderPage();

    expect(
      await screen.findByLabelText(/Հանրային բիզնես անվանում/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Partner Dashboard')).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        'Ձեր նախորդ հայտը չի հաստատվել։ Կարող եք ներկայացնել նոր հայտ ստորև։',
      ),
    ).not.toBeInTheDocument();
  });

  test('still shows an in-progress application instead of a second create form', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 5,
          slug: 'yerevan-hosts',
          display_name: 'Yerevan Hosts',
          role: 'OWNER',
          verification_status: 'APPROVED',
        },
        {
          partner_id: 6,
          slug: 'gyumri-tours',
          display_name: 'Gyumri Tours',
          role: 'OWNER',
          verification_status: 'PENDING',
        },
      ],
    });
    partnersApi.getPartnerApplication.mockResolvedValue({
      data: {
        id: 6,
        slug: 'gyumri-tours',
        display_name: 'Gyumri Tours',
        legal_name: 'Gyumri Tours LLC',
        email: 'contact@gyumri.example',
        phone: '+37400000006',
        website: '',
        description: '',
        verification_status: 'PENDING',
        review_note: null,
      },
    });
    renderPage();

    expect(
      await screen.findByText(
        'Ձեր հայտը գտնվում է վերանայման փուլում։ Կտեղեկացնենք որոշման կայացումից անմիջապես հետո։',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Պահպանել սևագիրը' }),
    ).not.toBeInTheDocument();
  });

  test('submitting the create form creates the application then submits it for review', async () => {
    const user = userEvent.setup();
    partnersApi.getMyApplications.mockResolvedValue({ data: [] });
    partnersApi.createPartnerApplication.mockResolvedValue({
      data: { id: 9, display_name: 'New Co' },
    });
    partnersApi.submitPartnerApplication.mockResolvedValue({ data: {} });
    renderPage();

    await screen.findByLabelText(/Հանրային բիզնես անվանում/);
    await user.type(
      screen.getByLabelText(/Հանրային բիզնես անվանում/),
      'New Co',
    );
    await user.type(
      screen.getByLabelText(/^Իրավաբանական անվանում/),
      'New Co LLC',
    );
    await user.type(
      screen.getByLabelText(/^Բիզնես էլ. փոստ/),
      'contact@newco.example',
    );
    await user.type(screen.getByLabelText(/^Բիզնես հեռախոս/), '+37400000002');

    await user.click(
      screen.getByRole('button', { name: 'Ուղարկել վերանայման' }),
    );

    await waitFor(() => {
      expect(partnersApi.createPartnerApplication).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: 'New Co',
          legalName: 'New Co LLC',
          email: 'contact@newco.example',
          phone: '+37400000002',
        }),
      );
    });
    await waitFor(() => {
      expect(partnersApi.submitPartnerApplication).toHaveBeenCalledWith(9);
    });
  });

  test('an account without a confirmed address is told before applying, and a refusal is explained in its language', async () => {
    partnersApi.getMyApplications.mockResolvedValue({ data: [] });
    partnersApi.createPartnerApplication.mockRejectedValue(
      new ApiError({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'server text',
        status: 403,
      }),
    );
    const user = userEvent.setup();
    renderPage({ ...VERIFIED, is_email_verified: false });

    await user.type(
      await screen.findByLabelText(/Հանրային բիզնես անվանում/),
      'Ani Hotels',
    );
    expect(screen.getByText(hy.auth.emailNotice.title)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Պահպանել սևագիրը' }));

    expect(
      await screen.findByText(hy.apiErrors.codes.EMAIL_NOT_VERIFIED),
    ).toBeInTheDocument();
    expect(screen.queryByText('server text')).toBeNull();
  });

  test('says which fields are missing instead of sending an incomplete application', async () => {
    partnersApi.getMyApplications.mockResolvedValue({ data: [] });
    const user = userEvent.setup();
    renderPage();
    const name = await screen.findByLabelText(/Հանրային բիզնես անվանում/);
    const send = screen.getByRole('button', { name: 'Ուղարկել վերանայման' });
    const missing = () =>
      screen.findAllByText(hy.partnerOnboarding.fields.requiredToSubmit);
    await user.click(send);
    expect(await missing()).toHaveLength(4);
    expect(name).toHaveFocus();

    await user.type(name, 'New Co');
    await user.click(send);
    expect(await missing()).toHaveLength(3);
    expect(screen.getByLabelText(/^Իրավաբանական անվանում/)).toHaveFocus();
    expect(partnersApi.createPartnerApplication).not.toHaveBeenCalled();
  });

  test('offers no empty form over a draft that could not be loaded', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 2,
          display_name: 'Sunrise Tours',
          verification_status: 'DRAFT',
        },
      ],
    });
    partnersApi.getPartnerApplication.mockRejectedValue(new Error('down'));
    renderPage();
    expect(
      await screen.findByText(hy.workspace.common.loadError),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Պահպանել սևագիրը' }),
    ).not.toBeInTheDocument();
  });

  test('reads the access again when an approval is news to this tab', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 5,
          display_name: 'Yerevan Hosts',
          verification_status: 'APPROVED',
        },
      ],
    });
    renderPage();
    expect(await screen.findByText('Yerevan Hosts')).toBeVisible();
    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('link', { name: hy.partnerOnboarding.approved.open }),
    ).toHaveAttribute('href', '/hy/partner');
  });
});
