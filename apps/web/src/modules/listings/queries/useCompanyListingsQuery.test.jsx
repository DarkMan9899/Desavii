import { beforeEach, describe, expect, test, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import PropTypes from 'prop-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from 'i18next';
import { searchListings } from '../../../api/search.js';
import { useCompanyListingsQuery } from './useCompanyListingsQuery.js';

vi.mock('../../../api/search.js');

const COMPANY_ID = 7;

function renderQuery() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  function Wrapper({ children }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }
  Wrapper.propTypes = { children: PropTypes.node.isRequired };
  return renderHook(() => useCompanyListingsQuery(COMPANY_ID), {
    wrapper: Wrapper,
  });
}

describe('useCompanyListingsQuery', () => {
  beforeEach(() => vi.resetAllMocks());

  test('loads every page, with the titles in the language of the site', async () => {
    searchListings
      .mockResolvedValueOnce({
        data: [{ id: 1 }],
        meta: { next_cursor: 'second' },
      })
      .mockResolvedValueOnce({ data: [{ id: 2 }], meta: {} });
    const { result } = renderQuery();
    await waitFor(() =>
      expect(result.current.data).toEqual([{ id: 1 }, { id: 2 }]),
    );
    const wanted = { partnerId: COMPANY_ID, locale: i18n.language };
    expect(searchListings).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining(wanted),
    );
    expect(searchListings).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ ...wanted, cursor: 'second' }),
    );
  });
});
