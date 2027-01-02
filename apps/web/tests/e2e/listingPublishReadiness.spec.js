/**
 * Phase A1 — Listing Publish / Validation Error Excellence, end to end
 * against the real API and the demo-seeded test database
 * (docs/LISTING_PUBLISH_VALIDATION_EXCELLENCE.md).
 *
 * - The Final check matrix: every category × HY/EN/RU × seven widths
 *   shows the server's readiness (never a client guess), the right action
 *   ("Submit for review" — never "Publish" — for a partner), no page-level
 *   horizontal scroll, no console errors, and no serious/critical axe
 *   violation at the phone and desktop widths.
 * - Keyboard: a Fix link opens the step that fixes the item and focuses
 *   the field; the step lists what is left and leads back.
 * - Submission: a refused submit takes focus to a translated error
 *   summary; a complete listing is submitted (server-confirmed), shows
 *   "Submitted for review" and can't be resubmitted.
 * - Moderation return: the moderator's note is shown on every step.
 * - Private preview: Listing Detail labels the draft and offers no booking.
 * - Visual evidence at 390/768/1024/1440 (`visualQa.js`).
 *
 * Every listing this spec creates is soft-deleted afterwards, so the
 * seeded partner's listing pickers (calendar, inventory) are unaffected.
 */

import AxeBuilder from '@axe-core/playwright';
import { test, expect, request as playwrightRequest } from './fixtures.js';
import { captureVisualQa } from './visualQa.js';
import { loginPageReturningTo } from './loginReturn.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';

const API_BASE = 'http://localhost:4000/api/v1/';
const VENDOR = { email: 'vendor@travelhub.dev', password: 'DevVendor!2024' };
const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const POINT = { latitude: 40.1811, longitude: 44.5136 };

const LODGING = ['cancellation_policy', 'check_in_time', 'check_out_time'];
const POLICY_VALUES = {
  cancellation_policy: 'FLEXIBLE',
  check_in_time: '14:00',
  check_out_time: '11:00',
};
// slug, unit type, required policies — the live taxonomy (see the doc's §2).
const CATEGORIES = [
  ['hotels', 'HOTEL_ROOM', LODGING],
  ['apartments', 'PROPERTY_UNIT', LODGING],
  ['villas', 'PROPERTY_UNIT', LODGING],
  ['guest-houses', 'PROPERTY_UNIT', LODGING],
  ['restaurants', 'RESTAURANT_TABLE', []],
  ['tours', 'TOUR_DEPARTURE', ['cancellation_policy']],
  ['car-rentals', 'VEHICLE', ['cancellation_policy']],
  ['attractions', 'TOUR_DEPARTURE', ['cancellation_policy']],
  ['entertainment-venues', 'TOUR_DEPARTURE', ['cancellation_policy']],
];
// Unique per run and worker: two workers creating "A1 matrix hotels" at
// once would collide on the listing slug.
const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const LOCALES = ['hy', 'en', 'ru'];
const WIDTHS = [390, 430, 768, 1024, 1280, 1440, 1920];
const AXE_WIDTHS = [390, 1440];

// The texts each locale must show (public/locales/*/common.json).
const COPY = {
  hy: {
    finalCheck: 'Վերջնական ստուգում',
    submit: 'Ուղարկել ստուգման',
    publish: 'Հրապարակել',
    readiness: 'Հայտարարության պատրաստվածությունը',
  },
  en: {
    finalCheck: 'Final check',
    submit: 'Submit for review',
    publish: 'Publish',
    readiness: 'Listing readiness',
  },
  ru: {
    finalCheck: 'Финальная проверка',
    submit: 'Отправить на проверку',
    publish: 'Опубликовать',
    readiness: 'Готовность объявления',
  },
};

async function apiAs(credentials) {
  const token = await apiAccessToken(credentials);
  return playwrightRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}

async function json(response, status) {
  expect(response.status(), await response.text()).toBe(status);
  return (await response.json()).data;
}

/** The English language id, read from a seeded listing's own translations. */
async function englishLanguageId(api) {
  const listing = await json(
    await api.get('listings/sprintj-toros-armenian-kitchen'),
    200,
  );
  return listing.translations.find((row) => row.language_code === 'en')
    .language_id;
}

/** Ids the fixtures need, resolved from public endpoints. */
async function lookups(api) {
  const categories = await json(
    await api.get('search/categories', { params: { locale: 'en' } }),
    200,
  );
  const cities = await json(
    await api.get('search/destinations', { params: { locale: 'en' } }),
    200,
  );
  const partners = await json(await api.get('partners/mine'), 200);
  const items = categories.items ?? categories;
  return {
    categoryIds: Object.fromEntries(items.map((row) => [row.slug, row.id])),
    yerevanId: cities.find((city) => city.slug === 'yerevan').id,
    partnerId: partners[0].partner_id,
  };
}

async function createDraft(api, ids, slug, title) {
  const listing = await json(
    await api.post('listings', {
      data: {
        partnerId: ids.partnerId,
        translations: [
          { languageId: ids.enLanguageId, title: `${title} ${RUN}` },
        ],
        categoryIds: [ids.categoryIds[slug]],
      },
    }),
    201,
  );
  return listing;
}

// Each paid unit type's own pricing model; a restaurant table is free.
const PRICING_MODEL_BY_UNIT_TYPE = {
  HOTEL_ROOM: 'PER_NIGHT',
  PROPERTY_UNIT: 'PER_NIGHT',
  TOUR_DEPARTURE: 'PER_PERSON',
  VEHICLE: 'PER_DAY',
};

async function makeComplete(api, ids, listingId, unitType, policies) {
  const modelCode = PRICING_MODEL_BY_UNIT_TYPE[unitType];
  await json(
    await api.patch(`listings/${listingId}`, {
      data: {
        location: { cityId: ids.yerevanId, ...POINT },
        policyValues: policies.map((code) => ({
          code,
          value: POLICY_VALUES[code],
        })),
        ...(modelCode
          ? { pricing: { modelCode, amount: 25000, currencyCode: 'AMD' } }
          : {}),
      },
    }),
    200,
  );
  await json(
    await api.post(`listings/${listingId}/media`, {
      headers: { 'Content-Type': 'image/png' },
      data: ONE_PX_PNG,
    }),
    201,
  );
  await json(
    await api.post('availability/units', {
      data: { listingId, bookableUnitType: unitType, capacity: 2 },
    }),
    201,
  );
}

/** Signs in through the real login form (the session lives in the SPA). */
async function signIn(page, credentials = VENDOR) {
  await page.goto(loginPageReturningTo('/en/partner'));
  await page.getByLabel('Email').fill(credentials.email);
  await page.getByLabel(/^Password/).fill(credentials.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/en\/partner$/, { timeout: 15_000 });
  await page.waitForLoadState('networkidle');
}

async function seriousOrCriticalViolations(page) {
  await page.addStyleTag({
    content:
      '*, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }',
  });
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((violation) => ['serious', 'critical'].includes(violation.impact))
    .map((violation) => `${violation.id}: ${violation.nodes[0]?.target}`);
}

function reviewUrl(locale, listingId, extra = '') {
  return `/${locale}/partner/listings/new?listingId=${listingId}&step=review${extra}`;
}

test.describe('Phase A1 — Final check matrix (category × locale × width)', () => {
  test.describe.configure({ mode: 'parallel' });

  let api;
  const drafts = {};

  test.beforeAll(async () => {
    api = await apiAs(VENDOR);
    const ids = await lookups(api);
    ids.enLanguageId = await englishLanguageId(api);
    await CATEGORIES.reduce(async (previous, [slug]) => {
      await previous;
      drafts[slug] = await createDraft(api, ids, slug, `A1 matrix ${slug}`);
    }, Promise.resolve());
  });

  test.afterAll(async () => {
    await Promise.all(
      Object.values(drafts).map((draft) => api.delete(`listings/${draft.id}`)),
    );
    await api.dispose();
  });

  CATEGORIES.forEach(([slug, , policies]) => {
    LOCALES.forEach((locale) => {
      WIDTHS.forEach((width) => {
        test(`${slug} · ${locale} · ${width}px`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 });
          await signIn(page);
          // Listen from here on: the console check covers the page under
          // test (Final check), not the dashboard the sign-in lands on.
          const errors = [];
          const failedResponses = [];
          page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
          });
          // Names the resource behind any "Failed to load resource" error.
          page.on('response', (response) => {
            if (response.status() >= 400) {
              failedResponses.push(`${response.status()} ${response.url()}`);
            }
          });
          await page.goto(reviewUrl(locale, drafts[slug].id));

          const copy = COPY[locale];
          await expect(
            page.getByRole('heading', { name: copy.finalCheck, level: 2 }),
          ).toBeVisible({ timeout: 15_000 });
          await expect(
            page.getByRole('heading', { name: copy.readiness, level: 3 }),
          ).toBeVisible();
          // The server's own count: a title (met), then media, coordinates,
          // city, a unit and this category's required policies — none for a
          // restaurant, which is never asked for a policy or a menu.
          const meter = page.getByRole('progressbar', {
            name: copy.readiness,
          });
          await expect(meter).toHaveAttribute('aria-valuetext', /1\D+(?:\d+)/);
          const required = 4 + policies.length;
          await expect(meter).toHaveAttribute(
            'aria-valuenow',
            String(Math.floor((1 / (required + 1)) * 100)),
          );
          // A partner submits — the action never claims to publish.
          await expect(
            page.getByRole('button', { name: copy.submit, exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole('button', { name: copy.publish, exact: true }),
          ).toHaveCount(0);

          const overflow = await page.evaluate(
            () =>
              document.scrollingElement.scrollWidth -
              document.scrollingElement.clientWidth,
          );
          expect(overflow).toBeLessThanOrEqual(0);

          if (AXE_WIDTHS.includes(width)) {
            expect(await seriousOrCriticalViolations(page)).toEqual([]);
          }
          expect(errors, failedResponses.join(' | ')).toEqual([]);
        });
      });
    });
  });
});

// Phase A1 closure — the stepper in every language at every width: no two
// labels on one row touch or overlap, no label is clipped, one current
// step, blocking steps are named as such.
const STEPPER_ATTENTION = {
  hy: 'պահանջում է ուշադրություն',
  en: 'needs attention',
  ru: 'требует внимания',
};
// Labels this close (px) or closer count as touching.
const MIN_LABEL_GAP = 2;

async function stepperGeometry(page) {
  return page.evaluate(() => {
    // The wizard's own progress nav: the one with a current step.
    const nav = [...document.querySelectorAll('nav')].find((candidate) =>
      candidate.querySelector('ol > li > button[aria-current="step"]'),
    );
    const buttons = [...nav.querySelectorAll('ol > li > button')];
    const labels = buttons.map((button) => {
      const label = button.lastElementChild;
      const box = label.getBoundingClientRect();
      return {
        text: label.textContent,
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        clipped: label.scrollWidth > label.clientWidth + 1,
      };
    });
    return {
      labels,
      current: buttons.filter((b) => b.getAttribute('aria-current') === 'step')
        .length,
      names: buttons.map((b) => b.getAttribute('aria-label')),
    };
  });
}

test.describe('Phase A1 — wizard stepper audit (HY/EN/RU × 7 widths)', () => {
  let api;
  let listing;

  test.beforeAll(async () => {
    api = await apiAs(VENDOR);
    const ids = await lookups(api);
    ids.enLanguageId = await englishLanguageId(api);
    listing = await createDraft(api, ids, 'hotels', 'A1 stepper audit');
  });

  test.afterAll(async () => {
    await api.delete(`listings/${listing.id}`);
    await api.dispose();
  });

  LOCALES.forEach((locale) => {
    test(`${locale}: labels never touch, overlap or clip`, async ({ page }) => {
      await signIn(page);
      await WIDTHS.reduce(async (previous, width) => {
        await previous;
        await page.setViewportSize({ width, height: 900 });
        await page.goto(reviewUrl(locale, listing.id));
        await expect(
          page.getByRole('heading', {
            name: COPY[locale].finalCheck,
            level: 2,
          }),
        ).toBeVisible({ timeout: 15_000 });
        const { labels, current, names } = await stepperGeometry(page);

        expect(current, `${width}px current step`).toBe(1);
        labels.forEach((label) => {
          expect(label.clipped, `${width}px "${label.text}" clipped`).toBe(
            false,
          );
        });
        labels.slice(1).forEach((label, index) => {
          const before = labels[index];
          const sameRow =
            label.top < before.bottom && before.top < label.bottom;
          if (sameRow) {
            expect(
              label.left - before.right,
              `${width}px "${before.text}" | "${label.text}"`,
            ).toBeGreaterThan(MIN_LABEL_GAP);
          }
        });
        // An unfinished draft: the steps it still needs are named so.
        expect(
          names.filter((name) => name.includes(STEPPER_ATTENTION[locale]))
            .length,
          `${width}px attention names`,
        ).toBeGreaterThan(0);
      }, Promise.resolve());
    });
  });

  test('keyboard: a step is reached by Tab, shows its focus, opens with Enter', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    await page.goto(reviewUrl('en', listing.id));
    const location = page.getByRole('button', {
      name: 'Go to Location (needs attention)',
    });
    await expect(location).toBeVisible();
    await location.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(location).toBeFocused();
    const outline = await location.evaluate(
      (element) => getComputedStyle(element).outlineStyle,
    );
    expect(outline).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/step=location/);
  });
});

test.describe('Phase A1 — readiness flows', () => {
  test.describe.configure({ mode: 'serial' });

  let api;
  let adminApi;
  let ids;
  const created = [];

  async function draft(slug, title) {
    const listing = await createDraft(api, ids, slug, title);
    created.push(listing.id);
    return listing;
  }

  test.beforeAll(async () => {
    api = await apiAs(VENDOR);
    adminApi = await apiAs(ADMIN);
    ids = await lookups(api);
    ids.enLanguageId = await englishLanguageId(api);
  });

  test.afterAll(async () => {
    await Promise.all(created.map((id) => api.delete(`listings/${id}`)));
    await api.dispose();
    await adminApi.dispose();
  });

  test('keyboard: Fix opens the step, focuses the field, and leads back', async ({
    page,
  }) => {
    const listing = await draft('hotels', 'A1 keyboard hotel');
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    await page.goto(reviewUrl('en', listing.id));

    const fixGallery = page.getByRole('button', {
      name: 'Fix in Gallery',
      exact: true,
    });
    await fixGallery.focus();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(/step=media/);
    await expect(page).toHaveURL(/returnTo=review/);
    await expect(page).not.toHaveURL(/focus=/);
    await expect(page.getByLabel('Photos & videos')).toBeFocused();
    await expect(
      page.getByText('1 item on this step still needs attention'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Back to final check' }).click();
    await expect(
      page.getByRole('heading', { name: 'Final check', level: 2 }),
    ).toBeVisible();

    // A policy fix lands inside that policy's own field.
    await page
      .getByRole('button', { name: /^Fix in Policies: Check-in time/ })
      .click();
    await expect(page).toHaveURL(/step=policies/);
    await expect
      .poll(() =>
        page.evaluate(() =>
          Boolean(
            document.activeElement?.closest(
              '[data-readiness-field="policyValues.check_in_time"]',
            ),
          ),
        ),
      )
      .toBe(true);
  });

  test('a refused submission takes focus to a translated error summary', async ({
    page,
  }) => {
    const listing = await draft('tours', 'A1 refused tour');
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    await page.goto(reviewUrl('hy', listing.id));

    await page.getByRole('button', { name: COPY.hy.submit }).click();
    const summary = page.getByRole('alert');
    await expect(summary).toContainText('Հայտարարությունը չհաջողվեց ուղարկել');
    await expect(summary).toContainText('Ավելացրեք առնվազն մեկ լուսանկար։');
    await expect(summary).not.toContainText('Listing is not ready');
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.activeElement?.contains(
            document.querySelector('[role="alert"]'),
          ),
        ),
      )
      .toBe(true);
    // Nothing was submitted.
    const stored = await json(await api.get(`listings/${listing.id}`), 200);
    expect(stored.status).toBe('DRAFT');
  });

  test('a complete listing is submitted for review and then locked', async ({
    page,
  }) => {
    const listing = await draft('apartments', 'A1 complete apartment');
    await makeComplete(api, ids, listing.id, 'PROPERTY_UNIT', LODGING);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    await page.goto(reviewUrl('en', listing.id));

    await expect(
      page.getByText('Everything required is in place.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Submit for review' }).click();

    // Back on the listing's own page, which shows where it stands.
    await expect(page).toHaveURL(
      new RegExp(`/en/partner/listings/${listing.id}$`),
    );
    await expect(
      page.getByText(
        "Submitted for review. We'll let you know when a moderator has checked it.",
      ),
    ).toBeVisible();
    const stored = await json(await api.get(`listings/${listing.id}`), 200);
    expect(stored.status).toBe('PENDING_REVIEW');

    await page.goto(reviewUrl('en', listing.id));
    await expect(
      page.getByText('Submitted for review', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Submit for review' }),
    ).toBeDisabled();
  });

  test("a returned listing shows the moderator's note on every step", async ({
    page,
  }) => {
    const listing = await draft('car-rentals', 'A1 returned car');
    await makeComplete(api, ids, listing.id, 'VEHICLE', [
      'cancellation_policy',
    ]);
    await json(
      await api.post(`listings/${listing.id}/submit-for-review`, {
        data: { publicationPeriodDays: 90 },
      }),
      200,
    );
    const note = 'Please add a photo of the vehicle interior.';
    await json(
      await adminApi.patch(`listings/admin/${listing.id}/moderation-status`, {
        data: { status: 'REJECTED', notes: note },
      }),
      200,
    );

    await page.setViewportSize({ width: 768, height: 1024 });
    await signIn(page);
    await page.goto(
      `/ru/partner/listings/new?listingId=${listing.id}&step=basicInfo`,
    );
    await expect(page.getByText('Возвращено на доработку')).toBeVisible();
    await expect(page.getByText(note)).toBeVisible();
  });

  test('the private preview is labelled and offers no booking', async ({
    page,
  }) => {
    const listing = await draft('restaurants', 'A1 preview restaurant');
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    await page.goto(`/en/listings/${listing.slug}`);

    await expect(page.getByText('Preview — not public yet')).toBeVisible();
    await expect(
      page.getByText('Booking opens once this listing is published.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Reserve/ })).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      /noindex/,
    );
  });

  test('the owner sees the preview even when the session comes back late', async ({
    page,
  }) => {
    const listing = await draft('restaurants', 'A1 late preview restaurant');
    await signIn(page);
    // The page asks for the listing first; without the session it is refused.
    const refused = page.waitForResponse(
      (response) =>
        response.url().includes(`/listings/${listing.slug}`) &&
        response.status() === 404,
    );
    await page.route('**/auth/refresh', async (route) => {
      await refused;
      await route.continue();
    });
    await page.goto(`/en/listings/${listing.slug}`);

    await expect(page.getByText('Preview — not public yet')).toBeVisible();
  });

  test('the readiness meter does not animate under reduced motion', async ({
    page,
  }) => {
    const listing = await draft('villas', 'A1 reduced motion villa');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(reviewUrl('en', listing.id));
    const meter = page.getByRole('progressbar', { name: 'Listing readiness' });
    await expect(meter).toBeVisible();
    const transition = await meter.evaluate(
      (element) =>
        getComputedStyle(element.firstElementChild).transitionDuration,
    );
    // The app-wide reduced-motion rule collapses every transition to
    // 0.01 ms; the meter's own rule removes it. Either way: instant.
    expect(Number.parseFloat(transition)).toBeLessThan(0.001);
  });

  test('visual evidence at 390/768/1024/1440', async ({ page }) => {
    // A whole listing, seen at four widths: 29 to 32 s alone.
    test.slow();
    const listing = await draft('hotels', 'A1 visual hotel');
    await signIn(page);
    const review = await captureVisualQa(page, {
      name: 'a1-final-check-hy',
      route: reviewUrl('hy', listing.id),
    });
    const fixing = await captureVisualQa(page, {
      name: 'a1-fixing-location-en',
      route: `/en/partner/listings/new?listingId=${listing.id}&step=location&returnTo=review`,
    });
    const preview = await captureVisualQa(page, {
      name: 'a1-preview-ru',
      route: `/ru/listings/${listing.slug}`,
    });
    expect([...review, ...fixing, ...preview]).toHaveLength(12);
  });
});
