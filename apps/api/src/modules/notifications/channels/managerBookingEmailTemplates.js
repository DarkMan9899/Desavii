/**
 * Emails to the platform's Managers about bookings of the companies assigned
 * to them. A Manager looks after several companies, so every text names the
 * one it is about. No guest name or contact detail is ever sent.
 */

import { NOTIFICATION_AUDIENCE } from '../../../core/domain/notificationAudience.js';
import { formatBookingDetails } from './bookingDetailsText.js';
import { bookingUrl, linkLine } from './emailLinks.js';

const OPEN_BOOKING = Object.freeze({
  en: 'Open the booking:',
  hy: 'Բացել ամրագրումը՝',
  ru: 'Открыть бронирование:',
});

/** The listing and the number of the booking, then the way to it. */
function aboutBooking(locale, { listingTitle, bookingReference, bookingId }) {
  const details = formatBookingDetails(
    { listingTitle, bookingReference },
    locale,
  );
  const url = bookingUrl(locale, bookingId, NOTIFICATION_AUDIENCE.MANAGER);
  return `${details}${linkLine(OPEN_BOOKING[locale], url)}`;
}

export const MANAGER_BOOKING_TEMPLATES = {
  'booking.created': {
    en: (booking) => ({
      subject: `New booking request ${booking.bookingReference}`,
      body: `"${booking.companyName}", a company assigned to you, has a new booking request. It is awaiting confirmation: open it to see the details and to answer.${aboutBooking('en', booking)}`,
    }),
    hy: (booking) => ({
      subject: `Ամրագրման նոր հայտ ${booking.bookingReference}`,
      body: `Ձեզ հանձնարարված «${booking.companyName}» ընկերությունը ստացել է ամրագրման նոր հայտ։ Այն սպասում է հաստատման. բացեք այն՝ մանրամասները տեսնելու և պատասխանելու համար։${aboutBooking('hy', booking)}`,
    }),
    ru: (booking) => ({
      subject: `Новый запрос на бронирование ${booking.bookingReference}`,
      body: `Назначенная вам компания «${booking.companyName}» получила новый запрос на бронирование. Он ожидает подтверждения: откройте его, чтобы посмотреть детали и ответить.${aboutBooking('ru', booking)}`,
    }),
  },
  'booking.confirmed': {
    en: (booking) => ({
      subject: `Booking ${booking.bookingReference} confirmed`,
      body: `A booking of "${booking.companyName}", a company assigned to you, has been confirmed.${aboutBooking('en', booking)}`,
    }),
    hy: (booking) => ({
      subject: `${booking.bookingReference} ամրագրումը հաստատվել է`,
      body: `Ձեզ հանձնարարված «${booking.companyName}» ընկերության ամրագրումը հաստատվել է։${aboutBooking('hy', booking)}`,
    }),
    ru: (booking) => ({
      subject: `Бронирование ${booking.bookingReference} подтверждено`,
      body: `Бронирование в назначенной вам компании «${booking.companyName}» подтверждено.${aboutBooking('ru', booking)}`,
    }),
  },
  'booking.rejected': {
    en: (booking) => ({
      subject: `Booking request ${booking.bookingReference} rejected`,
      body: `A booking request to "${booking.companyName}", a company assigned to you, has been rejected.${aboutBooking('en', booking)}`,
    }),
    hy: (booking) => ({
      subject: `${booking.bookingReference} ամրագրման հայտը մերժվել է`,
      body: `Ձեզ հանձնարարված «${booking.companyName}» ընկերության ամրագրման հայտը մերժվել է։${aboutBooking('hy', booking)}`,
    }),
    ru: (booking) => ({
      subject: `Запрос на бронирование ${booking.bookingReference} отклонён`,
      body: `Запрос на бронирование в назначенной вам компании «${booking.companyName}» отклонён.${aboutBooking('ru', booking)}`,
    }),
  },
  'booking.cancelled': {
    en: (booking) => ({
      subject: `Booking ${booking.bookingReference} cancelled`,
      body: `A booking of "${booking.companyName}", a company assigned to you, has been cancelled.${aboutBooking('en', booking)}`,
    }),
    hy: (booking) => ({
      subject: `${booking.bookingReference} ամրագրումը չեղարկվել է`,
      body: `Ձեզ հանձնարարված «${booking.companyName}» ընկերության ամրագրումը չեղարկվել է։${aboutBooking('hy', booking)}`,
    }),
    ru: (booking) => ({
      subject: `Бронирование ${booking.bookingReference} отменено`,
      body: `Бронирование в назначенной вам компании «${booking.companyName}» отменено.${aboutBooking('ru', booking)}`,
    }),
  },
  'booking.expired': {
    en: (booking) => ({
      subject: `Booking request ${booking.bookingReference} expired`,
      body: `Nobody answered a booking request to "${booking.companyName}", a company assigned to you, in time, so it has expired. The booking was not confirmed.${aboutBooking('en', booking)}`,
    }),
    hy: (booking) => ({
      subject: `${booking.bookingReference} ամրագրման հայտի ժամկետը լրացել է`,
      body: `Ձեզ հանձնարարված «${booking.companyName}» ընկերության ամրագրման հայտին ժամանակին չեն պատասխանել, ուստի դրա ժամկետը լրացել է։ Ամրագրումը չի հաստատվել։${aboutBooking('hy', booking)}`,
    }),
    ru: (booking) => ({
      subject: `Срок запроса на бронирование ${booking.bookingReference} истёк`,
      body: `На запрос на бронирование в назначенной вам компании «${booking.companyName}» не ответили вовремя, поэтому его срок истёк. Бронирование не подтверждено.${aboutBooking('ru', booking)}`,
    }),
  },
};

export default MANAGER_BOOKING_TEMPLATES;
