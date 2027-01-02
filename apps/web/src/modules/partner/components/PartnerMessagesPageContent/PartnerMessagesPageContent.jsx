/**
 * Messages (`/:locale/{partner|employee|manager}/messages(/:conversationId)`). Conversations
 * belong to the person, whatever company is selected, so each one names its
 * company and booking and leads to it. A conversation the person has as
 * somebody else's guest is named too, but has no page in this workspace.
 */

import { useTranslation } from 'react-i18next';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import {
  PARTNER_CAPABILITIES,
  roleHasCapability,
} from '../../../availability/index.js';
import useCompanyWorkspace from '../../../../hooks/useCompanyWorkspace.js';
import { MessagingPageContent } from '../../../messaging/index.js';
import useListingPageCapability from '../../hooks/useListingPageCapability.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';

export default function PartnerMessagesPageContent() {
  const { t } = useTranslation();
  const partnerHref = usePartnerHref();
  const workspace = useCompanyWorkspace();
  const { partnerships } = usePartnerContext();
  const pages = {
    booking: {
      path: 'bookings',
      capability: PARTNER_CAPABILITIES.VIEW_BOOKINGS,
    },
    listing: { path: 'listings', capability: useListingPageCapability() },
  };

  const describeSubject = (conversation) => {
    const { company, booking_reference: reference } = conversation;
    if (!company) return null;
    const role = partnerships.find(
      ({ partner_id: id }) => id === company.id,
    )?.role;
    const page = pages[conversation.context_type];
    return {
      text: [
        company.name,
        reference && t('partner.messages.booking', { reference }),
      ]
        .filter(Boolean)
        .join(' · '),
      href:
        page && roleHasCapability(role, page.capability)
          ? partnerHref(`${page.path}/${conversation.context_id}`)
          : undefined,
    };
  };

  return (
    <MessagingPageContent
      variant="workspace"
      summary={t('partner.messages.description')}
      breadcrumbs={[
        { label: t(`${workspace}.nav.dashboard`), href: partnerHref() },
        {
          label: t('messaging.page.heading'),
          href: partnerHref('messages'),
        },
      ]}
      describeSubject={describeSubject}
    />
  );
}
