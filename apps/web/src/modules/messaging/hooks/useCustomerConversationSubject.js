/**
 * What a traveller's conversation is about: the company, and the booking
 * when there is one. The booking opens in the account only when it is the
 * traveller's own — a person who works in that company reads the same
 * conversation from the other side.
 */

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext.jsx';

export default function useCustomerConversationSubject() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { partnerships = [] } = useAuth();

  return useCallback(
    ({
      company,
      booking_reference: reference,
      context_type: type,
      context_id: id,
    }) => {
      const text = [
        company?.name,
        reference && t('messaging.subject.booking', { reference }),
      ]
        .filter(Boolean)
        .join(' · ');
      if (!text) return null;
      const isOwnCompany = partnerships.some(
        ({ partner_id: partnerId }) => partnerId === company?.id,
      );
      return {
        text,
        href:
          type === 'booking' && !isOwnCompany
            ? `/${locale}/account/bookings/${id}`
            : undefined,
      };
    },
    [locale, partnerships, t],
  );
}
