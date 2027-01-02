/**
 * The form behind every calendar dialog: a period and a few fields. It is
 * checked before it is sent; a refusal by the server (dates that no longer
 * fit, a block somebody has just removed) keeps the dialog open and says
 * why, next to the field it concerns when there is one.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getApiErrorSummary,
  getIssueMessage,
  parseApiError,
} from '../../../../../utils/apiErrorFeedback.js';
import { exceedsMaxDateSpan, MAX_DATE_SPAN_DAYS } from '../inventorySpan.js';

const DATE_FIELDS = new Set(['dateFrom', 'dateTo']);

/**
 * @param {{
 *   initialForm: {from: string, to: string},
 *   validate: (form: object) => {errors: object, values: object},
 *   save: (payload: object) => Promise<any>,
 *   onSaved: () => void,
 *   fieldOf?: Object<string, string>,
 * }} options `validate` checks and converts everything but the dates;
 *   `fieldOf` names the form's field for a request field called otherwise
 */
export default function useDateRangeForm({
  initialForm,
  validate,
  save,
  onSaved,
  fieldOf = {},
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [refusal, setRefusal] = useState(undefined);

  function update(fields) {
    setForm((current) => ({ ...current, ...fields }));
    setRefusal(undefined);
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([field]) =>
            !(field in fields) && !(field === 'dates' && 'from' in fields),
        ),
      ),
    );
  }

  function findDatesError() {
    if (!form.from || !form.to) {
      return t('partner.calendar.blocks.datesRequired');
    }
    return exceedsMaxDateSpan(form.from, form.to)
      ? t('apiErrors.issues.dateSpanTooLong', { maximum: MAX_DATE_SPAN_DAYS })
      : undefined;
  }

  function showRefusal(error) {
    const byField = {};
    parseApiError(error)?.issues.forEach((issue) => {
      const field = DATE_FIELDS.has(issue.path)
        ? 'dates'
        : (fieldOf[issue.path] ?? issue.path);
      if (field === 'dates' || field in form) {
        byField[field] = getIssueMessage(t, issue);
      }
    });
    setErrors(byField);
    if (Object.keys(byField).length === 0) {
      setRefusal(getApiErrorSummary(t, error));
    }
  }

  async function submit() {
    const datesError = findDatesError();
    const checked = validate(form);
    const found = {
      ...checked.errors,
      ...(datesError && { dates: datesError }),
    };
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    try {
      await save({ dateFrom: form.from, dateTo: form.to, ...checked.values });
      onSaved();
    } catch (error) {
      showRefusal(error);
    }
  }

  return { form, errors, refusal, update, submit };
}
