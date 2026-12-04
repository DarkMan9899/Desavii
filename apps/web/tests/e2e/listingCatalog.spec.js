/**
 * Phase B5 — menus and service catalogs in a real browser.
 *
 * - Public browsing without booking: a hotel's food menu, services and
 *   packages; an entertainment venue's organised food & drinks menu (two
 *   dozen items, section links, "show all"); a guest house's meals; a car
 *   rental's non-food extras; a restaurant's menu with its section links —
 *   HY / EN / RU at 390, 430, 768, 1024, 1280, 1440 and 1920 px, with
 *   screenshot evidence, no horizontal overflow and no console error.
 * - A listing with no catalog shows no catalog section and no extras block.
 * - Accessibility: no serious/critical axe violation in the catalog
 *   sections, the section links are real links, "show all" is a real,
 *   expanded/collapsed button.
 * - Partner: the hotel's owner manages the catalog (category-appropriate
 *   groups, display-only vs requestable, reorder controls).
 * - Booking: a stay booked with optional extras — chosen in the panel,
 *   estimated per person × night, carried to checkout, booked, and read
 *   back by the guest (with the pending-confirmation note) and the partner.
 */

import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, request as playwrightRequest } from './fixtures.js';
import { expectNoHorizontalOverflow } from './selectAssertions.js';
import { VISUAL_QA_OUTPUT_DIR } from './visualQa.js';
import { YEREVAN_CITY_ID } from './seededCities.js';

const API_BASE = 'http://localhost:4000/api/v1/';
const WIDTHS = [390, 430, 768, 1024, 1280, 1440, 1920];
const LOCALES = ['hy', 'en', 'ru'];
const HOTEL = 'sprintj-jermuk-spa-resort-hotel';
const VENUE = 'sprintj-ararat-lanes-bowling-arcade';
const GUEST_HOUSE = 'sprintj-gyumri-heritage-guesthouse';
const CAR = 'sprintj-highland-suv-4x4-mountain-explorer';
const RESTAURANT = 'sprintj-toros-armenian-kitchen';
// A restaurant no other spec reserves at: its menu is switched to
// browsing-only and back inside one test.
const BROWSE_ONLY_RESTAURANT = 'sprintj-sevan-lake-fish-terrace';
// Owned by the same partner and used by no other spec, so the phone test
// below never races the browsing-only test above.
const TOUCH_RESTAURANT = 'sprintj-vanadzor-grill-house';
const PREORDERS_SWITCH =
  'Guests can pre-order dishes from this menu when reserving a table';
const NO_CATALOG = 'demo-vendor-boutique-yerevan-hotel';
const VILLA = 'sprintj-sevan-lakeside-villa';
const APARTMENT = 'sprintj-opera-district-family-apartment';
const TOUR = 'sprintj-areni-wine-cave-day-trip';
const ATTRACTION = 'sprintj-garni-temple-geghard-monastery-excursion';
const HEADINGS = {
  dining: { en: 'Dining', hy: 'Սնունդ', ru: 'Питание' },
  venueDining: {
    en: 'Food & drinks',
    hy: 'Սնունդ և ըմպելիքներ',
    ru: 'Еда и напитки',
  },
  services: {
    en: 'Services & extras',
    hy: 'Ծառայություններ և հավելումներ',
    ru: 'Услуги и дополнения',
  },
  packages: { en: 'Packages', hy: 'Փաթեթներ', ru: 'Пакеты' },
  meals: { en: 'Meals', hy: 'Սնունդ', ru: 'Питание' },
  tourMeals: {
    en: 'Meal options',
    hy: 'Սննդի տարբերակներ',
    ru: 'Варианты питания',
  },
  visitExtras: {
    en: 'Visit extras',
    hy: 'Այցի հավելումներ',
    ru: 'Дополнения к посещению',
  },
  equipment: {
    en: 'Extras & equipment',
    hy: 'Հավելումներ և սարքավորումներ',
    ru: 'Дополнения и оборудование',
  },
};
const VENDOR = { email: 'vendor@travelhub.dev', password: 'DevVendor!2024' };
const ADMIN = { email: 'admin@travelhub.dev', password: 'DevAdmin!2024' };
const CUSTOMER = {
  email: 'customer@travelhub.dev',
  password: 'DevCustomer!2024',
};
// The Sprint J hotel's owner (seedDemoSprintJCatalog.js `PARTNERS.hotels`).
const HOTEL_PARTNER = {
  email: 'partner.zangezur-hotels@example.com',
  password: 'DemoPass!2024',
};
// The Sprint J restaurants' owner (seedDemoSprintJCatalog.js
// `PARTNERS.restaurants`).
const RESTAURANT_PARTNER = {
  email: 'partner.taste-collective@example.com',
  password: 'DemoPass!2024',
};
const CURRENCY_PREFERENCE_KEY = 'desavii:currency:v1';
const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function trackConsoleErrors(page) {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function seriousOrCritical(page, include) {
  await page.addStyleTag({
    content:
      '*, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }',
  });
  const results = await new AxeBuilder({ page }).include(include).analyze();
  return results.violations.filter((violation) =>
    ['serious', 'critical'].includes(violation.impact),
  );
}

async function login(page, { email, password }, landing) {
  await page.goto('/en/auth/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(landing, { timeout: 15_000 });
}

async function api(method, pathName, authToken, body) {
  const ctx = await playwrightRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: authToken ? { Authorization: `Bearer ${authToken}` } : {},
  });
  const res = await ctx[method](pathName, body ? { data: body } : undefined);
  const json = await res.json().catch(() => null);
  await ctx.dispose();
  return { status: res.status(), json };
}

async function token(credentials) {
  return (await api('post', 'auth/login', null, credentials)).json.data
    .access_token;
}

test.describe('public catalogs — every locale and width', () => {
  test.describe.configure({ mode: 'parallel' });

  LOCALES.forEach((locale) => {
    WIDTHS.forEach((width) => {
      test(`hotel food menu, services, packages · ${locale} · ${width}px`, async ({
        page,
      }) => {
        const errors = trackConsoleErrors(page);
        // Sections reveal on scroll; reduced motion shows them at once, so
        // each screenshot is the settled page (and reduced motion is checked).
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/listings/${HOTEL}`);
        await expect(page.locator('#dining')).toHaveText(
          HEADINGS.dining[locale],
        );
        await expect(page.locator('#services')).toHaveText(
          HEADINGS.services[locale],
        );
        await expect(page.locator('#packages')).toHaveText(
          HEADINGS.packages[locale],
        );
        const dining = page.locator('section[aria-labelledby="dining"]');
        // Requestable items say so; the request rule is stated once.
        await expect(dining.locator('li').first()).toBeVisible();
        await dining.scrollIntoViewIfNeeded();
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: path.join(
            VISUAL_QA_OUTPUT_DIR,
            `b5-hotel-catalog-${locale}-${width}.png`,
          ),
        });
        expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
      });

      test(`entertainment venue food & drinks menu · ${locale} · ${width}px`, async ({
        page,
      }) => {
        const errors = trackConsoleErrors(page);
        // Sections reveal on scroll; reduced motion shows them at once, so
        // each screenshot is the settled page (and reduced motion is checked).
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/listings/${VENUE}`);
        await expect(page.locator('#dining')).toHaveText(
          HEADINGS.venueDining[locale],
        );
        const dining = page.locator('section[aria-labelledby="dining"]');
        const links = dining.getByRole('navigation').getByRole('link');
        await expect(links).toHaveCount(2);
        // Both long sections (8 snacks, 10 drinks) start collapsed; the
        // drinks list opens on request and the snacks list stays collapsed.
        const collapsed = dining.getByRole('button', { expanded: false });
        await expect(collapsed).toHaveCount(2);
        await collapsed.last().click();
        await expect(
          dining.getByRole('button', { expanded: true }),
        ).toHaveCount(1);
        await expect(collapsed).toHaveCount(1);
        await links.nth(1).click();
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: path.join(
            VISUAL_QA_OUTPUT_DIR,
            `b5-venue-menu-${locale}-${width}.png`,
          ),
        });
        expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
      });
    });
  });

  LOCALES.forEach((locale) => {
    test(`guest house meals and car rental extras · ${locale}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/${locale}/listings/${GUEST_HOUSE}`);
      await expect(page.locator('#dining')).toHaveText(HEADINGS.meals[locale]);
      await expectNoHorizontalOverflow(page);
      await page.goto(`/${locale}/listings/${CAR}`);
      await expect(page.locator('#services')).toHaveText(
        HEADINGS.equipment[locale],
      );
      await expect(page.locator('#dining')).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
    });
  });

  // Phase B5 closure: every other category with a seeded catalog, in each
  // language at every width of the acceptance matrix — the category's own
  // heading, a real item in that language, no overflow, no console error.
  const OTHER_CATEGORY_CATALOGS = [
    {
      category: 'villa',
      slug: VILLA,
      anchor: 'dining',
      heading: HEADINGS.venueDining,
      item: {
        en: 'Lake fish barbecue set',
        hy: 'Լճի ձկան խորովածի հավաքածու',
        ru: 'Набор для барбекю из озёрной рыбы',
      },
    },
    {
      category: 'apartment',
      slug: APARTMENT,
      anchor: 'services',
      heading: HEADINGS.services,
      item: { en: 'Baby cot', hy: 'Մանկական մահճակալ', ru: 'Детская кроватка' },
    },
    {
      category: 'guest house',
      slug: GUEST_HOUSE,
      anchor: 'dining',
      heading: HEADINGS.meals,
      item: { en: 'Breakfast', hy: 'Նախաճաշ', ru: 'Завтрак' },
    },
    {
      category: 'tour',
      slug: TOUR,
      anchor: 'dining',
      heading: HEADINGS.tourMeals,
      item: {
        en: 'Village lunch in Areni',
        hy: 'Գյուղական ճաշ Արենիում',
        ru: 'Деревенский обед в Арени',
      },
    },
    {
      category: 'car rental',
      slug: CAR,
      anchor: 'services',
      heading: HEADINGS.equipment,
      item: { en: 'Child seat', hy: 'Մանկական նստատեղ', ru: 'Детское кресло' },
    },
    {
      category: 'attraction',
      slug: ATTRACTION,
      anchor: 'services',
      heading: HEADINGS.visitExtras,
      item: {
        en: 'Audio guide (HY/EN/RU)',
        hy: 'Աուդիոգիդ (ՀԱՅ/ԱՆԳ/ՌՈՒՍ)',
        ru: 'Аудиогид (АРМ/АНГЛ/РУС)',
      },
    },
  ];

  OTHER_CATEGORY_CATALOGS.forEach(
    ({ category, slug, anchor, heading, item }) => {
      LOCALES.forEach((locale) => {
        WIDTHS.forEach((width) => {
          test(`${category} catalog · ${locale} · ${width}px`, async ({
            page,
          }) => {
            const errors = trackConsoleErrors(page);
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.setViewportSize({ width, height: 900 });
            await page.goto(`/${locale}/listings/${slug}`);
            await expect(page.locator(`#${anchor}`)).toHaveText(
              heading[locale],
            );
            const section = page.locator(
              `section[aria-labelledby="${anchor}"]`,
            );
            const title = section.getByText(item[locale], { exact: true });
            await title.first().scrollIntoViewIfNeeded();
            await expect(title.first()).toBeVisible();
            await expectNoHorizontalOverflow(page);
            await page.screenshot({
              path: path.join(
                VISUAL_QA_OUTPUT_DIR,
                `b5-${category.replace(' ', '-')}-catalog-${locale}-${width}.png`,
              ),
            });
            expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
          });
        });
      });
    },
  );

  // The restaurant's own menu, in each language at every width: its
  // heading, real section links that move to their section, dishes listed,
  // no overflow, no console error.
  const MENU_HEADING = { en: 'Menu', hy: 'Մենյու', ru: 'Меню' };

  LOCALES.forEach((locale) => {
    WIDTHS.forEach((width) => {
      test(`restaurant menu · ${locale} · ${width}px`, async ({ page }) => {
        const errors = trackConsoleErrors(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/listings/${RESTAURANT}`);
        const menu = page.locator(
          `section[aria-label="${MENU_HEADING[locale]}"]`,
        );
        await expect(menu.getByRole('heading', { level: 2 })).toHaveText(
          MENU_HEADING[locale],
        );
        const links = menu.getByRole('navigation').getByRole('link');
        await links.first().scrollIntoViewIfNeeded();
        await expect(links.first()).toBeVisible();
        await expect(menu.locator('li').first()).toBeVisible();
        await links.last().click();
        await expect(page).toHaveURL(/#menu-/);
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: path.join(
            VISUAL_QA_OUTPUT_DIR,
            `b5-restaurant-menu-${locale}-${width}.png`,
          ),
        });
        expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
      });
    });
  });
});

test.describe('restaurant menu, no-catalog listing, accessibility', () => {
  test('a restaurant’s menu is browsable with real section links; its hidden dish is absent', async ({
    page,
  }) => {
    await page.goto(`/en/listings/${RESTAURANT}`);
    const menu = page.locator('section[aria-label="Menu"]');
    await expect(
      menu.getByRole('navigation').getByRole('link').first(),
    ).toBeVisible();
    // The seeded seasonal dish is switched off: never shown to visitors.
    const response = await page.request.get(
      `${API_BASE}listings/${RESTAURANT}`,
    );
    const { data: listing } = await response.json();
    const publicMenu = await (
      await page.request.get(`${API_BASE}listings/${listing.id}/menu?locale=en`)
    ).json();
    const shown = publicMenu.data.flatMap((m) =>
      m.sections.flatMap((s) => s.items),
    );
    expect(shown.every((dish) => dish.is_active)).toBe(true);
  });

  test('a restaurant publishes its menu for browsing only; tables are still reserved, no dish can be pre-ordered', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const { data: listing } = await (
      await page.request.get(`${API_BASE}listings/${BROWSE_ONLY_RESTAURANT}`)
    ).json();
    const ownerToken = await token(RESTAURANT_PARTNER);
    const { json: before } = await api(
      'get',
      `listings/${listing.id}/menu/manage?locale=en`,
      ownerToken,
    );
    const [menu] = before.data;
    expect(menu.accepts_preorders).toBe(true);
    const firstDish = menu.sections[0].items.find((item) => item.is_active);

    try {
      await login(page, RESTAURANT_PARTNER, /\/en\/partner/);
      await page.goto(`/en/partner/listings/${listing.id}/menu`);
      await page.getByRole('button', { name: 'Edit' }).first().click();
      const preorders = page.getByRole('switch', { name: PREORDERS_SWITCH });
      await expect(preorders).toBeChecked();
      // Operated with the pointer, the way people do: the native input is
      // visually hidden inside its <label>, so a click lands on the drawn
      // track or on the label text, and the label toggles the input.
      const control = preorders.locator('xpath=ancestor::label[1]');
      await control.locator('[aria-hidden="true"]').first().click();
      await expect(preorders).not.toBeChecked();
      await control.getByText(PREORDERS_SWITCH).click();
      await expect(preorders).toBeChecked();
      await control.locator('[aria-hidden="true"]').first().click();
      await expect(preorders).not.toBeChecked();
      await page.getByRole('button', { name: 'Save menu' }).click();
      await expect(
        page.getByText('Browsing only — no pre-orders'),
      ).toBeVisible();

      // Saved, not just shown: a reload reopens the menu switched off.
      await page.reload();
      await page.getByRole('button', { name: 'Edit' }).first().click();
      await expect(
        page.getByRole('switch', { name: PREORDERS_SWITCH }),
      ).not.toBeChecked();
      await page.getByRole('button', { name: 'Cancel' }).first().click();
      expect(await seriousOrCritical(page, 'main')).toEqual([]);

      // Visitors still browse the whole menu, told how dishes are ordered…
      await page.goto(`/en/listings/${BROWSE_ONLY_RESTAURANT}`);
      const menuSection = page.locator('section[aria-label="Menu"]');
      await expect(menuSection.getByText(firstDish.title)).toBeVisible();
      await expect(
        menuSection.getByText(
          'This menu is for browsing. Dishes are ordered at the restaurant.',
        ),
      ).toBeVisible();
      // …while the booking panel reserves a table with no pre-order choice.
      await expect(
        page.getByRole('combobox', { name: 'Reservation time' }).first(),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Reserve a table' }).first(),
      ).toBeVisible();
      await expect(
        page.getByRole('radio', { name: 'Table + dish pre-order' }),
      ).toHaveCount(0);

      // The server agrees: none of its dishes is orderable now.
      const { json: publicMenu } = await api(
        'get',
        `listings/${listing.id}/menu?locale=en`,
      );
      expect(publicMenu.data[0].accepts_preorders).toBe(false);
    } finally {
      const restored = await api(
        'patch',
        `listings/menu/${menu.id}`,
        ownerToken,
        { acceptsPreorders: true },
      );
      expect(restored.status).toBe(200);
    }
  });

  test('a listing without a catalog shows no catalog section and no extras block', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/en/listings/${NO_CATALOG}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('#dining, #services, #packages')).toHaveCount(0);
    await expect(page.getByText('Optional extras')).toHaveCount(0);
  });

  [390, 1440].forEach((width) => {
    test(`catalog sections have no serious/critical axe violations · ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/en/listings/${HOTEL}`);
      await expect(page.locator('#dining')).toBeVisible();
      expect(
        await seriousOrCritical(page, 'section[aria-labelledby="dining"]'),
      ).toEqual([]);
      expect(
        await seriousOrCritical(page, 'section[aria-labelledby="services"]'),
      ).toEqual([]);
      await page.goto(`/en/listings/${VENUE}`);
      await expect(page.locator('#dining')).toBeVisible();
      expect(
        await seriousOrCritical(page, 'section[aria-labelledby="dining"]'),
      ).toEqual([]);
    });
  });
});

test.describe('the pre-order switch on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('a touch on the drawn track or on the label text flips it, and Cancel keeps the saved value', async ({
    page,
  }) => {
    const { data: listing } = await (
      await page.request.get(`${API_BASE}listings/${TOUCH_RESTAURANT}`)
    ).json();
    await login(page, RESTAURANT_PARTNER, /\/en\/partner/);
    await page.goto(`/en/partner/listings/${listing.id}/menu`);
    await page.getByRole('button', { name: 'Edit' }).first().tap();
    const preorders = page.getByRole('switch', { name: PREORDERS_SWITCH });
    const control = preorders.locator('xpath=ancestor::label[1]');
    await expect(preorders).toBeChecked();

    await control.locator('[aria-hidden="true"]').first().tap();
    await expect(preorders).not.toBeChecked();
    await control.getByText(PREORDERS_SWITCH).tap();
    await expect(preorders).toBeChecked();
    await control.locator('[aria-hidden="true"]').first().tap();
    await expect(preorders).not.toBeChecked();

    // Nothing is saved until "Save menu": Cancel and reopen shows it on.
    await page.getByRole('button', { name: 'Cancel' }).first().tap();
    await page.getByRole('button', { name: 'Edit' }).first().tap();
    await expect(
      page.getByRole('switch', { name: PREORDERS_SWITCH }),
    ).toBeChecked();
  });
});

test.describe('partner catalog management', () => {
  test('the hotel’s owner manages food, services and packages, display-only vs requestable', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await login(page, HOTEL_PARTNER, /\/en\/partner/);
    const { data: listing } = await (
      await page.request.get(`${API_BASE}listings/${HOTEL}`)
    ).json();
    await page.goto(`/en/partner/listings/${listing.id}/catalog`);
    await expect(
      page.getByRole('heading', { level: 2, name: 'Food & drinks' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Services & equipment' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Packages' }),
    ).toBeVisible();
    await expect(page.getByText('Display only').first()).toBeVisible();
    await expect(page.getByText(/^Requestable/).first()).toBeVisible();
    await expect(
      page.getByRole('group', { name: /^Order of/ }).first(),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(await seriousOrCritical(page, 'main')).toEqual([]);
  });
});

// --- booking with extras, end to end, on a throwaway hotel -----------------

function futureISO(daysFromNow) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

function displayDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

async function navigateToMonth(page, isoDate) {
  const [year, month] = isoDate.split('-').map(Number);
  const target = `${MONTH_NAMES[month - 1]} ${year}`;
  for (let step = 0; step < 24; step += 1) {
    // eslint-disable-next-line no-await-in-loop -- sequential UI navigation
    const label = await page
      .locator('[role="dialog"] [aria-live], [aria-live]')
      .filter({ hasText: /\d{4}/ })
      .first()
      .textContent();
    if (label?.trim() === target) return;
    // eslint-disable-next-line no-await-in-loop
    await page.getByRole('button', { name: 'Next month' }).click();
  }
}

async function clickDay(page, isoDate) {
  await navigateToMonth(page, isoDate);
  await page
    .getByRole('gridcell', { name: new RegExp(`^${displayDate(isoDate)}`) })
    .click();
}

test.describe('booking with optional extras', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });
  let listingId;
  let vendorToken;

  test.beforeAll(async () => {
    vendorToken = await token(VENDOR);
    const adminToken = await token(ADMIN);
    const { json: categories } = await api('get', 'search/categories');
    const hotels = categories.data.find((c) => c.slug === 'hotels');
    const created = await api('post', 'listings', vendorToken, {
      partnerId: 1,
      listingType: 'HOTEL',
      categoryIds: [hotels.id],
      translations: [
        { languageId: 1, title: `E2E Extras Hotel ${Date.now()}` },
      ],
    });
    listingId = created.json.data.id;
    await api('patch', `listings/${listingId}`, vendorToken, {
      location: {
        cityId: YEREVAN_CITY_ID,
        latitude: 40.1772,
        longitude: 44.5035,
      },
      pricing: { modelCode: 'PER_NIGHT', amount: 25000, currencyCode: 'AMD' },
      policyValues: [
        { code: 'cancellation_policy', value: 'MODERATE' },
        { code: 'check_in_time', value: '14:00' },
        { code: 'check_out_time', value: '12:00' },
      ],
    });
    const ctx = await playwrightRequest.newContext({ baseURL: API_BASE });
    await ctx.post(`listings/${listingId}/media`, {
      headers: {
        Authorization: `Bearer ${vendorToken}`,
        'Content-Type': 'image/png',
      },
      data: ONE_PX_PNG,
    });
    await ctx.dispose();
    const unit = await api('post', 'availability/units', vendorToken, {
      listingId,
      bookableUnitType: 'HOTEL_ROOM',
      unitLabel: 'Garden Room',
      capacity: 2,
      maxGuests: 3,
      basePriceAmount: 30000,
      basePriceCurrency: 'AMD',
    });
    expect(unit.status).toBe(201);
    const section = await api(
      'post',
      `listings/${listingId}/catalog/sections`,
      vendorToken,
      {
        offeringType: 'FOOD_BEVERAGE',
        translations: { en: { title: 'Breakfast' } },
      },
    );
    await api(
      'post',
      `listings/catalog/sections/${section.json.data.id}/items`,
      vendorToken,
      {
        translations: { en: { title: 'Buffet breakfast' } },
        priceAmount: 4000,
        priceCurrencyCode: 'AMD',
        pricingBasis: 'PER_PERSON_PER_NIGHT',
        isPreorderable: true,
      },
    );
    const submitted = await api(
      'post',
      `listings/${listingId}/submit-for-review`,
      vendorToken,
      { publicationPeriodDays: 90 },
    );
    expect(submitted.status, JSON.stringify(submitted.json?.error)).toBe(200);
    const published = await api(
      'post',
      `listings/${listingId}/publish`,
      adminToken,
      { publicationPeriodDays: 90 },
    );
    expect(published.status).toBe(200);
  });

  test.afterAll(async () => {
    if (listingId) {
      await api('delete', `listings/${listingId}`, vendorToken).catch(
        () => null,
      );
    }
  });

  test('a stay booked with breakfast for 2 guests × 2 nights reaches checkout, the booking and the partner', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // Pre-booking amounts follow the display currency (English defaults to
    // USD); pin AMD, the extra's own currency, to read the exact estimate.
    await page.addInitScript(
      ([key, value]) => window.localStorage.setItem(key, value),
      [CURRENCY_PREFERENCE_KEY, 'AMD'],
    );
    await login(page, CUSTOMER, /\/en\/account$/);
    await page.goto(`/en/listings/${listingId}`);
    const panel = page.getByRole('complementary');
    await panel.getByLabel('Dates', { exact: true }).click();
    await clickDay(page, futureISO(20));
    await clickDay(page, futureISO(22));
    await panel.getByRole('button', { name: 'Increase Guests' }).click();

    await expect(panel.getByText('Optional extras').first()).toBeVisible();
    await panel.getByRole('button', { name: 'Add extras' }).click();
    const dialog = page.getByRole('dialog', { name: 'Optional extras' });
    // The styled box intercepts the input's pointer events — click the
    // label text, as a real user does (same as the room authoring specs).
    await dialog.getByText('Add Buffet breakfast', { exact: true }).click();
    await expect(
      dialog.getByRole('checkbox', { name: 'Add Buffet breakfast' }),
    ).toBeChecked();
    // 4,000 × 2 guests × 2 nights = 16,000, announced politely.
    await expect(dialog.locator('[aria-live="polite"]')).toContainText(
      /16,000/,
    );
    await expect(dialog).toContainText('Nothing is charged online');
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(panel).toContainText('Buffet breakfast');

    await panel.getByRole('button', { name: 'Reserve' }).click();
    await expect(page).toHaveURL(/\/booking\/checkout/);
    await expect(page.getByText('Buffet breakfast').first()).toBeVisible();
    await page.getByRole('button', { name: /booking request/i }).click();
    await expect(page).toHaveURL(/\/account\/bookings\/\d+/, {
      timeout: 15_000,
    });
    const bookingId = page.url().match(/bookings\/(\d+)/)[1];
    await expect(page.getByText('Buffet breakfast')).toBeVisible();
    await expect(
      page.getByText(/waiting for the partner’s confirmation/),
    ).toBeVisible();
    await page.screenshot({
      path: path.join(VISUAL_QA_OUTPUT_DIR, 'b5-booking-with-extras.png'),
    });

    // The partner reads the same snapshot.
    const partnerView = await api('get', `bookings/${bookingId}`, vendorToken);
    expect(partnerView.json.data.items[0].extras).toMatchObject({
      subtotal_amount: '16000.00',
      payment: 'PAY_AT_VENUE',
      lines: [
        expect.objectContaining({
          title: 'Buffet breakfast',
          multiplier: 4,
        }),
      ],
    });
    // The booking total stays the room price only (2 nights × 30,000).
    expect(partnerView.json.data.total_amount).toBe('60000.00');
  });
});
