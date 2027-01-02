import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderModeratorPage, {
  COMPANY,
  DECISION,
  MODERATOR,
  pageOf,
  recordChanged,
} from '../../../../../tests/moderatorFixtures.jsx';
import * as adminApi from '../../../../api/admin.js';
import * as listingsApi from '../../../../api/listings.js';
import * as partnersApi from '../../../../api/partners.js';
import CompanyReviewContent from './CompanyReviewContent.jsx';

vi.mock('../../../../api/admin.js');
vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/partners.js');

const { verification } = hy.admin.partnerDetail;
const open = (auth) =>
  renderModeratorPage(<CompanyReviewContent />, {
    path: '/companies/:id',
    url: '/companies/3',
    auth,
  });

describe('CompanyReviewContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    partnersApi.getAdminPartnerDetail.mockResolvedValue({ data: COMPANY });
    partnersApi.getAdminPartners.mockResolvedValue(pageOf(COMPANY));
    listingsApi.getAdminListings.mockResolvedValue(pageOf());
    adminApi.getModerationDecisions.mockResolvedValue(pageOf(DECISION));
  });

  test('shows what was decided before, by whom and why', async () => {
    open();
    expect(await screen.findByText(DECISION.notes)).toBeInTheDocument();
    expect(screen.getByText(/QA Admin/)).toBeInTheDocument();
    expect(adminApi.getModerationDecisions).toHaveBeenCalledWith(
      expect.objectContaining({ subject: 'COMPANY', targetId: 3 }),
    );
  });

  test('approves on the version that was read, and asks for the counts again', async () => {
    partnersApi.updatePartnerVerificationStatus.mockResolvedValue({
      data: COMPANY,
    });
    open();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: verification.approveAction }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: verification.approveAction,
      }),
    );
    expect(
      await screen.findByText(verification.approveSuccess),
    ).toBeInTheDocument();
    expect(partnersApi.updatePartnerVerificationStatus).toHaveBeenCalledWith(
      3,
      'APPROVED',
      undefined,
      COMPANY.updated_at,
    );
    await waitFor(() =>
      expect(adminApi.getModerationDecisions).toHaveBeenCalledTimes(2),
    );
  });

  test.each(['rejectAction', 'needsChangesAction'])(
    '%s is not sent without a reason the owner can read',
    async (action) => {
      open();
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole('button', { name: verification[action] }),
      );
      const dialog = within(await screen.findByRole('dialog'));
      const send = () =>
        user.click(dialog.getByRole('button', { name: verification[action] }));
      expect(
        dialog.getByText(hy.admin.companyDecision.reasonHint),
      ).toBeVisible();
      await send();
      await user.type(dialog.getByRole('textbox'), '   ');
      await send();
      expect(
        dialog.getByText(hy.admin.companyDecision.reasonRequired),
      ).toBeVisible();
      expect(
        partnersApi.updatePartnerVerificationStatus,
      ).not.toHaveBeenCalled();
    },
  );

  test('a rejection somebody else forestalled is explained, with the note kept', async () => {
    partnersApi.updatePartnerVerificationStatus.mockRejectedValue(
      recordChanged(),
    );
    open();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: verification.rejectAction }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'Wrong website');
    await user.click(
      dialog.getByRole('button', { name: verification.rejectAction }),
    );
    expect(
      await dialog.findByText(hy.apiErrors.codes.RECORD_CHANGED),
    ).toBeInTheDocument();
    expect(dialog.getByRole('textbox')).toHaveValue('Wrong website');
  });

  test('without the right to verify, the application is only readable', async () => {
    open({
      permissions: MODERATOR.permissions.filter(
        (key) => key !== 'partner.verify',
      ),
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ararat Travel' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: verification.approveAction }),
    ).not.toBeInTheDocument();
  });
});
