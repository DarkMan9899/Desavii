/**
 * AcceptInvitationPageContent — `/:locale/partner/invitations/:token`:
 * joining a company by the link from its email. Behind `RequireAuth` only,
 * which brings the person back here after signing in or registering: they
 * belong to no company yet.
 *
 * The server tells an expired invitation (`INVITATION_EXPIRED`) from one
 * that is not there; a used one counts as not there. The link is a secret
 * for one person, so the page is never indexed.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Handshake } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { Container, Stack } from '@desavii/ui/components/layout';
import {
  Alert,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import EditorialPageHero from '../../../../components/EditorialPageHero/EditorialPageHero.jsx';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import useNoIndex from '../../../../seo/useNoIndex.js';
import { workspaceOfRole } from '../../../../utils/companyMemberships.js';
import { setActiveCompanyPreference } from '../../../../utils/activeCompanyPreference.js';
import { useInvitationPreviewQuery } from '../../queries/useInvitationPreviewQuery.js';
import { useAcceptInvitationMutation } from '../../mutations/useAcceptInvitationMutation.js';
import styles from './AcceptInvitationPageContent.module.scss';

const PREFIX = 'partner.acceptInvitation';
// Answers of the server about the invitation itself; anything else is a
// failure to ask, and can be tried again.
const REFUSALS = {
  INVITATION_EXPIRED: 'expired',
  NOT_FOUND: 'notFound',
};

const invitationShape = PropTypes.shape({
  partner_name: PropTypes.string.isRequired,
  role: PropTypes.string,
  role_name: PropTypes.string,
  email: PropTypes.string.isRequired,
});

function InvitationProblem({ query }) {
  const { t } = useTranslation();
  const refusal = REFUSALS[query.error?.code];

  if (!refusal) {
    return (
      <ErrorState
        title={t('workspace.common.loadError')}
        headingLevel={1}
        retryLabel={t('workspace.common.retry')}
        onRetry={query.refetch}
      />
    );
  }
  return (
    <ErrorState
      title={t(`${PREFIX}.${refusal}Title`)}
      headingLevel={1}
      description={t(`${PREFIX}.${refusal}Description`)}
    />
  );
}

InvitationProblem.propTypes = {
  query: PropTypes.shape({
    error: PropTypes.shape({ code: PropTypes.string }),
    refetch: PropTypes.func,
  }).isRequired,
};

function Invitation({ invitation, roleName }) {
  const { t } = useTranslation();
  const { locale, token } = useParams();
  const navigate = useNavigate();
  const runAction = useWorkspaceAction();
  const { user, refreshUser } = useAuth();
  const acceptMutation = useAcceptInvitationMutation();
  const workspace = workspaceOfRole(invitation.role);
  const isForSomeoneElse =
    user?.email.toLowerCase() !== invitation.email.toLowerCase();

  async function accept() {
    const isDone = await runAction({
      perform: async () => {
        const { data } = await acceptMutation.mutateAsync(token);
        // Someone with other companies lands in the one just joined.
        setActiveCompanyPreference(workspace, user.id, data.partner_id);
        await refreshUser();
      },
      successMessage: t(`${PREFIX}.success`),
      errorMessage: t(`${PREFIX}.error`),
    });
    if (isDone) navigate(`/${locale}/${workspace}`, { replace: true });
  }

  return (
    <Panel title={t(`${PREFIX}.panelTitle`)}>
      <Stack gap="6">
        <DetailList
          items={[
            { label: t(`${PREFIX}.company`), value: invitation.partner_name },
            { label: t(`${PREFIX}.role`), value: roleName },
            {
              label: t(`${PREFIX}.access`),
              value: t(`partner.staff.roleSummaries.${invitation.role}`, {
                defaultValue: '',
              }),
              isWide: true,
            },
            { label: t(`${PREFIX}.sentTo`), value: invitation.email },
          ]}
        />
        {isForSomeoneElse ? (
          <Alert variant="warning">
            <p className={styles.text}>
              {t(`${PREFIX}.emailMismatch`, {
                invitedEmail: invitation.email,
              })}
            </p>
            <p className={styles.text}>
              {t(`${PREFIX}.signedInAs`, { email: user?.email })}
            </p>
          </Alert>
        ) : (
          <div>
            <Button
              size="lg"
              loading={acceptMutation.isPending}
              onClick={() => accept()}
            >
              {t(`${PREFIX}.acceptAction`)}
            </Button>
          </div>
        )}
      </Stack>
    </Panel>
  );
}

Invitation.propTypes = {
  invitation: invitationShape.isRequired,
  roleName: PropTypes.string.isRequired,
};

export default function AcceptInvitationPageContent() {
  const { t } = useTranslation();
  const { locale, token } = useParams();
  const query = useInvitationPreviewQuery(token);
  useNoIndex();

  if (!query.data) {
    return (
      <Container size="narrow" className={styles.page}>
        {query.isPending ? (
          <Skeleton variant="text" width="60%" />
        ) : (
          <InvitationProblem query={query} />
        )}
      </Container>
    );
  }

  const partnerName = query.data.partner_name;
  // The localized label of the role (every Employee code reads
  // "Employee"), the stored name for one this version does not know.
  const roleName = t(`partner.staff.roles.${query.data.role}`, {
    defaultValue: query.data.role_name,
  });

  return (
    <Container size="narrow" className={styles.page}>
      <EditorialPageHero
        breadcrumbItems={[{ label: t('nav.home'), href: `/${locale}` }]}
        heroSeed={partnerName}
        icon={Handshake}
        title={t(`${PREFIX}.heading`, { partnerName })}
        lead={t(`${PREFIX}.description`, { partnerName, roleName })}
      />
      <Invitation invitation={query.data} roleName={roleName} />
    </Container>
  );
}
