import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderModeratorPage, {
  DECISION,
  address,
  pageOf,
} from '../../../../../tests/moderatorFixtures.jsx';
import * as adminApi from '../../../../api/admin.js';
import DecisionHistoryContent from './DecisionHistoryContent.jsx';

vi.mock('../../../../api/admin.js');

const texts = hy.moderator.history;
const REVIEW_DECISION = {
  ...DECISION,
  id: 91,
  subject: 'REVIEW',
  action: 'review.moderation_status_changed',
  target_id: 9,
  decision: 'APPROVED',
  previous: 'APPROVED',
  notes: null,
  closed_reports: 2,
  listing_title: 'Sevan Terrace',
};
const open = (search = '') =>
  renderModeratorPage(<DecisionHistoryContent />, {
    path: '/history',
    url: `/history${search}`,
  });

describe('DecisionHistoryContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    adminApi.getModerationDecisions.mockResolvedValue(
      pageOf(DECISION, REVIEW_DECISION),
    );
  });

  test('says what was decided, about which record, by whom and why', async () => {
    open();
    const row = (
      await screen.findByRole('link', { name: 'Ararat Travel' })
    ).closest('tr');
    expect(within(row).getByText(DECISION.notes)).toBeInTheDocument();
    expect(within(row).getByText('QA Admin')).toBeInTheDocument();
    expect(
      within(row).getByRole('link', { name: 'Ararat Travel' }),
    ).toHaveAttribute('href', '/hy/moderator/companies/3');
  });

  test('a review left as it was shows one status and the reports it closed', async () => {
    open();
    const row = (
      await screen.findByRole('link', { name: /Sevan Terrace/ })
    ).closest('tr');
    expect(
      within(row).getAllByText(
        hy.admin.reviewModeration.moderationStatus.APPROVED,
      ),
    ).toHaveLength(1);
    expect(
      within(row).getByText(texts.closedReports.replace('{{count}}', '2')),
    ).toBeInTheDocument();
  });

  test('filters by subject, by person and by the dates of the address', async () => {
    open('?dateFrom=2026-12-01&dateTo=2026-12-28');
    const user = userEvent.setup();
    await screen.findByRole('link', { name: 'Ararat Travel' });
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`^${hy.workspace.common.filters}`),
      }),
    );
    await user.click(
      screen.getByRole('combobox', { name: texts.table.subject }),
    );
    await user.click(
      screen.getByRole('option', { name: texts.subject.COMPANY }),
    );
    await user.click(screen.getByRole('combobox', { name: texts.table.actor }));
    await user.click(screen.getByRole('option', { name: texts.onlyMine }));
    expect(adminApi.getModerationDecisions.mock.lastCall[0]).toMatchObject({
      subject: 'COMPANY',
      isOwn: 'true',
      dateFrom: '2026-12-01',
      dateTo: '2026-12-28',
    });
    expect(address()).toContain('subject=COMPANY');
  });
});
