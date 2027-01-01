/** Finds one active user by name to give a role they do not hold yet. */

import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useAdminUsersQuery } from '../../queries/useAdminUsersQuery.js';
import RecordPickerDialog from './RecordPickerDialog.jsx';

export default function UserPickerDialog({
  title,
  description,
  roleCode,
  heldNote,
  confirmLabel,
  onConfirm,
  onClose,
}) {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const query = useAdminUsersQuery({ keyword, status: 'ACTIVE' });
  const options = useMemo(
    () =>
      (query.data?.pages[0]?.results ?? []).map((user) => ({
        id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        detail: user.email,
        unavailableNote: user.role_codes.includes(roleCode)
          ? heldNote
          : undefined,
      })),
    [query.data, roleCode, heldNote],
  );

  return (
    <RecordPickerDialog
      isOpen
      onClose={onClose}
      title={title}
      description={description}
      searchLabel={t('admin.users.filters.keywordLabel')}
      searchPlaceholder={t('admin.users.filters.keywordPlaceholder')}
      keyword={keyword}
      onSearch={setKeyword}
      query={query}
      options={options}
      emptyText={t('admin.users.empty.title')}
      confirmLabel={confirmLabel}
      onConfirm={onConfirm}
    />
  );
}

UserPickerDialog.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  // The role being given, and what is said of those who already hold it.
  roleCode: PropTypes.string.isRequired,
  heldNote: PropTypes.string.isRequired,
  confirmLabel: PropTypes.string.isRequired,
  // Gets the chosen user; rejects when it failed.
  onConfirm: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
