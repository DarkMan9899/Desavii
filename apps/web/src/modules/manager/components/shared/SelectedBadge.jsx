/** Marks the company the workspace acts for among the others. */

import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';

export default function SelectedBadge() {
  const { t } = useTranslation();
  return (
    <Badge size="sm" variant="info" label={t('manager.companies.selected')} />
  );
}
