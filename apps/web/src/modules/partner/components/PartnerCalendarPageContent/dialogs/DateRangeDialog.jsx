/** The frame of every calendar dialog: the period, then its own fields. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Stack } from '@desavii/ui/components/layout';
import DateRangeField from '../../../../../components/workspace/DateRangeField.jsx';
import FormDialog from '../../../../../components/workspace/FormDialog.jsx';

export default function DateRangeDialog({
  title,
  submitLabel,
  onClose,
  isSending,
  dateRangeForm,
  describeDates,
  children,
}) {
  const { t } = useTranslation();
  const { form, errors, refusal, update, submit } = dateRangeForm;
  const hasDates = Boolean(form.from && form.to);

  return (
    <FormDialog
      onClose={onClose}
      title={title}
      submitLabel={submitLabel}
      onSubmit={submit}
      isSending={isSending}
    >
      {refusal && <Alert variant="danger">{refusal}</Alert>}
      <Stack gap="2">
        <DateRangeField
          label={t('partner.calendar.blocks.datesLabel')}
          from={form.from}
          to={form.to}
          error={errors.dates}
          isFutureAllowed
          onChange={update}
        />
        {hasDates && !errors.dates && (
          <p aria-live="polite">{describeDates(form.from, form.to)}</p>
        )}
      </Stack>
      {children}
    </FormDialog>
  );
}

DateRangeDialog.propTypes = {
  title: PropTypes.string.isRequired,
  submitLabel: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
  isSending: PropTypes.bool.isRequired,
  // What `useDateRangeForm` returns.
  dateRangeForm: PropTypes.shape({
    form: PropTypes.shape({
      from: PropTypes.string.isRequired,
      to: PropTypes.string.isRequired,
    }).isRequired,
    errors: PropTypes.shape({ dates: PropTypes.string }).isRequired,
    refusal: PropTypes.string,
    update: PropTypes.func.isRequired,
    submit: PropTypes.func.isRequired,
  }).isRequired,
  // What the chosen dates mean for this dialog, in one sentence.
  describeDates: PropTypes.func.isRequired,
  children: PropTypes.node.isRequired,
};
