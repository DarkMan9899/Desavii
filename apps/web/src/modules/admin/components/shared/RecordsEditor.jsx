/**
 * A short list of settings-like records that can be added, changed and
 * deleted in place: categories, countries, feature flags. The list is
 * always complete, so the search looks through what is already here.
 *
 * Its texts live together under `textKey`: `heading`, `addAction`,
 * `formCreateTitle`, `formEditTitle`, `deleteConfirmTitle`,
 * `deleteConfirmDescription`, `emptyTitle`, `createSuccess`,
 * `updateSuccess` and `deleteSuccess`.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
  getApiErrorSummary,
} from '../../../../utils/apiErrorFeedback.js';
import useAdminAction from '../../hooks/useAdminAction.js';
import ActionButtons from './ActionButtons.jsx';
import AdminPanel from './AdminPanel.jsx';
import AdminSearchField from './AdminSearchField.jsx';
import AdminTable from './AdminTable.jsx';
import RecordFormDialog from './RecordFormDialog.jsx';
import styles from './RecordsEditor.module.scss';

const ICON_SIZE = 16;
// The server answers either way when other records still use this one.
const IN_USE_KINDS = [API_ERROR_KINDS.CONFLICT, API_ERROR_KINDS.VALIDATION];

const matches = (text, keyword) =>
  text.toLocaleLowerCase().includes(keyword.toLocaleLowerCase());

export default function RecordsEditor({
  textKey,
  resource,
  columns,
  getFields,
  getName,
  getExtras = undefined,
  canWrite,
}) {
  const { t } = useTranslation();
  const runAction = useAdminAction();
  const { listQuery, createMutation, updateMutation, deleteMutation } =
    resource;
  const [keyword, setKeyword] = useState('');
  // `undefined`: closed; `null`: a new record; otherwise the one to change.
  const [edited, setEdited] = useState(undefined);
  const text = (key, values) => t(`${textKey}.${key}`, values);

  const rows = listQuery.data ?? [];
  const shownRows = rows.filter((row) => matches(getName(row), keyword));

  const save = (payload) => {
    const body = { ...payload, ...getExtras?.(edited) };
    return edited
      ? updateMutation.mutateAsync({ id: edited.id, ...body })
      : createMutation.mutateAsync(body);
  };

  const getActions = (row) => [
    {
      id: 'edit',
      label: t('admin.records.editAction'),
      run: () => setEdited(row),
    },
    {
      id: 'delete',
      label: t('admin.records.deleteAction'),
      isRunning:
        deleteMutation.isPending && deleteMutation.variables === row.id,
      run: () =>
        runAction({
          confirmation: {
            title: text('deleteConfirmTitle', { name: getName(row) }),
            description: text('deleteConfirmDescription'),
            confirmLabel: t('admin.records.deleteAction'),
            isDestructive: true,
          },
          perform: () => deleteMutation.mutateAsync(row.id),
          successMessage: text('deleteSuccess'),
          errorMessage: (error) =>
            IN_USE_KINDS.includes(getApiErrorKind(error))
              ? t('admin.records.inUse')
              : getApiErrorSummary(t, error),
        }),
    },
  ];

  return (
    <AdminPanel
      title={text('heading')}
      actions={
        <>
          <div className={styles.search}>
            <AdminSearchField
              label={t('admin.records.searchLabel')}
              value={keyword}
              onSearch={setKeyword}
            />
          </div>
          {canWrite && (
            <Button
              onClick={() => setEdited(null)}
              iconLeft={<Plus size={ICON_SIZE} aria-hidden="true" />}
            >
              {text('addAction')}
            </Button>
          )}
        </>
      }
      isFlush
    >
      <AdminTable
        caption={text('heading')}
        columns={
          canWrite
            ? [
                ...columns,
                {
                  key: 'actions',
                  header: '',
                  render: (row) => <ActionButtons actions={getActions(row)} />,
                },
              ]
            : columns
        }
        rows={shownRows}
        query={listQuery}
        emptyTitle={keyword ? t('admin.records.noMatches') : text('emptyTitle')}
        isFramed={false}
      />
      {edited !== undefined && (
        <RecordFormDialog
          title={
            edited
              ? text('formEditTitle', { name: getName(edited) })
              : text('formCreateTitle')
          }
          fields={getFields(edited)}
          row={edited}
          successMessage={text(edited ? 'updateSuccess' : 'createSuccess')}
          onSave={save}
          onClose={() => setEdited(undefined)}
        />
      )}
    </AdminPanel>
  );
}

const mutationShape = PropTypes.shape({
  mutateAsync: PropTypes.func.isRequired,
  isPending: PropTypes.bool,
});

RecordsEditor.propTypes = {
  textKey: PropTypes.string.isRequired,
  // What `useAdminConfigResource` returned.
  resource: PropTypes.shape({
    listQuery: PropTypes.shape({
      // eslint-disable-next-line react/forbid-prop-types -- row shape is caller-defined
      data: PropTypes.arrayOf(PropTypes.object),
    }).isRequired,
    createMutation: mutationShape.isRequired,
    updateMutation: mutationShape.isRequired,
    deleteMutation: PropTypes.shape({
      mutateAsync: PropTypes.func.isRequired,
      isPending: PropTypes.bool,
      // The id being deleted.
      variables: PropTypes.number,
    }).isRequired,
  }).isRequired,
  // eslint-disable-next-line react/forbid-prop-types -- validated by DataTable itself
  columns: PropTypes.array.isRequired,
  // The form's fields, for the record being changed (`null` for a new one).
  getFields: PropTypes.func.isRequired,
  // What the record is called; also what the search looks through.
  getName: PropTypes.func.isRequired,
  // What a save must repeat although the form does not show it.
  getExtras: PropTypes.func,
  canWrite: PropTypes.bool.isRequired,
};
