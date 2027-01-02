/**
 * How much waits for a decision: the numbers in the menu and on the
 * Dashboard, from one request. Asked again when the person comes back to
 * the window, and after every decision (`useDecisionRefresh`).
 */

import { useQuery } from '@tanstack/react-query';
import { getModerationQueues } from '../../../api/admin.js';
import { MODERATION_KEY } from '../../admin/index.js';

const STALE_AFTER_MS = 30 * 1000;

export default function useModerationQueuesQuery() {
  return useQuery({
    queryKey: [MODERATION_KEY, 'queues'],
    queryFn: async () => {
      const { data } = await getModerationQueues();
      return data;
    },
    staleTime: STALE_AFTER_MS,
    refetchOnWindowFocus: true,
  });
}
