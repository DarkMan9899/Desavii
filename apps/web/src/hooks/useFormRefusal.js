/**
 * Puts what the server refused next to the fields it concerns, and returns
 * the sentence for the message above them. Fields must be named as the
 * API names them.
 *
 * @param {(name: string, error: {message: string}) => void} setError -
 *   react-hook-form's.
 * @returns {(error: object) => string}
 */

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getApiErrorSummary,
  getIssueMessage,
  parseApiError,
} from '../utils/apiErrorFeedback.js';

export default function useFormRefusal(setError) {
  const { t } = useTranslation();
  return useCallback(
    (error) => {
      parseApiError(error)?.issues.forEach((issue) =>
        setError(issue.path, { message: getIssueMessage(t, issue) }),
      );
      return getApiErrorSummary(t, error);
    },
    [setError, t],
  );
}
