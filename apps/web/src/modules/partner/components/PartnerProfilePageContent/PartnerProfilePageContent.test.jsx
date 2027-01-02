import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import PartnerProfilePageContent from './PartnerProfilePageContent.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useMyCompanyProfileQuery } from '../../queries/useMyCompanyProfileQuery.js';
import { useUpdateCompanyProfileMutation } from '../../mutations/useUpdateCompanyProfileMutation.js';
import { useUploadCompanyLogoMutation } from '../../mutations/useUploadCompanyLogoMutation.js';
import { useUploadCompanyCoverMutation } from '../../mutations/useUploadCompanyCoverMutation.js';
import hy from '../../../../../public/locales/hy/common.json';

vi.mock('../../../../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: vi.fn(),
}));
vi.mock('../../queries/useMyCompanyProfileQuery.js', () => ({
  useMyCompanyProfileQuery: vi.fn(),
}));
vi.mock('../../mutations/useUpdateCompanyProfileMutation.js', () => ({
  useUpdateCompanyProfileMutation: vi.fn(),
}));
vi.mock('../../mutations/useUploadCompanyLogoMutation.js', () => ({
  useUploadCompanyLogoMutation: vi.fn(),
}));
vi.mock('../../mutations/useUploadCompanyCoverMutation.js', () => ({
  useUploadCompanyCoverMutation: vi.fn(),
}));

// The tests run in the default language, Armenian.
const texts = hy.partner.profile;
const languages = hy.partner.listingWizard.contentLocale;

const PROFILE = {
  id: 3,
  slug: 'sevan-lakeside-tours',
  display_name: 'Sevan Lakeside Tours',
  legal_name: 'Sevan Lakeside LLC',
  standing: 'ACTIVE',
  email: 'contact@sevanlakeside.example',
  phone: '+37400000000',
  website: 'https://sevanlakeside.example',
  logo_url: null,
  cover_url: null,
  social_links: { facebook: 'https://facebook.com/sevan' },
  translations: [
    { language_id: 2, language_code: 'hy', description: 'Մեր մասին' },
  ],
};

function Address() {
  return <output>{useLocation().pathname}</output>;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/partner/profile']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/partner/profile"
              element={<PartnerProfilePageContent />}
            />
            <Route path="*" element={<Address />} />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const loaded = (data) => ({ data, isPending: false, isError: false });
const idle = (mutateAsync) => ({ mutateAsync, isPending: false });
const signInAs = (role) =>
  usePartnerContext.mockReturnValue({
    activePartnerId: 3,
    activePartner: { role },
  });
const description = () =>
  screen.getByRole('textbox', { name: texts.fields.descriptionLabel });
const saveButton = () => screen.getByRole('button', { name: texts.saveAction });

describe('PartnerProfilePageContent', () => {
  let save;
  let uploadLogo;

  beforeEach(() => {
    vi.clearAllMocks();
    save = vi.fn().mockResolvedValue({});
    uploadLogo = vi.fn().mockResolvedValue({});
    signInAs('OWNER');
    useMyCompanyProfileQuery.mockReturnValue(loaded(PROFILE));
    useUpdateCompanyProfileMutation.mockReturnValue(idle(save));
    useUploadCompanyLogoMutation.mockReturnValue(idle(uploadLogo));
    useUploadCompanyCoverMutation.mockReturnValue(idle(vi.fn()));
  });

  test('says so, with a way to retry, when the profile cannot be loaded', async () => {
    const refetch = vi.fn();
    useMyCompanyProfileQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: { status: 500 },
      refetch,
    });
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText(texts.error.title)).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.retry }),
    );
    expect(refetch).toHaveBeenCalled();
  });

  test('links to the public page of the company', () => {
    renderPage();
    expect(
      screen.getByRole('link', { name: texts.viewPublicProfile }),
    ).toHaveAttribute('href', '/hy/companies/sevan-lakeside-tours');
  });

  test('shows the owner the registered legal name, to read only', () => {
    renderPage();
    expect(screen.getByText('Sevan Lakeside LLC')).toBeVisible();
    expect(screen.queryByDisplayValue('Sevan Lakeside LLC')).toBeNull();
  });

  test('leads to a new listing those who manage listings', async () => {
    renderPage();
    await userEvent.click(
      screen.getByRole('button', { name: hy.partner.listings.create }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      '/hy/partner/listings/new',
    );
  });

  test('offers an employee neither', () => {
    signInAs('BOOKING_MANAGER');
    renderPage();
    expect(screen.getByText(PROFILE.display_name)).toBeVisible();
    expect(screen.queryByText('Sevan Lakeside LLC')).toBeNull();
    expect(
      screen.queryByRole('button', { name: hy.partner.listings.create }),
    ).toBeNull();
  });

  test.each(['NOT_APPROVED', 'SUSPENDED'])(
    'links to no public page while the company has none (%s)',
    (standing) => {
      useMyCompanyProfileQuery.mockReturnValue(
        loaded({ ...PROFILE, standing }),
      );
      renderPage();
      expect(screen.getByDisplayValue(PROFILE.display_name)).toBeVisible();
      expect(
        screen.queryByRole('link', { name: texts.viewPublicProfile }),
      ).toBeNull();
    },
  );

  test('saves a changed detail and leaves every description alone', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(saveButton()).toBeDisabled();
    const name = screen.getByDisplayValue('Sevan Lakeside Tours');
    await user.clear(name);
    await user.type(name, 'Sevan Tours');
    expect(screen.getByText(texts.unsaved)).toBeVisible();
    await user.click(saveButton());
    expect(save).toHaveBeenCalledWith({
      details: expect.objectContaining({
        displayName: 'Sevan Tours',
        email: PROFILE.email,
      }),
      descriptions: [],
    });
    expect(await screen.findByText(texts.saveSuccess)).toBeVisible();
    expect(saveButton()).toBeDisabled();
  });

  test('keeps each language its own description', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(description()).toHaveValue('Մեր մասին');
    await user.click(screen.getByRole('tab', { name: languages.en }));
    // Not written yet: empty, not the Armenian text.
    expect(description()).toHaveValue('');
    await user.type(description(), 'About us');
    await user.click(saveButton());
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        descriptions: [{ locale: 'en', description: 'About us' }],
      }),
    );
  });

  test('explains a mistake at its field and sends nothing', async () => {
    const user = userEvent.setup();
    renderPage();
    const website = screen.getByDisplayValue(PROFILE.website);
    await user.clear(website);
    await user.type(website, 'sevanlakeside');
    await user.clear(screen.getByDisplayValue(PROFILE.display_name));
    await user.click(saveButton());
    expect(
      await screen.findByText(texts.validation.websiteInvalid),
    ).toBeVisible();
    expect(
      screen.getByText(texts.validation.displayNameRequired),
    ).toBeVisible();
    expect(save).not.toHaveBeenCalled();
  });

  test('refuses a file that is not a picture', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { container } = renderPage();
    const [logoInput] = container.querySelectorAll('input[type="file"]');
    await user.upload(
      logoInput,
      new File(['text'], 'logo.txt', { type: 'text/plain' }),
    );
    expect(await screen.findByText(texts.uploadValidationError)).toBeVisible();
    expect(uploadLogo).not.toHaveBeenCalled();

    const picture = new File(['png'], 'logo.png', { type: 'image/png' });
    await user.upload(logoInput, picture);
    expect(uploadLogo).toHaveBeenCalledWith(picture);
    expect(await screen.findByText(texts.logoUploadSuccess)).toBeVisible();
  });

  test('shows a member who may not edit the same details as text', () => {
    signInAs('EDITOR');
    renderPage();
    expect(screen.getByText(texts.readOnly)).toBeVisible();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Մեր մասին')).toBeVisible();
    // Advice on pictures is for those who can change them.
    expect(screen.queryByText(texts.pictures.logoHint)).not.toBeInTheDocument();
  });
});
