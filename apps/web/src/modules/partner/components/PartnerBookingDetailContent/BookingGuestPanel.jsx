/** Who the guest is, how to reach them, and what they wrote. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ActionButton from '../../../../components/workspace/ActionButton.jsx';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import { useCreateConversationMutation } from '../../../messaging/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';

const PREFIX = 'partner.bookings';

export default function BookingGuestPanel({ booking }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();
  const runAction = useWorkspaceAction();
  const createConversation = useCreateConversationMutation();
  const contact = booking.guest_contact_snapshot;

  // One conversation per booking: opening it again gives the same one.
  const openConversation = async () => {
    const { data } = await createConversation.mutateAsync({
      participantUserIds: [booking.customer_user_id],
      contextType: 'booking',
      contextId: booking.id,
    });
    navigate(partnerHref(`messages/${data.id}`));
  };

  return (
    <Panel
      title={t(`${PREFIX}.record.guest`)}
      actions={
        <ActionButton
          action={{
            label: t(`${PREFIX}.detail.messageCustomerAction`),
            isRunning: createConversation.isPending,
            run: () =>
              runAction({
                perform: openConversation,
                errorMessage: t(`${PREFIX}.detail.messageCustomerError`),
              }),
          }}
        />
      }
    >
      <DetailList
        items={[
          { label: t('bookings.detail.contactName'), value: contact.fullName },
          {
            label: t('bookings.detail.contactEmail'),
            value: (
              <TextLink href={`mailto:${contact.email}`}>
                {contact.email}
              </TextLink>
            ),
          },
          {
            label: t('bookings.detail.contactPhone'),
            value: contact.phone && (
              <TextLink href={`tel:${contact.phone}`}>{contact.phone}</TextLink>
            ),
          },
          ...(booking.customer_notes
            ? [
                {
                  label: t(`${PREFIX}.detail.notes`),
                  value: booking.customer_notes,
                  isWide: true,
                },
              ]
            : []),
        ]}
      />
    </Panel>
  );
}

BookingGuestPanel.propTypes = {
  booking: PropTypes.shape({
    id: PropTypes.number.isRequired,
    customer_user_id: PropTypes.number.isRequired,
    customer_notes: PropTypes.string,
    guest_contact_snapshot: PropTypes.shape({
      fullName: PropTypes.string,
      email: PropTypes.string,
      phone: PropTypes.string,
    }).isRequired,
  }).isRequired,
};
