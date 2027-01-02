import { describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import hy from '../../../../../public/locales/hy/common.json';
import AiUsageReport from './AiUsageReport.jsx';

const texts = hy.ai.usageDashboard;
const stat = (feature, calls, tokens, failures) => ({
  feature_code: feature,
  provider_code: 'UNKNOWN_PROVIDER',
  call_count: calls,
  total_tokens: tokens,
  cache_hits: 0,
  failure_count: failures,
  avg_latency_ms: 300,
});

const show = (query) =>
  render(
    <MemoryRouter initialEntries={['/hy']}>
      <Routes>
        <Route
          path="/:locale"
          element={
            <AiUsageReport
              query={{
                isPending: false,
                isError: false,
                data: undefined,
                refetch: vi.fn(),
                ...query,
              }}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe('AiUsageReport', () => {
  test('adds up every feature and lists the last calls with their result', () => {
    show({
      data: {
        stats: [stat('CHAT', 10, 500, 1), stat('SEARCH', 5, 250, 2)],
        recent: [
          {
            id: 1,
            feature_code: 'CHAT',
            provider_code: 'UNKNOWN_PROVIDER',
            total_tokens: 40,
            latency_ms: 120,
            succeeded: false,
            created_at: '2026-08-01T10:00:00.000Z',
          },
        ],
      },
    });
    [
      ['callCount', '15'],
      ['totalTokens', '750'],
      ['failureCount', '3'],
    ].forEach(([tile, total]) =>
      expect(
        screen
          .getByText(texts.tiles[tile], { selector: 'li span' })
          .closest('li'),
      ).toHaveTextContent(total),
    );
    expect(
      within(
        screen.getByRole('table', { name: texts.recentTable.heading }),
      ).getByText(texts.recentTable.succeededNo),
    ).toBeInTheDocument();
  });

  test('no use yet is said, not drawn as an empty table', () => {
    show({ data: { stats: [], recent: [] } });
    // The same sentence for the sums and for the last calls.
    expect(texts.recentTable.empty).toBe(texts.statsTable.empty);
    expect(screen.getAllByText(texts.statsTable.empty)).toHaveLength(2);
  });

  test('a report that could not be loaded can be asked for again', async () => {
    const refetch = vi.fn();
    show({ isError: true, refetch });
    expect(screen.getByText(texts.error.title)).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: texts.error.retry }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
