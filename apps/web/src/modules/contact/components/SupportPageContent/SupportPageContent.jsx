/**
 * `/:locale/account/support` — where a customer finds an answer or asks for
 * one. The platform keeps no list of a person's requests: the answer comes
 * by email, and the page says so.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { CircleHelp, LifeBuoy, TicketsPlane } from 'lucide-react';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import ActionCards from '../../../../components/ActionCards/ActionCards.jsx';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { SUPPORT_EMAIL } from '../../constants/supportContacts.js';
import ContactInquiryForm from '../ContactInquiryForm/ContactInquiryForm.jsx';

export default function SupportPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { user } = useAuth();

  return (
    <AccountPage
      title={t('account.nav.support')}
      description={t('contact.support.description')}
    >
      <ActionCards
        label={t('contact.support.answers')}
        actions={[
          {
            id: 'booking',
            icon: TicketsPlane,
            title: t('contact.support.bookingTitle'),
            hint: t('contact.support.bookingHint'),
            href: `/${locale}/account/bookings`,
          },
          {
            id: 'faq',
            icon: CircleHelp,
            title: t('cms.help.links.faq.title'),
            hint: t('cms.help.links.faq.description'),
            href: `/${locale}/faq`,
          },
          {
            id: 'help',
            icon: LifeBuoy,
            title: t('cms.help.title'),
            hint: t('cms.help.lead'),
            href: `/${locale}/help`,
          },
        ]}
      />
      <DetailColumns
        aside={
          <Panel title={t('contact.support.contacts')}>
            <DetailList
              items={[
                {
                  label: t('profile.sections.contact'),
                  value: (
                    <TextLink href={`mailto:${SUPPORT_EMAIL}`}>
                      {SUPPORT_EMAIL}
                    </TextLink>
                  ),
                  isWide: true,
                },
                {
                  label: t('contact.support.hours'),
                  value: t('cms.contact.hours'),
                  isWide: true,
                },
              ]}
            />
          </Panel>
        }
      >
        <Panel
          title={t('contact.support.formTitle')}
          description={t('contact.support.formDescription', {
            email: user.email,
          })}
        >
          <ContactInquiryForm
            sender={{
              name: `${user.first_name} ${user.last_name}`.trim(),
              email: user.email,
            }}
            initialType="BOOKING_SUPPORT"
          />
        </Panel>
      </DetailColumns>
    </AccountPage>
  );
}
