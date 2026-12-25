/**
 * Emails about the everyday running of an account: messages, promotions,
 * calendar connections, and what staff must look at. The wording follows the
 * in-app notification of the same event (`notifications.copy.*` of the web
 * app); the entries are part of the dictionary in `emailTemplates.js`.
 */

import { bookingUrl, linkLine, siteUrl } from './emailLinks.js';

const HOME_PLACEMENT = 'HOMEPAGE_SECTION';

// One wording per placement: grammar differs too much to insert a name.
const PROMOTION = Object.freeze({
  en: (code) => (code === HOME_PLACEMENT ? 'Home' : 'Category Top'),
  hy: (code) => (code === HOME_PLACEMENT ? 'Գլխավոր էջի' : 'Կատեգորիայի'),
  ru: (code) => (code === HOME_PLACEMENT ? 'на Главной' : 'в Категории'),
});

const dateOnly = (value) => String(value ?? '').slice(0, 10);

const contactLine = {
  en: linkLine('Write to us:', siteUrl('en', 'contact')),
  hy: linkLine('Գրեք մեզ՝', siteUrl('hy', 'contact')),
  ru: linkLine('Напишите нам:', siteUrl('ru', 'contact')),
};
const listingsLine = {
  en: linkLine('Your listings:', siteUrl('en', 'partner/listings')),
  hy: linkLine('Ձեր հայտարարությունները՝', siteUrl('hy', 'partner/listings')),
  ru: linkLine('Ваши объявления:', siteUrl('ru', 'partner/listings')),
};
const connectionsLine = {
  en: linkLine('Your connections:', siteUrl('en', 'partner/connections')),
  hy: linkLine('Ձեր կապերը՝', siteUrl('hy', 'partner/connections')),
  ru: linkLine('Ваши подключения:', siteUrl('ru', 'partner/connections')),
};

export const OPERATIONAL_TEMPLATES = {
  // `/account/messages` opens for every participant, whatever their
  // workspace; the text of the message itself is never sent by email.
  'message.sent': {
    en: ({ conversationId }) => ({
      subject: 'You have a new message',
      body: `Someone wrote to you on Desavii.${linkLine('Read and reply:', siteUrl('en', `account/messages/${conversationId}`))}`,
    }),
    hy: ({ conversationId }) => ({
      subject: 'Դուք ունեք նոր հաղորդագրություն',
      body: `Ձեզ գրել են Desavii-ում։${linkLine('Կարդալ և պատասխանել՝', siteUrl('hy', `account/messages/${conversationId}`))}`,
    }),
    ru: ({ conversationId }) => ({
      subject: 'У вас новое сообщение',
      body: `Вам написали на Desavii.${linkLine('Прочитать и ответить:', siteUrl('ru', `account/messages/${conversationId}`))}`,
    }),
  },
  'inventory.sync_failed': {
    en: ({ connectionName }) => ({
      subject: 'Calendar sync failed',
      body: `The connection "${connectionName}" could not be synchronised. Until it works again, availability from it may be out of date.${connectionsLine.en}`,
    }),
    hy: ({ connectionName }) => ({
      subject: 'Օրացույցի համաժամացումը ձախողվել է',
      body: `«${connectionName}» կապի համաժամացումը չի հաջողվել։ Մինչև դրա վերականգնումը հասանելիության տվյալները կարող են հնացած լինել։${connectionsLine.hy}`,
    }),
    ru: ({ connectionName }) => ({
      subject: 'Сбой синхронизации календаря',
      body: `Не удалось синхронизировать подключение «${connectionName}». Пока оно не заработает, данные о доступности могут быть неактуальны.${connectionsLine.ru}`,
    }),
  },
  'inventory.sync_conflict': {
    en: ({ connectionName, conflictsCount }) => ({
      subject: 'Calendar sync found conflicts',
      body: `Conflicts found while synchronising "${connectionName}": ${conflictsCount}. Please check the dates.${connectionsLine.en}`,
    }),
    hy: ({ connectionName, conflictsCount }) => ({
      subject: 'Համաժամացման ժամանակ հայտնաբերվել են հակասություններ',
      body: `«${connectionName}» կապը համաժամացնելիս հայտնաբերված հակասությունների քանակը՝ ${conflictsCount}։ Խնդրում ենք ստուգել օրերը։${connectionsLine.hy}`,
    }),
    ru: ({ connectionName, conflictsCount }) => ({
      subject: 'Синхронизация обнаружила конфликты',
      body: `Конфликтов при синхронизации «${connectionName}»: ${conflictsCount}. Пожалуйста, проверьте даты.${connectionsLine.ru}`,
    }),
  },
  'inventory.sync_recovered': {
    en: ({ connectionName }) => ({
      subject: 'Calendar sync works again',
      body: `The connection "${connectionName}" is synchronising again. You do not need to do anything.`,
    }),
    hy: ({ connectionName }) => ({
      subject: 'Օրացույցի համաժամացումը վերականգնվել է',
      body: `«${connectionName}» կապը կրկին համաժամանակեցվում է։ Ձեզնից ոչինչ չի պահանջվում։`,
    }),
    ru: ({ connectionName }) => ({
      subject: 'Синхронизация календаря восстановлена',
      body: `Подключение «${connectionName}» снова синхронизируется. От вас ничего не требуется.`,
    }),
  },
  'advertisement.activated': {
    en: ({ listingTitle, placementCode, endDate }) => ({
      subject: 'Your promotion is live',
      body: `The ${PROMOTION.en(placementCode)} promotion of "${listingTitle}" is now live, through ${dateOnly(endDate)}.${listingsLine.en}`,
    }),
    hy: ({ listingTitle, placementCode, endDate }) => ({
      subject: 'Ձեր առաջխաղացումն ակտիվ է',
      body: `«${listingTitle}» հայտարարության ${PROMOTION.hy(placementCode)} առաջխաղացումն այժմ ակտիվ է՝ մինչև ${dateOnly(endDate)}։${listingsLine.hy}`,
    }),
    ru: ({ listingTitle, placementCode, endDate }) => ({
      subject: 'Продвижение запущено',
      body: `Продвижение объявления «${listingTitle}» ${PROMOTION.ru(placementCode)} теперь активно — до ${dateOnly(endDate)}.${listingsLine.ru}`,
    }),
  },
  // Payments stay manual: never promise that a promotion renews online.
  'advertisement.expiring_soon': {
    en: ({ listingTitle, placementCode, endDate }) => ({
      subject: 'Your promotion ends soon',
      body: `The ${PROMOTION.en(placementCode)} promotion of "${listingTitle}" ends on ${dateOnly(endDate)}. Contact us to extend it.${contactLine.en}`,
    }),
    hy: ({ listingTitle, placementCode, endDate }) => ({
      subject: 'Ձեր առաջխաղացումը շուտով կավարտվի',
      body: `«${listingTitle}» հայտարարության ${PROMOTION.hy(placementCode)} առաջխաղացումն ավարտվում է ${dateOnly(endDate)}-ին։ Երկարացնելու համար կապվեք մեզ հետ։${contactLine.hy}`,
    }),
    ru: ({ listingTitle, placementCode, endDate }) => ({
      subject: 'Продвижение скоро закончится',
      body: `Продвижение объявления «${listingTitle}» ${PROMOTION.ru(placementCode)} заканчивается ${dateOnly(endDate)}. Свяжитесь с нами, чтобы продлить.${contactLine.ru}`,
    }),
  },
  'advertisement.expired': {
    en: ({ listingTitle, placementCode }) => ({
      subject: 'Your promotion has ended',
      body: `The ${PROMOTION.en(placementCode)} promotion of "${listingTitle}" has expired. The listing itself stays as it is.${contactLine.en}`,
    }),
    hy: ({ listingTitle, placementCode }) => ({
      subject: 'Ձեր առաջխաղացումն ավարտվել է',
      body: `«${listingTitle}» հայտարարության ${PROMOTION.hy(placementCode)} առաջխաղացման ժամկետը լրացել է։ Հայտարարությունը մնում է անփոփոխ։${contactLine.hy}`,
    }),
    ru: ({ listingTitle, placementCode }) => ({
      subject: 'Продвижение закончилось',
      body: `Срок продвижения объявления «${listingTitle}» ${PROMOTION.ru(placementCode)} истёк. Само объявление остаётся без изменений.${contactLine.ru}`,
    }),
  },
  'advertisement.cancelled': {
    en: ({ listingTitle, placementCode }) => ({
      subject: 'Your promotion was ended',
      body: `The ${PROMOTION.en(placementCode)} promotion of "${listingTitle}" was ended before its last day. Questions?${contactLine.en}`,
    }),
    hy: ({ listingTitle, placementCode }) => ({
      subject: 'Ձեր առաջխաղացումը դադարեցվել է',
      body: `«${listingTitle}» հայտարարության ${PROMOTION.hy(placementCode)} առաջխաղացումը դադարեցվել է ժամկետից շուտ։ Հարցե՞ր ունեք։${contactLine.hy}`,
    }),
    ru: ({ listingTitle, placementCode }) => ({
      subject: 'Продвижение остановлено',
      body: `Продвижение объявления «${listingTitle}» ${PROMOTION.ru(placementCode)} остановлено досрочно. Есть вопросы?${contactLine.ru}`,
    }),
  },
  'advertisement.rejected': {
    en: ({ listingTitle, placementCode }) => ({
      subject: 'Promotion request not approved',
      body: `Your request for a ${PROMOTION.en(placementCode)} promotion of "${listingTitle}" was not approved. Questions?${contactLine.en}`,
    }),
    hy: ({ listingTitle, placementCode }) => ({
      subject: 'Առաջխաղացման հայտը չի հաստատվել',
      body: `«${listingTitle}» հայտարարության ${PROMOTION.hy(placementCode)} առաջխաղացման ձեր հայտը չի հաստատվել։ Հարցե՞ր ունեք։${contactLine.hy}`,
    }),
    ru: ({ listingTitle, placementCode }) => ({
      subject: 'Заявка на продвижение не одобрена',
      body: `Ваша заявка на продвижение объявления «${listingTitle}» ${PROMOTION.ru(placementCode)} не одобрена. Есть вопросы?${contactLine.ru}`,
    }),
  },
  'contact.inquiry_submitted': {
    en: ({ subject }) => ({
      subject: 'New contact inquiry',
      body: `Someone wrote through the contact form: "${subject}".${linkLine('Open the inquiries:', siteUrl('en', 'admin/contact-inquiries'))}`,
    }),
    hy: ({ subject }) => ({
      subject: 'Նոր հարցում կապի ձևից',
      body: `Կապի ձևով ստացվել է նոր հարցում՝ «${subject}»։${linkLine('Բացել հարցումները՝', siteUrl('hy', 'admin/contact-inquiries'))}`,
    }),
    ru: ({ subject }) => ({
      subject: 'Новое обращение через форму',
      body: `Через контактную форму пришло обращение: «${subject}».${linkLine('Открыть обращения:', siteUrl('ru', 'admin/contact-inquiries'))}`,
    }),
  },
  'refund.review_required': {
    en: ({ bookingReference, bookingId }) => ({
      subject: 'A refund needs review',
      body: `Booking ${bookingReference} was cancelled after payment. Its refund needs a manual review.${linkLine('Open the booking:', bookingUrl('en', bookingId, 'admin'))}`,
    }),
    hy: ({ bookingReference, bookingId }) => ({
      subject: 'Գումարի վերադարձը վերանայում է պահանջում',
      body: `${bookingReference} ամրագրումը չեղարկվել է վճարումից հետո։ Գումարի վերադարձը պետք է ստուգել ձեռքով։${linkLine('Բացել ամրագրումը՝', bookingUrl('hy', bookingId, 'admin'))}`,
    }),
    ru: ({ bookingReference, bookingId }) => ({
      subject: 'Возврат требует проверки',
      body: `Бронирование ${bookingReference} отменено после оплаты. Возврат нужно проверить вручную.${linkLine('Открыть бронирование:', bookingUrl('ru', bookingId, 'admin'))}`,
    }),
  },
};

export default OPERATIONAL_TEMPLATES;
