import {
  API_ERROR_KINDS,
  getApiErrorKind,
  getApiErrorSummary,
} from '../../../utils/apiErrorFeedback.js';

// The page's own message says what is usually missing ("it needs a title
// and body"); these kinds have a cause of their own.
const GENERAL_KINDS = [API_ERROR_KINDS.UNKNOWN, API_ERROR_KINDS.VALIDATION];

/**
 * Why a blog action failed, in the interface's language: the server's own
 * text is English only.
 *
 * @param {Function} t
 * @param {object} error
 * @param {string} fallbackKey - the action's own message
 * @returns {string}
 */
export default function describeFailure(t, error, fallbackKey) {
  return GENERAL_KINDS.includes(getApiErrorKind(error))
    ? t(fallbackKey)
    : getApiErrorSummary(t, error);
}
