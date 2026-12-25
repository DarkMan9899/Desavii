/**
 * ConfirmEmailPageContent — opened from the email an existing account asked for
 * (`account/verify-email/:token`, Phase 1.8 closure). The API accepts the
 * link only for the account that is signed in here, so the address is shown
 * and confirmed with a click rather than by merely opening the page.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Button, Card } from '@desavii/ui/components/primitives';
import { Section, Stack } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import EmailVerificationNotice from '../../../../components/EmailVerificationNotice/EmailVerificationNotice.jsx';
import PageHeader from '../../../../components/PageHeader/PageHeader.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useConfirmEmailMutation } from '../../mutations/useConfirmEmailMutation.js';
import text from '../../styles/text.module.scss';

function ConfirmEmail() {
  const { t } = useTranslation();
  const { token } = useParams();
  const { user } = useAuth();
  const { mutate, isPending, error } = useConfirmEmailMutation();

  if (user.is_email_verified) {
    return (
      <Alert variant="success">
        <p className={text.text}>
          {t('auth.verifyEmail.confirmed', { email: user.email })}
        </p>
      </Alert>
    );
  }
  if (error) {
    return (
      <Stack gap="4">
        <ApiErrorAlert error={error} />
        <EmailVerificationNotice />
      </Stack>
    );
  }
  return (
    <Stack gap="4">
      <p className={text.text}>
        {t('auth.verifyEmail.accountLead', { email: user.email })}
      </p>
      <div>
        <Button loading={isPending} onClick={() => mutate({ token })}>
          {t('auth.verifyEmail.accountSubmit')}
        </Button>
      </div>
    </Stack>
  );
}

export default function ConfirmEmailPageContent() {
  const { t } = useTranslation();
  return (
    <Section spacing="default">
      <PageHeader title={t('auth.verifyEmail.accountTitle')} />
      <Card as="div" padding="lg">
        <ConfirmEmail />
      </Card>
    </Section>
  );
}
