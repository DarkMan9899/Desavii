import { describe, test, expect } from '@jest/globals';
import config from '../../../../src/config/index.js';
import { ACCOUNT_SECURITY_CHANGE } from '../../../../src/core/domain/accountSecurityChange.js';
import {
  renderEmail,
  formatOptionalSelections,
} from '../../../../src/modules/notifications/channels/emailTemplates.js';

const home = (locale) => `${config.webAppUrl}/${locale}`;
const signature = (locale) => `\n\n--\nDesavii\n${home(locale)}`;

describe('renderEmail', () => {
  test('renders a known event type with interpolated payload fields', () => {
    const { subject, body } = renderEmail('booking.confirmed', {
      bookingReference: 'BK-42',
    });
    expect(subject).toBe('Booking confirmed');
    expect(body).toContain('BK-42');
  });

  test('renders admin.announcement using the payload title/body directly', () => {
    const { subject, body } = renderEmail('admin.announcement', {
      title: 'Scheduled maintenance',
      body: 'Tonight at 2am.',
    });
    expect(subject).toBe('Scheduled maintenance');
    expect(body).toBe(`Tonight at 2am.${signature('en')}`);
  });

  test('says something general about an unknown event type', () => {
    const { subject, body } = renderEmail('payment.refunded', { amount: 10 });
    expect(subject).toBe('You have a new notification');
    expect(body).toBe(
      `There is a new notification in your Desavii account.${signature('en')}`,
    );
  });

  test('(P0.3) renders a known event type in hy when locale is "hy"', () => {
    const { subject, body } = renderEmail(
      'booking.confirmed',
      { bookingReference: 'BK-42' },
      'hy',
    );
    expect(subject).toBe('Ամրագրումը հաստատվել է');
    expect(body).toContain('BK-42');
  });

  test('(P0.3) renders a known event type in ru when locale is "ru"', () => {
    const { subject, body } = renderEmail(
      'booking.confirmed',
      { bookingReference: 'BK-42' },
      'ru',
    );
    expect(subject).toBe('Бронирование подтверждено');
    expect(body).toContain('BK-42');
  });

  test('(P0.3) falls back to en for a locale with no translation for a given event', () => {
    const { subject } = renderEmail(
      'booking.confirmed',
      { bookingReference: 'BK-42' },
      'fr',
    );
    expect(subject).toBe('Booking confirmed');
  });

  test.each([['en'], ['hy'], ['ru']])(
    'account emails (Phase 1.8) carry their links and nothing else as a link, in %s',
    (locale) => {
      const confirm = renderEmail(
        'auth.registration_confirm',
        { confirmUrl: 'https://web.test/confirm' },
        locale,
      );
      expect(confirm.body.match(/https?:\S+/g)).toEqual([
        'https://web.test/confirm',
        home(locale),
      ]);
      const exists = renderEmail(
        'auth.registration_account_exists',
        {
          loginUrl: 'https://web.test/login',
          resetUrl: 'https://web.test/reset',
        },
        locale,
      );
      expect(exists.body).toContain('https://web.test/login');
      expect(exists.body).toContain('https://web.test/reset');
      const verify = renderEmail(
        'auth.email_verification_requested',
        { verifyUrl: 'https://web.test/verify' },
        locale,
      );
      expect(verify.body).toContain('https://web.test/verify');
      expect(
        new Set([confirm.subject, exists.subject, verify.subject]).size,
      ).toBe(3);
    },
  );

  test.each([['en'], ['hy'], ['ru']])(
    'every security change has its own subject and text (TD-086), in %s',
    (locale) => {
      const emails = Object.values(ACCOUNT_SECURITY_CHANGE).map((change) =>
        renderEmail(
          'auth.security_changed',
          {
            change,
            changedAt: new Date('2026-12-24T18:05:42.123Z'),
            resetUrl: 'https://web.test/reset',
            contactUrl: 'https://web.test/contact',
          },
          locale,
        ),
      );
      expect(new Set(emails.map(({ subject }) => subject)).size).toBe(
        emails.length,
      );
      expect(new Set(emails.map(({ body }) => body)).size).toBe(emails.length);
      emails.forEach(({ body }) => {
        expect(body).toContain('2026-12-24 18:05 UTC');
        expect(body.match(/https?:\S+/g)).toEqual([
          'https://web.test/reset',
          'https://web.test/contact',
          home(locale),
        ]);
      });
    },
  );

  test.each([['en'], ['hy'], ['ru']])(
    'the delivery test names the site and nothing else, in %s',
    (locale) => {
      const { subject, body } = renderEmail('system.delivery_test', {}, locale);
      expect(subject).toContain('Desavii');
      expect(body.match(/https?:\S+/g)).toEqual([home(locale)]);
    },
  );

  test('TD-100: moderators read in Armenian that a review was reported', () => {
    const { subject, body } = renderEmail(
      'review.reported',
      { reasonName: 'Սպամ' },
      'hy',
    );
    expect(subject).toBe('Կարծիքի վերաբերյալ բողոք է ստացվել');
    expect(body).toContain('բողոքել է կարծիքից (պատճառ՝ Սպամ)');
  });

  describe('P2.2E — payment/refund lifecycle emails no longer fall through to the generic JSON dump', () => {
    const PAYLOAD = {
      succeeded: {
        paymentReference: 'PAY-1',
        bookingId: 42,
        totalAmount: '150.00',
        currency: 'AMD',
      },
      failed: {
        paymentReference: 'PAY-2',
        bookingId: 42,
        failureCode: 'CARD_DECLINED',
      },
      refunded: {
        refundReference: 'REF-1',
        bookingId: 42,
        amount: '75.00',
        currency: 'AMD',
      },
    };

    test.each(['en', 'hy', 'ru'])(
      'payment.succeeded renders a real, localized subject/body with amount, currency, and a booking link (%s)',
      (locale) => {
        const { subject, body } = renderEmail(
          'payment.succeeded',
          PAYLOAD.succeeded,
          locale,
        );
        expect(subject).not.toBe('Notification');
        expect(body).not.toContain('{"');
        expect(body).toContain('150.00');
        expect(body).toContain('AMD');
        expect(body).toContain('/account/bookings/42');
      },
    );

    test.each(['en', 'hy', 'ru'])(
      'payment.failed renders a real, localized subject/body identifying the booking (%s)',
      (locale) => {
        const { subject, body } = renderEmail(
          'payment.failed',
          PAYLOAD.failed,
          locale,
        );
        expect(subject).not.toBe('Notification');
        expect(body).not.toContain('{"');
        expect(body).toContain('42');
        expect(body).toContain('/account/bookings/42');
      },
    );

    test.each(['en', 'hy', 'ru'])(
      'refund.succeeded renders a real, localized subject/body with amount, currency, and a booking link (%s)',
      (locale) => {
        const { subject, body } = renderEmail(
          'refund.succeeded',
          PAYLOAD.refunded,
          locale,
        );
        expect(subject).not.toBe('Notification');
        expect(body).not.toContain('{"');
        expect(body).toContain('75.00');
        expect(body).toContain('AMD');
        expect(body).toContain('/account/bookings/42');
      },
    );

    test('omits the booking link, without throwing, when bookingId is missing', () => {
      const { subject, body } = renderEmail('payment.succeeded', {
        paymentReference: 'PAY-3',
        totalAmount: '10.00',
        currency: 'AMD',
      });
      expect(subject).toBe('Payment received');
      expect(body).not.toContain('/account/bookings/');
    });
  });

  describe('Listing Lifetime / Renewal, Step B6 — listing.expiring_soon', () => {
    const PAYLOAD = {
      listingTitle: 'Sunset Vanadzor Apartment',
      expiresAt: '2027-03-01T16:21:42.457Z',
    };

    test.each(['en', 'hy', 'ru'])(
      'renders a real, localized subject/body identifying the listing and its expiry date, with a renewal link (%s)',
      (locale) => {
        const { subject, body } = renderEmail(
          'listing.expiring_soon',
          PAYLOAD,
          locale,
        );
        expect(subject).not.toBe('Notification');
        expect(body).not.toContain('{"');
        expect(body).toContain('Sunset Vanadzor Apartment');
        expect(body).toContain('2027-03-01');
        expect(body).toContain(`/${locale}/partner/listings`);
      },
    );

    test('never claims urgency language ("last chance", "act now") in any locale', () => {
      for (const locale of ['en', 'hy', 'ru']) {
        const { body } = renderEmail('listing.expiring_soon', PAYLOAD, locale);
        expect(body.toLowerCase()).not.toContain('last chance');
        expect(body.toLowerCase()).not.toContain('act now');
      }
    });

    test('renders a blank-safe title rather than throwing when listingTitle is missing', () => {
      const { subject, body } = renderEmail('listing.expiring_soon', {
        expiresAt: PAYLOAD.expiresAt,
      });
      expect(subject).not.toBe('Notification');
      expect(body).not.toContain('undefined');
    });
  });
});

describe('Phase B5 — optional selections in booking emails', () => {
  const SELECTIONS = [
    {
      kind: 'MENU_PREORDER',
      title: 'Khorovats',
      quantity: 2,
      lineTotalAmount: '24000.00',
      currency: 'AMD',
    },
    {
      kind: 'EXTRA',
      title: 'Breakfast',
      quantity: 1,
      pricingBasis: 'PER_PERSON_PER_NIGHT',
      multiplier: 6,
      lineTotalAmount: '24000.00',
      currency: 'AMD',
    },
  ];

  test.each(['en', 'hy', 'ru'])(
    '%s: the booking-created email lists each line and the pay-at-venue rule',
    (locale) => {
      const { body } = renderEmail(
        'booking.created',
        { bookingReference: 'DSV-1', optionalSelections: SELECTIONS },
        locale,
      );
      expect(body).toContain('2 × Khorovats');
      expect(body).toContain('24000.00 AMD');
      expect(body).toContain('1 × Breakfast');
    },
  );

  test('the confirmation email repeats them; an email without selections is unchanged', () => {
    const withLines = renderEmail('booking.confirmed', {
      bookingReference: 'DSV-2',
      optionalSelections: SELECTIONS,
    }).body;
    expect(withLines).toContain('Payable at the venue');
    expect(withLines).toContain('Nothing was charged online');
    const plain = renderEmail('booking.confirmed', {
      bookingReference: 'DSV-2',
    }).body;
    expect(plain).toBe(
      `Your booking DSV-2 has been confirmed.${signature('en')}`,
    );
  });

  test('never claims the selections were paid or prepared', () => {
    const text = formatOptionalSelections(SELECTIONS, 'en');
    expect(text).not.toMatch(/ paid|prepaid|prepared|guaranteed/i);
    expect(formatOptionalSelections([], 'en')).toBe('');
  });
});
