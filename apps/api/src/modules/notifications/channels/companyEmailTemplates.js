/**
 * Emails about what was decided about a company, to its owner, and about a
 * company given to a platform Manager. Each one names the company, says what
 * changed and why, and ends with the next step and the way to it. The reason
 * is the text the reviewer wrote for the owner; nothing else about the
 * review is ever sent.
 */

import { NOTIFICATION_AUDIENCE } from '../../../core/domain/notificationAudience.js';
import { companyUrl, linkLine, siteUrl } from './emailLinks.js';

const REASON = Object.freeze({ en: 'Reason:', hy: 'Պատճառը՝', ru: 'Причина:' });
const reasonLine = (locale, reason) =>
  reason ? `\n\n${REASON[locale]} ${reason}` : '';

const OPEN_APPLICATION = Object.freeze({
  en: 'Open the application:',
  hy: 'Բացել հայտը՝',
  ru: 'Открыть заявку:',
});
const applicationLine = (locale, companyId) =>
  linkLine(
    OPEN_APPLICATION[locale],
    companyUrl(locale, 'partner/apply', companyId),
  );

const OPEN_COMPANY = Object.freeze({
  en: 'Open the company:',
  hy: 'Բացել ընկերությունը՝',
  ru: 'Открыть компанию:',
});
const companyLine = (
  locale,
  companyId,
  workspace = NOTIFICATION_AUDIENCE.OWNER,
) => linkLine(OPEN_COMPANY[locale], companyUrl(locale, workspace, companyId));

const CONTACT = Object.freeze({
  en: 'Contact Desavii support:',
  hy: 'Դիմել Desavii-ի աջակցման թիմին՝',
  ru: 'Обратиться в поддержку Desavii:',
});
const contactLine = (locale) =>
  linkLine(CONTACT[locale], siteUrl(locale, 'contact'));

export const COMPANY_TEMPLATES = {
  // `isSuspended`: an approval does not lift a suspension.
  'partner.approved': {
    en: ({ partnerName, companyId, isSuspended }) => ({
      subject: 'Partner application approved',
      body: isSuspended
        ? `The application of "${partnerName}" has been approved, but the company is still suspended: guests cannot see it or book it until the Desavii team lifts the suspension.${contactLine('en')}${companyLine('en', companyId)}`
        : `Congratulations! The application of "${partnerName}" has been approved. Add the company's listings or send the ones you prepared for review: guests see each listing once it is approved.${companyLine('en', companyId)}`,
    }),
    hy: ({ partnerName, companyId, isSuspended }) => ({
      subject: 'Գործընկերոջ հայտը հաստատվել է',
      body: isSuspended
        ? `«${partnerName}» ընկերության հայտը հաստատվել է, բայց ընկերության գործունեությունը դեռ կասեցված է. հյուրերը չեն տեսնի այն և չեն կարողանա ամրագրել, մինչև Desavii-ի թիմը չվերացնի կասեցումը։${contactLine('hy')}${companyLine('hy', companyId)}`
        : `Շնորհավորում ենք։ «${partnerName}» ընկերության հայտը հաստատվել է։ Ավելացրեք ընկերության հայտարարությունները կամ ստուգման ուղարկեք արդեն պատրաստածները. հյուրերը կտեսնեն յուրաքանչյուր հայտարարություն հաստատվելուց հետո։${companyLine('hy', companyId)}`,
    }),
    ru: ({ partnerName, companyId, isSuspended }) => ({
      subject: 'Заявка партнёра одобрена',
      body: isSuspended
        ? `Заявка компании «${partnerName}» одобрена, но работа компании по-прежнему приостановлена: гости не увидят её и не смогут бронировать, пока команда Desavii не снимет приостановку.${contactLine('ru')}${companyLine('ru', companyId)}`
        : `Поздравляем! Заявка компании «${partnerName}» одобрена. Добавьте объявления компании или отправьте на проверку уже подготовленные: гости увидят каждое объявление после одобрения.${companyLine('ru', companyId)}`,
    }),
  },
  'partner.rejected': {
    en: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'Partner application not approved',
      body: `The application of "${partnerName}" was not approved.${reasonLine('en', reviewNote)}\n\nWhat you prepared is kept. Correct the application and send the same one again.${applicationLine('en', companyId)}`,
    }),
    hy: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'Գործընկերոջ հայտը մերժվել է',
      body: `«${partnerName}» ընկերության հայտը չի հաստատվել։${reasonLine('hy', reviewNote)}\n\nԱյն, ինչ պատրաստել եք, պահպանված է։ Ուղղեք հայտը և կրկին ուղարկեք նույնը։${applicationLine('hy', companyId)}`,
    }),
    ru: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'Заявка партнёра отклонена',
      body: `Заявка компании «${partnerName}» не была одобрена.${reasonLine('ru', reviewNote)}\n\nВсё, что вы подготовили, сохранено. Исправьте заявку и отправьте её же снова.${applicationLine('ru', companyId)}`,
    }),
  },
  'partner.needs_changes': {
    en: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'Changes requested on your partner application',
      body: `The application of "${partnerName}" needs some changes before it can be approved.${reasonLine('en', reviewNote)}\n\nCorrect it and send it again.${applicationLine('en', companyId)}`,
    }),
    hy: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'Ձեր հայտում փոփոխություններ են պահանջվում',
      body: `«${partnerName}» ընկերության հայտում հաստատվելուց առաջ պետք է որոշ փոփոխություններ անել։${reasonLine('hy', reviewNote)}\n\nՈւղղեք այն և կրկին ուղարկեք։${applicationLine('hy', companyId)}`,
    }),
    ru: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'По вашей заявке партнёра запрошены изменения',
      body: `В заявку компании «${partnerName}» нужно внести изменения, прежде чем её можно будет одобрить.${reasonLine('ru', reviewNote)}\n\nИсправьте её и отправьте снова.${applicationLine('ru', companyId)}`,
    }),
  },
  // Never promises that correcting or sending something lifts it.
  'partner.suspended': {
    en: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'Your company has been suspended',
      body: `"${partnerName}" has been suspended. Guests cannot see the company or its listings, and it cannot take new bookings. Existing bookings stay as they are.${reasonLine('en', reviewNote)}\n\nOnly the Desavii team can lift the suspension. Write to us to discuss the decision.${contactLine('en')}${companyLine('en', companyId)}`,
    }),
    hy: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'Ձեր ընկերության գործունեությունը կասեցվել է',
      body: `«${partnerName}» ընկերության գործունեությունը կասեցվել է։ Հյուրերը չեն տեսնում ընկերությունը և նրա հայտարարությունները, նոր ամրագրումներ հնարավոր չեն։ Առկա ամրագրումները մնում են անփոփոխ։${reasonLine('hy', reviewNote)}\n\nԿասեցումը կարող է վերացնել միայն Desavii-ի թիմը։ Որոշումը քննարկելու համար գրեք մեզ։${contactLine('hy')}${companyLine('hy', companyId)}`,
    }),
    ru: ({ partnerName, companyId, reviewNote }) => ({
      subject: 'Работа вашей компании приостановлена',
      body: `Работа компании «${partnerName}» приостановлена. Гости не видят компанию и её объявления, новые бронирования недоступны. Существующие бронирования остаются без изменений.${reasonLine('ru', reviewNote)}\n\nСнять приостановку может только команда Desavii. Напишите нам, чтобы обсудить решение.${contactLine('ru')}${companyLine('ru', companyId)}`,
    }),
  },
  'partner.restored': {
    en: ({ partnerName, companyId }) => ({
      subject: 'Your company is active again',
      body: `The suspension of "${partnerName}" has been lifted. Guests see the company and its published listings again, and it can take new bookings.\n\nCheck that the listings, prices and availability are up to date.${companyLine('en', companyId)}`,
    }),
    hy: ({ partnerName, companyId }) => ({
      subject: 'Ձեր ընկերությունը կրկին գործում է',
      body: `«${partnerName}» ընկերության կասեցումը վերացվել է։ Հյուրերը կրկին տեսնում են ընկերությունը և նրա հրապարակված հայտարարությունները, նոր ամրագրումները կրկին հնարավոր են։\n\nՍտուգեք, որ հայտարարությունները, գները և հասանելիությունը թարմ լինեն։${companyLine('hy', companyId)}`,
    }),
    ru: ({ partnerName, companyId }) => ({
      subject: 'Ваша компания снова работает',
      body: `Приостановка компании «${partnerName}» снята. Гости снова видят компанию и её опубликованные объявления, новые бронирования снова доступны.\n\nПроверьте, что объявления, цены и доступность актуальны.${companyLine('ru', companyId)}`,
    }),
  },
};

export const MANAGER_COMPANY_TEMPLATES = {
  'manager.company_assigned': {
    en: ({ companyName, companyId, audience }) => ({
      subject: 'A company has been assigned to you',
      body: `"${companyName}" has been assigned to you. You can now look after its listings and bookings in the Manager Workspace.${companyLine('en', companyId, audience)}`,
    }),
    hy: ({ companyName, companyId, audience }) => ({
      subject: 'Ձեզ ընկերություն է հանձնարարվել',
      body: `Ձեզ հանձնարարվել է «${companyName}» ընկերությունը։ Այժմ կարող եք վարել նրա հայտարարություններն ու ամրագրումները մենեջերի աշխատանքային տարածքում։${companyLine('hy', companyId, audience)}`,
    }),
    ru: ({ companyName, companyId, audience }) => ({
      subject: 'Вам назначена компания',
      body: `Вам назначена компания «${companyName}». Теперь вы можете вести её объявления и бронирования в кабинете менеджера.${companyLine('ru', companyId, audience)}`,
    }),
  },
};
