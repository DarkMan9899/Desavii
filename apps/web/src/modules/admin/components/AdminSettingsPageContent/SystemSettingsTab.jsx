/** Named values kept as JSON. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import {
  createSetting,
  deleteSetting,
  getSettings,
  updateSetting,
} from '../../../../api/admin.js';
import { useAdminConfigResource } from '../../hooks/useAdminConfigResource.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import RecordsEditor from '../shared/RecordsEditor.jsx';
import KEY_PATTERN from './keyPattern.js';

const PREFIX = 'admin.settings.systemSettings';
const JSON_INDENT = 2;
const RESOURCE = {
  queryKey: ['admin', 'settings'],
  list: () => getSettings(),
  create: (payload) => createSetting(payload),
  update: updateSetting,
  remove: (id) => deleteSetting(id),
};

export default function SystemSettingsTab({ canWrite }) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const resource = useAdminConfigResource(RESOURCE);

  return (
    <Stack gap="4">
      <Alert variant="info" title={t(`${PREFIX}.notice.title`)}>
        {t(`${PREFIX}.notice.description`)}
      </Alert>
      <RecordsEditor
        textKey={PREFIX}
        resource={resource}
        columns={[
          { key: 'key', header: t(`${PREFIX}.table.key`) },
          {
            key: 'value',
            header: t(`${PREFIX}.table.value`),
            render: (row) => <code>{JSON.stringify(row.value)}</code>,
          },
          {
            key: 'description',
            header: t(`${PREFIX}.table.description`),
            render: (row) => row.description || EMPTY_VALUE,
          },
          {
            key: 'updatedAt',
            header: t(`${PREFIX}.table.updatedAt`),
            render: (row) => formatDateTime(row.updated_at),
          },
        ]}
        getFields={() => [
          {
            name: 'key',
            label: t(`${PREFIX}.fields.key`),
            helperText: t('admin.settings.keyHint'),
            invalidMessage: t('admin.settings.keyHint'),
            pattern: KEY_PATTERN,
            isRequired: true,
            isLocked: true,
          },
          {
            name: 'value',
            label: t(`${PREFIX}.fields.value`),
            helperText: t(`${PREFIX}.valueHelperText`),
            invalidMessage: t(`${PREFIX}.invalidValueError`),
            type: 'textarea',
            format: (value) => JSON.stringify(value, null, JSON_INDENT),
            parse: JSON.parse,
            isRequired: true,
          },
          { name: 'description', label: t(`${PREFIX}.fields.description`) },
        ]}
        getName={({ key }) => key}
        canWrite={canWrite}
      />
    </Stack>
  );
}

SystemSettingsTab.propTypes = { canWrite: PropTypes.bool.isRequired };
