/**
 * ListingReservationWidget — Phase 7 (Booking Flow)'s replacement for the
 * old `ListingBookingCta` (toast-only placeholder): a real unit selector
 * (only shown when a listing has more than one bookable unit — see
 * `useListingBookableUnitsQuery.js`'s own header for the auto-select-vs-
 * ambiguous rule), a date-range picker with blocked days disabled from
 * the live calendar, an optional quantity stepper (only shown for a
 * shared-capacity unit, `capacity > 1`), a client-side estimated total
 * (explicitly labeled an estimate — the authoritative price is always
 * resolved server-side at booking-creation time, never trusted from this
 * calculation), and a "Request to Book" action that creates a
 * reservation hold and hands off to `BookingCheckoutPageContent`.
 *
 * A listing with zero registered bookable units (a partner hasn't set up
 * inventory yet) is a legitimate, honest state — not an error — so the
 * widget still shows the price with a plain "not bookable yet" message
 * rather than hiding entirely.
 *
 * The base-price `PriceTag`'s `suffix` carries the pricing-model label
 * (e.g. "per night") directly — this used to be a separate
 * `ListingPricingSection` rendered right below this widget, showing the
 * exact same amount a second time; merged here to remove that
 * duplicate price display.
 *
 * Marketplace Product Completeness Sprint A (Time-Aware Booking
 * Foundation): a listing whose units carry a real `time_slot_start` (a
 * Tour/Attraction departure/session — see `accommodationDateSemantics.js`)
 * now gets a genuine DATE-then-TIME flow instead of the generic unit
 * `Select` — the "unit" IS the time slot in this data model (one
 * `bookable_unit` per departure), so picking a time chip is exactly the
 * same `setSelectedUnitId` this widget already does for every other
 * category; nothing downstream (hold creation, checkout hand-off, price
 * estimate) needed to change. Every other category's flow (unit-then-
 * date-range) is byte-for-byte unchanged.
 *
 * Sprint C-2 (Public Rooms / Choose Your Room): `selectedUnitId`/
 * `onSelectUnit` are now optional CONTROLLED props — `ListingDetailPage
 * Content` lifts the state and passes both so a room picked in the new
 * `ListingRoomsSection` and a room picked from this widget's own `Select`
 * stay the same canonical selection, never two parallel states. Omitting
 * both (every existing render site/test that predates this sprint) falls
 * back to the exact same internal `useState` this component always
 * owned — a standard controlled/uncontrolled dual mode, not a behavior
 * change for any caller that doesn't opt in.
 *
 * Sprint C-3 (Date-Range Room Availability): `dateRange`/
 * `onChangeDateRange` get the exact same optional dual controlled/
 * uncontrolled treatment as `selectedUnitId` above, for the same reason —
 * `ListingRoomsSection`'s cards need to react to the check-in/check-out
 * range picked here (or in the mobile drawer). A real HOTEL_ROOM unit
 * additionally gets a server-authoritative stay total/availability
 * (`?checkIn=&checkOut=`, mirroring the time-slot flow's own `unitsForDate`
 * pattern) once both dates are chosen — this REPLACES the client-side
 * `computeEstimatedTotal` estimate for that one category rather than
 * running alongside it, since the brief is explicit that no frontend
 * arithmetic may stand in as the source of truth for a Hotel stay. Every
 * other category (Tour time-slots, Vehicle rentals, plain single-unit
 * listings) is completely unaffected — `isAccommodationListing` gates all
 * of this on a real `bookable_unit_type`, never an inferred category.
 *
 * Category-aware rebuild (docs/BOOKING_WIDGET_REBUILD.md §4): the panel is
 * one shell driven by the listing's booking flow (`bookingFlows.js`) —
 * price, then the flow's own questions, then the summary, then the action.
 * Each flow's questions live in their own component (`VehicleRentalFields`,
 * `RestaurantReservationFields`, the stay/departure pickers here), the
 * counts are `QuantityStepper`s labelled in the flow's own words (rooms,
 * cars, travellers, party size), a car rental never asks for guests, an
 * untimed departure asks for one date, and the action names what is booked.
 * A restaurant with a published menu also offers a dish pre-order, chosen
 * in a dialog (desktop) or an in-place step of the booking sheet (mobile).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@desavii/ui/components/primitives';
import {
  Select,
  DatePicker,
  ChipGroup,
} from '@desavii/ui/components/form-controls';
import { Section, Stack, Inline } from '@desavii/ui/components/layout';
import {
  Spinner,
  ErrorState,
  Modal,
} from '@desavii/ui/components/feedback-overlays';
import Money from '../../../../../components/Money/Money.jsx';
import EmailVerificationNotice from '../../../../../components/EmailVerificationNotice/EmailVerificationNotice.jsx';
import { useAuth } from '../../../../../contexts/AuthContext.jsx';
import { useToast } from '../../../../../contexts/ToastContext.jsx';
import { formatTimeRange } from '../../../../../utils/formatTimeRange.js';
import { useListingBookableUnitsQuery } from '../../../queries/useListingBookableUnitsQuery.js';
import { useListingCalendarQuery } from '../../../queries/useListingCalendarQuery.js';
import { useListingDayStatusQuery } from '../../../queries/useListingDayStatusQuery.js';
import { useCreateBookingHoldMutation } from '../../../../bookings/mutations/useCreateBookingHoldMutation.js';
import {
  addDays,
  computeEstimatedTotal,
} from '../../../utils/reservationEstimate.js';
import { getBusinessToday } from '../../../../../utils/businessDate.js';
import {
  resolvePricingModelLabel,
  isPricingModelBookable,
} from '../../../utils/reservationLabels.js';
import {
  BOOKING_FLOWS,
  FLOW_CONFIG,
  resolveBookingFlow,
  resolveBookingCtaKey,
} from '../../../utils/bookingFlows.js';
import {
  buildReservationTimes,
  closingAfterMidnight,
} from '../../../utils/restaurantTimeSlots.js';
import { buildReservationSummaryRows } from '../../../utils/reservationSummaryRows.js';
import useMenuPreorder from '../../../hooks/useMenuPreorder.js';
import { formatBedConfiguration } from '../../../utils/bedConfigurationDisplay.js';
import { resolveUnitPriceBasis } from '../../../utils/resolveBookableUnitProfile.js';
import { resolveInitialReservationState } from '../../../utils/reservationSearchContext.js';
import { isAccommodationUnitType } from '../../../utils/accommodationDateSemantics.js';
import {
  evaluateStayRules,
  latestBookableDate,
} from '../../../utils/bookingRuleWindow.js';
import {
  parseApiError,
  getApiErrorSummary,
  getIssueMessage,
} from '../../../../../utils/apiErrorFeedback.js';
import { SMALLINT_UNSIGNED_MAX } from '../../../../availability/index.js';
import { resolveDeparturePeopleKey } from '../../../../../utils/departurePeople.js';
import {
  BOOKING_MODES,
  formatHour,
  isHourlyRoom,
  remainingForInterval,
} from '../../../utils/hourlyStay.js';
import { useListingHourlyAvailabilityQuery } from '../../../queries/useListingHourlyAvailabilityQuery.js';
import StayModeSelector from './StayModeSelector.jsx';
import HourlyStayFields from './HourlyStayFields.jsx';
import UnitOptionContent from './UnitOptionContent.jsx';
import QuantityStepper from './QuantityStepper.jsx';
import VehicleRentalFields from './VehicleRentalFields.jsx';
import RestaurantReservationFields from './RestaurantReservationFields.jsx';
import MenuPreorderPicker from './MenuPreorderPicker.jsx';
import ExtrasPicker from './ExtrasPicker.jsx';
import OptionalExtrasField from './OptionalExtrasField.jsx';
import useBookingExtras from '../../../hooks/useBookingExtras.js';
import {
  resolveExtrasContext,
  resolveMultiplier,
} from '../../../utils/listingCatalog.js';
import ReservationSummary from './ReservationSummary.jsx';
import { menusShape, weeklyHoursShape } from './reservationPropShapes.js';
import useSelectTexts from '../../../../../hooks/useSelectTexts.js';
import styles from './ListingReservationWidget.module.scss';

const CALENDAR_WINDOW_DAYS = 180;

// Step L6.2E — base hold-contract rejections the server can return; each
// has its own translated message instead of the generic hold error.
const BOOKING_CONTRACT_ISSUES = new Set([
  'ZERO_NIGHT_STAY',
  'BOOKING_IN_PAST',
  'INCOMPLETE_RENTAL_INTERVAL',
  'RETURN_NOT_AFTER_PICKUP',
  'RESERVATION_TIME_REQUIRED',
  'RESERVATION_OUTSIDE_OPENING_HOURS',
  // Step L6.3B: the hourly-stay contract.
  'HOURLY_BOOKING_NOT_SUPPORTED',
  'HOURLY_TIME_INVALID',
  'HOURLY_CROSS_MIDNIGHT_NOT_SUPPORTED',
  'HOURLY_DURATION_OUT_OF_RANGE',
  'HOURLY_TIME_OUTSIDE_WINDOW',
  'BOOKING_TOO_SOON',
  'BOOKING_TOO_FAR_AHEAD',
]);

export default function ListingReservationWidget({
  listingId,
  pricing = null,
  location = null,
  selectedUnitId: controlledSelectedUnitId = undefined,
  onSelectUnit = undefined,
  dateRange: controlledDateRange = undefined,
  onChangeDateRange = undefined,
  // Step L6.2F: the listing's own type and public booking rules — UX only,
  // the server enforces them authoritatively.
  listingType = null,
  bookingRules = null,
  // Step L6.2H3B: names a departure's people count (Attractions and
  // Entertainment Venues share one listing type).
  categorySlug = null,
  // A restaurant's published menus (page locale) and weekly opening hours:
  // the pre-order's dishes and the reservation times offered.
  menus = [],
  catalogSections = [],
  weeklyHours = null,
  // `panel` (desktop sidebar) opens the menu in a dialog; `sheet` (the
  // mobile booking sheet) shows it as an in-place step instead.
  presentation = 'panel',
}) {
  const selectTexts = useSelectTexts();
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  // Step L6.2E: Armenia's business date, never the UTC date.
  const today = getBusinessToday();

  // P2.2D: a customer arriving here from the search page (which carries
  // dateFrom/dateTo/guests forward as query params) starts with THOSE
  // selections already filled in, instead of a blank calendar and
  // guests=1 they'd have to re-enter. A bare/direct listing URL with no
  // (or malformed) params resolves to the exact same blank/1 defaults as
  // before — see `resolveInitialReservationState`'s own safety rules.
  const [initialReservationState] = useState(() =>
    resolveInitialReservationState(searchParams, today),
  );
  const isUnitSelectionControlled = controlledSelectedUnitId !== undefined;
  const [internalSelectedUnitId, setInternalSelectedUnitId] = useState(null);
  const selectedUnitId = isUnitSelectionControlled
    ? controlledSelectedUnitId
    : internalSelectedUnitId;
  // Every existing call site in this file (`handleSelectUnit`,
  // `handleSelectTimeSlot`, `handleSelectDate`) keeps calling this one
  // setter exactly as before — it now also notifies a controlling parent
  // (`ListingRoomsSection`'s own selected-state) when one exists, instead
  // of only ever updating local state.
  function setSelectedUnitId(value) {
    onSelectUnit?.(value);
    if (!isUnitSelectionControlled) setInternalSelectedUnitId(value);
  }
  const isDateRangeControlled = controlledDateRange !== undefined;
  const [internalDateRange, setInternalDateRange] = useState(
    initialReservationState.dateRange,
  );
  const dateRange = isDateRangeControlled
    ? controlledDateRange
    : internalDateRange;
  // Every existing call site below (`setDateRange({...})`) keeps calling
  // this one setter unchanged — it now also notifies a controlling parent
  // (`ListingRoomsSection`'s own stay-range fetch) when one exists,
  // exactly mirroring `setSelectedUnitId` above.
  function setDateRange(value) {
    onChangeDateRange?.(value);
    if (!isDateRangeControlled) setInternalDateRange(value);
  }
  const [quantity, setQuantity] = useState(1);
  const [guestCount, setGuestCount] = useState(
    initialReservationState.guestCount,
  );
  // Sprint B (Car Rental Pickup/Return Interval): pickup/return time has
  // no unit-level default the way a Tour departure's `time_slot_start`
  // does (a vehicle unit is a physical asset, not a scheduled session) —
  // it's genuine customer choice, captured here and validated both
  // client-side (below, UX only) and authoritatively server-side inside
  // `AvailabilityService#reserveCapacity` via `rentalIntervalValidation.js`.
  const [pickupTime, setPickupTime] = useState('');
  const [returnTime, setReturnTime] = useState('');
  // Pass 6: a Restaurant reservation's own single chosen time — no
  // unit-level default the way a Tour departure's `time_slot_start`
  // provides one, and no "return" leg the way a vehicle rental has.
  const [reservationTime, setReservationTime] = useState('');
  // Step L6.3B: an hourly-enabled room can also be booked by the hour.
  // Overnight stays stay the default; these never feed a nightly request.
  const [bookingMode, setBookingMode] = useState(BOOKING_MODES.NIGHTLY);
  const [hourlyDate, setHourlyDate] = useState(null);
  const [hourlyStartHour, setHourlyStartHour] = useState(null);
  const [hourlyEndHour, setHourlyEndHour] = useState(null);

  const {
    data: units,
    isPending: isUnitsPending,
    isError: isUnitsError,
    refetch: refetchUnits,
  } = useListingBookableUnitsQuery(listingId);

  const effectiveUnitId =
    selectedUnitId ?? (units?.length === 1 ? units[0].id : null);
  const selectedUnit =
    units?.find((unit) => unit.id === effectiveUnitId) ?? null;

  // Sprint A: real per-unit `time_slot_start` (never inferred from
  // category/listing type — a Tour can genuinely have a date-only unit,
  // per the audit's own "intraday scheduling is per bookable unit, not
  // per category" finding) is what actually gates the time-slot flow.
  const timeSlotUnits = useMemo(
    () => (units ?? []).filter((unit) => Boolean(unit.time_slot_start)),
    [units],
  );
  const isTimeSlotListing = timeSlotUnits.length > 0;

  // The booking flow follows the listing's real units, never its category
  // (bookingFlows.js): a vehicle is a rental (pickup/return, no guests); a
  // restaurant table is one reservation for one party (date, time, party
  // size); a TOUR_DEPARTURE (Tours, Attractions, Entertainment Venues) is
  // one date whose quantity IS the person count (Travelers / Visitors /
  // Participants); a HOTEL_ROOM gets the server-authoritative stay
  // range/price flow.
  const flow = resolveBookingFlow(units);
  const flowConfig = FLOW_CONFIG[flow];
  const isVehicleListing = flow === BOOKING_FLOWS.VEHICLE;
  const isRestaurantListing = flow === BOOKING_FLOWS.RESTAURANT;
  const isDepartureListing = flow === BOOKING_FLOWS.DEPARTURE;
  const isAccommodationListing = flow === BOOKING_FLOWS.STAY;
  const departurePeopleKey = resolveDeparturePeopleKey({
    categorySlug,
    listingType,
  });

  // A restaurant's dish pre-order (docs/BOOKING_WIDGET_REBUILD.md §5).
  const menuPreorder = useMenuPreorder(isRestaurantListing ? menus : []);
  const [withPreorder, setWithPreorder] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isPreorderChosen = withPreorder && menuPreorder.hasSelection;
  const preorderBlockRef = useRef(null);
  const menuStepHeadingRef = useRef(null);
  const isMenuStep = presentation === 'sheet' && isMenuOpen;
  // Entering the step focuses its heading; leaving it returns focus to the
  // pre-order block it came from — in the same commit, so focus never rests
  // on the page behind the sheet in between.
  const wasMenuStepRef = useRef(false);
  useEffect(() => {
    if (isMenuStep) menuStepHeadingRef.current?.focus();
    else if (wasMenuStepRef.current) preorderBlockRef.current?.focus();
    wasMenuStepRef.current = isMenuStep;
  }, [isMenuStep]);
  function closeMenu() {
    setIsMenuOpen(false);
  }

  // Step L6.3B: hourly stays exist only for a room its Partner opened to
  // them — never inferred from the hotel or category.
  const canBookHourly = isAccommodationListing && isHourlyRoom(selectedUnit);
  const isHourlyMode = canBookHourly && bookingMode === BOOKING_MODES.HOURLY;

  // Phase B5: a non-restaurant listing's optional extras, estimated against
  // the booking being prepared (people, nights, rental days); chosen in the
  // same step/dialog a restaurant uses for its dishes.
  const extrasContext = useMemo(
    () =>
      resolveExtrasContext({
        flow,
        isHourly: isHourlyMode,
        dateRange,
        quantity,
        guestCount: flowConfig.guests ? guestCount : null,
      }),
    [flow, isHourlyMode, dateRange, quantity, guestCount, flowConfig.guests],
  );
  const bookingExtras = useBookingExtras(
    isRestaurantListing ? [] : catalogSections,
    extrasContext,
  );
  const hasDatesChosen = Boolean(dateRange.start && dateRange.end);
  const hasPendingExtras =
    !hasDatesChosen &&
    (catalogSections ?? []).some((section) =>
      section.items.some(
        (item) =>
          item.is_preorderable &&
          item.is_available &&
          resolveMultiplier(item.pricing_basis, extrasContext) === null,
      ),
    );
  const showsExtras =
    !isRestaurantListing && (bookingExtras.hasRequestable || hasPendingExtras);
  const extrasAreValid =
    !bookingExtras.hasSelection ||
    Boolean(bookingExtras.selection.subtotalAmount);
  const {
    data: hourlyAvailability,
    isPending: isHourlySlotsPending,
    refetch: refetchHourlySlots,
  } = useListingHourlyAvailabilityQuery(
    listingId,
    isHourlyMode ? effectiveUnitId : null,
    isHourlyMode ? hourlyDate : null,
  );
  const hourlyHours =
    isHourlyMode && hourlyStartHour !== null && hourlyEndHour !== null
      ? hourlyEndHour - hourlyStartHour
      : null;
  const hourlyRemaining =
    hourlyHours !== null
      ? remainingForInterval(
          hourlyAvailability?.slots,
          hourlyStartHour,
          hourlyEndHour,
        )
      : null;
  function resetHourlySelection() {
    setHourlyStartHour(null);
    setHourlyEndHour(null);
  }
  // A different room starts over in overnight mode.
  useEffect(() => {
    setBookingMode(BOOKING_MODES.NIGHTLY);
    setHourlyDate(null);
    setHourlyStartHour(null);
    setHourlyEndHour(null);
  }, [effectiveUnitId]);

  // `listing_locations` is UNIQUE(listing_id) — there is no multi-location
  // model, so pickup and return are always the SAME listing-registered
  // location (same-location-return-only; see `bookingService.js`'s
  // `formatListingLocationLabel`, which this mirrors exactly so the
  // customer sees identical text pre- and post-booking). Informational
  // text only, never a selectable field — there is nothing to select.
  const rentalLocationLabel = location
    ? [location.city_name, location.country_name].filter(Boolean).join(', ')
    : null;

  const rentalInterval = useMemo(() => {
    if (!isVehicleListing) return { valid: true };
    if (!dateRange.start || !dateRange.end || !pickupTime || !returnTime) {
      return { valid: false, reason: 'INCOMPLETE_RENTAL_INTERVAL' };
    }
    // Plain string comparison of `${date}T${time}` — never a `Date`
    // object — same wall-clock-string convention as the backend's own
    // `rentalIntervalValidation.js`, avoiding any timezone reinterpretation
    // risk for what is always local wall-clock time at the rental location.
    const pickupDatetime = `${dateRange.start}T${pickupTime}`;
    const returnDatetime = `${dateRange.end}T${returnTime}`;
    if (returnDatetime <= pickupDatetime) {
      return { valid: false, reason: 'RETURN_NOT_AFTER_PICKUP' };
    }
    return { valid: true };
  }, [
    isVehicleListing,
    dateRange.start,
    dateRange.end,
    pickupTime,
    returnTime,
  ]);

  // Once a date is chosen, re-fetch the unit list augmented with a real
  // per-unit availability/price snapshot for THAT date (`?date=`,
  // `availabilityService.js#getPublicUnits`) — this is what lets the chip
  // row honestly exclude/disable a departure that's sold out on this
  // specific day, not just show every registered time unconditionally.
  // Every departure (timed or not) reads its places for the chosen date.
  const { data: unitsForDate, isPending: isUnitsForDatePending } =
    useListingBookableUnitsQuery(listingId, {
      date: isDepartureListing ? dateRange.start : undefined,
    });
  const unitsForDateById = useMemo(() => {
    const map = new Map();
    if (isDepartureListing) {
      (unitsForDate ?? []).forEach((unit) => map.set(unit.id, unit));
    }
    return map;
  }, [unitsForDate, isDepartureListing]);

  // Sprint C-3: once BOTH check-in and check-out are chosen, re-fetch the
  // same public units read augmented with a real whole-stay availability/
  // price snapshot (`?checkIn=&checkOut=`) — the server-authoritative
  // figure `handleRequestToBook` below hands off to checkout, never a
  // client-computed one for this category. Mirrors `unitsForDate` above:
  // one query, shared cache key with the plain unit list when the range
  // isn't valid yet (both params simply come back `undefined`).
  // Step L6.2E: a lodging stay is check-out AFTER check-in — a same-day
  // range is zero nights (the server rejects it as ZERO_NIGHT_STAY), for a
  // hotel room or a property unit alike.
  const isZeroNightStay =
    !isHourlyMode &&
    (isAccommodationListing ||
      isAccommodationUnitType(selectedUnit?.bookable_unit_type)) &&
    Boolean(dateRange.start) &&
    dateRange.start === dateRange.end;
  // Step L6.2F — the Partner's minimum/maximum stay (nights) or rental
  // (days), same semantics as the server; blocks submit with the same
  // translated message the server would return. A zero-night range is
  // already explained above.
  const stayRuleIssue =
    isZeroNightStay || isHourlyMode
      ? null
      : evaluateStayRules({
          listingType,
          dateFrom: dateRange.start,
          dateTo: dateRange.end,
          bookingRules,
        });
  // The advance-maximum horizon: the last selectable start date
  // (Asia/Yerevan calendar days; 0 = today only).
  const maxBookableDate = latestBookableDate(
    today,
    bookingRules?.advance_booking_max_days,
  );
  const hasValidStayRange = Boolean(
    isAccommodationListing &&
    dateRange.start &&
    dateRange.end &&
    !isZeroNightStay,
  );
  const { data: unitsForStay } = useListingBookableUnitsQuery(listingId, {
    checkIn: hasValidStayRange ? dateRange.start : undefined,
    checkOut: hasValidStayRange ? dateRange.end : undefined,
  });
  const unitsForStayById = useMemo(() => {
    const map = new Map();
    if (isAccommodationListing) {
      (unitsForStay ?? []).forEach((unit) => map.set(unit.id, unit));
    }
    return map;
  }, [unitsForStay, isAccommodationListing]);
  const selectedUnitStayInfo = unitsForStayById.get(effectiveUnitId) ?? null;
  const isStaySoldOut =
    selectedUnitStayInfo?.availability_status_for_stay === 'SOLD_OUT';

  const timeSlotOptions = useMemo(
    () =>
      timeSlotUnits
        .slice()
        .sort((a, b) =>
          (a.time_slot_start ?? '').localeCompare(b.time_slot_start ?? ''),
        )
        .map((unit) => {
          const dateInfo = unitsForDateById.get(unit.id);
          const isSoldOut =
            dateInfo?.availability_status_for_date === 'SOLD_OUT';
          return {
            value: String(unit.id),
            label:
              formatTimeRange(unit.time_slot_start, unit.time_slot_end) ??
              unit.unit_label,
            disabled: Boolean(dateRange.start) && isSoldOut,
          };
        }),
    [timeSlotUnits, unitsForDateById, dateRange.start],
  );
  const hasAnySelectableTime = timeSlotOptions.some(
    (option) => !option.disabled,
  );

  // P2.2B: the unit's own real `unit_label` (e.g. "Deluxe King") when a
  // partner set one, falling back to the generic type label only for a
  // legacy unit with no label — never a bare "Type #N" ordinal anymore.
  function resolveUnitDisplayLabel(unit) {
    if (!unit) return null;
    return (
      unit.unit_label ||
      t(`partner.listingWizard.bookableUnitTypes.${unit.bookable_unit_type}`, {
        defaultValue: unit.bookable_unit_type,
      })
    );
  }

  const windowEnd = addDays(today, CALENDAR_WINDOW_DAYS);

  const { data: calendarDays, refetch: refetchCalendar } =
    useListingCalendarQuery(listingId, effectiveUnitId, {
      from: today,
      to: windowEnd,
    });

  // Phase 18 (Availability UX fix) — the authoritative per-day source for
  // which days are actually selectable. `calendarDays` above is kept only
  // for its per-day price; its own `status` field is blind to a day whose
  // `quantity_available` a manual block or external reservation already
  // consumed to zero (see `useListingDayStatusQuery.js`'s header) so it is
  // never used to decide `disabledDates` here.
  const { data: dayStatuses, refetch: refetchDayStatus } =
    useListingDayStatusQuery(listingId, effectiveUnitId, {
      from: today,
      to: windowEnd,
    });

  const priceByDate = useMemo(() => {
    const map = {};
    (calendarDays ?? []).forEach((day) => {
      map[day.date] = day;
    });
    return map;
  }, [calendarDays]);

  const disabledDates = useMemo(
    () =>
      (dayStatuses ?? [])
        .filter((day) => day.availability_status === 'SOLD_OUT')
        .map((day) => day.date),
    [dayStatuses],
  );

  const clientEstimatedTotal = useMemo(
    () =>
      computeEstimatedTotal(
        dateRange,
        priceByDate,
        quantity,
        selectedUnit?.bookable_unit_type,
      ),
    [dateRange, priceByDate, quantity, selectedUnit],
  );
  // Sprint C-3: a Hotel stay's total is the server-computed
  // `stay_total_amount` (the exact `resolvePriceForDate`/`Money`-summed
  // figure booking creation will charge), never the client's own
  // day-by-day estimate — the one category this endpoint now serves
  // authoritatively. `null` (pricing incomplete, or the range not valid
  // yet) means genuinely "no total to show", not a stale/wrong number.
  // Step L6.2H4: `stay_total_amount` is ONE room's stay — the estimate is
  // that × the rooms selected, as the hold quote and booking charge it.
  const hasServerStayTotal =
    hasValidStayRange && selectedUnitStayInfo?.stay_total_amount != null;
  let estimatedTotal = clientEstimatedTotal;
  if (isAccommodationListing) {
    estimatedTotal = hasServerStayTotal
      ? {
          amount: Number(selectedUnitStayInfo.stay_total_amount) * quantity,
          currency: selectedUnitStayInfo.stay_total_currency,
        }
      : null;
  }
  // Step L6.2H2B: a restaurant reservation is free — never an estimated
  // total (the listing price is average spend, not a charge).
  if (isRestaurantListing) estimatedTotal = null;
  // Step L6.3B: an hourly estimate is the room's hourly rate × hours × rooms
  // (guests never multiply it); the hold returns the authoritative quote.
  if (isHourlyMode) {
    estimatedTotal =
      hourlyHours !== null
        ? {
            amount:
              Number(selectedUnit.hourly_price_amount) * hourlyHours * quantity,
            currency: selectedUnit.hourly_price_currency,
          }
        : null;
  }

  const pricingModelLabel = resolvePricingModelLabel(t, pricing, listingType);

  // W-09: the times the restaurant is open on the chosen date (`null` when
  // it has published no hours — then a free time field is offered).
  const reservationTimes = isRestaurantListing
    ? buildReservationTimes(weeklyHours, dateRange.start)
    : null;
  // §10: a window running past midnight continues on the next date.
  const closesAfterMidnightAt = isRestaurantListing
    ? closingAfterMidnight(weeklyHours, dateRange.start)
    : null;

  // P2.2B: once a unit is selected, its own real base price (P2.2A rung 2
  // of the same date-override -> unit-base -> listing-fallback precedence
  // `bookingService.js#resolveItem` resolves server-side) replaces the
  // static listing-level headline price — a listing whose room types
  // carry different base prices no longer shows one misleading number
  // regardless of which unit the customer picked. A unit with no base
  // price of its own (legacy, or never set) truthfully falls back to the
  // listing price server-side too, so the headline keeps showing exactly
  // that here. Before any unit is selected, behavior is unchanged.
  //
  // Step L6.2H2B: a restaurant always shows its listing's average spend — a
  // dining area's own price is never charged, so it never replaces it.
  const headlinePricing =
    !isRestaurantListing &&
    selectedUnit?.base_price_amount !== undefined &&
    selectedUnit?.base_price_amount !== null
      ? {
          amount: selectedUnit.base_price_amount,
          currency: selectedUnit.base_price_currency,
        }
      : pricing;

  const allowedGuests =
    selectedUnit?.max_guests !== undefined && selectedUnit?.max_guests !== null
      ? selectedUnit.max_guests * quantity
      : null;

  // Sprint C-3: for the exact chosen stay, `remaining_count_for_stay`
  // (only ever present once LOW/SOLD_OUT — see `resolveAvailabilityStatus`)
  // is a tighter, real bound than the unit's pooled `capacity` — never
  // looser, so `Math.min` is always safe. The server still re-checks this
  // authoritatively at hold-creation time regardless of what this caps the
  // input to.
  //
  // Step L6.2H3B: a timed departure's remaining places on the chosen date
  // (`remaining_count_for_date`, same LOW/SOLD_OUT-only rule) bound its
  // people count the same way.
  const departureRemaining = isDepartureListing
    ? unitsForDateById.get(effectiveUnitId)?.remaining_count_for_date
    : null;
  let quantityMax = selectedUnit?.capacity;
  if (isHourlyMode) {
    quantityMax =
      hourlyRemaining !== null && hourlyRemaining > 0
        ? Math.min(selectedUnit?.capacity ?? hourlyRemaining, hourlyRemaining)
        : selectedUnit?.capacity;
  } else if (
    hasValidStayRange &&
    selectedUnitStayInfo?.remaining_count_for_stay != null
  ) {
    quantityMax = Math.max(
      1,
      Math.min(
        selectedUnit?.capacity ?? Infinity,
        selectedUnitStayInfo.remaining_count_for_stay,
      ),
    );
  } else if (departureRemaining !== null && departureRemaining !== undefined) {
    quantityMax = Math.max(
      1,
      Math.min(selectedUnit?.capacity ?? Infinity, departureRemaining),
    );
  }

  // Step L6.2H3B: a search's own `guests` count becomes a departure's
  // people count (the one that is held, billed and shown) — applied once the
  // units reveal a departure, then kept within the places available.
  const [hasPrefilledPeople, setHasPrefilledPeople] = useState(false);
  useEffect(() => {
    if (!isDepartureListing || hasPrefilledPeople) return;
    setHasPrefilledPeople(true);
    setQuantity(initialReservationState.guestCount);
  }, [isDepartureListing, hasPrefilledPeople, initialReservationState]);
  useEffect(() => {
    if (!isDepartureListing || !quantityMax) return;
    setQuantity((current) => Math.max(1, Math.min(current, quantityMax)));
  }, [isDepartureListing, quantityMax]);

  // P2.2D: a `guestCount` seeded from the search page's own `guests`
  // param (see `initialReservationState` above) is only bounds-checked
  // generically (1..50) at that point — the unit-specific cap isn't
  // knowable until `units` finishes loading. Re-clamps once it does,
  // same rule `handleChangeQuantity` already applies on every later
  // quantity change, so the field is never left silently over its real
  // allowance just because the URL supplied a value larger than this
  // particular unit permits.
  useEffect(() => {
    if (allowedGuests === null) return;
    setGuestCount((current) => Math.min(current, allowedGuests));
  }, [allowedGuests]);

  const bedConfigurationSummary = selectedUnit
    ? formatBedConfiguration(t, selectedUnit.bed_configuration)
    : null;

  const createHoldMutation = useCreateBookingHoldMutation();
  // Sprint C-3: a room already known SOLD_OUT for the exact chosen stay
  // must never be submittable from here — this is a UX gate only, never
  // the real safety check (that stays server-side, row-locked, inside
  // `reserveCapacity` at hold-creation time; see `handleRequestToBook`'s
  // own `AVAILABILITY_CONFLICT` handling below for when this client-side
  // read has gone stale).
  const canSubmitNightly =
    Boolean(effectiveUnitId) &&
    Boolean(dateRange.start) &&
    Boolean(dateRange.end) &&
    rentalInterval.valid &&
    !isStaySoldOut &&
    !isZeroNightStay &&
    !stayRuleIssue &&
    (!isRestaurantListing || Boolean(reservationTime)) &&
    (!isPreorderChosen || Boolean(menuPreorder.preorder.subtotalAmount)) &&
    extrasAreValid;
  const canSubmitHourly =
    Boolean(effectiveUnitId) &&
    Boolean(hourlyDate) &&
    hourlyHours !== null &&
    hourlyRemaining !== 0 &&
    extrasAreValid;
  const canSubmit = isHourlyMode ? canSubmitHourly : canSubmitNightly;

  function handleChangeBookingMode(nextMode) {
    setBookingMode(nextMode);
    setHourlyDate(null);
    resetHourlySelection();
  }

  function handleSelectUnit(value) {
    // P2.2D: a multi-unit listing never auto-selects (see
    // `effectiveUnitId` above), so this is the ONLY path that applies a
    // URL-seeded `initialReservationState` for such a listing — clearing
    // dateRange/guestCount unconditionally here, as this function
    // previously did, silently discarded a customer's own search
    // selections the instant they picked their first room. Genuinely
    // SWITCHING between units (selectedUnitId was already set) still
    // clears them, since a previously valid date range/guest count isn't
    // necessarily valid for a different unit's own availability/
    // max_guests — only the first pick preserves whatever was already
    // there.
    const isFirstSelection = selectedUnitId === null;
    setSelectedUnitId(Number(value));
    if (!isFirstSelection) {
      setDateRange({ start: null, end: null });
      // Step L6.2H3B: a departure's people count survives a unit switch
      // (re-clamped to the new unit's places above); rooms/vehicles reset.
      if (!isDepartureListing) setQuantity(1);
      setGuestCount(1);
      setPickupTime('');
      setReturnTime('');
    }
  }

  // Sprint A — time-slot flow: date is chosen FIRST, so unlike
  // `handleSelectUnit` above (built for the opposite order), picking a
  // time never needs to reset the date/quantity/guests that already led
  // to it.
  function handleSelectTimeSlot(value) {
    setSelectedUnitId(value === undefined ? null : Number(value));
  }

  // Section 9: a new date invalidates whatever time was previously
  // selected — its real availability hasn't been checked yet for this
  // date, so the customer must pick again rather than carry a stale
  // selection forward.
  function handleSelectDate(date) {
    setDateRange({ start: date, end: date });
    setSelectedUnitId(null);
  }

  // W-04: an untimed departure is one date — its option stays selected.
  function handleSelectDepartureDate(date) {
    setDateRange({ start: date, end: date });
  }

  // A new date needs a time the restaurant is open on THAT date.
  function handleSelectRestaurantDate(date) {
    handleSelectDate(date);
    setReservationTime('');
  }

  // Sprint C-3: a new stay range hasn't been checked against the
  // previously-selected room yet — the same "date invalidates the prior
  // selection" rule `handleSelectDate` above already applies to the
  // time-slot flow, mirrored here for the room-then-dates flow. Every
  // other category (Vehicle, plain generic) keeps the exact same
  // `setDateRange` behavior it always had.
  function handleChangeDateRange(nextRange) {
    setDateRange(nextRange);
    if (isAccommodationListing) {
      setSelectedUnitId(null);
    }
  }

  function handleChangeQuantity(nextQuantity) {
    const clampedQuantity = Math.max(
      1,
      Math.min(quantityMax ?? selectedUnit.capacity, nextQuantity || 1),
    );
    setQuantity(clampedQuantity);
    // A shrinking quantity can shrink the allowed guest cap
    // (max_guests x quantity) below the guest count already entered —
    // re-clamp so the two fields never drift into an invalid combination.
    if (
      selectedUnit?.max_guests !== undefined &&
      selectedUnit?.max_guests !== null
    ) {
      setGuestCount((current) =>
        Math.min(current, selectedUnit.max_guests * clampedQuantity),
      );
    }
  }

  // Step L6.2H2B: a restaurant party size has no product maximum — only the
  // storage ceiling the server enforces too — and is a whole number.
  const guestCountCeiling = isRestaurantListing
    ? SMALLINT_UNSIGNED_MAX
    : allowedGuests;

  function handleChangeGuestCount(nextGuestCount) {
    const raw = Number(nextGuestCount) || 1;
    const whole = isRestaurantListing ? Math.trunc(raw) : raw;
    setGuestCount(
      guestCountCeiling !== null
        ? Math.min(guestCountCeiling, Math.max(1, whole))
        : Math.max(1, whole),
    );
  }

  async function handleRequestToBook() {
    if (!isAuthenticated) {
      const redirectTarget = encodeURIComponent(
        `/${locale}/listings/${listingId}`,
      );
      navigate(`/${locale}/auth/login?redirect=${redirectTarget}`);
      return;
    }
    try {
      // Step L6.3B: an hourly request carries only the hourly stay — never
      // a hidden check-in/check-out from the overnight picker.
      const holdItem = isHourlyMode
        ? {
            bookableUnitId: effectiveUnitId,
            dateFrom: hourlyDate,
            dateTo: hourlyDate,
            startTime: formatHour(hourlyStartHour),
            endTime: formatHour(hourlyEndHour),
            quantity,
            bookingMode: BOOKING_MODES.HOURLY,
          }
        : null;
      const { data } = await createHoldMutation.mutateAsync([
        holdItem ?? {
          bookableUnitId: effectiveUnitId,
          dateFrom: dateRange.start,
          dateTo: dateRange.end,
          quantity,
          // Sprint B / Pass 6: only a real VEHICLE or RESTAURANT_TABLE
          // unit ever sends a customer-chosen time —
          // `AvailabilityService#reserveCapacity` silently ignores time on
          // every other unit type, so this is UX-only precision, never a
          // tampering vector for a Tour's own fixed departure time.
          ...(isVehicleListing && {
            startTime: pickupTime,
            endTime: returnTime,
          }),
          ...(isRestaurantListing && {
            startTime: reservationTime,
          }),
        },
      ]);
      navigate(`/${locale}/booking/checkout`, {
        // Step L6.2H4: checkout prices from the hold's own server quote
        // (`holdBatch.items[].quote`) — this widget's estimate never leaves
        // the listing page. P2.2B additive: `unitLabel` (this widget's own
        // real-label resolution, so checkout never has to re-derive it) and
        // `guestCount` — both ephemeral, display/payload-only hand-offs; the
        // persisted, authoritative unit identity checkout/history read
        // afterward always comes from the real booking response instead.
        state: {
          listingId,
          holdBatch: data,
          unitLabel: resolveUnitDisplayLabel(selectedUnit),
          // Step L6.2B: lets checkout name the unit in its own domain
          // noun (Room type / Table / Departure / Vehicle) and show a
          // Nights row only for lodging.
          bookableUnitType: selectedUnit?.bookable_unit_type ?? null,
          // Step L6.3B: checkout labels an hourly stay by its date, hours and
          // duration (never nights); its values come from the hold itself.
          bookingMode: isHourlyMode
            ? BOOKING_MODES.HOURLY
            : BOOKING_MODES.NIGHTLY,
          // Step L6.2H3B: a departure's people count is its held quantity —
          // never a second, separate guest count.
          // A car rental and a departure have no separate guest count.
          guestCount: flowConfig.guests ? guestCount : null,
          departurePeopleKey: isDepartureListing ? departurePeopleKey : null,
          // Pass 6: lets checkout's generic order-summary row labels
          // (shared across every vertical) swap in Restaurant-appropriate
          // wording instead of the hotel-flavored "Room / unit type" /
          // "Guests" defaults — the same "never render hotel language for
          // a restaurant" rule the widget itself already follows.
          isRestaurantReservation: isRestaurantListing,
          // Sprint A: rides along the same way `unitLabel` already does —
          // display-only on checkout; the persisted, authoritative time a
          // customer sees afterward always comes from the real booking
          // response's own `start_time`/`end_time` snapshot, never this.
          // Pass 6: a Restaurant unit has no unit-level `time_slot_start`
          // of its own (same reasoning as VEHICLE) — its real value is
          // the customer's own chosen `reservationTime`, which
          // `formatTimeRange` (checkout's own generic "Time" row) already
          // renders correctly with no `timeSlotEnd`.
          timeSlotStart: isRestaurantListing
            ? reservationTime
            : (selectedUnit?.time_slot_start ?? null),
          timeSlotEnd: selectedUnit?.time_slot_end ?? null,
          // Sprint B: same display-only, ephemeral hand-off category as
          // `timeSlotStart`/`timeSlotEnd` above — the persisted,
          // authoritative pickup/return identity checkout/history read
          // afterward always comes from the real booking response's own
          // `start_time`/`end_time`/`pickup_location`/`return_location`.
          ...(isVehicleListing && {
            pickupTime,
            returnTime,
            rentalLocationLabel,
          }),
          // §5: the dishes and the subtotal the guest saw. Checkout sends
          // only ids and quantities; the server re-prices every dish.
          menuPreorder: isPreorderChosen ? menuPreorder.preorder : null,
          // Phase B5: the extras and the estimate the guest saw; checkout
          // sends only ids and quantities and the server re-prices them.
          extras: bookingExtras.hasSelection ? bookingExtras.selection : null,
        },
      });
    } catch (err) {
      // Phase 17 §Checkout Revalidation — the authoritative capacity
      // check happens server-side inside `reserveCapacity` (row-locked
      // against `availability_calendar`), so a customer whose calendar
      // went stale between page load and this click can genuinely lose
      // the race to another booking/manual block. Surfacing the specific
      // conflict codes (rather than the generic holdError) and refetching
      // the calendar keeps the disabled-dates picker honest immediately
      // afterward, instead of letting the customer retry into the same
      // wall.
      const isConflict =
        err?.code === 'AVAILABILITY_CONFLICT' || err?.code === 'BLACKOUT_DATE';
      const contractIssue = parseApiError(err)?.issues.find((issue) =>
        BOOKING_CONTRACT_ISSUES.has(issue.issue),
      );
      let message = t('pages.listingDetail.reservation.holdError');
      if (contractIssue) message = getIssueMessage(t, contractIssue);
      else if (isConflict) {
        message = t('pages.listingDetail.reservation.availabilityConflict');
      } else if (err?.code === 'EMAIL_NOT_VERIFIED') {
        message = getApiErrorSummary(t, err);
      } else if (err?.code === 'NOT_FOUND') {
        // The listing, or its company, stopped being public meanwhile.
        message = t('pages.listingDetail.reservation.listingUnavailable');
      }
      showToast(message, { variant: 'danger' });
      if (isConflict && isHourlyMode) {
        resetHourlySelection();
        refetchHourlySlots();
        return;
      }
      if (isConflict) {
        setDateRange({ start: null, end: null });
        refetchCalendar();
        refetchDayStatus();
      }
    }
  }

  if (!isPricingModelBookable(pricing)) {
    return (
      <Section spacing="none" className={styles.widget}>
        <p>{t('pages.listingDetail.reservation.pricingUnavailable')}</p>
      </Section>
    );
  }

  if (isUnitsPending) {
    return (
      <Section spacing="none">
        <Spinner label={t('pages.listingDetail.loading')} />
      </Section>
    );
  }

  if (isUnitsError) {
    return (
      <Section spacing="none">
        <ErrorState
          title={t('pages.listingDetail.errorTitle')}
          retryLabel={t('pages.listingDetail.retry')}
          onRetry={refetchUnits}
        />
      </Section>
    );
  }

  if (!units || units.length === 0) {
    return (
      <Section spacing="none" className={styles.widget}>
        <Inline gap="4" justify="space-between">
          {pricing && (
            <Money
              amountAmd={pricing.amount}
              locale={locale}
              suffix={pricingModelLabel}
              size="lg"
            />
          )}
          <p>{t('pages.listingDetail.reservation.noUnitsAvailable')}</p>
        </Inline>
      </Section>
    );
  }

  // P2.2B: real `unit_label` (never a bare "Type #N" ordinal when the
  // partner actually named the unit), with the unit's own known
  // `max_guests` appended — reuses the same `maxGuestsSummary` string the
  // partner-side BookableUnitsManager already shows for the identical
  // data, rather than inventing new copy for it.
  //
  // P2.2E: each option lets a customer compare units before picking one —
  // the name, then separate facts (UnitOptionContent): guests it sleeps,
  // its price in the canonical money display, and, once a stay is chosen,
  // its server-derived availability for it. Never fabricated: a price only
  // when this SPECIFIC unit has its own (`base_price_amount`, or its hourly
  // rate in hourly mode), and availability only from the stay snapshot —
  // never the unit's inventory size. The closed trigger shows the name only.
  const unitOptions = units.map((unit) => {
    const name = resolveUnitDisplayLabel(unit);
    const isHourlyOption =
      bookingMode === BOOKING_MODES.HOURLY && isHourlyRoom(unit);
    let price = null;
    if (isHourlyOption) {
      price = {
        amount: unit.hourly_price_amount,
        currency: unit.hourly_price_currency,
        suffix: t('partner.listingWizard.pricingModels.PER_HOUR'),
      };
    } else if (
      // Step L6.2H2B: no per-option price for a (free) restaurant reservation.
      !isRestaurantListing &&
      unit.base_price_amount !== undefined &&
      unit.base_price_amount !== null
    ) {
      // Step L6.2B: the basis this unit is actually billed on — none for a
      // model the server does not bill per unit (e.g. legacy PER_HOUR).
      const basis = resolveUnitPriceBasis(
        pricing?.pricing_model,
        unit.bookable_unit_type,
      );
      price = {
        amount: unit.base_price_amount,
        currency: unit.base_price_currency,
        suffix:
          basis === 'neutral'
            ? undefined
            : t(`partner.listingWizard.pricingModels.${pricing.pricing_model}`),
      };
    }
    const stayInfo = isHourlyMode ? null : unitsForStayById.get(unit.id);
    let availability = null;
    if (stayInfo?.availability_status_for_stay === 'SOLD_OUT') {
      availability = { soldOut: true };
    } else if (stayInfo?.remaining_count_for_stay != null) {
      availability = {
        soldOut: false,
        remaining: stayInfo.remaining_count_for_stay,
      };
    }
    return {
      value: unit.id,
      label: name,
      triggerLabel: name,
      content: (
        <UnitOptionContent
          name={name}
          maxGuests={unit.max_guests ?? null}
          price={price}
          availability={availability}
          locale={i18n.language}
        />
      ),
    };
  });

  // Sprint A: the "date chosen, now show real times" step — pulled out of
  // the JSX below purely to avoid nesting ternaries (a single real
  // departure needs no choice at all; otherwise it's load / real chips /
  // honest "nothing available", one state at a time, never combined into
  // one expression).
  function renderTimeSlotStep() {
    if (timeSlotUnits.length === 1) {
      return (
        <p>
          {t('pages.listingDetail.reservation.timeLabel')}:{' '}
          {formatTimeRange(
            timeSlotUnits[0].time_slot_start,
            timeSlotUnits[0].time_slot_end,
          )}
        </p>
      );
    }
    if (!dateRange.start) return null;
    if (isUnitsForDatePending) {
      return (
        <Spinner label={t('pages.listingDetail.reservation.loadingTimes')} />
      );
    }
    if (!hasAnySelectableTime) {
      return <p>{t('pages.listingDetail.reservation.noTimesForDate')}</p>;
    }
    return (
      <ChipGroup
        label={t('pages.listingDetail.reservation.timeLabel')}
        options={timeSlotOptions}
        selectedValue={selectedUnitId ? String(selectedUnitId) : undefined}
        onChange={(value) => handleSelectTimeSlot(value)}
      />
    );
  }

  const datePickerTexts = {
    today,
    minDate: today,
    maxDate: maxBookableDate,
    locale: i18n.language,
    previousMonthLabel: t('partner.listingWizard.datePicker.previousMonth'),
    nextMonthLabel: t('partner.listingWizard.datePicker.nextMonth'),
    placeholder: t('partner.listingWizard.datePicker.selectDate'),
  };

  // Sprint C-3: rendered in one of two positions below depending on
  // `isAccommodationListing` — dates FIRST for a Hotel stay (the brief's
  // own "select check-in -> select check-out -> ... -> select room"
  // order), unit-then-dates for every other range flow. A single shared
  // element since only one position ever renders it for a given listing.
  const dateRangePicker = (
    <DatePicker
      mode="range"
      label={t(
        isVehicleListing
          ? 'pages.listingDetail.reservation.pickupReturnDatesLabel'
          : 'pages.listingDetail.reservation.datesLabel',
      )}
      value={dateRange}
      onChange={isAccommodationListing ? handleChangeDateRange : setDateRange}
      disabledDates={disabledDates}
      // eslint-disable-next-line react/jsx-props-no-spreading -- one shared set of calendar texts/bounds
      {...datePickerTexts}
    />
  );

  // W-06: the option list is named in the flow's own words.
  const unitSelector = units.length > 1 && (
    <Select
      searchPlaceholder={selectTexts.searchPlaceholder}
      noOptionsMessage={selectTexts.noOptionsMessage}
      label={t(`pages.listingDetail.reservation.unitLabelByFlow.${flow}`)}
      options={unitOptions}
      value={selectedUnitId ?? ''}
      onChange={(value) => handleSelectUnit(value)}
      placeholder={t(
        `pages.listingDetail.reservation.unitPlaceholderByFlow.${flow}`,
      )}
    />
  );

  function renderStayFields() {
    return (
      <>
        {!isHourlyMode && dateRangePicker}
        {unitSelector}
        {bedConfigurationSummary && <p>{bedConfigurationSummary}</p>}
        {canBookHourly && (
          <StayModeSelector
            value={bookingMode}
            onChange={(mode) => handleChangeBookingMode(mode)}
          />
        )}
        {isHourlyMode && (
          <HourlyStayFields
            unit={selectedUnit}
            slots={hourlyAvailability?.slots ?? null}
            isLoadingSlots={Boolean(hourlyDate) && isHourlySlotsPending}
            date={hourlyDate}
            startHour={hourlyStartHour}
            endHour={hourlyEndHour}
            today={today}
            maxDate={maxBookableDate}
            locale={i18n.language}
            onChangeDate={(date) => {
              setHourlyDate(date);
              resetHourlySelection();
            }}
            onChangeStart={(hour) => {
              setHourlyStartHour(hour);
              setHourlyEndHour(null);
            }}
            onChangeEnd={setHourlyEndHour}
          />
        )}
        {isHourlyMode && hourlyRemaining === 0 && (
          <p role="status" className={styles.staySoldOut}>
            {t('pages.listingDetail.reservation.hourlySoldOut')}
          </p>
        )}
        {!isHourlyMode &&
          hasValidStayRange &&
          selectedUnit &&
          isStaySoldOut && (
            <p role="status" className={styles.staySoldOut}>
              {t('pages.listingDetail.reservation.staySoldOut')}
            </p>
          )}
      </>
    );
  }

  function renderDepartureFields() {
    if (isTimeSlotListing) {
      return (
        <>
          <DatePicker
            mode="single"
            label={t('pages.listingDetail.reservation.dateLabel')}
            value={dateRange.start}
            onChange={(date) => handleSelectDate(date)}
            // eslint-disable-next-line react/jsx-props-no-spreading -- one shared set of calendar texts/bounds
            {...datePickerTexts}
          />
          {renderTimeSlotStep()}
        </>
      );
    }
    return (
      <>
        {unitSelector}
        <DatePicker
          mode="single"
          label={t('pages.listingDetail.reservation.dateLabel')}
          value={dateRange.start}
          onChange={(date) => handleSelectDepartureDate(date)}
          disabledDates={disabledDates}
          // eslint-disable-next-line react/jsx-props-no-spreading -- one shared set of calendar texts/bounds
          {...datePickerTexts}
        />
      </>
    );
  }

  function renderFlowFields() {
    if (isAccommodationListing) return renderStayFields();
    if (isDepartureListing) return renderDepartureFields();
    if (isRestaurantListing) {
      return (
        <>
          {unitSelector}
          <div
            ref={preorderBlockRef}
            tabIndex={-1}
            className={styles.focusTarget}
          >
            <RestaurantReservationFields
              date={dateRange.start}
              onChangeDate={(date) => handleSelectRestaurantDate(date)}
              today={today}
              maxDate={maxBookableDate}
              times={reservationTimes}
              closesAfterMidnightAt={closesAfterMidnightAt}
              time={reservationTime}
              onChangeTime={setReservationTime}
              partySize={guestCount}
              onChangePartySize={(next) => handleChangeGuestCount(next)}
              menuPreorder={menuPreorder}
              withPreorder={withPreorder}
              onChangeWithPreorder={setWithPreorder}
              onOpenMenu={() => setIsMenuOpen(true)}
              priceLocale={locale}
            />
          </div>
        </>
      );
    }
    return (
      <>
        {unitSelector}
        {bedConfigurationSummary && <p>{bedConfigurationSummary}</p>}
        {dateRangePicker}
        {isVehicleListing && (
          <VehicleRentalFields
            locationLabel={rentalLocationLabel}
            dateRange={dateRange}
            pickupTime={pickupTime}
            returnTime={returnTime}
            onChangePickupTime={setPickupTime}
            onChangeReturnTime={setReturnTime}
            intervalIssue={rentalInterval.valid ? null : rentalInterval.reason}
          />
        )}
      </>
    );
  }

  const peopleLabel = t(`bookings.departurePeople.${departurePeopleKey}`);
  // A table is never counted (capacity = concurrent reservations); a
  // departure always shows its one people count — fixed at 1 when only one
  // place exists; rooms and cars only when more than one can be taken.
  const showsQuantity =
    flowConfig.quantity !== null &&
    Boolean(selectedUnit) &&
    (isDepartureListing || selectedUnit.capacity > 1);
  const showsGuests = flowConfig.guests === 'guests' && Boolean(selectedUnit);
  const summaryRows = isHourlyMode
    ? []
    : buildReservationSummaryRows(
        { flow, dateRange, quantity, peopleLabel },
        t,
      );
  const ctaLabel = t(
    resolveBookingCtaKey({
      flow,
      categorySlug,
      listingType,
      withPreorder: isPreorderChosen,
    }),
  );

  // One optional-selection step per listing: a restaurant's dishes, or
  // (Phase B5) every other listing's extras.
  const optionalTitle = t(
    isRestaurantListing
      ? 'pages.listingDetail.reservation.preorder.title'
      : 'pages.listingDetail.reservation.extras.title',
  );
  const optionalPicker = isRestaurantListing ? (
    <MenuPreorderPicker
      sections={menuPreorder.sections}
      quantities={menuPreorder.quantities}
      preorder={menuPreorder.preorder}
      locale={locale}
      onChangeQuantity={menuPreorder.setQuantity}
      onClear={menuPreorder.clear}
      onDone={() => closeMenu()}
      headingLevel={presentation === 'sheet' ? 4 : 3}
    />
  ) : (
    <ExtrasPicker
      sections={bookingExtras.sections}
      quantities={bookingExtras.quantities}
      selection={bookingExtras.selection}
      locale={locale}
      onChangeQuantity={bookingExtras.setQuantity}
      onClear={bookingExtras.clear}
      onDone={() => closeMenu()}
      headingLevel={presentation === 'sheet' ? 4 : 3}
      needsBookingDetails={hasPendingExtras}
    />
  );

  // Mobile: the menu is a step of the booking sheet, never a dialog on top
  // of it; "Back" returns to the untouched reservation form.
  if (isMenuStep) {
    return (
      <Section spacing="none" className={styles.widget}>
        <Stack gap="4">
          <div className={styles.stepHeader}>
            <Button variant="ghost" size="sm" onClick={() => closeMenu()}>
              {t('pages.listingDetail.reservation.preorder.back')}
            </Button>
          </div>
          <h3
            ref={menuStepHeadingRef}
            tabIndex={-1}
            className={styles.stepTitle}
          >
            {optionalTitle}
          </h3>
          {optionalPicker}
        </Stack>
      </Section>
    );
  }

  return (
    <Section spacing="none" className={styles.widget}>
      <Stack gap="4">
        {headlinePricing && (
          <Money
            amountAmd={headlinePricing.amount}
            locale={locale}
            suffix={pricingModelLabel}
            size="lg"
          />
        )}

        {renderFlowFields()}

        {showsQuantity && (
          <QuantityStepper
            label={
              isDepartureListing
                ? peopleLabel
                : t(
                    `pages.listingDetail.reservation.quantityByKind.${flowConfig.quantity}`,
                  )
            }
            value={quantity}
            min={1}
            max={quantityMax}
            disabled={isDepartureListing && quantityMax === 1}
            onChange={(next) => handleChangeQuantity(next)}
          />
        )}

        {showsGuests && (
          <QuantityStepper
            label={t('pages.listingDetail.reservation.guestsLabel')}
            value={guestCount}
            min={1}
            max={guestCountCeiling ?? undefined}
            helperText={
              allowedGuests !== null
                ? t('pages.listingDetail.reservation.guestsHint', {
                    max: allowedGuests,
                  })
                : undefined
            }
            onChange={(next) => handleChangeGuestCount(next)}
          />
        )}

        {showsExtras && (
          <div
            ref={preorderBlockRef}
            tabIndex={-1}
            className={styles.focusTarget}
          >
            <OptionalExtrasField
              extras={bookingExtras}
              needsBookingDetails={hasPendingExtras}
              onOpen={() => setIsMenuOpen(true)}
              priceLocale={locale}
            />
          </div>
        )}

        <ReservationSummary
          rows={summaryRows}
          estimatedTotal={estimatedTotal}
          isFreeReservation={isRestaurantListing}
          locale={locale}
        />

        {isZeroNightStay && (
          <p role="status" className={styles.staySoldOut}>
            {t('apiErrors.issues.zeroNightStay')}
          </p>
        )}
        {stayRuleIssue && (
          <p role="status" className={styles.staySoldOut}>
            {getIssueMessage(t, stayRuleIssue)}
          </p>
        )}

        <EmailVerificationNotice />

        <Stack gap="2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!canSubmit}
            loading={createHoldMutation.isPending}
            onClick={() => handleRequestToBook()}
          >
            {ctaLabel}
          </Button>
          <p className={styles.actionNote}>
            {t('pages.listingDetail.reservation.noChargeNote')}
          </p>
        </Stack>
      </Stack>

      {presentation === 'panel' &&
        (isRestaurantListing || bookingExtras.hasRequestable) && (
          <Modal
            isOpen={isMenuOpen}
            onClose={() => closeMenu()}
            title={optionalTitle}
            closeLabel={t('common.close')}
            size="md"
          >
            {optionalPicker}
          </Modal>
        )}
    </Section>
  );
}

ListingReservationWidget.propTypes = {
  listingId: PropTypes.number.isRequired,
  pricing: PropTypes.shape({
    amount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    currency: PropTypes.string,
    pricing_model: PropTypes.string,
    is_model_supported: PropTypes.bool,
  }),
  location: PropTypes.shape({
    city_name: PropTypes.string,
    country_name: PropTypes.string,
  }),
  selectedUnitId: PropTypes.number,
  onSelectUnit: PropTypes.func,
  dateRange: PropTypes.shape({
    start: PropTypes.string,
    end: PropTypes.string,
  }),
  onChangeDateRange: PropTypes.func,
  listingType: PropTypes.string,
  categorySlug: PropTypes.string,
  menus: menusShape,
  // Phase B5: the public catalog's sections (`GET /listings/:id/catalog`).
  // eslint-disable-next-line react/forbid-prop-types
  catalogSections: PropTypes.arrayOf(PropTypes.object),
  weeklyHours: weeklyHoursShape,
  presentation: PropTypes.oneOf(['panel', 'sheet']),
  bookingRules: PropTypes.shape({
    minimum_stay_nights: PropTypes.number,
    maximum_stay_nights: PropTypes.number,
    advance_booking_min_hours: PropTypes.number,
    advance_booking_max_days: PropTypes.number,
  }),
};
