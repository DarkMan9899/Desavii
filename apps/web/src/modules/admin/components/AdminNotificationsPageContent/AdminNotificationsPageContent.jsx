/**
 * AdminNotificationsPageContent — `/:locale/admin/notifications`. The
 * person's own notifications, the same list every workspace has, and for
 * administrators a way to write one to everyone.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Megaphone } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { NotificationsPageContent } from '../../../notifications/index.js';
import AnnouncementDialog from './AnnouncementDialog.jsx';

const ICON_SIZE = 18;
// The API asks for the role itself here, not for a permission.
const ANNOUNCING_ROLES = ['ADMIN', 'SUPER_ADMIN'];

export default function AdminNotificationsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { roles } = useAuth();
  const canAnnounce = roles.some((role) => ANNOUNCING_ROLES.includes(role));
  const [isAnnouncing, setIsAnnouncing] = useState(false);

  return (
    <>
      <NotificationsPageContent
        audience="admin"
        breadcrumbs={[
          { label: t('admin.nav.dashboard'), href: `/${locale}/admin` },
          {
            label: t('notifications.page.heading'),
            href: `/${locale}/admin/notifications`,
          },
        ]}
        actions={
          canAnnounce && (
            <Button
              onClick={() => setIsAnnouncing(true)}
              iconLeft={<Megaphone size={ICON_SIZE} aria-hidden="true" />}
            >
              {t('admin.notifications.announcement.heading')}
            </Button>
          )
        }
      />
      {isAnnouncing && (
        <AnnouncementDialog onClose={() => setIsAnnouncing(false)} />
      )}
    </>
  );
}
