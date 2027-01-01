import { describe, test, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { updateMyCompanyProfile } from '../../../api/partners.js';
import partnerKeys from '../constants/queryKeys.js';
import { useUpdateCompanyProfileMutation } from './useUpdateCompanyProfileMutation.js';

vi.mock('../../../api/partners.js', () => ({
  updateMyCompanyProfile: vi.fn(),
}));

function setUp() {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const { result } = renderHook(() => useUpdateCompanyProfileMutation(3), {
    // eslint-disable-next-line react/prop-types -- a test wrapper
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  return { save: result.current.mutateAsync, invalidate };
}

const DETAILS = { displayName: 'Sevan Tours' };
const EN = { locale: 'en', description: 'About us' };
const RU = { locale: 'ru', description: 'О нас' };

describe('useUpdateCompanyProfileMutation', () => {
  beforeEach(() => updateMyCompanyProfile.mockReset().mockResolvedValue({}));

  test('sends each changed language in a request of its own', async () => {
    await setUp().save({ details: DETAILS, descriptions: [EN, RU] });
    expect(updateMyCompanyProfile.mock.calls).toEqual([
      [3, { ...DETAILS, ...EN }],
      [3, RU],
    ]);
  });

  test('sends the details alone when no description changed', async () => {
    await setUp().save({ details: DETAILS, descriptions: [] });
    expect(updateMyCompanyProfile.mock.calls).toEqual([[3, DETAILS]]);
  });

  test('loads the profile again even after a failure, part may be saved', async () => {
    updateMyCompanyProfile
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('refused'));
    const { save, invalidate } = setUp();
    await expect(
      save({ details: DETAILS, descriptions: [EN, RU] }),
    ).rejects.toThrow('refused');
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: partnerKeys.profile(3),
    });
  });
});
