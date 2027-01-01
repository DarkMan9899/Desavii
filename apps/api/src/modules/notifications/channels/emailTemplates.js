/**
 * Email copy templates (Phase 13, localized as of P0.3 — Master Roadmap).
 *
 * Every other user-facing string in this codebase is rendered
 * client-side via i18n (Phase 4.2's "i18n owns all labels" rule), but
 * email has to be rendered server-side (there is no client involved).
 * This app still has no general-purpose server-side i18n renderer —
 * building one is out of scope here — so these templates are a plain,
 * hand-maintained EN/HY/RU dictionary, not routed through the
 * client-side i18next instance. `NotificationDeliveryService` resolves
 * the recipient's locale from `users.preferred_language_id`
 * (`languageRepository.findLanguageCodeById`, defaulting to the
 * server's default language) and passes it through to `renderEmail`.
 *
 * `admin.announcement` is intentionally NOT per-locale — its
 * title/body come directly from whatever an admin actually typed, in
 * whatever language they chose; there's nothing here to translate.
 *
 * An email is about one thing and links to it. `payment.succeeded` also
 * reaches the partner owner, who may open the customer's page of that
 * booking too. Every email ends with the same signature (`renderEmail`).
 *
 * Every event `notificationListener.js` subscribes to needs an entry; a test
 * compares the two. Those about messages, promotions, connections and staff
 * work are in `operationalEmailTemplates.js`; what a platform Manager is told
 * of a booking is in `managerBookingEmailTemplates.js`.
 */

import { NOTIFICATION_AUDIENCE } from '../../../core/domain/notificationAudience.js';
import { formatBookingDetails } from './bookingDetailsText.js';
import { bookingUrl, linkLine, siteUrl } from './emailLinks.js';
import { MANAGER_BOOKING_TEMPLATES } from './managerBookingEmailTemplates.js';
import { OPERATIONAL_TEMPLATES } from './operationalEmailTemplates.js';

const DEFAULT_LOCALE = 'en';

// There is no page for a single listing in the partner area: renewing and
// editing happen in the list.
const partnerListingsUrl = (locale) => siteUrl(locale, 'partner/listings');

// The role names the website shows (`partner.staff.roles`), as they stand
// after "as" in each language.
const STAFF_ROLE_NAMES = Object.freeze({
  en: { MANAGER: 'a Manager', BOOKING_MANAGER: 'an Employee' },
  hy: { MANAGER: 'ղեկավար', BOOKING_MANAGER: 'աշխատակից' },
  ru: { MANAGER: 'менеджера', BOOKING_MANAGER: 'сотрудника' },
});
const TEAM_MEMBER = Object.freeze({
  en: 'a team member',
  hy: 'թիմի անդամ',
  ru: 'участника команды',
});
const staffRoleName = (locale, roleCode) =>
  STAFF_ROLE_NAMES[locale][roleCode] ?? TEAM_MEMBER[locale];

const PARTNER_WORKSPACE = Object.freeze({
  en: 'Open the partner workspace:',
  hy: 'Բացել գործընկերոջ աշխատատարածքը՝',
  ru: 'Открыть кабинет партнёра:',
});
const partnerWorkspaceLine = (locale) =>
  linkLine(PARTNER_WORKSPACE[locale], siteUrl(locale, 'partner'));

const OPEN_APPLICATION = Object.freeze({
  en: 'Open your application:',
  hy: 'Բացել ձեր հայտը՝',
  ru: 'Открыть вашу заявку:',
});
const applicationLine = (locale) =>
  linkLine(OPEN_APPLICATION[locale], siteUrl(locale, 'partner/apply'));

const VIEW_BOOKING = Object.freeze({
  en: 'View the booking:',
  hy: 'Դիտել ամրագրումը՝',
  ru: 'Посмотреть бронирование:',
});
const bookingLine = (locale, bookingId, audience) =>
  linkLine(VIEW_BOOKING[locale], bookingUrl(locale, bookingId, audience));

const YOUR_LISTINGS = Object.freeze({
  en: 'Your listings:',
  hy: 'Ձեր հայտարարությունները՝',
  ru: 'Ваши объявления:',
});
const listingsLine = (locale) =>
  linkLine(YOUR_LISTINGS[locale], partnerListingsUrl(locale));

// `expiresAt` arrives here as whatever `JSON.parse` produced from the
// notification row's stored payload — an ISO string, never a `Date`
// instance (the domain event that carried it was JSON-serialized on the
// way into `notifications.payload`). A calendar date, not a date+time —
// this app has no per-recipient timezone to render a precise instant in.
function formatExpiryDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

/**
 * Phase B5 (owner decision D4): the optional selections a booking carries —
 * restaurant pre-order dishes and requested extras — as plain lines. Paid at
 * the venue and subject to the partner's confirmation; never presented as
 * paid, prepared or guaranteed. Empty when there are none.
 */
const SELECTION_COPY = Object.freeze({
  en: {
    heading: 'Requested with this booking:',
    note: 'Payable at the venue and subject to the partner’s confirmation. Nothing was charged online.',
    bases: {
      PER_BOOKING: 'per booking',
      PER_PERSON: 'per person',
      PER_NIGHT: 'per night',
      PER_PERSON_PER_NIGHT: 'per person per night',
      PER_DAY: 'per day',
    },
  },
  hy: {
    heading: 'Այս ամրագրման հետ հայցված է՝',
    note: 'Վճարվում է տեղում և ենթակա է գործընկերոջ հաստատմանը։ Առցանց ոչինչ չի գանձվել։',
    bases: {
      PER_BOOKING: 'մեկ ամրագրման համար',
      PER_PERSON: 'մեկ անձի համար',
      PER_NIGHT: 'մեկ գիշերվա համար',
      PER_PERSON_PER_NIGHT: 'մեկ անձի համար՝ մեկ գիշերով',
      PER_DAY: 'մեկ օրվա համար',
    },
  },
  ru: {
    heading: 'Запрошено вместе с бронированием:',
    note: 'Оплачивается на месте и требует подтверждения партнёра. Онлайн ничего не списано.',
    bases: {
      PER_BOOKING: 'за бронирование',
      PER_PERSON: 'за человека',
      PER_NIGHT: 'за ночь',
      PER_PERSON_PER_NIGHT: 'за человека за ночь',
      PER_DAY: 'за день',
    },
  },
});

export function formatOptionalSelections(selections, locale) {
  if (!Array.isArray(selections) || selections.length === 0) return '';
  const copy = SELECTION_COPY[locale] ?? SELECTION_COPY[DEFAULT_LOCALE];
  const lines = selections.map((line) => {
    const basis = copy.bases[line.pricingBasis];
    const basisNote = basis ? ` (${basis})` : '';
    return `- ${line.quantity} × ${line.title}${basisNote}: ${line.lineTotalAmount} ${line.currency}`;
  });
  return `\n\n${copy.heading}\n${lines.join('\n')}\n${copy.note}`;
}

/**
 * TD-086: what an `ACCOUNT_SECURITY_CHANGE` notice says, per change. The
 * rest of the message is the same for all of them (`auth.security_changed`).
 */
const SECURITY_CHANGE_COPY = Object.freeze({
  en: {
    PASSWORD_CHANGED: {
      subject: 'Your Desavii password was changed',
      text: 'The password of your Desavii account was changed.',
    },
    PASSWORD_RESET: {
      subject: 'Your Desavii password was reset',
      text: 'A new password was set for your Desavii account with a password reset link.',
    },
    TWO_FACTOR_ENABLED: {
      subject: 'Two-factor authentication is on',
      text: 'Two-factor authentication was turned on for your Desavii account.',
    },
    TWO_FACTOR_REPLACED: {
      subject: 'Your authenticator app was changed',
      text: 'The authenticator app of your Desavii account was changed. The earlier one no longer works.',
    },
    TWO_FACTOR_DISABLED: {
      subject: 'Two-factor authentication is off',
      text: 'Two-factor authentication was turned off for your Desavii account. Logging in now takes only the password.',
    },
    TWO_FACTOR_RESET_BY_OPERATOR: {
      subject: 'Two-factor authentication was removed',
      text: 'The Desavii team removed two-factor authentication from your account, as is done when someone loses their phone and recovery codes.',
    },
    RECOVERY_CODES_REGENERATED: {
      subject: 'New recovery codes were created',
      text: 'New recovery codes were created for your Desavii account. The earlier ones no longer work.',
    },
  },
  hy: {
    PASSWORD_CHANGED: {
      subject: 'Ձեր Desavii գաղտնաբառը փոխվել է',
      text: 'Ձեր Desavii հաշվի գաղտնաբառը փոխվել է։',
    },
    PASSWORD_RESET: {
      subject: 'Ձեր Desavii գաղտնաբառը վերականգնվել է',
      text: 'Ձեր Desavii հաշվի համար սահմանվել է նոր գաղտնաբառ՝ վերականգնման հղման միջոցով։',
    },
    TWO_FACTOR_ENABLED: {
      subject: 'Երկգործոն նույնականացումը միացված է',
      text: 'Ձեր Desavii հաշվի համար միացվել է երկգործոն նույնականացումը։',
    },
    TWO_FACTOR_REPLACED: {
      subject: 'Ձեր նույնականացման հավելվածը փոխվել է',
      text: 'Ձեր Desavii հաշվի նույնականացման հավելվածը փոխվել է։ Նախկինն այլևս չի գործում։',
    },
    TWO_FACTOR_DISABLED: {
      subject: 'Երկգործոն նույնականացումն անջատված է',
      text: 'Ձեր Desavii հաշվի համար անջատվել է երկգործոն նույնականացումը։ Մուտք գործելու համար այժմ բավարար է միայն գաղտնաբառը։',
    },
    TWO_FACTOR_RESET_BY_OPERATOR: {
      subject: 'Երկգործոն նույնականացումը հեռացվել է',
      text: 'Desavii-ի թիմը ձեր հաշվից հեռացրել է երկգործոն նույնականացումը. այդպես արվում է, երբ կորցնում են հեռախոսը և վերականգնման կոդերը։',
    },
    RECOVERY_CODES_REGENERATED: {
      subject: 'Ստեղծվել են վերականգնման նոր կոդեր',
      text: 'Ձեր Desavii հաշվի համար ստեղծվել են վերականգնման նոր կոդեր։ Նախկիններն այլևս չեն գործում։',
    },
  },
  ru: {
    PASSWORD_CHANGED: {
      subject: 'Пароль Desavii изменён',
      text: 'Пароль вашего аккаунта Desavii был изменён.',
    },
    PASSWORD_RESET: {
      subject: 'Пароль Desavii сброшен',
      text: 'Для вашего аккаунта Desavii задан новый пароль по ссылке для сброса.',
    },
    TWO_FACTOR_ENABLED: {
      subject: 'Двухфакторная аутентификация включена',
      text: 'В вашем аккаунте Desavii включена двухфакторная аутентификация.',
    },
    TWO_FACTOR_REPLACED: {
      subject: 'Приложение-аутентификатор изменено',
      text: 'В вашем аккаунте Desavii сменили приложение-аутентификатор. Прежнее больше не действует.',
    },
    TWO_FACTOR_DISABLED: {
      subject: 'Двухфакторная аутентификация отключена',
      text: 'В вашем аккаунте Desavii отключена двухфакторная аутентификация. Теперь для входа достаточно одного пароля.',
    },
    TWO_FACTOR_RESET_BY_OPERATOR: {
      subject: 'Двухфакторная аутентификация удалена',
      text: 'Команда Desavii удалила двухфакторную аутентификацию из вашего аккаунта. Так делают, когда человек потерял телефон и коды восстановления.',
    },
    RECOVERY_CODES_REGENERATED: {
      subject: 'Созданы новые коды восстановления',
      text: 'Для вашего аккаунта Desavii созданы новые коды восстановления. Прежние больше не действуют.',
    },
  },
});

/** "2026-12-24 18:05 UTC" — the recipient's time zone is not known. */
function formatMoment(date) {
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

const TEMPLATES = {
  ...OPERATIONAL_TEMPLATES,
  // To the partner owner, who has to answer it.
  'booking.created': {
    en: ({ bookingReference, bookingId, optionalSelections }) => ({
      subject: 'New booking received',
      body: `You have received a new booking, ${bookingReference ?? ''}. Open it to see the details and to answer.${formatOptionalSelections(optionalSelections, 'en')}${bookingLine('en', bookingId, 'partner')}`,
    }),
    hy: ({ bookingReference, bookingId, optionalSelections }) => ({
      subject: 'Ստացվել է նոր ամրագրում',
      body: `Դուք ստացել եք նոր ամրագրում՝ ${bookingReference ?? ''}։ Բացեք այն՝ մանրամասները տեսնելու և պատասխանելու համար։${formatOptionalSelections(optionalSelections, 'hy')}${bookingLine('hy', bookingId, 'partner')}`,
    }),
    ru: ({ bookingReference, bookingId, optionalSelections }) => ({
      subject: 'Получено новое бронирование',
      body: `Вы получили новое бронирование ${bookingReference ?? ''}. Откройте его, чтобы посмотреть детали и ответить.${formatOptionalSelections(optionalSelections, 'ru')}${bookingLine('ru', bookingId, 'partner')}`,
    }),
  },
  // To the customer: a request, not yet a reservation. The subject says so
  // too, since many people read nothing else.
  'booking.requested': {
    en: (details) => ({
      subject: 'Booking request received – awaiting confirmation',
      body: `We have received your booking request and passed it on to the partner. It is awaiting confirmation: your reservation is not confirmed yet. We will email you as soon as the partner answers.${formatBookingDetails(details, 'en')}${formatOptionalSelections(details.optionalSelections, 'en')}${bookingLine('en', details.bookingId)}`,
    }),
    hy: (details) => ({
      subject: 'Ամրագրման հայտը ստացվել է – սպասվում է հաստատման',
      body: `Մենք ստացել ենք ձեր ամրագրման հայտը և փոխանցել գործընկերոջը։ Այն սպասում է հաստատման. ձեր ամրագրումը դեռ հաստատված չէ։ Մենք ձեզ կգրենք, հենց որ գործընկերը պատասխանի։${formatBookingDetails(details, 'hy')}${formatOptionalSelections(details.optionalSelections, 'hy')}${bookingLine('hy', details.bookingId)}`,
    }),
    ru: (details) => ({
      subject: 'Запрос на бронирование получен – ожидает подтверждения',
      body: `Мы получили ваш запрос на бронирование и передали его партнёру. Он ожидает подтверждения: бронирование пока не подтверждено. Мы напишем вам, как только партнёр ответит.${formatBookingDetails(details, 'ru')}${formatOptionalSelections(details.optionalSelections, 'ru')}${bookingLine('ru', details.bookingId)}`,
    }),
  },
  'booking.confirmed': {
    en: ({ bookingReference, bookingId, optionalSelections }) => ({
      subject: 'Booking confirmed',
      body: `Your booking ${bookingReference ?? ''} has been confirmed.${formatOptionalSelections(optionalSelections, 'en')}${bookingLine('en', bookingId)}`,
    }),
    hy: ({ bookingReference, bookingId, optionalSelections }) => ({
      subject: 'Ամրագրումը հաստատվել է',
      body: `Ձեր ${bookingReference ?? ''} ամրագրումը հաստատվել է։${formatOptionalSelections(optionalSelections, 'hy')}${bookingLine('hy', bookingId)}`,
    }),
    ru: ({ bookingReference, bookingId, optionalSelections }) => ({
      subject: 'Бронирование подтверждено',
      body: `Ваше бронирование ${bookingReference ?? ''} подтверждено.${formatOptionalSelections(optionalSelections, 'ru')}${bookingLine('ru', bookingId)}`,
    }),
  },
  'booking.rejected': {
    en: ({ bookingReference, bookingId }) => ({
      subject: 'Booking rejected',
      body: `Your booking ${bookingReference ?? ''} was rejected by the vendor.${bookingLine('en', bookingId)}`,
    }),
    hy: ({ bookingReference, bookingId }) => ({
      subject: 'Ամրագրումը մերժվել է',
      body: `Ձեր ${bookingReference ?? ''} ամրագրումը մերժվել է կազմակերպչի կողմից։${bookingLine('hy', bookingId)}`,
    }),
    ru: ({ bookingReference, bookingId }) => ({
      subject: 'Бронирование отклонено',
      body: `Ваше бронирование ${bookingReference ?? ''} было отклонено поставщиком услуг.${bookingLine('ru', bookingId)}`,
    }),
  },
  // To the customer: the partner never answered. No price and no extras, as
  // nothing is owed.
  'booking.expired': {
    en: (details) => ({
      subject: 'Booking request expired – not confirmed',
      body: `The partner did not answer your booking request in time, so it has expired. Your booking was not confirmed and you have no reservation. You can send a new request or choose another listing.${formatBookingDetails(details, 'en')}${bookingLine('en', details.bookingId)}`,
    }),
    hy: (details) => ({
      subject: 'Ամրագրման հայտի ժամկետը լրացել է – ամրագրումը չի հաստատվել',
      body: `Գործընկերը ժամանակին չի պատասխանել ձեր ամրագրման հայտին, ուստի դրա ժամկետը լրացել է։ Ձեր ամրագրումը չի հաստատվել, և դուք ամրագրում չունեք։ Կարող եք ուղարկել նոր հայտ կամ ընտրել այլ հայտարարություն։${formatBookingDetails(details, 'hy')}${bookingLine('hy', details.bookingId)}`,
    }),
    ru: (details) => ({
      subject:
        'Срок запроса на бронирование истёк – бронирование не подтверждено',
      body: `Партнёр не ответил на ваш запрос на бронирование вовремя, поэтому его срок истёк. Бронирование не подтверждено, и брони у вас нет. Вы можете отправить новый запрос или выбрать другое объявление.${formatBookingDetails(details, 'ru')}${bookingLine('ru', details.bookingId)}`,
    }),
  },
  // To whichever side did not cancel (`audience`).
  'booking.cancelled': {
    en: ({ bookingReference, bookingId, audience }) => ({
      subject: 'Booking cancelled',
      body: `Booking ${bookingReference ?? ''} has been cancelled.${bookingLine('en', bookingId, audience)}`,
    }),
    hy: ({ bookingReference, bookingId, audience }) => ({
      subject: 'Ամրագրումը չեղարկվել է',
      body: `${bookingReference ?? ''} ամրագրումը չեղարկվել է։${bookingLine('hy', bookingId, audience)}`,
    }),
    ru: ({ bookingReference, bookingId, audience }) => ({
      subject: 'Бронирование отменено',
      body: `Бронирование ${bookingReference ?? ''} отменено.${bookingLine('ru', bookingId, audience)}`,
    }),
  },
  'booking.completed': {
    en: ({ bookingReference, bookingId }) => ({
      subject: 'Trip completed',
      body: `Your booking ${bookingReference ?? ''} is complete. We'd love to hear about your stay.${bookingLine('en', bookingId)}`,
    }),
    hy: ({ bookingReference, bookingId }) => ({
      subject: 'Ուղևորությունն ավարտվել է',
      body: `Ձեր ${bookingReference ?? ''} ամրագրումն ավարտվել է։ Մեզ հետաքրքրում է ձեր կարծիքը։${bookingLine('hy', bookingId)}`,
    }),
    ru: ({ bookingReference, bookingId }) => ({
      subject: 'Поездка завершена',
      body: `Ваше бронирование ${bookingReference ?? ''} завершено. Будем рады узнать ваше мнение о поездке.${bookingLine('ru', bookingId)}`,
    }),
  },
  'payment.succeeded': {
    en: ({ bookingId, totalAmount, currency }) => ({
      subject: 'Payment received',
      body: `We received a payment of ${totalAmount ?? ''} ${currency ?? ''} for booking #${bookingId ?? ''}.${bookingLine('en', bookingId)}`,
    }),
    hy: ({ bookingId, totalAmount, currency }) => ({
      subject: 'Վճարումն ստացվել է',
      body: `Մենք ստացել ենք ${totalAmount ?? ''} ${currency ?? ''} վճարում #${bookingId ?? ''} ամրագրման համար։${bookingLine('hy', bookingId)}`,
    }),
    ru: ({ bookingId, totalAmount, currency }) => ({
      subject: 'Платёж получен',
      body: `Мы получили платёж на сумму ${totalAmount ?? ''} ${currency ?? ''} за бронирование №${bookingId ?? ''}.${bookingLine('ru', bookingId)}`,
    }),
  },
  'payment.failed': {
    en: ({ bookingId }) => ({
      subject: 'Payment failed',
      body: `Your payment for booking #${bookingId ?? ''} could not be completed. Please try again.${bookingLine('en', bookingId)}`,
    }),
    hy: ({ bookingId }) => ({
      subject: 'Վճարումը ձախողվեց',
      body: `Ձեր վճարումը #${bookingId ?? ''} ամրագրման համար չհաջողվեց ավարտել։ Խնդրում ենք կրկին փորձել։${bookingLine('hy', bookingId)}`,
    }),
    ru: ({ bookingId }) => ({
      subject: 'Платёж не прошёл',
      body: `Не удалось выполнить платёж за бронирование №${bookingId ?? ''}. Пожалуйста, попробуйте снова.${bookingLine('ru', bookingId)}`,
    }),
  },
  'refund.succeeded': {
    en: ({ bookingId, amount, currency }) => ({
      subject: 'Refund issued',
      body: `A refund of ${amount ?? ''} ${currency ?? ''} has been issued for booking #${bookingId ?? ''}.${bookingLine('en', bookingId)}`,
    }),
    hy: ({ bookingId, amount, currency }) => ({
      subject: 'Փոխհատուցումն իրականացվել է',
      body: `${amount ?? ''} ${currency ?? ''} փոխհատուցում է իրականացվել #${bookingId ?? ''} ամրագրման համար։${bookingLine('hy', bookingId)}`,
    }),
    ru: ({ bookingId, amount, currency }) => ({
      subject: 'Возврат средств выполнен',
      body: `Выполнен возврат ${amount ?? ''} ${currency ?? ''} за бронирование №${bookingId ?? ''}.${bookingLine('ru', bookingId)}`,
    }),
  },
  'review.submitted': {
    en: ({ listingTitle, rating }) => ({
      subject: 'New review received',
      body: `Your listing "${listingTitle ?? ''}" received a new ${rating ?? '?'}-star review.${listingsLine('en')}`,
    }),
    hy: ({ listingTitle, rating }) => ({
      subject: 'Նոր կարծիք է ստացվել',
      body: `Ձեր «${listingTitle ?? ''}» հայտարարությունը ստացել է նոր ${rating ?? '?'}-աստղանի կարծիք։${listingsLine('hy')}`,
    }),
    ru: ({ listingTitle, rating }) => ({
      subject: 'Получен новый отзыв',
      body: `Ваше объявление «${listingTitle ?? ''}» получило новый отзыв на ${rating ?? '?'} звёзд.${listingsLine('ru')}`,
    }),
  },
  'favorite.added': {
    en: ({ listingTitle }) => ({
      subject: 'Someone favorited your listing',
      body: `A traveler favorited your listing "${listingTitle ?? ''}".${listingsLine('en')}`,
    }),
    hy: ({ listingTitle }) => ({
      subject: 'Ձեր հայտարարությունն ավելացվել է ընտրյալների մեջ',
      body: `Ճանապարհորդը ձեր «${listingTitle ?? ''}» հայտարարությունն ավելացրել է ընտրյալների մեջ։${listingsLine('hy')}`,
    }),
    ru: ({ listingTitle }) => ({
      subject: 'Ваше объявление добавлено в избранное',
      body: `Путешественник добавил ваше объявление «${listingTitle ?? ''}» в избранное.${listingsLine('ru')}`,
    }),
  },
  'partner.approved': {
    en: ({ partnerName }) => ({
      subject: 'Partner application approved',
      body: `Congratulations! Your partner application${partnerName ? ` for "${partnerName}"` : ''} has been approved.${partnerWorkspaceLine('en')}`,
    }),
    hy: ({ partnerName }) => ({
      subject: 'Գործընկերոջ հայտը հաստատվել է',
      body: `Շնորհավորում ենք։ Ձեր${partnerName ? ` «${partnerName}»` : ''} գործընկերոջ հայտը հաստատվել է։${partnerWorkspaceLine('hy')}`,
    }),
    ru: ({ partnerName }) => ({
      subject: 'Заявка партнёра одобрена',
      body: `Поздравляем! Ваша заявка партнёра${partnerName ? ` «${partnerName}»` : ''} одобрена.${partnerWorkspaceLine('ru')}`,
    }),
  },
  // P1.2 (Master Roadmap) — the two other real review outcomes.
  'partner.rejected': {
    en: ({ partnerName }) => ({
      subject: 'Partner application not approved',
      body: `Your application for "${partnerName ?? 'your business'}" was not approved.`,
    }),
    hy: ({ partnerName }) => ({
      subject: 'Գործընկերոջ հայտը մերժվել է',
      body: `Ձեր «${partnerName ?? 'ձեր բիզնեսի'}» հայտը չի հաստատվել։`,
    }),
    ru: ({ partnerName }) => ({
      subject: 'Заявка партнёра отклонена',
      body: `Ваша заявка на «${partnerName ?? 'ваш бизнес'}» не была одобрена.`,
    }),
  },
  'partner.needs_changes': {
    en: ({ partnerName, reviewNote }) => ({
      subject: 'Changes requested on your partner application',
      body: `Your application for "${partnerName ?? 'your business'}" needs some changes before it can be approved.${reviewNote ? ` Reviewer note: ${reviewNote}` : ''}${applicationLine('en')}`,
    }),
    hy: ({ partnerName, reviewNote }) => ({
      subject: 'Ձեր հայտում փոփոխություններ են պահանջվում',
      body: `Ձեր «${partnerName ?? 'ձեր բիզնեսի'}» հայտը հաստատվելուց առաջ պահանջում է որոշ փոփոխություններ։${reviewNote ? ` Գրախոսի նշում. ${reviewNote}` : ''}${applicationLine('hy')}`,
    }),
    ru: ({ partnerName, reviewNote }) => ({
      subject: 'По вашей заявке партнёра запрошены изменения',
      body: `Ваша заявка на «${partnerName ?? 'ваш бизнес'}» требует изменений перед одобрением.${reviewNote ? ` Комментарий проверяющего: ${reviewNote}` : ''}${applicationLine('ru')}`,
    }),
  },
  'listing.approved': {
    en: ({ listingTitle }) => ({
      subject: 'Listing approved',
      body: `Your listing "${listingTitle ?? ''}" has been approved and is now live.${listingsLine('en')}`,
    }),
    hy: ({ listingTitle }) => ({
      subject: 'Հայտարարությունը հաստատվել է',
      body: `Ձեր «${listingTitle ?? ''}» հայտարարությունը հաստատվել է և այժմ հասանելի է։${listingsLine('hy')}`,
    }),
    ru: ({ listingTitle }) => ({
      subject: 'Объявление одобрено',
      body: `Ваше объявление «${listingTitle ?? ''}» одобрено и теперь опубликовано.${listingsLine('ru')}`,
    }),
  },
  'listing.rejected': {
    en: ({ listingTitle, notes }) => ({
      subject: 'Listing rejected',
      body: `Your listing "${listingTitle ?? ''}" was rejected.${notes ? ` Notes: ${notes}` : ''}${listingsLine('en')}`,
    }),
    hy: ({ listingTitle, notes }) => ({
      subject: 'Հայտարարությունը մերժվել է',
      body: `Ձեր «${listingTitle ?? ''}» հայտարարությունը մերժվել է։${notes ? ` Նշում. ${notes}` : ''}${listingsLine('hy')}`,
    }),
    ru: ({ listingTitle, notes }) => ({
      subject: 'Объявление отклонено',
      body: `Ваше объявление «${listingTitle ?? ''}» отклонено.${notes ? ` Примечание: ${notes}` : ''}${listingsLine('ru')}`,
    }),
  },
  // Listing Lifetime / Renewal, Step B6 — sent once per publication cycle
  // when a listing enters its T-2-day expiry window
  // (`ListingService#runExpirySweep`'s reminder phase). Concise and
  // operational per brief §8: identifies the listing, states the real
  // expiry date, tells the partner how to keep it visible — no fake
  // urgency ("last chance", "act now").
  'listing.expiring_soon': {
    en: ({ listingTitle, expiresAt }) => ({
      subject: 'Your listing expires soon',
      body: `Your listing "${listingTitle ?? ''}" expires on ${formatExpiryDate(expiresAt)}. Renew it to keep it publicly visible.${listingsLine('en')}`,
    }),
    hy: ({ listingTitle, expiresAt }) => ({
      subject: 'Ձեր հայտարարության ժամկետը շուտով կավարտվի',
      body: `Ձեր «${listingTitle ?? ''}» հայտարարության հրապարակման ժամկետը լրանում է ${formatExpiryDate(expiresAt)}-ին։ Երկարաձգեք այն՝ հրապարակային տեսանելիությունը պահպանելու համար։${listingsLine('hy')}`,
    }),
    ru: ({ listingTitle, expiresAt }) => ({
      subject: 'Срок публикации вашего объявления скоро истекает',
      body: `Срок публикации вашего объявления «${listingTitle ?? ''}» истекает ${formatExpiryDate(expiresAt)}. Продлите его, чтобы оно осталось видимым публично.${listingsLine('ru')}`,
    }),
  },
  // Same "sent directly via `emailAdapter`, bypassing the notification
  // pipeline" reason as `partner.staff_invited` below: a password-reset
  // request is never authenticated, so there is no `recipientUserId`
  // context to route through the normal event-driven pipeline even when
  // the email genuinely does exist. `resetUrl` is `null` when the
  // account was not found — see `authenticationService.js#requestPasswordReset`'s
  // own comment on why no email is actually sent in that case at all;
  // this branch exists for completeness/type-symmetry, not because it is
  // ever reached with a null URL.
  'auth.password_reset_requested': {
    en: ({ resetUrl }) => ({
      subject: 'Reset your Desavii password',
      body: `We received a request to reset your password. This link expires in 1 hour and can only be used once:\n${resetUrl ?? ''}\n\nIf you didn't request this, you can safely ignore this email.`,
    }),
    hy: ({ resetUrl }) => ({
      subject: 'Վերականգնեք ձեր Desavii գաղտնաբառը',
      body: `Մենք ստացել ենք ձեր գաղտնաբառի վերականգնման հայտ։ Այս հղումն ուժի մեջ է 1 ժամ և կարող է օգտագործվել միայն մեկ անգամ՝\n${resetUrl ?? ''}\n\nԵթե դուք չեք հայցել սա, կարող եք անտեսել այս նամակը։`,
    }),
    ru: ({ resetUrl }) => ({
      subject: 'Сброс пароля Desavii',
      body: `Мы получили запрос на сброс вашего пароля. Эта ссылка действительна 1 час и может быть использована только один раз:\n${resetUrl ?? ''}\n\nЕсли вы не запрашивали это, просто проигнорируйте это письмо.`,
    }),
  },
  // Phase 1.8 closure — the emails of a registration. Which of the first
  // two is sent is the only difference between a new address and one that
  // already has an account, and only the mailbox's owner sees it. Both ask
  // nothing of someone who did not register.
  'auth.registration_confirm': {
    en: ({ confirmUrl }) => ({
      subject: 'Confirm your email to finish signing up',
      body: `Someone, hopefully you, started creating a Desavii account with this email address. To finish, open this link and enter the password chosen at registration. It works for 24 hours:\n${confirmUrl}\n\nIf this wasn't you, ignore this email: no account will be created.`,
    }),
    hy: ({ confirmUrl }) => ({
      subject: 'Հաստատեք ձեր էլ. հասցեն՝ գրանցումն ավարտելու համար',
      body: `Այս էլ. հասցեով սկսվել է Desavii հաշվի ստեղծում։ Եթե դա դուք եք, բացեք այս հղումը և մուտքագրեք գրանցվելիս ընտրած գաղտնաբառը։ Հղումը գործում է 24 ժամ՝\n${confirmUrl}\n\nԵթե դա դուք չեք, անտեսեք այս նամակը. հաշիվ չի ստեղծվի։`,
    }),
    ru: ({ confirmUrl }) => ({
      subject: 'Подтвердите email, чтобы завершить регистрацию',
      body: `С этим адресом начали создавать аккаунт Desavii. Если это вы, откройте ссылку и введите пароль, выбранный при регистрации. Ссылка действует 24 часа:\n${confirmUrl}\n\nЕсли это не вы, просто проигнорируйте письмо: аккаунт не будет создан.`,
    }),
  },
  'auth.registration_account_exists': {
    en: ({ loginUrl, resetUrl }) => ({
      subject: 'You already have a Desavii account',
      body: `Someone, hopefully you, tried to sign up with this email address, but it already has a Desavii account. Log in here:\n${loginUrl}\n\nForgot your password? Set a new one here:\n${resetUrl}\n\nIf this wasn't you, ignore this email: nothing has changed in your account.`,
    }),
    hy: ({ loginUrl, resetUrl }) => ({
      subject: 'Դուք արդեն ունեք Desavii հաշիվ',
      body: `Այս էլ. հասցեով փորձել են գրանցվել, սակայն այն արդեն ունի Desavii հաշիվ։ Մուտք գործեք այստեղ՝\n${loginUrl}\n\nՄոռացե՞լ եք գաղտնաբառը։ Սահմանեք նորը այստեղ՝\n${resetUrl}\n\nԵթե դա դուք չեք, անտեսեք այս նամակը. ձեր հաշվում ոչինչ չի փոխվել։`,
    }),
    ru: ({ loginUrl, resetUrl }) => ({
      subject: 'У вас уже есть аккаунт Desavii',
      body: `С этим адресом попытались зарегистрироваться, но у него уже есть аккаунт Desavii. Войдите здесь:\n${loginUrl}\n\nЗабыли пароль? Задайте новый здесь:\n${resetUrl}\n\nЕсли это не вы, просто проигнорируйте письмо: в вашем аккаунте ничего не изменилось.`,
    }),
  },
  'auth.email_verification_requested': {
    en: ({ verifyUrl }) => ({
      subject: 'Verify your email address',
      body: `Open this link while signed in to your Desavii account to verify this email address. It works once, for 24 hours:\n${verifyUrl}\n\nIf you didn't ask for this, ignore this email.`,
    }),
    hy: ({ verifyUrl }) => ({
      subject: 'Հաստատեք ձեր էլ. հասցեն',
      body: `Էլ. հասցեն հաստատելու համար բացեք այս հղումը՝ մուտք գործած լինելով ձեր Desavii հաշիվ։ Այն գործում է մեկ անգամ՝ 24 ժամվա ընթացքում՝\n${verifyUrl}\n\nԵթե դուք չեք խնդրել սա, անտեսեք այս նամակը։`,
    }),
    ru: ({ verifyUrl }) => ({
      subject: 'Подтвердите адрес электронной почты',
      body: `Откройте эту ссылку, войдя в свой аккаунт Desavii, чтобы подтвердить адрес. Она действует один раз в течение 24 часов:\n${verifyUrl}\n\nЕсли вы этого не запрашивали, просто проигнорируйте письмо.`,
    }),
  },
  // TD-086 — after the fact, so there is nothing to confirm and no link that
  // changes anything by being opened.
  'auth.security_changed': {
    en: ({ change, changedAt, resetUrl, contactUrl }) => {
      const { subject, text } = SECURITY_CHANGE_COPY.en[change];
      return {
        subject,
        body: `${text}\nTime: ${formatMoment(changedAt)}\n\nIf this was you, there is nothing to do.\n\nIf it wasn't you, set a new password here:\n${resetUrl}\n\nThen write to us:\n${contactUrl}`,
      };
    },
    hy: ({ change, changedAt, resetUrl, contactUrl }) => {
      const { subject, text } = SECURITY_CHANGE_COPY.hy[change];
      return {
        subject,
        body: `${text}\nԺամանակը՝ ${formatMoment(changedAt)}\n\nԵթե դա դուք եք արել, ոչինչ անել պետք չէ։\n\nԵթե դա դուք չեք, սահմանեք նոր գաղտնաբառ այստեղ՝\n${resetUrl}\n\nԱյնուհետև գրեք մեզ՝\n${contactUrl}`,
      };
    },
    ru: ({ change, changedAt, resetUrl, contactUrl }) => {
      const { subject, text } = SECURITY_CHANGE_COPY.ru[change];
      return {
        subject,
        body: `${text}\nВремя: ${formatMoment(changedAt)}\n\nЕсли это были вы, ничего делать не нужно.\n\nЕсли это были не вы, задайте новый пароль здесь:\n${resetUrl}\n\nЗатем напишите нам:\n${contactUrl}`,
      };
    },
  },
  // P1.4 (Master Roadmap) — sent directly via `emailAdapter` from
  // `partnerStaffService.js`, bypassing the notification pipeline: the
  // invitee may not have a `users` row (and therefore no
  // `recipientUserId`) yet, which every other template here assumes.
  'partner.staff_invited': {
    en: ({ partnerName, roleCode, inviteUrl }) => ({
      subject: `You've been invited to join ${partnerName ?? 'a company'} on Desavii`,
      body: `You've been invited to join "${partnerName ?? 'a company'}" as ${staffRoleName('en', roleCode)}.${linkLine('Accept the invitation:', inviteUrl)}`,
    }),
    hy: ({ partnerName, roleCode, inviteUrl }) => ({
      subject: `Ձեզ հրավիրել են միանալու «${partnerName ?? 'ընկերությանը'}»-ին Desavii-ում`,
      body: `Ձեզ հրավիրել են միանալու «${partnerName ?? 'ընկերությանը'}»-ին որպես ${staffRoleName('hy', roleCode)}։${linkLine('Ընդունել հրավերը՝', inviteUrl)}`,
    }),
    ru: ({ partnerName, roleCode, inviteUrl }) => ({
      subject: `Вас пригласили присоединиться к «${partnerName ?? 'компании'}» на Desavii`,
      body: `Вас пригласили присоединиться к «${partnerName ?? 'компании'}» в качестве ${staffRoleName('ru', roleCode)}.${linkLine('Принять приглашение:', inviteUrl)}`,
    }),
  },
  // Sent via the normal event-driven pipeline once the invitation above
  // is actually accepted (a real `recipientUserId` exists by then).
  'partner.staff_added': {
    en: ({ partnerName, roleCode }) => ({
      subject: 'Welcome to the team',
      body: `You have joined "${partnerName ?? 'your new team'}" as ${staffRoleName('en', roleCode)}.${partnerWorkspaceLine('en')}`,
    }),
    hy: ({ partnerName, roleCode }) => ({
      subject: 'Բարի գալուստ թիմ',
      body: `Դուք միացել եք «${partnerName ?? 'ձեր նոր թիմին'}»-ին որպես ${staffRoleName('hy', roleCode)}։${partnerWorkspaceLine('hy')}`,
    }),
    ru: ({ partnerName, roleCode }) => ({
      subject: 'Добро пожаловать в команду',
      body: `Вы присоединились к «${partnerName ?? 'вашей новой команде'}» в качестве ${staffRoleName('ru', roleCode)}.${partnerWorkspaceLine('ru')}`,
    }),
  },
  // P1.5 (Master Roadmap) — the review author, notified only when a
  // moderator hides an already-live review (see eventTypes.js's own
  // comment on why there is no APPROVED/FLAGGED equivalent).
  'review.rejected': {
    en: ({ notes }) => ({
      subject: 'Your review was removed',
      body: `A moderator removed your review because it didn't meet our guidelines.${notes ? ` Note: ${notes}` : ''}`,
    }),
    hy: ({ notes }) => ({
      subject: 'Ձեր կարծիքը հեռացվել է',
      body: `Մոդերատորը հեռացրել է ձեր կարծիքը, քանի որ այն չի համապատասխանում մեր կանոններին։${notes ? ` Նշում. ${notes}` : ''}`,
    }),
    ru: ({ notes }) => ({
      subject: 'Ваш отзыв был удалён',
      body: `Модератор удалил ваш отзыв, так как он не соответствует нашим правилам.${notes ? ` Примечание: ${notes}` : ''}`,
    }),
  },
  // Sent to moderators/admins, not the review's author.
  'review.reported': {
    en: ({ reasonName }) => ({
      subject: 'A review was reported',
      body: `A customer reported a review (reason: ${reasonName ?? 'unspecified'}). Please review it in the moderation queue.`,
    }),
    hy: ({ reasonName }) => ({
      subject: 'Կարծիքի վերաբերյալ բողոք է ստացվել',
      body: `Հաճախորդը բողոքել է կարծիքից (պատճառ՝ ${reasonName ?? 'չնշված'})։ Խնդրում ենք ստուգել այն մոդերացիայի հերթում։`,
    }),
    ru: ({ reasonName }) => ({
      subject: 'На отзыв поступила жалоба',
      body: `Клиент пожаловался на отзыв (причина: ${reasonName ?? 'не указана'}). Пожалуйста, проверьте его в очереди модерации.`,
    }),
  },
  // Sent only by `npm run email:verify-delivery`, to the operator.
  'system.delivery_test': {
    en: () => ({
      subject: 'Desavii: email test',
      body: `This message shows that Desavii can send email. You do not need to do anything.`,
    }),
    hy: () => ({
      subject: 'Desavii. նամակի փորձարկում',
      body: `Այս նամակը ցույց է տալիս, որ Desavii-ն կարող է նամակներ ուղարկել։ Ձեզնից ոչինչ չի պահանջվում։`,
    }),
    ru: () => ({
      subject: 'Desavii: проверка почты',
      body: `Это письмо показывает, что Desavii может отправлять почту. От вас ничего не требуется.`,
    }),
  },
  'admin.announcement': {
    en: ({ title, body }) => ({
      subject: title ?? 'Announcement',
      body: body ?? '',
    }),
    hy: ({ title, body }) => ({
      subject: title ?? 'Announcement',
      body: body ?? '',
    }),
    ru: ({ title, body }) => ({
      subject: title ?? 'Announcement',
      body: body ?? '',
    }),
  },
};

// What an event without an entry above says: true, and nothing internal.
const GENERIC = Object.freeze({
  en: {
    subject: 'You have a new notification',
    body: 'There is a new notification in your Desavii account.',
  },
  hy: {
    subject: 'Դուք ունեք նոր ծանուցում',
    body: 'Ձեր Desavii հաշվում նոր ծանուցում կա։',
  },
  ru: {
    subject: 'У вас новое уведомление',
    body: 'В вашем аккаунте Desavii есть новое уведомление.',
  },
});

/** @returns {{ subject: string, body: string }} the email, signed. */
export function renderEmail(eventType, payload = {}, locale = DEFAULT_LOCALE) {
  const language = GENERIC[locale] ? locale : DEFAULT_LOCALE;
  const templates =
    payload.audience === NOTIFICATION_AUDIENCE.MANAGER
      ? MANAGER_BOOKING_TEMPLATES
      : TEMPLATES;
  const { subject, body } =
    templates[eventType]?.[language](payload) ?? GENERIC[language];
  return { subject, body: `${body}\n\n--\nDesavii\n${siteUrl(language)}` };
}

export default renderEmail;
