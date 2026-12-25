/**
 * TwoFactorSettings — the "Two-factor authentication" part of the account
 * settings. The page supplies the heading; this shows the current step
 * (`useTwoFactorSettingsFlow`) and moves focus to it when it changes.
 */

import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { ErrorState, Skeleton } from '@desavii/ui/components/feedback-overlays';
import { Stack } from '@desavii/ui/components/layout';
import { getApiErrorSummary } from '../../../../utils/apiErrorFeedback.js';
import useTwoFactorSettingsFlow from '../../hooks/useTwoFactorSettingsFlow.js';
import { useTwoFactorStatusQuery } from '../../queries/useTwoFactorStatusQuery.js';
import AuthenticatorSetup from '../AuthenticatorSetup/AuthenticatorSetup.jsx';
import RecoveryCodesPanel from '../RecoveryCodesPanel/RecoveryCodesPanel.jsx';
import TwoFactorOverview from './TwoFactorOverview.jsx';
import TwoFactorReauthForm from './TwoFactorReauthForm.jsx';

const LOADING_LINES = 3;

function currentStep({ action, setup, recoveryCodes }) {
  if (recoveryCodes) return 'recoveryCodes';
  if (setup) return 'setup';
  return action ? 'reauthenticate' : 'overview';
}

export default function TwoFactorSettings() {
  const { t } = useTranslation();
  const containerRef = useRef(null);
  const statusQuery = useTwoFactorStatusQuery();
  const flow = useTwoFactorSettingsFlow();
  const step = currentStep(flow);
  const previousStepRef = useRef(step);

  useEffect(() => {
    if (previousStepRef.current === step) return;
    previousStepRef.current = step;
    containerRef.current?.focus();
  }, [step]);

  if (statusQuery.isLoading) return <Skeleton count={LOADING_LINES} />;
  if (statusQuery.isError) {
    return (
      <ErrorState
        title={t('auth.twoFactor.settings.loadFailed')}
        retryLabel={t('auth.sessions.retry')}
        onRetry={() => statusQuery.refetch()}
      />
    );
  }

  return (
    <div ref={containerRef} tabIndex={-1}>
      {step === 'overview' && (
        <TwoFactorOverview status={statusQuery.data} onChoose={flow.choose} />
      )}
      {step === 'reauthenticate' && (
        <TwoFactorReauthForm
          action={flow.action}
          needsSecondFactor={statusQuery.data.is_enabled}
          isPending={flow.isReauthenticating}
          error={flow.error}
          onSubmit={flow.reauthenticate}
          onCancel={flow.cancel}
        />
      )}
      {step === 'setup' && (
        <Stack gap="4">
          <AuthenticatorSetup
            secret={flow.setup.secret}
            otpauthUri={flow.setup.otpauthUri}
            isPending={flow.isConfirmingApp}
            codeError={flow.error && getApiErrorSummary(t, flow.error)}
            onConfirm={flow.confirmApp}
          />
          <Button variant="ghost" fullWidth onClick={flow.cancel}>
            {t('common.cancel')}
          </Button>
        </Stack>
      )}
      {step === 'recoveryCodes' && (
        <RecoveryCodesPanel
          codes={flow.recoveryCodes}
          onContinue={flow.finish}
        />
      )}
    </div>
  );
}
