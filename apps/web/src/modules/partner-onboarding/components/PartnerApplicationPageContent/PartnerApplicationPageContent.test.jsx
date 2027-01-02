import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import LeaveGuardProvider from '../../../../providers/LeaveGuardProvider.jsx';
import PartnerApplicationPageContent from './PartnerApplicationPageContent.jsx';
import AuthContext from '../../../../contexts/AuthContext.jsx';
import ApiError from '../../../../api/ApiError.js';
import hy from '../../../../../public/locales/hy/common.json';
import * as partnersApi from '../../../../api/partners.js';
import { getActiveCompanyPreference } from '../../../../utils/activeCompanyPreference.js';

vi.mock('../../../../api/partners.js', () => ({
  getMyApplications: vi.fn(),
  getPartnerApplication: vi.fn(),
  createPartnerApplication: vi.fn(),
  updatePartnerApplication: vi.fn(),
  submitPartnerApplication: vi.fn(),
}));

const VERIFIED = { id: 7, email: 'ani@example.test', is_email_verified: true };

const refreshUser = vi.fn().mockResolvedValue({});

function renderPage(user = VERIFIED, partnerships = [], search = '') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const auth = { user, partnerships, refreshUser };
  return render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/hy/partner/apply${search}`]}>
          <ToastProvider>
            <ConfirmProvider>
              <LeaveGuardProvider>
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
              </LeaveGuardProvider>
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
    expect(
      screen.getByRole('textbox', {
        name: hy.partner.profile.fields.descriptionLabel,
      }),
    ).toBeInTheDocument();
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

  test('opens the application that waits before an approved company', async () => {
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
          // Nothing was written, so no language is touched.
          descriptions: {},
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
    partnersApi.getPartnerApplication.mockResolvedValue({
      data: { id: 5, display_name: 'Yerevan Hosts' },
    });
    renderPage();
    expect(
      await screen.findByRole('link', { name: 'Yerevan Hosts' }),
    ).toBeVisible();
    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('link', { name: hy.partnerOnboarding.openWorkspace }),
    ).toHaveAttribute('href', '/hy/partner');
  });

  describe('the company of an application in progress', () => {
    const WAITING = {
      partner_id: 6,
      display_name: 'Gyumri Tours',
      role: 'OWNER',
      verification_status: 'PENDING',
    };
    const WORKING = {
      partner_id: 5,
      display_name: 'Yerevan Hosts',
      role: 'OWNER',
      verification_status: 'APPROVED',
    };
    const { preparation } = hy.partnerOnboarding;

    beforeEach(() => {
      window.localStorage.clear();
      partnersApi.getMyApplications.mockResolvedValue({ data: [WAITING] });
      partnersApi.getPartnerApplication.mockResolvedValue({
        data: { ...WAITING, id: 6 },
      });
    });

    test('opens in the workspace, chosen over another company', async () => {
      partnersApi.getMyApplications.mockResolvedValue({
        data: [WORKING, WAITING],
      });
      const user = userEvent.setup();
      renderPage(VERIFIED, [WORKING, WAITING]);
      expect(await screen.findByText(preparation.title)).toBeVisible();
      expect(screen.getByText(preparation.text)).toBeVisible();
      expect(refreshUser).not.toHaveBeenCalled();

      await user.click(
        screen.getByRole('link', { name: hy.partnerOnboarding.openWorkspace }),
      );
      expect(await screen.findByText('Partner Dashboard')).toBeVisible();
      expect(getActiveCompanyPreference('partner', VERIFIED.id)).toBe(6);
    });

    test.each([
      ['a new application', []],
      ['a changed status', [{ ...WAITING, verification_status: 'DRAFT' }]],
    ])('reads the access again after %s', async (_, partnerships) => {
      renderPage(VERIFIED, partnerships);
      await screen.findByText(preparation.title);
      expect(refreshUser).toHaveBeenCalledTimes(1);
    });
  });

  // Phase 03.3 (D02): any number of companies, each with its own application.
  describe('several companies', () => {
    const { companies: list, status: texts } = hy.partnerOnboarding;
    const company = (id, name, status) => ({
      partner_id: id,
      display_name: name,
      role: 'OWNER',
      verification_status: status,
    });
    const COMPANIES = [
      company(1, 'Approved Hotel', 'APPROVED'),
      company(2, 'Waiting Tours', 'PENDING'),
      company(3, 'Second Waiting', 'PENDING'),
      company(4, 'Rejected Cafe', 'REJECTED'),
    ];
    const nameField = () => screen.findByLabelText(/Հանրային բիզնես անվանում/);
    const link = (name) => screen.getByRole('link', { name });

    beforeEach(() => {
      window.localStorage.clear();
      partnersApi.getMyApplications.mockResolvedValue({ data: COMPANIES });
      partnersApi.getPartnerApplication.mockImplementation(async (id) => ({
        data: {
          id,
          display_name: COMPANIES.find((one) => one.partner_id === id)
            .display_name,
          translations: [],
        },
      }));
    });

    test('are all listed, each with its own state and address', async () => {
      renderPage(VERIFIED, COMPANIES);
      expect(await screen.findByText(list.title)).toBeVisible();
      COMPANIES.forEach(({ partner_id: id, display_name: name }) =>
        expect(link(name)).toHaveAttribute(
          'href',
          `/hy/partner/apply?company=${id}`,
        ),
      );
      expect(screen.getAllByText(texts.PENDING)).toHaveLength(2);
      expect(screen.getByText(texts.APPROVED)).toBeVisible();
      // Without a name in the address: the one that needs its owner most.
      expect(link('Rejected Cafe')).toHaveAttribute('aria-current', 'true');
      expect(await nameField()).toHaveValue('Rejected Cafe');
    });

    test('another one is opened without losing what was typed unasked (TD-206)', async () => {
      const { leave } = hy.common;
      const question = () =>
        screen.queryByRole('dialog', { name: leave.title });
      partnersApi.updatePartnerApplication.mockResolvedValue({ data: {} });
      const user = userEvent.setup();
      renderPage(VERIFIED, COMPANIES, '?company=4');
      await user.type(await nameField(), ' typed');

      // The open one itself keeps it.
      await user.click(link('Rejected Cafe'));
      expect(question()).toBeNull();

      await user.click(link('Waiting Tours'));
      expect(question()).toBeVisible();
      await user.click(screen.getByRole('button', { name: leave.stay }));
      expect(await nameField()).toHaveValue('Rejected Cafe typed');

      await user.click(
        screen.getByRole('button', {
          name: hy.partnerOnboarding.actions.saveDraft,
        }),
      );
      await screen.findByText(hy.partnerOnboarding.toast.draftSaved);
      await user.click(link('Waiting Tours'));
      expect(question()).toBeNull();
      expect(link('Waiting Tours')).toHaveAttribute('aria-current', 'true');
    });

    test('the address decides which one is open', async () => {
      renderPage(VERIFIED, COMPANIES, '?company=3');
      expect(await screen.findByText(texts.notices.PENDING)).toBeVisible();
      expect(partnersApi.getPartnerApplication).toHaveBeenCalledTimes(1);
      expect(partnersApi.getPartnerApplication).toHaveBeenCalledWith(3);
    });

    test('sending one does not open another that needs attention more', async () => {
      const user = userEvent.setup();
      const draftOf = (id) => company(id, `Company ${id}`, 'DRAFT');
      const open = { ...draftOf(7), verification_status: 'NEEDS_CHANGES' };
      partnersApi.getMyApplications
        .mockResolvedValueOnce({ data: [draftOf(6), open] })
        .mockResolvedValue({
          data: [draftOf(6), { ...open, verification_status: 'PENDING' }],
        });
      partnersApi.getPartnerApplication.mockResolvedValue({
        data: {
          id: 7,
          display_name: 'Company 7',
          legal_name: 'Company 7 LLC',
          email: 'seven@example.test',
          phone: '+37410111222',
          translations: [],
        },
      });
      partnersApi.updatePartnerApplication.mockResolvedValue({ data: {} });
      partnersApi.submitPartnerApplication.mockResolvedValue({ data: {} });
      renderPage(VERIFIED, [draftOf(6), open]);
      await nameField();
      await user.click(
        screen.getByRole('button', {
          name: hy.partnerOnboarding.actions.submitForReview,
        }),
      );
      expect(await screen.findByText(texts.notices.PENDING)).toBeVisible();
      expect(link('Company 7')).toHaveAttribute('aria-current', 'true');
      expect(partnersApi.getPartnerApplication).not.toHaveBeenCalledWith(6);
    });

    test('a company that is not theirs is not replaced by another', async () => {
      renderPage(VERIFIED, COMPANIES, '?company=99');
      expect(await screen.findByText(list.missing)).toBeVisible();
      expect(partnersApi.getPartnerApplication).not.toHaveBeenCalled();
      expect(screen.queryByRole('textbox')).toBeNull();
    });

    test('one more is added beside them and then opens', async () => {
      const user = userEvent.setup();
      partnersApi.createPartnerApplication.mockImplementation(async () => {
        const added = company(5, 'New Lodge', 'DRAFT');
        COMPANIES.push(added);
        return { data: { id: 5, display_name: 'New Lodge' } };
      });
      renderPage(VERIFIED, COMPANIES.slice());
      await user.click(await screen.findByRole('link', { name: list.add }));
      expect(await nameField()).toHaveValue('');
      await user.type(await nameField(), 'New Lodge');
      await user.click(
        screen.getByRole('button', {
          name: hy.partnerOnboarding.actions.saveDraft,
        }),
      );
      await waitFor(() =>
        expect(link('New Lodge')).toHaveAttribute('aria-current', 'true'),
      );
      expect(partnersApi.createPartnerApplication).toHaveBeenCalledTimes(1);
      expect(partnersApi.updatePartnerApplication).not.toHaveBeenCalled();
      expect(getActiveCompanyPreference('partner', VERIFIED.id)).toBe(5);
      COMPANIES.pop();
    });

    test('a duplicate is explained, and the one made meanwhile is listed', async () => {
      const user = userEvent.setup();
      partnersApi.getMyApplications
        .mockResolvedValueOnce({ data: [] })
        .mockResolvedValue({ data: [COMPANIES[1]] });
      partnersApi.createPartnerApplication.mockRejectedValue(
        new ApiError({
          code: 'COMPANY_APPLICATION_EXISTS',
          message: 'server text',
          status: 409,
        }),
      );
      renderPage(VERIFIED, [], '?company=new');
      await user.type(await nameField(), 'Waiting Tours');
      await user.click(
        screen.getByRole('button', {
          name: hy.partnerOnboarding.actions.saveDraft,
        }),
      );
      expect(
        await screen.findByText(hy.apiErrors.codes.COMPANY_APPLICATION_EXISTS),
      ).toBeVisible();
      expect(await screen.findByRole('link', { name: 'Waiting Tours' }));
      // What was typed stays.
      expect(await nameField()).toHaveValue('Waiting Tours');
    });
  });

  describe('a rejected company', () => {
    const { status: texts } = hy.partnerOnboarding;
    const REJECTED = {
      partner_id: 4,
      display_name: 'Rejected Cafe',
      role: 'OWNER',
      verification_status: 'REJECTED',
    };
    const open = (details) => {
      partnersApi.getMyApplications.mockResolvedValue({ data: [REJECTED] });
      partnersApi.getPartnerApplication.mockResolvedValue({
        data: {
          id: 4,
          display_name: 'Rejected Cafe',
          legal_name: 'Cafe LLC',
          email: 'cafe@example.test',
          phone: '+37400000004',
          moderation_status: 'PENDING',
          review_note: null,
          translations: [
            { language_code: 'hy', description: 'Սրճարան' },
            { language_code: 'ru', description: 'Кафе' },
          ],
          ...details,
        },
      });
      renderPage(VERIFIED, [REJECTED]);
    };

    test('is told why, corrected in one language and sent again as itself', async () => {
      const user = userEvent.setup();
      partnersApi.updatePartnerApplication.mockResolvedValue({ data: {} });
      partnersApi.submitPartnerApplication.mockResolvedValue({ data: {} });
      open({ review_note: 'The licence has expired.' });
      expect(await screen.findByText('The licence has expired.')).toBeVisible();
      expect(screen.getByText(texts.rejectionReasonLabel)).toBeVisible();
      expect(screen.getByText(texts.notices.REJECTED)).toBeVisible();
      expect(screen.queryByText(texts.suspendedNotice)).toBeNull();

      const description = screen.getByRole('textbox', {
        name: hy.partner.profile.fields.descriptionLabel,
      });
      expect(description).toHaveValue('Սրճարան');
      await user.clear(description);
      await user.type(description, 'Նոր սրճարան');
      await user.click(
        screen.getByRole('button', {
          name: hy.partnerOnboarding.actions.submitForReview,
        }),
      );
      await waitFor(() =>
        expect(partnersApi.submitPartnerApplication).toHaveBeenCalledWith(4),
      );
      expect(partnersApi.updatePartnerApplication).toHaveBeenCalledWith(
        4,
        expect.objectContaining({ descriptions: { hy: 'Նոր սրճարան' } }),
      );
      expect(partnersApi.createPartnerApplication).not.toHaveBeenCalled();
    });

    test('a missing reason is said to be missing', async () => {
      open();
      expect(await screen.findByText(texts.noRejectionReason)).toBeVisible();
    });

    test('a suspension on top of it is named separately', async () => {
      open({ moderation_status: 'FLAGGED' });
      expect(await screen.findByText(texts.suspendedNotice)).toBeVisible();
      expect(screen.getByText(texts.notices.REJECTED)).toBeVisible();
    });

    test('a language without a text stays empty and says what is shown', async () => {
      const user = userEvent.setup();
      open();
      await user.click(await screen.findByRole('tab', { name: 'English' }));
      const description = screen.getByRole('textbox', {
        name: hy.partner.profile.fields.descriptionLabel,
      });
      expect(description).toHaveValue('');
      expect(description).toHaveAccessibleDescription(/English.*Հայերեն/);
    });
  });

  test('a sent application shows every written language by its name', async () => {
    partnersApi.getMyApplications.mockResolvedValue({
      data: [
        {
          partner_id: 3,
          display_name: 'Ararat Adventures',
          verification_status: 'PENDING',
        },
      ],
    });
    partnersApi.getPartnerApplication.mockResolvedValue({
      data: {
        id: 3,
        display_name: 'Ararat Adventures',
        translations: [
          { language_code: 'ru', description: 'Походы' },
          { language_code: 'en', description: 'Hikes' },
        ],
      },
    });
    renderPage();
    expect(await screen.findByText('Походы')).toBeVisible();
    expect(screen.getByText('Hikes')).toBeVisible();
    const label = (language) =>
      hy.partnerOnboarding.fields.descriptionIn.replace(
        '{{language}}',
        language,
      );
    expect(screen.getByText(label('Русский'))).toBeVisible();
    expect(screen.getByText(label('English'))).toBeVisible();
    expect(screen.queryByText(label('Հայերեն'))).toBeNull();
  });
});
