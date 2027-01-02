/** Named switches. One is turned on and off right in the list. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Switch } from '@desavii/ui/components/form-controls';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import {
  createFeatureFlag,
  deleteFeatureFlag,
  getFeatureFlags,
  updateFeatureFlag,
} from '../../../../api/admin.js';
import useAdminAction from '../../hooks/useAdminAction.js';
import { useAdminConfigResource } from '../../hooks/useAdminConfigResource.js';
import { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import RecordsEditor from '../shared/RecordsEditor.jsx';
import KEY_PATTERN from './keyPattern.js';

const PREFIX = 'admin.settings.featureFlags';
const RESOURCE = {
  queryKey: ['admin', 'feature-flags'],
  list: () => getFeatureFlags(),
  create: (payload) => createFeatureFlag(payload),
  update: updateFeatureFlag,
  remove: (id) => deleteFeatureFlag(id),
};

export default function FeatureFlagsTab({ canWrite }) {
  const { t } = useTranslation();
  const runAction = useAdminAction();
  const resource = useAdminConfigResource(RESOURCE);
  const { updateMutation } = resource;

  const toggle = (flag, isEnabled) =>
    runAction({
      perform: () =>
        updateMutation.mutateAsync({
          id: flag.id,
          code: flag.code,
          name: flag.name,
          description: flag.description,
          isEnabled,
        }),
      successMessage: t(`${PREFIX}.updateSuccess`),
      errorMessage: t('admin.records.saveError'),
    });

  return (
    <Stack gap="4">
      <Alert variant="info" title={t(`${PREFIX}.notice.title`)}>
        {t(`${PREFIX}.notice.description`)}
      </Alert>
      <RecordsEditor
        textKey={PREFIX}
        resource={resource}
        columns={[
          { key: 'name', header: t(`${PREFIX}.table.name`) },
          { key: 'code', header: t(`${PREFIX}.table.code`) },
          {
            key: 'description',
            header: t(`${PREFIX}.table.description`),
            render: (row) => row.description || EMPTY_VALUE,
          },
          {
            key: 'enabled',
            header: t(`${PREFIX}.table.enabled`),
            render: (row) => (
              <Switch
                checked={row.is_enabled}
                onChange={(event) => toggle(row, event.target.checked)}
                label={t(`${PREFIX}.enabledSwitchLabel`, { name: row.name })}
                disabled={
                  !canWrite ||
                  (updateMutation.isPending &&
                    updateMutation.variables?.id === row.id)
                }
              />
            ),
          },
        ]}
        getFields={() => [
          {
            name: 'code',
            label: t(`${PREFIX}.fields.code`),
            helperText: t('admin.settings.keyHint'),
            invalidMessage: t('admin.settings.keyHint'),
            pattern: KEY_PATTERN,
            isRequired: true,
            isLocked: true,
          },
          {
            name: 'name',
            label: t(`${PREFIX}.fields.name`),
            isRequired: true,
          },
          { name: 'description', label: t(`${PREFIX}.fields.description`) },
        ]}
        getName={({ name }) => name}
        // Changing a flag's name leaves it on or off; a new one is off.
        getExtras={(edited) => ({ isEnabled: edited?.is_enabled ?? false })}
        canWrite={canWrite}
      />
    </Stack>
  );
}

FeatureFlagsTab.propTypes = { canWrite: PropTypes.bool.isRequired };
