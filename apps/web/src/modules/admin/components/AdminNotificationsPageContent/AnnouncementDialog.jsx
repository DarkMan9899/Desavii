/**
 * Writes one notification to everyone, or to everyone with the chosen
 * roles. It cannot be taken back, so sending asks once more and names who
 * will get it.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  Checkbox,
  Input,
  Textarea,
} from '@desavii/ui/components/form-controls';
import useAdminAction from '../../hooks/useAdminAction.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import { useCreateAnnouncementMutation } from '../../mutations/useCreateAnnouncementMutation.js';
import { PLATFORM_ROLES, roleName } from '../../utils/platformRoles.js';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import FormDialog from '../shared/FormDialog.jsx';
import styles from './AnnouncementDialog.module.scss';

const PREFIX = 'admin.notifications.announcement';
const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
const TITLE_MAX_LENGTH = 255;
const BODY_MAX_LENGTH = 4000;
const BODY_ROWS = 4;
const AUDIENCES = { ALL: 'audienceAll', ROLE: 'audienceRoles' };

export default function AnnouncementDialog({ onClose }) {
  const { t } = useTranslation();
  const { formatNumber } = useAdminFormat();
  const runAction = useAdminAction();
  const mutation = useCreateAnnouncementMutation();
  const [audienceType, setAudienceType] = useState('ALL');
  const [roles, setRoles] = useState([]);
  const [priorityCode, setPriorityCode] = useState('NORMAL');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const isForRoles = audienceType === 'ROLE';

  const toggleRole = (code) =>
    setRoles((current) =>
      current.includes(code)
        ? current.filter((role) => role !== code)
        : [...current, code],
    );

  const handleSubmit = async () => {
    const isSent = await runAction({
      confirmation: {
        title: t(`${PREFIX}.confirmTitle`),
        description: isForRoles
          ? t(`${PREFIX}.confirmRoles`, {
              roles: roles.map((code) => roleName(t, code)).join(', '),
            })
          : t(`${PREFIX}.confirmAll`),
        confirmLabel: t(`${PREFIX}.submitAction`),
      },
      perform: () =>
        mutation.mutateAsync({
          audience: isForRoles ? { type: 'ROLE', roles } : { type: 'ALL' },
          priorityCode,
          payload: { title: title.trim(), body: body.trim() || undefined },
        }),
      successMessage: ({ data }) => ({
        text: t(`${PREFIX}.success`, {
          value: formatNumber(data.recipient_count),
        }),
        variant: 'success',
      }),
      errorMessage: t(`${PREFIX}.error`),
    });
    if (isSent) onClose();
  };

  return (
    <FormDialog
      onClose={onClose}
      title={t(`${PREFIX}.heading`)}
      submitLabel={t(`${PREFIX}.submitAction`)}
      onSubmit={handleSubmit}
      isSending={mutation.isPending}
      isDisabled={!title.trim() || (isForRoles && roles.length === 0)}
    >
      <p className={styles.description}>{t(`${PREFIX}.description`)}</p>
      <AdminFilterSelect
        label={t(`${PREFIX}.audienceLabel`)}
        options={Object.entries(AUDIENCES).map(([value, key]) => ({
          value,
          label: t(`${PREFIX}.${key}`),
        }))}
        value={audienceType}
        onChange={setAudienceType}
      />
      {isForRoles && (
        <fieldset className={styles.roles}>
          <legend className={styles.legend}>
            {t(`${PREFIX}.audienceRoles`)}
          </legend>
          {PLATFORM_ROLES.map((code) => (
            <Checkbox
              key={code}
              label={roleName(t, code)}
              checked={roles.includes(code)}
              onChange={() => toggleRole(code)}
            />
          ))}
        </fieldset>
      )}
      <AdminFilterSelect
        label={t(`${PREFIX}.priorityLabel`)}
        options={PRIORITIES.map((value) => ({
          value,
          label: t(`${PREFIX}.priority.${value}`),
        }))}
        value={priorityCode}
        onChange={setPriorityCode}
      />
      <Input
        label={t(`${PREFIX}.titleLabel`)}
        value={title}
        maxLength={TITLE_MAX_LENGTH}
        onChange={(event) => setTitle(event.target.value)}
        required
      />
      <Textarea
        label={t(`${PREFIX}.bodyLabel`)}
        value={body}
        maxLength={BODY_MAX_LENGTH}
        rows={BODY_ROWS}
        onChange={(event) => setBody(event.target.value)}
      />
    </FormDialog>
  );
}

AnnouncementDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
};
