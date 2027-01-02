import { beforeEach, describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import AdminAiModerationPageContent from './AdminAiModerationPageContent.jsx';
import { useAdminAiModerationQueueQuery } from '../../queries/useAdminAiModerationQueueQuery.js';
import { useScoreListingMutation } from '../../mutations/useScoreListingMutation.js';

vi.mock('../../../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ permissions: ['listing.moderate', 'partner.moderate'] }),
}));
vi.mock('../../queries/useAdminAiModerationQueueQuery.js', () => ({
  useAdminAiModerationQueueQuery: vi.fn(),
}));
vi.mock('../../mutations/useScoreListingMutation.js', () => ({
  useScoreListingMutation: vi.fn(),
}));

const ENTRY = {
  listing_id: 42,
  title: 'Cozy Downtown Apartment',
  partner_id: 3,
  partner_display_name: 'Test Partner',
  score: 75,
  signals: ['TITLE_ALL_CAPS', 'POSSIBLE_DUPLICATE_TITLE'],
};
const mutate = vi.fn();

function mockQueue(state) {
  useAdminAiModerationQueueQuery.mockReturnValue({
    data: [ENTRY],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
    ...state,
  });
}

function mockCheck(state) {
  useScoreListingMutation.mockReturnValue({
    mutate,
    isError: false,
    error: null,
    data: undefined,
    ...state,
  });
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin/ai/moderation']}>
      <Routes>
        <Route
          path="/:locale/admin/ai/moderation"
          element={<AdminAiModerationPageContent />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function openCheck() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Ստուգել' }));
  return { user, drawer: screen.getByRole('dialog') };
}

describe('AdminAiModerationPageContent (apps/web/src/modules/admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQueue();
    mockCheck();
  });

  test('a failed queue offers another try', async () => {
    const refetch = vi.fn();
    mockQueue({ data: undefined, isError: true, refetch });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Կրկին փորձել' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  test('a row says how suspicious the listing is and why, and opens it', () => {
    renderPage();
    expect(
      screen.getByRole('heading', { name: 'AI մոդերացիա' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Cozy Downtown Apartment' }),
    ).toHaveAttribute('href', '/hy/admin/listings/42');
    expect(screen.getByRole('link', { name: 'Test Partner' })).toHaveAttribute(
      'href',
      '/hy/admin/partners/3',
    );
    expect(screen.getByText('75 / 100')).toBeInTheDocument();
    expect(
      screen.getByText('Վերնագիրը մեծատառերով, Հնարավոր կրկնվող վերնագիր'),
    ).toBeInTheDocument();
  });

  test('a listing here only for a similar title says so', () => {
    mockQueue({ data: [{ ...ENTRY, score: 30, signals: [] }] });
    renderPage();
    expect(
      screen.getByText('Վերնագիրը նման է այլ հայտարարության'),
    ).toBeInTheDocument();
  });

  test('Check asks about that listing once and shows the answer', async () => {
    renderPage();
    const { drawer } = await openCheck();
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith(42);
    expect(within(drawer).queryByText('AI նշում')).toBeNull();
  });

  test('the answer: suspicion, what was noticed and the AI note', async () => {
    mockCheck({
      data: {
        data: {
          heuristic_score: 55,
          signals: ['DESCRIPTION_TOO_SHORT'],
          ai_note: 'Likely needs manual review.',
        },
      },
    });
    renderPage();
    const { drawer } = await openCheck();
    expect(within(drawer).getByText('55 / 100')).toBeInTheDocument();
    expect(
      within(drawer).getByText('Նկարագրությունը շատ կարճ է'),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByText('Likely needs manual review.'),
    ).toBeInTheDocument();
  });

  test('a failed check is explained in the interface language and can be repeated', async () => {
    mockCheck({
      isError: true,
      error: { status: 500, message: 'Raw server words' },
    });
    renderPage();
    const { user, drawer } = await openCheck();
    expect(
      within(drawer).getByText('Չհաջողվեց ստուգել այս հայտարարությունը'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Raw server words')).toBeNull();
    await user.click(
      within(drawer).getByRole('button', { name: 'Կրկին փորձել' }),
    );
    expect(mutate).toHaveBeenCalledTimes(2);
  });

  test('never decides about a listing itself', () => {
    renderPage();
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(['Ստուգել']);
  });
});
