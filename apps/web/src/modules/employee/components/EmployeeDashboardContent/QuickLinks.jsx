/** What employees open the workspace to do, one press away. */

import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarRange } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { usePartnerHref } from '../../../partner/index.js';

const ICON_SIZE = 16;

export default function QuickLinks() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        iconLeft={<CalendarRange size={ICON_SIZE} aria-hidden="true" />}
        onClick={() => navigate(partnerHref('calendar'))}
      >
        {t('employee.dashboard.openCalendar')}
      </Button>
      <Button
        size="sm"
        iconLeft={<CalendarClock size={ICON_SIZE} aria-hidden="true" />}
        onClick={() => navigate(partnerHref('schedule'))}
      >
        {t('employee.dashboard.openSchedule')}
      </Button>
    </>
  );
}
