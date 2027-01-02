/** The things people come to do most often, for those who may do them. */

import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import useSectionHref from '../../hooks/useSectionHref.js';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import RecordRows from '../shared/RecordRows.jsx';

const PREFIX = 'admin.dashboard.quickActions';
const ACTIONS = [
  { key: 'findUser', sectionId: 'users' },
  { key: 'findBooking', sectionId: 'bookings' },
  { key: 'findListing', sectionId: 'listings', filters: { status: '' } },
  { key: 'checkFlagged', sectionId: 'ai-moderation' },
  { key: 'answerMessages', sectionId: 'messages' },
  { key: 'createPromotion', sectionId: 'promotions' },
  { key: 'writePost', sectionId: 'blog' },
  // Everyone may read the site's pages; only some may change them.
  { key: 'editPages', sectionId: 'cms', permission: 'cms.manage' },
];

export default function QuickActionsPanel() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const sectionHref = useSectionHref();
  const actions = ACTIONS.filter(
    ({ permission }) => !permission || permissions.includes(permission),
  )
    .map((action) => ({
      ...action,
      href: sectionHref(action.sectionId, action.filters),
    }))
    .filter(({ href }) => href !== null);

  return (
    <AdminPanel title={t(`${PREFIX}.heading`)}>
      <RecordRows
        rows={actions.map(({ key, href }) => ({
          key,
          name: <AdminLink href={href}>{t(`${PREFIX}.${key}`)}</AdminLink>,
        }))}
      />
    </AdminPanel>
  );
}
