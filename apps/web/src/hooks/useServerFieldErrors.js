/**
 * Shows a rejected form submission the accessible way (WCAG 3.3.1): each
 * problem the API reports on one of the form's `fields` becomes that
 * field's own error (`setError`, translated via `getIssueMessage`) and the
 * first one in form order takes focus; when no field is involved (a
 * duplicate address, a network or server failure) the error summary takes
 * focus instead. Returns the ref the summary's focusable wrapper must carry.
 *
 * `fields` lists the form's field names in display order. It must keep its
 * identity between renders (a module constant).
 */

import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { parseApiError, getIssueMessage } from '../utils/apiErrorFeedback.js';

export default function useServerFieldErrors(error, setError, fields) {
  const { t } = useTranslation();
  const errorSummaryRef = useRef(null);

  useEffect(() => {
    const parsed = parseApiError(error);
    if (!parsed) return;
    // The API lists issues in its schema's order, not the form's.
    const fieldIssues = parsed.issues
      .filter((issue) => fields.includes(issue.path))
      .sort((a, b) => fields.indexOf(a.path) - fields.indexOf(b.path));
    fieldIssues.forEach((issue, index) => {
      setError(
        issue.path,
        { type: 'server', message: getIssueMessage(t, issue) },
        { shouldFocus: index === 0 },
      );
    });
    if (fieldIssues.length === 0) errorSummaryRef.current?.focus();
  }, [error, setError, fields, t]);

  return errorSummaryRef;
}
