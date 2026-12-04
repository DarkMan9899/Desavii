/**
 * PartnerBookingDetailContent — `/:locale/partner/bookings/:id` (Partner
 * Dashboard). NOT a reuse of the customer-facing `BookingDetailPageContent`
 * — the action set differs (Confirm/Reject for `PENDING_VENDOR`, Cancel
 * for `CONFIRMED`, vs. the customer's Cancel-only), and this view adds a
 * timeline derived from the booking's own lifecycle timestamps
 * (`requested_at`/`confirmed_at`/`rejected_at`/`cancelled_at`/
 * `completed_at` — already returned by `GET /bookings/:id`, no new
 * endpoint or fake data). Field layout/404-vs-retryable-error split
 * otherwise mirrors that component's established pattern.
 *
 * Confirm/Reject/Cancel all reuse the same confirm-then-mutate-then-toast
 * shape `BookingDetailPageContent`'s own Cancel action already
 * established. Reject, like the customer Cancel flow, doesn't collect a
 * reason through a new form — `ConfirmContext` is a plain yes/no dialog,
 * and building a reason-capturing variant is out of this phase's scope.
 *
 * Booking summary/items/contact, notes, and the timeline each sit in
 * their own shared `Card` panel (Phase 10 redesign), matching the
 * customer-facing `BookingDetailPageContent`'s same treatment — this
 * page previously rendered them as bare, unstyled `Stack`s.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { Section, Stack, Inline } from '@desavii/ui/components/layout';
import {
  Spinner,
  ErrorState,
  EmptyState,
} from '@desavii/ui/components/feedback-overlays';
import { Button, Card } from '@desavii/ui/components/primitives';
import { createDateFormatter } from '@desavii/ui/utils/dateFormat';
import PageHeader from '../../../../components/PageHeader/PageHeader.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../../contexts/ConfirmContext.jsx';
import {
  useBookingQuery,
  useConfirmBookingMutation,
  useRejectBookingMutation,
  useCancelBookingMutation,
  useCompleteBookingMutation,
  useMarkNoShowMutation,
  BookingStatusBadge,
  BookingTotal,
  resolvePartySize,
  BookingItemMenuPreorder,
  BookingItemExtras,
} from '../../../bookings/index.js';
import { useCreateConversationMutation } from '../../../messaging/index.js';
import { BookingPaymentSection } from '../../../payments/index.js';
import { computeNights } from '../../../bookings/utils/computeNights.js';
import {
  isHourlyItem,
  hourlyStayRows,
} from '../../../bookings/utils/hourlyStayRows.js';
import {
  resolveDeparturePeopleKey,
  resolveDeparturePeopleCount,
} from '../../../../utils/departurePeople.js';
import { resolveUnitNounKey } from '../../../bookings/utils/resolveUnitNounKey.js';
import { formatTimeRange } from '../../../../utils/formatTimeRange.js';

const CANCELLABLE_STATUSES = ['CONFIRMED'];
const TIMELINE_FIELDS = [
  { field: 'requested_at', labelKey: 'requested' },
  { field: 'confirmed_at', labelKey: 'confirmed' },
  { field: 'rejected_at', labelKey: 'rejected' },
  { field: 'cancelled_at', labelKey: 'cancelled' },
  { field: 'completed_at', labelKey: 'completed' },
];

export default function PartnerBookingDetailContent({
  // Sprint F (Manager Workspace): reused unmodified for
  // `/manager/bookings/:id` — `basePath` redirects every internal link
  // (breadcrumbs, not-found back-link) to `/manager/...` instead of
  // `/partner/...`, and `readOnly` hides Confirm/Reject/Cancel/Complete/
  // No-show (Manager gets booking VISIBILITY only, spec §17 — those
  // mutations stay owner/admin-only server-side regardless, this just
  // avoids offering a button that would always 403). Defaults preserve
  // the existing Partner route's exact behavior.
  basePath = 'partner',
  readOnly = false,
} = {}) {
  const { t, i18n } = useTranslation();
  const { locale, id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const bookingId = Number(id);

  const {
    data: booking,
    isPending,
    isError,
    error,
    refetch,
  } = useBookingQuery(bookingId);
  const confirmMutation = useConfirmBookingMutation(bookingId);
  const rejectMutation = useRejectBookingMutation(bookingId);
  const cancelMutation = useCancelBookingMutation(bookingId);
  const completeMutation = useCompleteBookingMutation(bookingId);
  const noShowMutation = useMarkNoShowMutation(bookingId);
  const createConversationMutation = useCreateConversationMutation();

  if (isPending) {
    return (
      <Section aria-label={t('partner.bookings.detail.loading')}>
        <Spinner label={t('partner.bookings.detail.loading')} />
      </Section>
    );
  }

  if (isError) {
    if (error.status === 404) {
      return (
        <EmptyState
          title={t('errors.notFound.title')}
          description={t('errors.notFound.description')}
          actionLabel={t('errors.notFound.action')}
          onAction={() => navigate(`/${locale}/${basePath}/bookings`)}
        />
      );
    }
    return (
      <Section>
        <ErrorState
          title={t('partner.bookings.detail.error.title')}
          retryLabel={t('partner.bookings.detail.error.retry')}
          onRetry={refetch}
        />
      </Section>
    );
  }

  const heading = t('partner.bookings.detail.heading', {
    reference: booking.booking_reference,
  });
  const dateFormatter = createDateFormatter(i18n.language, {
    dateStyle: 'medium',
  });
  const dateTimeFormatter = createDateFormatter(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const canConfirmOrReject = !readOnly && booking.status === 'PENDING_VENDOR';
  const canCancel = !readOnly && CANCELLABLE_STATUSES.includes(booking.status);
  const canCompleteOrNoShow = !readOnly && booking.status === 'CONFIRMED';
  const timeline = TIMELINE_FIELDS.filter(({ field }) => booking[field]);

  async function handleConfirm() {
    try {
      await confirmMutation.mutateAsync();
      showToast(t('partner.bookings.detail.confirmSuccess'), {
        variant: 'success',
      });
    } catch {
      showToast(t('partner.bookings.detail.confirmError'), {
        variant: 'danger',
      });
    }
  }

  async function handleReject() {
    const confirmed = await confirm({
      title: t('partner.bookings.detail.rejectConfirmTitle'),
      description: t('partner.bookings.detail.rejectConfirmDescription'),
      confirmLabel: t('partner.bookings.detail.rejectConfirmAction'),
      cancelLabel: t('partner.bookings.detail.rejectConfirmDismiss'),
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await rejectMutation.mutateAsync();
      showToast(t('partner.bookings.detail.rejectSuccess'), {
        variant: 'success',
      });
    } catch {
      showToast(t('partner.bookings.detail.rejectError'), {
        variant: 'danger',
      });
    }
  }

  async function handleCancel() {
    const confirmed = await confirm({
      title: t('partner.bookings.detail.cancelConfirmTitle'),
      description: t('partner.bookings.detail.cancelConfirmDescription'),
      confirmLabel: t('partner.bookings.detail.cancelConfirmAction'),
      cancelLabel: t('partner.bookings.detail.cancelConfirmDismiss'),
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await cancelMutation.mutateAsync();
      showToast(t('partner.bookings.detail.cancelSuccess'), {
        variant: 'success',
      });
    } catch {
      showToast(t('partner.bookings.detail.cancelError'), {
        variant: 'danger',
      });
    }
  }

  async function handleComplete() {
    const confirmed = await confirm({
      title: t('partner.bookings.detail.completeConfirmTitle'),
      description: t('partner.bookings.detail.completeConfirmDescription'),
      confirmLabel: t('partner.bookings.detail.completeConfirmAction'),
      cancelLabel: t('partner.bookings.detail.completeConfirmDismiss'),
      variant: 'primary',
    });
    if (!confirmed) return;
    try {
      await completeMutation.mutateAsync();
      showToast(t('partner.bookings.detail.completeSuccess'), {
        variant: 'success',
      });
    } catch {
      showToast(t('partner.bookings.detail.completeError'), {
        variant: 'danger',
      });
    }
  }

  async function handleNoShow() {
    const confirmed = await confirm({
      title: t('partner.bookings.detail.noShowConfirmTitle'),
      description: t('partner.bookings.detail.noShowConfirmDescription'),
      confirmLabel: t('partner.bookings.detail.noShowConfirmAction'),
      cancelLabel: t('partner.bookings.detail.noShowConfirmDismiss'),
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await noShowMutation.mutateAsync();
      showToast(t('partner.bookings.detail.noShowSuccess'), {
        variant: 'success',
      });
    } catch {
      showToast(t('partner.bookings.detail.noShowError'), {
        variant: 'danger',
      });
    }
  }

  // Reuses the same context-scoped conversation every time (the backend
  // makes `POST /messaging/conversations` idempotent per
  // (contextType, contextId, principal) — see `conversationService.js`),
  // so clicking this more than once always reopens the SAME thread
  // instead of spawning duplicates.
  async function handleMessageCustomer() {
    try {
      const result = await createConversationMutation.mutateAsync({
        participantUserIds: [booking.customer_user_id],
        contextType: 'booking',
        contextId: booking.id,
      });
      navigate(`/${locale}/partner/messages/${result.data.id}`);
    } catch {
      showToast(t('partner.bookings.detail.messageCustomerError'), {
        variant: 'danger',
      });
    }
  }

  return (
    <Section spacing="default">
      <PageHeader
        title={heading}
        breadcrumbs={[
          { label: t('nav.home'), href: `/${locale}` },
          {
            label: t(`${basePath}.nav.dashboard`),
            href: `/${locale}/${basePath}`,
          },
          {
            label: t('partner.bookings.heading'),
            href: `/${locale}/${basePath}/bookings`,
          },
          {
            label: heading,
            href: `/${locale}/${basePath}/bookings/${booking.id}`,
          },
        ]}
      />
      <Stack gap="4">
        <Card as="div" padding="lg">
          <Stack gap="4">
            <Inline gap="3" align="center">
              <BookingStatusBadge status={booking.status} audience="partner" />
              <BookingTotal
                locale={i18n.language}
                booking={booking}
                amount={booking.total_amount}
                currencyCode={booking.currency}
                suffix={t('bookings.detail.total')}
              />
            </Inline>

            <Stack gap="3">
              {booking.items.map((item) => {
                const nights = computeNights(item);
                const peopleKey = resolveDeparturePeopleKey({
                  categorySlug: booking.listing_category_slug,
                });
                return (
                  <div key={item.id}>
                    {item.unit_label && (
                      <p>
                        {t(
                          resolveUnitNounKey(
                            item.bookable_unit_type,
                            booking.booking_type === 'RESTAURANT_RESERVATION'
                              ? 'bookings.detail.tableLabel'
                              : 'bookings.detail.roomType',
                          ),
                        )}
                        : {item.unit_label}
                      </p>
                    )}
                    {/* Sprint B (Car Rental Pickup/Return Interval), Pass 5
                        (owner issue #12): `date_from`+`start_time` and
                        `date_to`+`end_time` are two DIFFERENT calendar days
                        for a vehicle (migration 0039) — a partner reading
                        one combined date range next to one combined time
                        range can't tell which date each time belongs to.
                        Pairing each date with its own time and location
                        removes that ambiguity; every other vertical (a
                        single-day stay or same-day timed session) keeps
                        the original combined rendering below. */}
                    {/* Step L6.3B: an hourly stay reads as its date, hours,
                        duration, rooms and guests — never nights. */}
                    {isHourlyItem(item) &&
                      hourlyStayRows(t, item, {
                        formatDate: (date) =>
                          dateFormatter.format(new Date(date)),
                      }).map((row) => (
                        <p key={row.key}>
                          {row.label}: {row.value}
                        </p>
                      ))}
                    {!isHourlyItem(item) &&
                      (item.pickup_location || item.return_location ? (
                        <>
                          <p>
                            {t('bookings.detail.pickupLocation')}:{' '}
                            {dateFormatter.format(new Date(item.date_from))}
                            {item.start_time ? ` · ${item.start_time}` : ''}
                            {item.pickup_location
                              ? ` · ${item.pickup_location}`
                              : ''}
                          </p>
                          <p>
                            {t('bookings.detail.returnLocation')}:{' '}
                            {dateFormatter.format(new Date(item.date_to))}
                            {item.end_time ? ` · ${item.end_time}` : ''}
                            {item.return_location
                              ? ` · ${item.return_location}`
                              : ''}
                          </p>
                        </>
                      ) : (
                        <>
                          <p>
                            {t('bookings.detail.dates')}:{' '}
                            {dateFormatter.format(new Date(item.date_from))} –{' '}
                            {dateFormatter.format(new Date(item.date_to))}
                          </p>
                          {formatTimeRange(item.start_time, item.end_time) && (
                            <p>
                              {t('bookings.detail.time')}:{' '}
                              {formatTimeRange(item.start_time, item.end_time)}
                            </p>
                          )}
                        </>
                      ))}
                    {/* Step L6.2H2B: a restaurant reservation's party size —
                        never derived from named guest rows; hidden when not
                        recorded (older bookings, other booking types). */}
                    {resolvePartySize(item) !== null && (
                      <p>
                        {t('bookings.detail.partySize')}:{' '}
                        {resolvePartySize(item)}
                      </p>
                    )}
                    <BookingItemMenuPreorder
                      bookingType={booking.booking_type}
                      item={item}
                      locale={locale}
                    />
                    <BookingItemExtras
                      item={item}
                      bookingStatus={booking.status}
                      locale={locale}
                    />
                    {nights !== null && (
                      <p>
                        {t('bookings.detail.nights')}: {nights}
                      </p>
                    )}
                    {/* Step L6.2H3B: a departure's people count is its
                        quantity (Travelers / Visitors / Participants) —
                        never named guest rows. */}
                    {!isHourlyItem(item) &&
                      (resolveDeparturePeopleCount(item) !== null ? (
                        <p>
                          {t(`bookings.departurePeople.${peopleKey}`)}:{' '}
                          {resolveDeparturePeopleCount(item)}
                        </p>
                      ) : (
                        <>
                          <p>
                            {t('bookings.detail.quantity')}: {item.quantity}
                          </p>
                          {item.guests.length > 0 && (
                            <p>
                              {t('bookings.detail.guests')}:{' '}
                              {item.guests.length}
                            </p>
                          )}
                        </>
                      ))}
                  </div>
                );
              })}
            </Stack>

            <Stack gap="1">
              <p>
                {t('bookings.detail.contactName')}:{' '}
                {booking.guest_contact_snapshot.fullName}
              </p>
              <p>
                {t('bookings.detail.contactEmail')}:{' '}
                {booking.guest_contact_snapshot.email}
              </p>
              {booking.guest_contact_snapshot.phone && (
                <p>
                  {t('bookings.detail.contactPhone')}:{' '}
                  {booking.guest_contact_snapshot.phone}
                </p>
              )}
            </Stack>

            {booking.cancellation_reason && (
              <p>
                {t('bookings.detail.cancellationReason')}:{' '}
                {booking.cancellation_reason}
              </p>
            )}
          </Stack>
        </Card>

        <BookingPaymentSection booking={booking} readOnly />

        {booking.customer_notes && (
          <Card as="div" padding="lg">
            <Stack gap="1">
              <h2>{t('partner.bookings.detail.notes')}</h2>
              <p>{booking.customer_notes}</p>
            </Stack>
          </Card>
        )}

        {timeline.length > 0 && (
          <Card as="div" padding="lg">
            <Stack gap="1">
              <h2>{t('partner.bookings.detail.timeline.heading')}</h2>
              {timeline.map(({ field, labelKey }) => (
                <p key={field}>
                  {t(`partner.bookings.detail.timeline.${labelKey}`)}:{' '}
                  {dateTimeFormatter.format(new Date(booking[field]))}
                </p>
              ))}
            </Stack>
          </Card>
        )}

        <Inline gap="3">
          <Button
            variant="secondary"
            onClick={() => handleMessageCustomer()}
            loading={createConversationMutation.isPending}
          >
            {t('partner.bookings.detail.messageCustomerAction')}
          </Button>
        </Inline>

        {(canConfirmOrReject || canCancel || canCompleteOrNoShow) && (
          <Inline gap="3" wrap>
            {canConfirmOrReject && (
              <Button
                variant="primary"
                onClick={() => handleConfirm()}
                loading={confirmMutation.isPending}
              >
                {t('partner.bookings.detail.confirmAction')}
              </Button>
            )}
            {canConfirmOrReject && (
              <Button
                variant="destructive"
                onClick={() => handleReject()}
                loading={rejectMutation.isPending}
              >
                {t('partner.bookings.detail.rejectAction')}
              </Button>
            )}
            {canCompleteOrNoShow && (
              <Button
                variant="primary"
                onClick={() => handleComplete()}
                loading={completeMutation.isPending}
              >
                {t('partner.bookings.detail.completeAction')}
              </Button>
            )}
            {canCompleteOrNoShow && (
              <Button
                variant="destructive"
                onClick={() => handleNoShow()}
                loading={noShowMutation.isPending}
              >
                {t('partner.bookings.detail.noShowAction')}
              </Button>
            )}
            {canCancel && (
              <Button
                variant="destructive"
                onClick={() => handleCancel()}
                loading={cancelMutation.isPending}
              >
                {t('partner.bookings.detail.cancelAction')}
              </Button>
            )}
          </Inline>
        )}
      </Stack>
    </Section>
  );
}

PartnerBookingDetailContent.propTypes = {
  basePath: PropTypes.string,
  readOnly: PropTypes.bool,
};
