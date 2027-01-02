/**
 * NotificationPreferencesSection — per-category in-app/email toggle
 * list. Reuses `Switch` (Phase 11's Settings module primitive) rather
 * than inventing a new toggle control.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Skeleton, ErrorState } from '@desavii/ui/components/feedback-overlays';
import { Switch } from '@desavii/ui/components/form-controls';
import { Stack } from '@desavii/ui/components/layout';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import { useNotificationPreferencesQuery } from '../../queries/useNotificationPreferencesQuery.js';
import { useUpdateNotificationPreferenceMutation } from '../../mutations/useUpdateNotificationPreferenceMutation.js';
import styles from './NotificationPreferencesSection.module.scss';

// Where an email arrives that cannot be turned off.
const COMPANY_CATEGORY = 'PARTNER';

export default function NotificationPreferencesSection({
  hiddenCategories = [],
}) {
  const { t } = useTranslation();
  const {
    data: preferences,
    isPending,
    isError,
    refetch,
  } = useNotificationPreferencesQuery();
  const updateMutation = useUpdateNotificationPreferenceMutation();
  const runAction = useWorkspaceAction();
  const save = (preference, change) =>
    runAction({
      perform: () =>
        updateMutation.mutateAsync({
          category: preference.category,
          inAppEnabled: preference.in_app_enabled,
          emailEnabled: preference.email_enabled,
          ...change,
        }),
      successMessage: t('notifications.preferences.saved'),
      errorMessage: t('notifications.preferences.saveError'),
    });

  return (
    <div>
      <h2 className={styles.heading}>
        {t('notifications.preferences.heading')}
      </h2>
      <p className={styles.description}>
        {t('notifications.preferences.description')}
      </p>

      {isError && (
        <ErrorState
          title={t('notifications.preferences.errorTitle')}
          retryLabel={t('notifications.preferences.errorRetry')}
          onRetry={() => refetch()}
        />
      )}
      {!isError && isPending && (
        <Stack gap="2">
          {Array.from({ length: 6 }, (_, index) => (
            // eslint-disable-next-line react/no-array-index-key -- fixed skeleton count, no real data yet
            <Skeleton key={index} variant="rect" height={48} />
          ))}
        </Stack>
      )}
      {!isError && !isPending && (
        <Stack gap="3">
          {preferences
            .filter(({ category }) => !hiddenCategories.includes(category))
            .map((preference) => (
              <div key={preference.category} className={styles.row}>
                <div>
                  <p className={styles.categoryName}>
                    {t(`notifications.categories.${preference.category}`)}
                  </p>
                  {preference.category === COMPANY_CATEGORY && (
                    <p className={styles.note}>
                      {t('notifications.preferences.suspensionAlwaysEmailed')}
                    </p>
                  )}
                </div>
                <div className={styles.switches}>
                  <Switch
                    checked={preference.in_app_enabled}
                    label={t('notifications.preferences.inApp')}
                    onChange={(event) =>
                      save(preference, { inAppEnabled: event.target.checked })
                    }
                  />
                  <Switch
                    checked={preference.email_enabled}
                    label={t('notifications.preferences.email')}
                    onChange={(event) =>
                      save(preference, { emailEnabled: event.target.checked })
                    }
                  />
                </div>
              </div>
            ))}
        </Stack>
      )}
    </div>
  );
}

NotificationPreferencesSection.propTypes = {
  // News this person can never get, so there is nothing to choose.
  hiddenCategories: PropTypes.arrayOf(PropTypes.string),
};
