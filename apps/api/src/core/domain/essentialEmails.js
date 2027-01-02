/**
 * The emails a person receives whatever they chose about emails of that
 * kind. Only what stops their business belongs here (owner decision of
 * 2027-01-02, the suspension of a company); every other email follows the
 * notification preferences.
 */

import { EVENT_TYPES } from '../events/eventTypes.js';

const ESSENTIAL_EVENTS = Object.freeze([EVENT_TYPES.PARTNER_SUSPENDED]);

export const isEssentialEmail = (eventType) =>
  ESSENTIAL_EVENTS.includes(eventType);
