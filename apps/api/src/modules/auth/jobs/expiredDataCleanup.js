/**
 * Expired data clean-up (TD-090) — hourly. Same shape as the other sweeps;
 * registered only by `server.js`.
 */

import { Queue, Worker } from 'bullmq';
import { createQueueConnection } from '../../../infrastructure/queue/connection.js';
import { createErrorTracker } from '../../../infrastructure/observability/createErrorTracker.js';
import { getModuleLogger } from '../../../logging/logger.js';

const QUEUE_NAME = 'auth.expired-data-cleanup';
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const REPEATABLE_JOB_ID = 'expired-data-cleanup';

const log = getModuleLogger('auth');
const errorTracker = createErrorTracker();

/**
 * @param {object} deps
 * @param {import('../services/expiredDataCleanupService.js').ExpiredDataCleanupService} deps.expiredDataCleanupService
 * @returns {{queue: Queue, worker: Worker}}
 */
export function registerExpiredDataCleanupJob({ expiredDataCleanupService }) {
  const connection = createQueueConnection();
  const queue = new Queue(QUEUE_NAME, { connection });
  const worker = new Worker(
    QUEUE_NAME,
    async () => {
      const removed = await expiredDataCleanupService.run();
      if (removed > 0) log.info({ removed }, 'Expired data removed');
    },
    { connection },
  );
  worker.on('failed', (job, err) => {
    log.error({ err, jobId: job?.id }, 'Expired data clean-up failed');
    errorTracker.captureException(err, { jobName: QUEUE_NAME, jobId: job?.id });
  });
  queue.add(
    'cleanup',
    {},
    {
      repeat: { every: CLEANUP_INTERVAL_MS },
      jobId: REPEATABLE_JOB_ID,
      removeOnComplete: true,
      removeOnFail: true,
    },
  );
  return { queue, worker };
}

export default registerExpiredDataCleanupJob;
