/**
 * Phase B5 demo layer — listing catalogs (migration 0058) on demo listings
 * of every non-restaurant category, so the public pages, the Partner editor
 * and the booking panel all have real content to show:
 *
 * - a hotel with a restaurant / room-service menu, services and a package;
 * - a guest house with optional meals;
 * - a villa with a barbecue menu and services;
 * - an apartment with display-only services;
 * - a tour with meal choices;
 * - an attraction with an audio guide;
 * - an entertainment venue with a full food & drinks menu (two dozen items
 *   in sections) and a party package;
 * - a car rental with non-food extras (per-day, inclusive calendar days).
 *
 * Content rules (owner decisions): prices are real or absent — an item
 * without a price is display-only, never "free"; free is an explicit 0;
 * dietary markers are only ones a venue would declare; a capacity-limited
 * service is a request the partner confirms, never "unlimited". Text is
 * HY/EN/RU for every title; a few descriptions are English only on
 * purpose, to exercise the truthful language fallback. No item has a
 * photo: the demo galleries show the venues, not their dishes or services,
 * and a venue picture must never pose as an item (a partner picks item
 * photos from their own gallery). Idempotent per run: the demo database
 * is recreated before every seed.
 */

const LANGUAGES = ['en', 'hy', 'ru'];

const t = (en, hy, ru) => ({ en, hy, ru });

/** One catalog item. `price` null = display-only; `pre` = guests may request it. */
const i = (title, price, basis, options = {}) => ({
  title,
  price,
  basis,
  ...options,
});

const CATALOGS = [
  {
    slug: 'sprintj-jermuk-spa-resort-hotel',
    sections: [
      {
        type: 'FOOD_BEVERAGE',
        title: t(
          'Restaurant & room service',
          'Ռեստորան և սենյակային սպասարկում',
          'Ресторан и обслуживание в номере',
        ),
        items: [
          i(
            t(
              'Breakfast buffet',
              'Նախաճաշ՝ շվեդական սեղան',
              'Завтрак «шведский стол»',
            ),
            6500,
            'PER_PERSON_PER_NIGHT',
            {
              pre: true,
              description: t(
                'Served 07:30–10:30 in the garden hall: local cheeses, eggs to order, fresh fruit.',
                'Մատուցվում է 07:30–10:30՝ այգու դահլիճում․ տեղական պանիրներ, ձու՝ ըստ պատվերի, թարմ մրգեր։',
                'Подаётся с 07:30 до 10:30 в садовом зале: местные сыры, яйца на заказ, свежие фрукты.',
              ),
              dietary: ['vegetarian'],
            },
          ),
          i(
            t(
              'Half board dinner',
              'Ընթրիք (կիսապանսիոն)',
              'Ужин (полупансион)',
            ),
            9500,
            'PER_PERSON_PER_NIGHT',
            {
              pre: true,
              description: t(
                'Three-course set dinner, menu changes daily.',
                'Եռաճաշատեսակ ընթրիք, ճաշացանկը փոխվում է ամեն օր։',
                'Ужин из трёх блюд, меню меняется ежедневно.',
              ),
            },
          ),
          i(
            t('Club sandwich', 'Քլաբ սենդվիչ', 'Клаб-сэндвич'),
            4200,
            'PER_ITEM',
            {
              description: t('Room service until 23:00.', null, null),
            },
          ),
          i(
            t(
              'Jermuk mineral water, 0.5 l',
              'Ջերմուկ հանքային ջուր, 0,5 լ',
              'Минеральная вода «Джермук», 0,5 л',
            ),
            600,
            'PER_ITEM',
          ),
          i(
            t(
              'Chef’s tasting dinner',
              'Շեֆ-խոհարարի համտեսման ընթրիք',
              'Дегустационный ужин от шефа',
            ),
            null,
            'PER_ITEM',
            {
              description: t(
                'On request — ask at the reception for tonight’s availability and price.',
                'Ըստ պահանջի․ ճշտեք ընդունարանում այսօրվա հասանելիությունն ու գինը։',
                'По запросу — уточняйте наличие и цену на ресепшене.',
              ),
            },
          ),
        ],
      },
      {
        type: 'SERVICE',
        title: t('Services', 'Ծառայություններ', 'Услуги'),
        items: [
          i(
            t(
              'Airport transfer (Zvartnots)',
              'Տրանսֆեր օդանավակայանից (Զվարթնոց)',
              'Трансфер из аэропорта (Звартноц)',
            ),
            28000,
            'PER_BOOKING',
            {
              pre: true,
              description: t(
                'Private car for up to 3 guests, one way. Confirmed by the hotel.',
                'Մասնավոր մեքենա մինչև 3 հյուրի համար, մեկ ուղղությամբ։ Հաստատվում է հյուրանոցի կողմից։',
                'Частный автомобиль до 3 гостей, в одну сторону. Подтверждается отелем.',
              ),
            },
          ),
          i(
            t(
              'Mineral spa session, 60 min',
              'Հանքային սպա, 60 րոպե',
              'Минеральный спа-сеанс, 60 мин',
            ),
            15000,
            'PER_ITEM',
            {
              pre: true,
              max: 4,
              description: t(
                'Requested with the booking; the spa confirms your time slot.',
                'Հայցվում է ամրագրման հետ․ սպա-կենտրոնը հաստատում է ժամը։',
                'Запрашивается при бронировании; спа подтвердит время.',
              ),
            },
          ),
          i(
            t(
              'Late check-out until 16:00',
              'Ուշ դուրս գրում մինչև 16:00',
              'Поздний выезд до 16:00',
            ),
            10000,
            'PER_BOOKING',
            {
              pre: true,
            },
          ),
          i(t('Parking', 'Ավտոկայանատեղի', 'Парковка'), 0, 'PER_NIGHT', {
            pre: true,
            max: 2,
          }),
        ],
      },
      {
        type: 'PACKAGE',
        title: t('Packages', 'Փաթեթներ', 'Пакеты'),
        items: [
          i(
            t('Spa weekend', 'Սպա հանգստյան օրեր', 'Спа-выходные'),
            45000,
            'PER_BOOKING',
            {
              pre: true,
              description: t(
                'Two spa sessions, a bottle of Armenian wine and late check-out.',
                'Երկու սպա-սեանս, հայկական գինի և ուշ դուրս գրում։',
                'Два спа-сеанса, бутылка армянского вина и поздний выезд.',
              ),
            },
          ),
        ],
      },
    ],
  },
  {
    slug: 'sprintj-gyumri-heritage-guesthouse',
    sections: [
      {
        type: 'FOOD_BEVERAGE',
        title: t('Home-cooked meals', 'Տնական սնունդ', 'Домашняя еда'),
        items: [
          i(
            t('Breakfast', 'Նախաճաշ', 'Завтрак'),
            3000,
            'PER_PERSON_PER_NIGHT',
            {
              pre: true,
              description: t(
                'Matnakash, homemade jam, cheese and herbs from the garden.',
                'Մատնաքաշ, տնական մուրաբա, պանիր և կանաչի այգուց։',
                'Матнакаш, домашнее варенье, сыр и зелень из сада.',
              ),
              dietary: ['vegetarian'],
            },
          ),
          i(
            t('Family dinner', 'Ընտանեկան ընթրիք', 'Семейный ужин'),
            5500,
            'PER_PERSON',
            {
              pre: true,
              description: t(
                'Seasonal Shirak dishes cooked by the hosts.',
                'Շիրակի սեզոնային ուտեստներ՝ տանտերերի պատրաստմամբ։',
                'Сезонные ширакские блюда от хозяев.',
              ),
            },
          ),
          i(
            t(
              'Packed lunch for the road',
              'Ճանապարհի նախաճաշ (փաթեթով)',
              'Обед в дорогу',
            ),
            2500,
            'PER_ITEM',
            {
              pre: true,
              max: 6,
            },
          ),
          i(t('Herbal tea', 'Բուսական թեյ', 'Травяной чай'), 0, 'PER_ITEM', {
            description: t('Always on the kitchen table.', null, null),
            dietary: ['vegan', 'gluten-free'],
          }),
        ],
      },
    ],
  },
  {
    slug: 'sprintj-sevan-lakeside-villa',
    sections: [
      {
        type: 'FOOD_BEVERAGE',
        title: t('Barbecue & dinner', 'Խորոված և ընթրիք', 'Барбекю и ужин'),
        items: [
          i(
            t(
              'Lake fish barbecue set',
              'Լճի ձկան խորովածի հավաքածու',
              'Набор для барбекю из озёрной рыбы',
            ),
            18000,
            'PER_ITEM',
            {
              pre: true,
              max: 2,
              description: t(
                'Sevan trout prepared for your grill, serves four.',
                'Սևանի իշխան՝ պատրաստված ձեր խորովածի համար, 4 հոգու։',
                'Севанская форель, подготовленная для гриля, на четверых.',
              ),
            },
          ),
          i(
            t(
              'Pork khorovats set',
              'Խոզի խորովածի հավաքածու',
              'Набор хоровац из свинины',
            ),
            16000,
            'PER_ITEM',
            {
              pre: true,
              max: 2,
            },
          ),
        ],
      },
      {
        type: 'SERVICE',
        title: t('Services', 'Ծառայություններ', 'Услуги'),
        items: [
          i(
            t('Firewood and charcoal', 'Վառելափայտ և ածուխ', 'Дрова и уголь'),
            5000,
            'PER_BOOKING',
            { pre: true },
          ),
          i(
            t(
              'Mid-stay cleaning',
              'Միջանկյալ մաքրում',
              'Уборка во время проживания',
            ),
            12000,
            'PER_ITEM',
            {
              pre: true,
              max: 3,
            },
          ),
        ],
      },
    ],
  },
  {
    slug: 'sprintj-opera-district-family-apartment',
    sections: [
      {
        type: 'SERVICE',
        title: t('Good to have', 'Լրացուցիչ', 'Дополнительно'),
        items: [
          i(
            t('Baby cot', 'Մանկական մահճակալ', 'Детская кроватка'),
            0,
            'PER_BOOKING',
            {
              pre: true,
              description: t(
                'Free — let us know so it is ready on arrival.',
                'Անվճար․ տեղեկացրեք, որ պատրաստ լինի ժամանման պահին։',
                'Бесплатно — сообщите, чтобы она была готова к приезду.',
              ),
            },
          ),
          i(
            t(
              'City walking tour with the host',
              'Զբոսանք քաղաքում տանտիրոջ հետ',
              'Прогулка по городу с хозяином',
            ),
            null,
            'PER_ITEM',
            {
              description: t(
                'Ask the host — arranged directly, depending on their schedule.',
                'Հարցրեք տանտիրոջը․ կազմակերպվում է անմիջապես՝ ըստ նրա ժամանակացույցի։',
                'Спросите хозяина — по договорённости, в зависимости от его графика.',
              ),
            },
          ),
        ],
      },
    ],
  },
  {
    slug: 'sprintj-areni-wine-cave-day-trip',
    sections: [
      {
        type: 'FOOD_BEVERAGE',
        title: t('Meal options', 'Սննդի տարբերակներ', 'Варианты питания'),
        items: [
          i(
            t(
              'Village lunch in Areni',
              'Գյուղական ճաշ Արենիում',
              'Деревенский обед в Арени',
            ),
            6000,
            'PER_PERSON',
            {
              pre: true,
              description: t(
                'Lunch with a local family, vegetarian on request.',
                'Ճաշ տեղացի ընտանիքի հետ, ըստ ցանկության՝ բուսակերային։',
                'Обед в местной семье, по желанию — вегетарианский.',
              ),
            },
          ),
          i(
            t(
              'Wine tasting, five wines',
              'Գինու համտես, հինգ գինի',
              'Дегустация, пять вин',
            ),
            5000,
            'PER_PERSON',
            {
              pre: true,
            },
          ),
        ],
      },
    ],
  },
  {
    slug: 'sprintj-garni-temple-geghard-monastery-excursion',
    sections: [
      {
        type: 'SERVICE',
        title: t('Visit extras', 'Այցի հավելումներ', 'Дополнения к посещению'),
        items: [
          i(
            t(
              'Audio guide (HY/EN/RU)',
              'Աուդիոգիդ (ՀԱՅ/ԱՆԳ/ՌՈՒՍ)',
              'Аудиогид (АРМ/АНГЛ/РУС)',
            ),
            2000,
            'PER_PERSON',
            { pre: true },
          ),
          i(
            t(
              'Lavash baking at Garni',
              'Լավաշի թխում Գառնիում',
              'Выпечка лаваша в Гарни',
            ),
            3500,
            'PER_PERSON',
            {
              pre: true,
              description: t(
                'Bake lavash with a local family on the way back.',
                null,
                null,
              ),
            },
          ),
        ],
      },
    ],
  },
  {
    slug: 'sprintj-ararat-lanes-bowling-arcade',
    sections: [
      {
        type: 'FOOD_BEVERAGE',
        title: t('Snacks', 'Խորտիկներ', 'Закуски'),
        items: [
          i(t('Fries', 'Կարտոֆիլ ֆրի', 'Картофель фри'), 1800, 'PER_ITEM', {
            dietary: ['vegan'],
          }),
          i(
            t(
              'Chicken wings, 8 pcs',
              'Հավի թևիկներ, 8 հատ',
              'Куриные крылышки, 8 шт.',
            ),
            3800,
            'PER_ITEM',
            { dietary: ['spicy'] },
          ),
          i(
            t('Nachos with cheese', 'Նաչոս պանրով', 'Начос с сыром'),
            2900,
            'PER_ITEM',
            { dietary: ['vegetarian'] },
          ),
          i(
            t(
              'Mini lahmajo, 6 pcs',
              'Մինի լահմաջո, 6 հատ',
              'Мини-лахмаджо, 6 шт.',
            ),
            3200,
            'PER_ITEM',
          ),
          i(
            t('Margherita pizza', 'Մարգարիտա պիցցա', 'Пицца «Маргарита»'),
            4500,
            'PER_ITEM',
            { dietary: ['vegetarian'] },
          ),
          i(
            t('Pepperoni pizza', 'Պեպերոնի պիցցա', 'Пицца «Пепперони»'),
            5200,
            'PER_ITEM',
            { dietary: ['spicy'] },
          ),
          i(t('Popcorn', 'Ադիբուդի', 'Попкорн'), 1200, 'PER_ITEM', {
            dietary: ['vegan', 'gluten-free'],
          }),
          i(
            t('Salted nuts', 'Աղած ընկույզ', 'Солёные орехи'),
            1500,
            'PER_ITEM',
            { dietary: ['nuts', 'vegan'] },
          ),
        ],
      },
      {
        type: 'FOOD_BEVERAGE',
        title: t('Drinks', 'Ըմպելիքներ', 'Напитки'),
        items: [
          i(
            t('Fresh lemonade', 'Թարմ լիմոնադ', 'Свежий лимонад'),
            1500,
            'PER_ITEM',
          ),
          i(t('Tarkhun soda', 'Թարխուն', 'Тархун'), 900, 'PER_ITEM'),
          i(t('Cola', 'Կոլա', 'Кола'), 800, 'PER_ITEM'),
          i(
            t('Jermuk water', 'Ջերմուկ ջուր', 'Вода «Джермук»'),
            600,
            'PER_ITEM',
          ),
          i(t('Espresso', 'Էսպրեսո', 'Эспрессо'), 900, 'PER_ITEM'),
          i(t('Cappuccino', 'Կապուչինո', 'Капучино'), 1300, 'PER_ITEM'),
          i(
            t('Armenian coffee', 'Հայկական սուրճ', 'Армянский кофе'),
            800,
            'PER_ITEM',
          ),
          i(
            t(
              'Draft beer, 0.5 l',
              'Լցնովի գարեջուր, 0,5 լ',
              'Разливное пиво, 0,5 л',
            ),
            1800,
            'PER_ITEM',
          ),
          i(
            t(
              'Kotayk beer, bottle',
              'Կոտայք գարեջուր, շիշ',
              'Пиво «Котайк», бутылка',
            ),
            1400,
            'PER_ITEM',
          ),
          i(
            t('Milkshake', 'Կաթնային կոկտեյլ', 'Молочный коктейль'),
            1900,
            'PER_ITEM',
            { description: t('Vanilla, chocolate or strawberry.', null, null) },
          ),
        ],
      },
      {
        type: 'SERVICE',
        title: t('At the lanes', 'Վազքուղիներում', 'На дорожках'),
        items: [
          i(
            t('Bowling shoes', 'Բոուլինգի կոշիկներ', 'Обувь для боулинга'),
            500,
            'PER_PERSON',
            { pre: true },
          ),
        ],
      },
      {
        type: 'PACKAGE',
        title: t('Parties', 'Տոնակատարություններ', 'Праздники'),
        items: [
          i(
            t(
              'Birthday party package',
              'Ծննդյան տոնի փաթեթ',
              'Пакет «День рождения»',
            ),
            35000,
            'PER_BOOKING',
            {
              pre: true,
              description: t(
                'Decorated lane, two pizzas, lemonade jug and a cake from our partner bakery. The venue confirms it with your booking.',
                'Զարդարված վազքուղի, երկու պիցցա, լիմոնադ և տորթ գործընկեր հացատնից։ Հաստատվում է ամրագրման հետ։',
                'Украшенная дорожка, две пиццы, лимонад и торт от пекарни-партнёра. Подтверждается вместе с бронированием.',
              ),
            },
          ),
        ],
      },
    ],
  },
  {
    slug: 'sprintj-highland-suv-4x4-mountain-explorer',
    sections: [
      {
        type: 'SERVICE',
        title: t(
          'Extras & equipment',
          'Հավելումներ և սարքավորումներ',
          'Дополнения и оборудование',
        ),
        items: [
          i(
            t('Child seat', 'Մանկական նստատեղ', 'Детское кресло'),
            1500,
            'PER_DAY',
            {
              pre: true,
              max: 2,
              description: t(
                'Charged per rental day (pick-up and return days included). We have two.',
                'Վճարվում է վարձույթի յուրաքանչյուր օրվա համար (վերցնելու և վերադարձնելու օրերը ներառյալ)։ Ունենք երկուսը։',
                'Оплата за каждый день аренды (дни получения и возврата включены). У нас их два.',
              ),
            },
          ),
          i(
            t('GPS navigator', 'GPS նավիգատոր', 'GPS-навигатор'),
            1000,
            'PER_DAY',
            { pre: true },
          ),
          i(
            t('Roof box', 'Տանիքի բեռնարկղ', 'Бокс на крышу'),
            2000,
            'PER_DAY',
            { pre: true },
          ),
          i(
            t(
              'Additional driver',
              'Լրացուցիչ վարորդ',
              'Дополнительный водитель',
            ),
            5000,
            'PER_BOOKING',
            { pre: true },
          ),
        ],
      },
    ],
  },
];

async function insertCatalog(connection, catalog, { languageIds, currencyId }) {
  const [[listing]] = await connection.query(
    'SELECT id, created_by AS user_id FROM listings WHERE slug = ?',
    [catalog.slug],
  );
  if (!listing) {
    throw new Error(
      `seedDemoListingCatalogs: no listing "${catalog.slug}" — run the earlier demo layers first`,
    );
  }
  // eslint-disable-next-line no-restricted-syntax -- seeding must run in a stable, readable order
  for (const [sectionOrder, section] of catalog.sections.entries()) {
    // eslint-disable-next-line no-await-in-loop -- sequential by design
    const [sectionResult] = await connection.query(
      `INSERT INTO listing_catalog_sections (listing_id, offering_type, sort_order, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?)`,
      [
        listing.id,
        section.type,
        sectionOrder,
        listing.user_id,
        listing.user_id,
      ],
    );
    const sectionId = sectionResult.insertId;
    // eslint-disable-next-line no-restricted-syntax -- seeding must run in a stable, readable order
    for (const code of LANGUAGES) {
      // eslint-disable-next-line no-await-in-loop -- sequential by design
      await connection.query(
        `INSERT INTO listing_catalog_section_translations (section_id, language_id, title)
         VALUES (?, ?, ?)`,
        [sectionId, languageIds.get(code), section.title[code]],
      );
    }
    // eslint-disable-next-line no-restricted-syntax -- seeding must run in a stable, readable order
    for (const [itemOrder, item] of section.items.entries()) {
      const fixed = [
        'PER_BOOKING',
        'PER_PERSON',
        'PER_PERSON_PER_NIGHT',
      ].includes(item.basis);
      // eslint-disable-next-line no-await-in-loop -- sequential by design
      const [itemResult] = await connection.query(
        `INSERT INTO listing_catalog_items
           (section_id, listing_id, price_amount, price_currency_id, pricing_basis,
            is_preorderable, max_quantity_per_booking, dietary_markers,
            sort_order, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sectionId,
          listing.id,
          item.price,
          item.price === null ? null : currencyId,
          item.basis,
          item.pre ? 1 : 0,
          item.pre && !fixed ? (item.max ?? 1) : null,
          item.dietary ? JSON.stringify(item.dietary) : null,
          itemOrder,
          listing.user_id,
          listing.user_id,
        ],
      );
      // eslint-disable-next-line no-restricted-syntax -- seeding must run in a stable, readable order
      for (const code of LANGUAGES) {
        const title = item.title[code];
        if (title) {
          // eslint-disable-next-line no-await-in-loop -- sequential by design
          await connection.query(
            `INSERT INTO listing_catalog_item_translations (item_id, language_id, title, description)
             VALUES (?, ?, ?, ?)`,
            [
              itemResult.insertId,
              languageIds.get(code),
              title,
              item.description?.[code] ?? null,
            ],
          );
        }
      }
    }
  }
  return catalog.slug;
}

export default async function seedDemoListingCatalogs(connection) {
  const [languageRows] = await connection.query(
    'SELECT id, code FROM languages WHERE code IN (?)',
    [LANGUAGES],
  );
  const languageIds = new Map(languageRows.map((row) => [row.code, row.id]));
  const [[currency]] = await connection.query(
    "SELECT id FROM currencies WHERE code = 'AMD'",
  );
  const seeded = [];
  // eslint-disable-next-line no-restricted-syntax -- seeding must run in a stable, readable order
  for (const catalog of CATALOGS) {
    // eslint-disable-next-line no-await-in-loop -- sequential by design
    const slug = await insertCatalog(connection, catalog, {
      languageIds,
      currencyId: currency.id,
    });
    seeded.push(slug);
  }
  return { catalogListingSlugs: seeded };
}
