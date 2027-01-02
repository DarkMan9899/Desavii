/**
 * The `updated_at` a reviewer's page showed for the record they are
 * deciding on, sent back with the decision (`core/domain/decisionGuard.js`).
 * Optional: a client that does not send it is not checked.
 */

import { z } from 'zod';

export const seenUpdatedAtSchema = z.iso.datetime({ offset: true }).optional();

export default seenUpdatedAtSchema;
