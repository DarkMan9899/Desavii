/**
 * Notification delivery queue — Phase 13.
 *
 * Unlike the repeatable sweeps this is a per-job queue: one job per email in
 * `email_outbox`, so that it is sent at once but never inline in the HTTP
 * request that triggered the underlying domain event. The job has no retries
 * of its own: the outbox knows when an email is due again, and
 * `emailOutboxSweep.js` tries it then (TD-096).
 *
 * `requestDelivery` is the plain, directly-callable function
 * `NotificationDeliveryService` is injected with (so it never imports
 * BullMQ directly). `registerNotificationDeliveryWorker` wraps the
 * processing side as a BullMQ Worker; only `server.js` calls it — same
 * "never in app.js/tests" rule the other job files follow, so importing
 * `app.js` for the supertest-driven integration suite never starts a
 * Redis-backed worker as a side effect.
 */

import { Queue, Worker } from 'bullmq';
import { createQueueConnection } from '../../../infrastructure/queue/connection.js';
import { getModuleLogger } from '../../../logging/logger.js';
import { createErrorTracker } from '../../../infrastructure/observability/createErrorTracker.js';

export const NOTIFICATION_DELIVERY_QUEUE_NAME = 'notifications.delivery';

const log = getModuleLogger('notifications');
const errorTracker = createErrorTracker();

/**
 * @returns {{queue: Queue, requestDelivery: (emailId: number) => Promise<void>}}
 */
export function createNotificationDeliveryQueue() {
  const connection = createQueueConnection();
  const queue = new Queue(NOTIFICATION_DELIVERY_QUEUE_NAME, {
    connection,
    defaultJobOptions: { removeOnComplete: true, removeOnFail: true },
  });

  async function requestDelivery(emailId) {
    await queue.add('deliver', { emailId });
  }

  return { queue, requestDelivery };
}

/**
 * @param {object} deps
 * @param {Queue} deps.queue - the same `Queue` instance `requestDelivery` adds jobs to
 * @param {import('../services/emailOutboxService.js').EmailOutboxService} deps.emailOutboxService
 * @returns {{queue: Queue, worker: Worker}} kept open for the process
 *   lifetime; `server.js`'s shutdown handler closes them alongside the
 *   other queues/MySQL pool/Redis connection.
 */
export function registerNotificationDeliveryWorker({
  queue,
  emailOutboxService,
}) {
  const connection = createQueueConnection();

  const worker = new Worker(
    NOTIFICATION_DELIVERY_QUEUE_NAME,
    async (job) => {
      await emailOutboxService.deliver(job.data.emailId);
    },
    { connection },
  );
  worker.on('failed', (job, err) => {
    log.error(
      { err, jobId: job?.id, data: job?.data },
      'Notification delivery job failed; the sweep tries the email again',
    );
    errorTracker.captureException(err, {
      jobName: NOTIFICATION_DELIVERY_QUEUE_NAME,
      jobId: job?.id,
    });
  });

  return { queue, worker };
}

export default createNotificationDeliveryQueue;
