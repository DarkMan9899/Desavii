/**
 * The details of a requested booking as plain lines of an email, with the
 * words the website uses for them (`bookings.*` in its locale files). Every
 * kind of booking has its own facts: a stay has a check-in and a check-out, a
 * car a pickup and a return, a table a number of guests. A fact the booking
 * does not have has no line.
 */

const DEFAULT_LOCALE = 'en';
const RESTAURANT_BOOKING_TYPE = 'RESTAURANT_RESERVATION';
const HOURLY = 'HOURLY';

const LABELS = Object.freeze({
  en: {
    listing: 'Listing',
    reference: 'Booking number',
    units: {
      HOTEL_ROOM: 'Room type',
      PROPERTY_UNIT: 'Unit',
      RESTAURANT_TABLE: 'Table',
      TOUR_DEPARTURE: 'Departure / session',
      VEHICLE: 'Vehicle',
    },
    checkIn: 'Check-in',
    checkOut: 'Check-out',
    pickup: 'Pickup',
    return: 'Return',
    date: 'Date',
    dates: 'Dates',
    time: 'Time',
    rooms: 'Rooms',
    people: 'Number of people',
    guests: 'Guests',
    quantity: 'Quantity',
    total: 'Total',
    freeReservation: 'Free reservation — pay at the restaurant',
  },
  hy: {
    listing: 'Հայտարարություն',
    reference: 'Ամրագրման համար',
    units: {
      HOTEL_ROOM: 'Սենյակի տեսակ',
      PROPERTY_UNIT: 'Միավոր',
      RESTAURANT_TABLE: 'Սեղան',
      TOUR_DEPARTURE: 'Մեկնում / սեանս',
      VEHICLE: 'Ավտոմեքենա',
    },
    checkIn: 'Մուտք',
    checkOut: 'Ելք',
    pickup: 'Ստացում',
    return: 'Վերադարձ',
    date: 'Ամսաթիվ',
    dates: 'Ամսաթվեր',
    time: 'Ժամ',
    rooms: 'Սենյակներ',
    people: 'Մարդկանց քանակ',
    guests: 'Հյուրեր',
    quantity: 'Քանակ',
    total: 'Ընդամենը',
    freeReservation: 'Անվճար ամրագրում՝ վճարումը ռեստորանում',
  },
  ru: {
    listing: 'Объявление',
    reference: 'Номер бронирования',
    units: {
      HOTEL_ROOM: 'Тип номера',
      PROPERTY_UNIT: 'Юнит',
      RESTAURANT_TABLE: 'Столик',
      TOUR_DEPARTURE: 'Отправление / сеанс',
      VEHICLE: 'Автомобиль',
    },
    checkIn: 'Заезд',
    checkOut: 'Выезд',
    pickup: 'Получение',
    return: 'Возврат',
    date: 'Дата',
    dates: 'Даты',
    time: 'Время',
    rooms: 'Номера',
    people: 'Количество человек',
    guests: 'Гости',
    quantity: 'Количество',
    total: 'Итого',
    freeReservation: 'Бесплатное бронирование — оплата в ресторане',
  },
});

const joinFacts = (...facts) => facts.filter(Boolean).join(', ');

function sameDayLines(item, labels) {
  const time = [item.startTime, item.endTime].filter(Boolean).join('–');
  const isOneDay = item.dateFrom === item.dateTo;
  return [
    isOneDay
      ? [labels.date, item.dateFrom]
      : [labels.dates, `${item.dateFrom} – ${item.dateTo}`],
    [labels.time, time],
  ];
}

function whenLines(item, labels) {
  if (item.unitType === 'VEHICLE') {
    return [
      [
        labels.pickup,
        joinFacts(item.dateFrom, item.startTime, item.pickupLocation),
      ],
      [
        labels.return,
        joinFacts(item.dateTo, item.endTime, item.returnLocation),
      ],
    ];
  }
  const isNightlyStay =
    ['HOTEL_ROOM', 'PROPERTY_UNIT'].includes(item.unitType) &&
    item.bookingMode !== HOURLY;
  if (isNightlyStay) {
    return [
      [labels.checkIn, item.dateFrom],
      [labels.checkOut, item.dateTo],
    ];
  }
  return sameDayLines(item, labels);
}

function howManyLine({ unitType, quantity }, labels) {
  if (unitType === 'HOTEL_ROOM') return [labels.rooms, quantity];
  // The places taken at a departure are its people.
  if (unitType === 'TOUR_DEPARTURE') return [labels.people, quantity];
  return [labels.quantity, quantity > 1 ? quantity : null];
}

function itemLines(item, labels) {
  return [
    [labels.units[item.unitType], item.unitLabel],
    ...whenLines(item, labels),
    howManyLine(item, labels),
    // At a departure it could only repeat the line above.
    [
      labels.guests,
      item.unitType === 'TOUR_DEPARTURE' ? null : item.guestCount,
    ],
  ];
}

/** The total in the currency the customer saw, then the one it is kept in. */
function totalText(details, labels) {
  const { totalAmount, currency, displayTotalAmount, displayCurrency } =
    details;
  if (
    details.bookingTypeCode === RESTAURANT_BOOKING_TYPE &&
    Number(totalAmount) === 0
  ) {
    return labels.freeReservation;
  }
  if (!totalAmount) return null;
  const total = `${totalAmount} ${currency}`;
  return displayTotalAmount && displayCurrency !== currency
    ? `${displayTotalAmount} ${displayCurrency} (${total})`
    : total;
}

/**
 * @param {object} details - the payload of `booking.requested` or `booking.expired`, with the title
 * @param {string} locale
 * @returns {string} lines after an empty one
 */
export function formatBookingDetails(details, locale) {
  const labels = LABELS[locale] ?? LABELS[DEFAULT_LOCALE];
  const lines = [
    [labels.listing, details.listingTitle],
    [labels.reference, details.bookingReference],
    ...(details.items ?? []).flatMap((item) => itemLines(item, labels)),
    [labels.total, totalText(details, labels)],
  ]
    .filter(([label, value]) => label && value)
    .map(([label, value]) => `${label}: ${value}`);
  return `\n\n${lines.join('\n')}`;
}

export default formatBookingDetails;
