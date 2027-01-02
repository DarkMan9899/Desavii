/** What people open the workspace to do, for those who may do it. */

import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CalendarRange, Plus } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import {
  PARTNER_CAPABILITIES,
  usePartnerCapability,
} from '../../../availability/index.js';
import { AskAiButton } from '../../../ai/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import styles from './QuickActions.module.scss';

const ICON_SIZE = 16;

export default function QuickActions() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();
  const canManageListings = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_LISTINGS,
  );

  return (
    <>
      <span className={styles.askAi}>
        {' '}
        <AskAiButton
          label={t('partner.dashboard.askAi')}
          initialMessage={t(
            'ai.contextButtons.optimizeDashboardInitialMessage',
          )}
          variant="secondary"
          size="sm"
        />
      </span>
      <Button
        variant="secondary"
        size="sm"
        iconLeft={<CalendarRange size={ICON_SIZE} aria-hidden="true" />}
        onClick={() => navigate(partnerHref('calendar'))}
      >
        {t('partner.nav.calendar')}
      </Button>
      {canManageListings && (
        <Button
          size="sm"
          iconLeft={<Plus size={ICON_SIZE} aria-hidden="true" />}
          onClick={() => navigate(partnerHref('listings/new'))}
        >
          {t('partner.listings.create')}
        </Button>
      )}
    </>
  );
}
