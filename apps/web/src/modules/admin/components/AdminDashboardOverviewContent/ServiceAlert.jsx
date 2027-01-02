/**
 * Says so when a part of the system does not answer, and nothing when all
 * of them do. That the check itself failed is said on its own page.
 */

import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import useSectionHref from '../../hooks/useSectionHref.js';
import { useAdminSystemHealthQuery } from '../../queries/useAdminSystemHealthQuery.js';
import AdminLink from '../shared/AdminLink.jsx';

const PREFIX = 'admin.systemHealth';
const DOWN = 'down';

export default function ServiceAlert() {
  const { t } = useTranslation();
  const sectionHref = useSectionHref();
  const { data } = useAdminSystemHealthQuery();
  if (!data) return null;

  const failing = [
    data.database.status === DOWN && t(`${PREFIX}.tiles.database`),
    data.cache.status === DOWN && t(`${PREFIX}.tiles.cache`),
    ...data.queues
      .filter(({ status }) => status === DOWN)
      .map(({ name }) =>
        t(`${PREFIX}.queues.name.${name}`, { defaultValue: name }),
      ),
  ].filter(Boolean);
  if (failing.length === 0) return null;

  return (
    <Alert variant="danger" title={t('admin.dashboard.serviceAlert.title')}>
      {t('admin.dashboard.serviceAlert.failing', {
        names: failing.join(', '),
      })}{' '}
      <AdminLink href={sectionHref('system-health')}>
        {t('admin.dashboard.serviceAlert.open')}
      </AdminLink>
    </Alert>
  );
}
