/** One message from the public Contact page, with a way to close it. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Button } from '@desavii/ui/components/primitives';
import { Drawer } from '@desavii/ui/components/feedback-overlays';
import {
  useAdminContactInquiryDetailQuery,
  useResolveContactInquiryMutation,
} from '../../../contact/index.js';
import useAdminAction from '../../hooks/useAdminAction.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminDetailState from '../shared/AdminDetailState.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import DetailList from '../shared/DetailList.jsx';
import styles from './InquiryDrawer.module.scss';

const PREFIX = 'admin.contactInquiries';

export default function InquiryDrawer({ inquiry, onClose }) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const query = useAdminContactInquiryDetailQuery(inquiry.id);
  const resolveMutation = useResolveContactInquiryMutation();
  const runAction = useAdminAction();
  const detail = query.data;

  const resolve = () =>
    runAction({
      perform: () => resolveMutation.mutateAsync(inquiry.id),
      successMessage: t(`${PREFIX}.resolveSuccess`),
      errorMessage: t(`${PREFIX}.resolveError`),
    });

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={inquiry.subject}
      closeLabel={t('common.close')}
    >
      {detail ? (
        <Stack gap="4">
          <DetailList
            items={[
              { label: t(`${PREFIX}.columns.name`), value: detail.name },
              {
                label: t(`${PREFIX}.columns.email`),
                value: <a href={`mailto:${detail.email}`}>{detail.email}</a>,
              },
              {
                label: t(`${PREFIX}.columns.type`),
                value: t(`contact.inquiryTypes.${detail.type}`),
              },
              {
                label: t(`${PREFIX}.columns.status`),
                value: (
                  <AdminStatusBadge kind="inquiry" status={detail.status} />
                ),
              },
              {
                label: t(`${PREFIX}.detail.receivedLabel`),
                value: formatDateTime(detail.created_at),
              },
              {
                label: t(`${PREFIX}.detail.messageLabel`),
                value: <p className={styles.message}>{detail.message}</p>,
                isWide: true,
              },
            ]}
          />
          {detail.status === 'NEW' && (
            <Button onClick={resolve} loading={resolveMutation.isPending}>
              {t(`${PREFIX}.resolveAction`)}
            </Button>
          )}
        </Stack>
      ) : (
        <AdminDetailState
          query={query}
          errorTitle={t('workspace.common.loadError')}
        />
      )}
    </Drawer>
  );
}

InquiryDrawer.propTypes = {
  inquiry: PropTypes.shape({
    id: PropTypes.number.isRequired,
    subject: PropTypes.string.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
};
