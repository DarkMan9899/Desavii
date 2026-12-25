/**
 * Email outbox sweep (TD-096) — every minute, sends the emails that are due:
 * those whose first try failed, and those whose job was lost with Redis or a
 * restart. Same shape as the other sweeps; registered only by `server.js`.
 */

import { Queue, Worker } from 'bullmq';
import { createQueueConnection } from '../../../infrastructure/queue/connection.js';
import { createErrorTracker } from '../../../infrastructure/observability/createErrorTracker.js';
import { getModuleLogger } from '../../../logging/logger.js';

const QUEUE_NAME = 'notifications.email-outbox-sweep';
const SWEEP_INTERVAL_MS = 60 * 1000;
const REPEATABLE_JOB_ID = 'email-outbox-sweep';

const log = getModuleLogger('notifications');
const errorTracker = createErrorTracker();

/**
 * @param {object} deps
 * @param {import('../services/emailOutboxService.js').EmailOutboxService} deps.emailOutboxService
 * @returns {{queue: Queue, worker: Worker}}
 */
export function registerEmailOutboxSweepJob({ emailOutboxService }) {
  const connection = createQueueConnection();
  const queue = new Queue(QUEUE_NAME, { connection });
  const worker = new Worker(
    QUEUE_NAME,
    async () => {
      const result = await emailOutboxService.sendDue();
      if (result.due > 0) log.info(result, 'Email outbox sweep completed');
      await emailOutboxService.deleteOld();
    },
    { connection },
  );
  worker.on('failed', (job, err) => {
    log.error({ err, jobId: job?.id }, 'Email outbox sweep run failed');
    errorTracker.captureException(err, { jobName: QUEUE_NAME, jobId: job?.id });
  });
  queue.add(
    'sweep',
    {},
    {
      repeat: { every: SWEEP_INTERVAL_MS },
      jobId: REPEATABLE_JOB_ID,
      removeOnComplete: true,
      removeOnFail: true,
    },
  );
  return { queue, worker };
}

export default registerEmailOutboxSweepJob;
