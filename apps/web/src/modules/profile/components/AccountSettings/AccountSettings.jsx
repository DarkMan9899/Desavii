/**
 * AccountSettings — a staff member's own account on one page of a
 * workspace: security, which notifications to get, and what can be done
 * with the account. The Customer Account has a page for each instead.
 */

import { Stack } from '@desavii/ui/components/layout';
import { Card } from '@desavii/ui/components/primitives';
import { NotificationPreferencesSection } from '../../../notifications/index.js';
import DangerZone from '../DangerZone/DangerZone.jsx';
import SecuritySettings from '../SecuritySettings/SecuritySettings.jsx';
import styles from './AccountSettings.module.scss';

export default function AccountSettings() {
  return (
    <Stack gap="6">
      <SecuritySettings />
      <Card as="div" padding="lg">
        <NotificationPreferencesSection />
      </Card>
      <Card as="div" padding="lg" className={styles.dangerZoneCard}>
        <DangerZone />
      </Card>
    </Stack>
  );
}
