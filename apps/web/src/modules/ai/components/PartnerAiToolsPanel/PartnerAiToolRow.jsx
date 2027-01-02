/**
 * PartnerAiToolRow — one generate-and-review row, shared by every tool in
 * `PartnerAiToolsPanel`. Content is always shown read-only for the
 * partner to copy themselves; this component never applies it to the
 * listing.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { Textarea } from '@desavii/ui/components/form-controls';
import { Stack, Inline } from '@desavii/ui/components/layout';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
  getApiErrorSummary,
} from '../../../../utils/apiErrorFeedback.js';

export default function PartnerAiToolRow({
  label,
  extraInput = null,
  mutation,
  onGenerate,
}) {
  const { t } = useTranslation();
  const content = mutation.data?.data?.content ?? '';

  return (
    <Stack gap="2">
      <Inline gap="2" align="flex-end">
        <strong>{label}</strong>
        {extraInput}
        <Button
          type="button"
          size="sm"
          disabled={mutation.isPending}
          onClick={onGenerate}
        >
          {mutation.isPending
            ? t('ai.partnerTools.generating')
            : t('ai.partnerTools.generate')}
        </Button>
      </Inline>
      {mutation.isError && (
        <span role="alert">
          {getApiErrorKind(mutation.error) === API_ERROR_KINDS.UNKNOWN
            ? t('ai.partnerTools.error')
            : getApiErrorSummary(t, mutation.error)}
        </span>
      )}
      {content && (
        <Textarea
          label={t('ai.partnerTools.resultLabel')}
          value={content}
          onChange={() => {}}
          disabled
          rows={3}
        />
      )}
    </Stack>
  );
}

PartnerAiToolRow.propTypes = {
  label: PropTypes.string.isRequired,
  extraInput: PropTypes.node,
  // eslint-disable-next-line react/forbid-prop-types -- a React Query UseMutationResult, not a plain data object this component owns the shape of
  mutation: PropTypes.object.isRequired,
  onGenerate: PropTypes.func.isRequired,
};
