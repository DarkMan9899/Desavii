/**
 * BookingCheckoutPageContent — `/:locale/booking/checkout`. Converts an
 * active reservation hold (created by `ListingReservationWidget`,
 * carried here via router `state` — no server-side "cart" concept
 * exists, `POST /booking-holds`'s own response has everything this page
 * needs) into a real `PENDING_VENDOR` booking via `POST /bookings`.
 *
 * The router state lives in the browser's history entry, so a same-tab
 * refresh or back/forward keeps it. A new tab or a typed URL has none — a
 * legitimate, honest empty state (`noActiveHold`), not an error, since the
 * hold itself may still be valid server-side; the customer simply needs to
 * re-select dates from the listing page to resume.
 *
 * Step L6.2H4: the total is the hold's SERVER quote (`useCheckoutQuote`),
 * never the reservation widget's browser estimate, and booking sends it
 * back as the accepted quote. If the price changed meanwhile, the server
 * refuses with `PRICE_CHANGED`: the hold stays, the page shows the previous
 * and new totals, and booking stays disabled until the customer explicitly
 * accepts the new price — it never resubmits on its own.
 *
 * The countdown is a client-side re-render of the same `expires_at` the
 * server already returned — never trusted as the source of truth for
 * whether the hold is still valid; the authoritative check happens
 * server-side inside `POST /bookings`, which fails plainly (a normal,
 * surfaced error) if the hold already expired.
 *
 * 2026 public-frontend audit: visual pass only — every hook, mutation,
 * conditional, and handler above is unchanged. The bare `PageHeader` +
 * plain-text order summary is replaced with a compact breadcrumb, a
 * calm (not editorial-hero) heading — a transactional page should stay
 * quiet, not decorative — an urgency-aware countdown badge, and a sticky
 * listing-card-language summary card reusing the listing's own
 * cover photo/`DestinationArt` fallback. This page deliberately never
 * collects payment (`PAYMENTS_ENABLED=false`; the flow here creates a
 * `PENDING_VENDOR` request, not a charge), so there's no payment-status
 * messaging to add — nothing was invented to fill that gap.
 *
 * Pass 8 (Multi-Currency / CBA FX Pricing) — this is the documented "FX
 * freeze point" (brief §27): an AMD summary total renders through `<Money>`
 * (a LIVE conversion, so it may still move if the customer switches
 * currency before submitting), but `onSubmit` sends the customer's
 * current `currency` as `displayCurrencyCode` — the server resolves and
 * permanently snapshots the FX rate at that exact moment
 * (`bookingService.js#resolveDisplayFxSnapshot`), never a client-supplied
 * rate. After that, the booking's own stored snapshot is what every later
 * view shows, never a fresh live conversion (see
 * `resolveBookingDisplayAmount.js`).
 *
 * Restaurant pre-order (docs/BOOKING_WIDGET_REBUILD.md §5): the dishes
 * chosen on the listing ride along with the hold (`useCheckoutPreorder`).
 * They are shown in the summary with their subtotal and "paid at the
 * restaurant"; a dish that is no longer offered is taken out (the guest is
 * told which) and a changed dish price must be accepted explicitly — the
 * held table is never lost to either.
 */

import { useEffect, useRef, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { Input, Textarea } from '@desavii/ui/components/form-controls';
import { Button, Card } from '@desavii/ui/components/primitives';
import { Alert, EmptyState } from '@desavii/ui/components/feedback-overlays';
import { Breadcrumbs } from '@desavii/ui/components/navigation';
import { Stack } from '@desavii/ui/components/layout';
import RouterLink from '../../../../components/RouterLink.jsx';
import DestinationArt from '../../../../components/DestinationArt/DestinationArt.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { useCurrency } from '../../../../contexts/CurrencyContext.jsx';
import useNoIndex from '../../../../seo/useNoIndex.js';
import { formatTimeRange } from '../../../../utils/formatTimeRange.js';
import { isHourlyItem, hourlyStayRows } from '../../utils/hourlyStayRows.js';
import { useListingQuery } from '../../../listings/queries/useListingQuery.js';
import getLocalizedTranslation from '../../../listings/utils/getLocalizedTranslation.js';
import { isAccommodationUnitType } from '../../../listings/utils/accommodationDateSemantics.js';
import { SMALLINT_UNSIGNED_MAX } from '../../../availability/index.js';
import { resolveUnitNounKey } from '../../utils/resolveUnitNounKey.js';
import { useCreateBookingMutation } from '../../mutations/useCreateBookingMutation.js';
import { useReleaseBookingHoldMutation } from '../../mutations/useReleaseBookingHoldMutation.js';
import { useCheckoutQuote } from '../../hooks/useCheckoutQuote.js';
import useCheckoutPreorder from '../../hooks/useCheckoutPreorder.js';
import useCheckoutExtras from '../../hooks/useCheckoutExtras.js';
import { formatExtraLineDetail } from '../../../listings/utils/listingCatalog.js';
import MenuPreorderSummary from '../MenuPreorderSummary/MenuPreorderSummary.jsx';
import { toAcceptedQuoteFields } from '../../utils/bookingQuote.js';
import PriceInCurrency from '../../../../components/Money/PriceInCurrency.jsx';
import styles from './BookingCheckoutPageContent.module.scss';

const URGENT_THRESHOLD_MS = 2 * 60_000;

function useRemainingMs(expiresAt) {
  const [remainingMs, setRemainingMs] = useState(() =>
    expiresAt ? new Date(expiresAt).getTime() - Date.now() : 0,
  );

  useEffect(() => {
    if (!expiresAt) return undefined;
    const interval = setInterval(() => {
      setRemainingMs(new Date(expiresAt).getTime() - Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  return Math.max(0, remainingMs);
}

export default function BookingCheckoutPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { currency: displayCurrency } = useCurrency();
  useNoIndex();

  const [bookingConflict, setBookingConflict] = useState(false);

  const holdState = location.state;
  const listingId = holdState?.listingId;
  const holdItem = holdState?.holdBatch?.items?.[0];
  const holdIds = holdItem?.hold_ids ?? [];
  const expiresAt = holdState?.holdBatch?.expires_at;
  const {
    acceptedQuote,
    changedQuote,
    handleBookingError,
    acceptChangedQuote,
  } = useCheckoutQuote(holdState);
  const {
    preorder,
    changedPreorder,
    removedTitles,
    payloadFields: preorderFields,
    handlePreorderError,
    acceptChangedPreorder,
    removePreorder,
  } = useCheckoutPreorder(holdState);
  // Phase B5: a non-restaurant listing's optional extras, handled the same way.
  const {
    selection: extras,
    changedSelection: changedExtras,
    removedTitles: removedExtraTitles,
    payloadFields: extrasFields,
    handleError: handleExtrasError,
    acceptChanged: acceptChangedExtras,
    remove: removeExtras,
  } = useCheckoutExtras(holdState);
  const extrasNoticeRef = useRef(null);
  useEffect(() => {
    if (changedExtras || removedExtraTitles.length > 0) {
      extrasNoticeRef.current?.focus();
    }
  }, [changedExtras, removedExtraTitles]);
  const priceChangedRef = useRef(null);
  const preorderNoticeRef = useRef(null);
  // Step L6.2H4: a changed price moves focus to its warning, so keyboard
  // and screen-reader users land on it (and its accept action) at once.
  useEffect(() => {
    if (changedQuote) priceChangedRef.current?.focus();
  }, [changedQuote]);
  // The same for a changed or shortened pre-order.
  useEffect(() => {
    if (changedPreorder || removedTitles.length > 0) {
      preorderNoticeRef.current?.focus();
    }
  }, [changedPreorder, removedTitles]);
  // P2.2B: `ListingReservationWidget`'s own real-label resolution and the
  // customer's entered guest count, both carried through router state —
  // ephemeral, display/payload-only hand-offs (the persisted, authoritative
  // unit identity a customer sees afterward always comes from the real
  // booking response, not this hand-off).
  const unitLabel = holdState?.unitLabel;
  const guestCount = holdState?.guestCount;
  // Pass 6 (Restaurant vertical): same ephemeral, display-only hand-off
  // category as `unitLabel`/`guestCount` above — swaps this generic
  // summary's "Room / unit type" / "Guests" row labels for Restaurant-
  // appropriate wording, so the final confirmation step never re-shows
  // the hotel language the reservation widget itself already avoids.
  const isRestaurantReservation = Boolean(holdState?.isRestaurantReservation);
  // Step L6.2H3B: a departure's held quantity is its people count, named by
  // category (Travelers / Visitors / Participants) — the only count shown.
  const departurePeopleKey = holdState?.departurePeopleKey ?? null;
  // Step L6.2B: same hand-off category — names the unit in its own domain
  // noun, and only a lodging unit has nights.
  const bookableUnitType = holdState?.bookableUnitType;
  // Sprint A (Time-Aware Booking Foundation): rides along the same way
  // `unitLabel` already does — display-only here; the customer/partner/
  // admin's own later view of this booking always reads the real,
  // persisted `start_time`/`end_time` snapshot instead (never this).
  const timeRange = formatTimeRange(
    holdState?.timeSlotStart,
    holdState?.timeSlotEnd,
  );
  // Sprint B (Car Rental Pickup/Return Interval): same ephemeral,
  // display-only hand-off category as `unitLabel`/`timeRange` above — the
  // authoritative pickup/return identity a customer sees afterward always
  // comes from the real booking response's own persisted fields.
  const isVehicleRental = Boolean(
    holdState?.pickupTime && holdState?.returnTime,
  );
  const rentalLocationLabel = holdState?.rentalLocationLabel;
  // Step L6.3B: an hourly stay is read from the hold itself (its mode,
  // date and hours) — it has no nights.
  const isHourlyStay = isHourlyItem(holdItem);
  const nights =
    !isHourlyStay &&
    isAccommodationUnitType(bookableUnitType) &&
    holdItem?.date_from &&
    holdItem?.date_to
      ? Math.round(
          (new Date(holdItem.date_to) - new Date(holdItem.date_from)) /
            86_400_000,
        )
      : null;

  const remainingMs = useRemainingMs(expiresAt);
  const isExpired = Boolean(expiresAt) && remainingMs <= 0;

  const { data: listing } = useListingQuery(listingId);
  const translation = listing
    ? getLocalizedTranslation(listing.translations, locale)
    : null;
  const coverImageUrl =
    listing?.media?.find((item) => item.is_cover)?.thumbnail_url ??
    listing?.media?.[0]?.thumbnail_url;

  const createBookingMutation = useCreateBookingMutation();
  const releaseHoldMutation = useReleaseBookingHoldMutation();

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({
    defaultValues: {
      fullName: user
        ? `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim()
        : '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      notes: '',
      // Step L6.2H2B: a restaurant's party size stays editable here — the
      // booking request is the one authoritative value (it affects neither
      // price nor inventory, so nothing on the hold depends on it).
      partySize: guestCount ?? 1,
    },
  });
  const partySize = watch('partySize');
  const summaryGuestCount = isRestaurantReservation ? partySize : guestCount;

  if (!holdState || !holdItem) {
    // P2.2E: this honest "no active hold" state (see this file's own
    // header comment) previously only offered "Browse listings" — no
    // path back to a booking that may have just succeeded (e.g. the
    // customer refreshed right after submitting). `EmptyState` only
    // supports one action, so a second, smaller action is composed
    // alongside it rather than changing that shared primitive.
    return (
      <Stack gap="3" align="center">
        <EmptyState
          title={t('bookings.checkout.noActiveHold.title')}
          description={t('bookings.checkout.noActiveHold.description')}
          actionLabel={t('bookings.checkout.noActiveHold.action')}
          onAction={() => navigate(`/${locale}`)}
        />
        {user && (
          <Button
            variant="ghost"
            onClick={() => navigate(`/${locale}/account/bookings`)}
          >
            {t('bookings.checkout.noActiveHold.viewBookingsAction')}
          </Button>
        )}
      </Stack>
    );
  }

  async function onSubmit(values) {
    if (!acceptedQuote || changedQuote) return;
    try {
      const { data } = await createBookingMutation.mutateAsync({
        items: [
          {
            holdIds,
            guests: [],
            // Omitted (never null) when there is no guest count to send —
            // e.g. a departure, whose people count is its held quantity.
            guestCount: isRestaurantReservation
              ? Number(values.partySize)
              : (guestCount ?? undefined),
            // Step L6.2H4: the server quote the customer is accepting.
            ...toAcceptedQuoteFields(acceptedQuote),
            // §5: dish ids, quantities and the subtotal the guest saw.
            ...preorderFields,
            // Phase B5: extra ids, quantities and the estimate the guest saw.
            ...extrasFields,
          },
        ],
        // Phase B5: the language the extras were read in (their snapshot).
        locale,
        guestContactSnapshot: {
          fullName: values.fullName,
          email: values.email,
          phone: values.phone || undefined,
        },
        customerNotes: values.notes || undefined,
        // Pass 8 — the FX freeze point (see this file's own header
        // comment): the server resolves/snapshots the real rate itself,
        // this is only the customer's currency CHOICE, never a rate.
        displayCurrencyCode: displayCurrency,
      });
      showToast(t('bookings.checkout.successToast'), { variant: 'success' });
      navigate(`/${locale}/account/bookings/${data.id}`);
    } catch (err) {
      // Phase 17 §Checkout Revalidation (CRITICAL) — `POST /bookings` only
      // ever re-checks that the holds are still active
      // (`AvailabilityService#consumeHold`); it never re-decrements
      // capacity, since that already happened atomically at
      // hold-creation time. A hold going stale between this page loading
      // and submit (expired, or released/consumed by a concurrent
      // action) is exactly the "phone reservation while a customer is
      // checking out" scenario — surfaced here as a blocking, specific
      // conflict state (not just a toast) so the customer can't retry
      // into the same wall.
      if (handleBookingError(err)) return;
      if (handlePreorderError(err)) return;
      if (handleExtrasError(err)) return;
      if (err?.code === 'HOLD_EXPIRED') {
        setBookingConflict(true);
      } else if (err?.code === 'NOT_FOUND') {
        // The listing, or its company, stopped being public meanwhile.
        showToast(t('bookings.checkout.listingUnavailable'), {
          variant: 'danger',
        });
      } else {
        showToast(t('bookings.checkout.submitError'), { variant: 'danger' });
      }
    }
  }

  async function handleCancelHold() {
    try {
      await releaseHoldMutation.mutateAsync(holdIds);
    } finally {
      navigate(listingId ? `/${locale}/listings/${listingId}` : `/${locale}`);
    }
  }

  const minutes = Math.floor(remainingMs / 60_000);
  const seconds = Math.floor((remainingMs % 60_000) / 1000)
    .toString()
    .padStart(2, '0');
  const isBlocked = bookingConflict || isExpired;
  const canSubmit =
    !isBlocked &&
    Boolean(acceptedQuote) &&
    !changedQuote &&
    !changedPreorder &&
    !changedExtras;
  const toExtrasSummaryLines = (lines) =>
    lines.map((line) => ({
      key: line.catalogItemId,
      title: line.title,
      quantity: line.quantity,
      lineTotalAmount: line.lineTotalAmount,
      detail: formatExtraLineDetail(t, line),
    }));
  const toSummaryLines = (lines) =>
    lines.map((line) => ({
      key: line.menuItemId,
      title: line.title,
      quantity: line.quantity,
      lineTotalAmount: line.lineTotalAmount,
    }));
  const isUrgent =
    !isBlocked && remainingMs > 0 && remainingMs <= URGENT_THRESHOLD_MS;

  const breadcrumbItems = [
    { label: t('nav.home'), href: `/${locale}` },
    {
      label: t('bookings.checkout.heading'),
      href: `/${locale}/booking/checkout`,
    },
  ];

  return (
    <div className={styles.page}>
      <Breadcrumbs
        items={breadcrumbItems}
        linkComponent={RouterLink}
        className={styles.breadcrumbs}
      />
      <h1 className={styles.title}>{t('bookings.checkout.heading')}</h1>

      <div className={styles.layout}>
        <div className={styles.main}>
          {isBlocked && (
            <Alert variant="danger">
              {t(
                bookingConflict
                  ? 'bookings.checkout.conflictError'
                  : 'bookings.checkout.holdExpired',
              )}
            </Alert>
          )}
          {!isBlocked && (
            <div
              className={[
                styles.countdownBadge,
                isUrgent && styles['countdownBadge--urgent'],
              ]
                .filter(Boolean)
                .join(' ')}
              aria-live="polite"
            >
              <Clock size={16} aria-hidden="true" />
              {t('bookings.checkout.holdExpiresIn', { minutes, seconds })}
            </div>
          )}
          {!isBlocked && changedQuote && (
            <div
              ref={priceChangedRef}
              tabIndex={-1}
              className={styles.priceChanged}
            >
              <Alert
                variant="warning"
                title={t('bookings.checkout.priceChanged.title')}
              >
                <Stack gap="3">
                  <p>{t('bookings.checkout.priceChanged.description')}</p>
                  <dl className={styles.priceChangedList}>
                    <div className={styles.summaryRow}>
                      <dt>
                        {t('bookings.checkout.priceChanged.previousTotal')}
                      </dt>
                      <dd>
                        <PriceInCurrency
                          amount={acceptedQuote.total_amount}
                          currency={acceptedQuote.currency}
                          locale={locale}
                          size="sm"
                        />
                      </dd>
                    </div>
                    <div className={styles.summaryRow}>
                      <dt>{t('bookings.checkout.priceChanged.newTotal')}</dt>
                      <dd>
                        <PriceInCurrency
                          amount={changedQuote.total_amount}
                          currency={changedQuote.currency}
                          locale={locale}
                          size="sm"
                        />
                      </dd>
                    </div>
                  </dl>
                  <div>
                    <Button variant="primary" onClick={acceptChangedQuote}>
                      {t('bookings.checkout.priceChanged.accept')}
                    </Button>
                  </div>
                </Stack>
              </Alert>
            </div>
          )}
          {!isBlocked && (changedPreorder || removedTitles.length > 0) && (
            <div
              ref={preorderNoticeRef}
              tabIndex={-1}
              className={styles.priceChanged}
            >
              {changedPreorder ? (
                <Alert
                  variant="warning"
                  title={t('bookings.checkout.menuPreorder.priceChangedTitle')}
                >
                  <Stack gap="3">
                    <p>
                      {t('bookings.checkout.menuPreorder.priceChangedBody')}
                    </p>
                    <MenuPreorderSummary
                      lines={toSummaryLines(changedPreorder.lines)}
                      subtotalAmount={changedPreorder.subtotalAmount}
                      currency={changedPreorder.currency}
                      locale={locale}
                      headingLevel={3}
                    />
                    <div className={styles.preorderActions}>
                      <Button variant="primary" onClick={acceptChangedPreorder}>
                        {t('bookings.checkout.menuPreorder.acceptNewPrices')}
                      </Button>
                      <Button variant="ghost" onClick={removePreorder}>
                        {t('bookings.checkout.menuPreorder.tableOnly')}
                      </Button>
                    </div>
                  </Stack>
                </Alert>
              ) : (
                <Alert variant="warning">
                  {t('bookings.checkout.menuPreorder.dishesRemoved', {
                    count: removedTitles.length,
                    dishes: removedTitles.join(', '),
                  })}
                </Alert>
              )}
            </div>
          )}
          {!isBlocked && (changedExtras || removedExtraTitles.length > 0) && (
            <div
              ref={extrasNoticeRef}
              tabIndex={-1}
              className={styles.priceChanged}
            >
              {changedExtras ? (
                <Alert
                  variant="warning"
                  title={t('bookings.checkout.extras.priceChangedTitle')}
                >
                  <Stack gap="3">
                    <p>{t('bookings.checkout.extras.priceChangedBody')}</p>
                    <MenuPreorderSummary
                      lines={toExtrasSummaryLines(changedExtras.lines)}
                      subtotalAmount={changedExtras.subtotalAmount}
                      currency={changedExtras.currency}
                      locale={locale}
                      heading={t('bookings.extras.heading')}
                      subtotalLabel={t('bookings.extras.subtotal')}
                      headingLevel={3}
                      payNote={t('bookings.extras.payAtVenue')}
                    />
                    <div className={styles.preorderActions}>
                      <Button variant="primary" onClick={acceptChangedExtras}>
                        {t('bookings.checkout.extras.acceptNewPrices')}
                      </Button>
                      <Button variant="ghost" onClick={removeExtras}>
                        {t('bookings.checkout.extras.withoutExtras')}
                      </Button>
                    </div>
                  </Stack>
                </Alert>
              ) : (
                <Alert variant="warning">
                  {t('bookings.checkout.extras.removed', {
                    count: removedExtraTitles.length,
                    items: removedExtraTitles.join(', '),
                  })}
                </Alert>
              )}
            </div>
          )}
          {!isBlocked && !acceptedQuote && (
            <Alert variant="warning">
              {t('bookings.checkout.quoteUnavailable')}
            </Alert>
          )}

          <Card
            as="form"
            padding="lg"
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            elevated
            className={styles.formCard}
          >
            <Stack gap="4">
              <h2 className={styles.formHeading}>
                {t('bookings.checkout.guestContact.heading')}
              </h2>
              <Controller
                name="fullName"
                control={control}
                rules={{
                  required: t(
                    'bookings.checkout.guestContact.fullNameRequired',
                  ),
                }}
                render={({ field }) => (
                  <Input
                    label={t('bookings.checkout.guestContact.fullNameLabel')}
                    required
                    error={errors.fullName?.message}
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    {...field}
                  />
                )}
              />
              <Controller
                name="email"
                control={control}
                rules={{
                  required: t('bookings.checkout.guestContact.emailRequired'),
                  pattern: {
                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    message: t('bookings.checkout.guestContact.emailInvalid'),
                  },
                }}
                render={({ field }) => (
                  <Input
                    type="email"
                    label={t('bookings.checkout.guestContact.emailLabel')}
                    required
                    error={errors.email?.message}
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    {...field}
                  />
                )}
              />
              <Controller
                name="phone"
                control={control}
                render={({ field }) => (
                  <Input
                    type="tel"
                    label={t('bookings.checkout.guestContact.phoneLabel')}
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    {...field}
                  />
                )}
              />
              {isRestaurantReservation && (
                <Controller
                  name="partySize"
                  control={control}
                  rules={{
                    required: t('bookings.checkout.partySizeRequired'),
                    validate: (value) => {
                      const size = Number(value);
                      return (
                        (Number.isInteger(size) &&
                          size >= 1 &&
                          size <= SMALLINT_UNSIGNED_MAX) ||
                        t('bookings.checkout.partySizeInvalid')
                      );
                    },
                  }}
                  render={({ field }) => (
                    <Input
                      type="number"
                      min={1}
                      max={SMALLINT_UNSIGNED_MAX}
                      step={1}
                      label={t('bookings.checkout.summary.partySize')}
                      required
                      error={errors.partySize?.message}
                      // eslint-disable-next-line react/jsx-props-no-spreading
                      {...field}
                    />
                  )}
                />
              )}
              <Controller
                name="notes"
                control={control}
                render={({ field }) => (
                  <Textarea
                    label={t('bookings.checkout.notesLabel')}
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    {...field}
                  />
                )}
              />

              <Button
                type="submit"
                variant="primary"
                disabled={!canSubmit}
                loading={createBookingMutation.isPending}
              >
                {t('bookings.checkout.confirmAction')}
              </Button>
            </Stack>
          </Card>

          <Button
            variant="ghost"
            onClick={() => handleCancelHold()}
            loading={releaseHoldMutation.isPending}
          >
            {t('bookings.checkout.cancelHoldAction')}
          </Button>
        </div>

        <aside className={styles.summaryColumn}>
          <Card as="div" padding="none" elevated className={styles.summaryCard}>
            <div className={styles.summaryMedia}>
              {coverImageUrl ? (
                <img
                  src={coverImageUrl}
                  alt=""
                  className={styles.summaryImage}
                  loading="lazy"
                />
              ) : (
                <DestinationArt
                  seed={listingId ?? 'checkout'}
                  className={styles.summaryArt}
                />
              )}
            </div>
            <div className={styles.summaryBody}>
              <h2 className={styles.summaryTitle}>
                {t('bookings.checkout.summary.heading')}
              </h2>
              {translation && (
                <p className={styles.summaryListingTitle}>
                  {translation.title ?? listing.slug}
                </p>
              )}
              <dl className={styles.summaryList}>
                {unitLabel && (
                  <div className={styles.summaryRow}>
                    <dt>
                      {t(
                        resolveUnitNounKey(
                          bookableUnitType,
                          isRestaurantReservation
                            ? 'bookings.checkout.summary.tableLabel'
                            : 'bookings.checkout.summary.roomType',
                        ),
                      )}
                    </dt>
                    <dd>{unitLabel}</dd>
                  </div>
                )}
                {isHourlyStay &&
                  hourlyStayRows(t, holdItem, {
                    includeRoomsAndGuests: false,
                  }).map((row) => (
                    <div key={row.key} className={styles.summaryRow}>
                      <dt>{row.label}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ))}
                {!isHourlyStay && isVehicleRental && (
                  <>
                    <div className={styles.summaryRow}>
                      <dt>{t('bookings.checkout.summary.pickup')}</dt>
                      <dd>
                        {[
                          rentalLocationLabel,
                          holdItem.date_from,
                          holdState.pickupTime,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </div>
                    <div className={styles.summaryRow}>
                      <dt>{t('bookings.checkout.summary.return')}</dt>
                      <dd>
                        {[
                          rentalLocationLabel,
                          holdItem.date_to,
                          holdState.returnTime,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </div>
                  </>
                )}
                {!isHourlyStay && !isVehicleRental && (
                  <>
                    <div className={styles.summaryRow}>
                      <dt>{t('bookings.checkout.summary.dates')}</dt>
                      <dd>
                        {holdItem.date_from === holdItem.date_to
                          ? holdItem.date_from
                          : `${holdItem.date_from} – ${holdItem.date_to}`}
                      </dd>
                    </div>
                    {timeRange && (
                      <div className={styles.summaryRow}>
                        <dt>{t('bookings.checkout.summary.time')}</dt>
                        <dd>{timeRange}</dd>
                      </div>
                    )}
                    {/* Step L6.2B: nights exist only for a lodging unit
                        (`nights` is null otherwise) — never "Nights: 0"
                        for a departure, a table or a visit. */}
                    {nights !== null && (
                      <div className={styles.summaryRow}>
                        <dt>{t('bookings.checkout.summary.nights')}</dt>
                        <dd>{nights}</dd>
                      </div>
                    )}
                  </>
                )}
                {departurePeopleKey && (
                  <div className={styles.summaryRow}>
                    <dt>
                      {t(`bookings.departurePeople.${departurePeopleKey}`)}
                    </dt>
                    <dd>{holdItem.quantity}</dd>
                  </div>
                )}
                {!departurePeopleKey &&
                  (holdItem.quantity > 1 || isHourlyStay) && (
                    <div className={styles.summaryRow}>
                      <dt>{t('bookings.checkout.summary.quantity')}</dt>
                      <dd>{holdItem.quantity}</dd>
                    </div>
                  )}
                {summaryGuestCount && (
                  <div className={styles.summaryRow}>
                    <dt>
                      {t(
                        isRestaurantReservation
                          ? 'bookings.checkout.summary.partySize'
                          : 'bookings.checkout.summary.guests',
                      )}
                    </dt>
                    <dd>{summaryGuestCount}</dd>
                  </div>
                )}
              </dl>
              {preorder?.subtotalAmount && (
                <Stack gap="2">
                  <MenuPreorderSummary
                    lines={toSummaryLines(preorder.lines)}
                    subtotalAmount={preorder.subtotalAmount}
                    currency={preorder.currency}
                    locale={locale}
                    headingLevel={3}
                  />
                  {!changedPreorder && (
                    <Button variant="ghost" size="sm" onClick={removePreorder}>
                      {t('bookings.checkout.menuPreorder.remove')}
                    </Button>
                  )}
                </Stack>
              )}
              {extras?.subtotalAmount && (
                <Stack gap="2">
                  <MenuPreorderSummary
                    lines={toExtrasSummaryLines(extras.lines)}
                    subtotalAmount={extras.subtotalAmount}
                    currency={extras.currency}
                    locale={locale}
                    heading={t('bookings.extras.heading')}
                    subtotalLabel={t('bookings.extras.subtotal')}
                    headingLevel={3}
                    payNote={t('bookings.extras.payAtVenue')}
                  />
                  {!changedExtras && (
                    <Button variant="ghost" size="sm" onClick={removeExtras}>
                      {t('bookings.checkout.extras.remove')}
                    </Button>
                  )}
                </Stack>
              )}
              {/* Step L6.2H2B: a restaurant reservation is free — the
                  summary says so instead of showing a monetary total. */}
              {isRestaurantReservation ? (
                <p className={styles.freeReservation}>
                  {t('bookings.freeReservation.label')}
                </p>
              ) : (
                <div className={styles.summaryTotalRow}>
                  <strong>{t('bookings.checkout.summary.total')}</strong>
                  {acceptedQuote ? (
                    <PriceInCurrency
                      amount={acceptedQuote.total_amount}
                      currency={acceptedQuote.currency}
                      locale={locale}
                    />
                  ) : (
                    <span>{t('bookings.checkout.summary.unavailable')}</span>
                  )}
                </div>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
