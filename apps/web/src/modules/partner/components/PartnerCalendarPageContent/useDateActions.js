/**
 * What this person may do with the chosen dates. Opening, closing and going
 * back to the usual price happen at once; the rest opens a form.
 *
 * Closing is not blocking: it stops new bookings of the unit on those dates
 * altogether, while a block takes a number of units out and leaves the
 * others bookable. Dates closed for the whole listing cannot be opened for
 * one of its units.
 */

import { useTranslation } from 'react-i18next';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import {
  PARTNER_CAPABILITIES,
  useCreateBlackoutMutation,
  usePartnerCapability,
} from '../../../availability/index.js';
import { useSetAvailabilityMutation } from '../../../listings/index.js';
import { CALENDAR_DIALOGS } from './calendarDialogs.js';
import { hasDatePrices } from './calendarTexts.js';

const PREFIX = 'partner.calendar';

const hasOwnPrice = (day, usualPrice) =>
  Boolean(day.priceAmount) &&
  (Number(day.priceAmount) !== Number(usualPrice.amount) ||
    day.priceCurrency !== usualPrice.currency);

export default function useDateActions({
  listingId,
  unit,
  unitCount,
  usualPrice,
  dates,
  days,
  closures,
  onChanged,
  onOpenDialog,
}) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const setAvailability = useSetAvailabilityMutation(listingId);
  const closeListing = useCreateBlackoutMutation();
  const canManageDates = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_AVAILABILITY,
  );
  const canPrice = usePartnerCapability(PARTNER_CAPABILITIES.MANAGE_PRICING);
  const canBlock = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_MANUAL_BLOCKS,
  );
  const canRecord = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_EXTERNAL_RESERVATIONS,
  );

  const closure = closures.find(
    (range) => range.date_from <= dates.to && range.date_to >= dates.from,
  );
  const isBusy = setAvailability.isPending || closeListing.isPending;
  const isPriced = canPrice && hasDatePrices(unit);

  const change = (id, fields, done) => ({
    id,
    label: t(`${PREFIX}.actions.${id}`),
    isDisabled: isBusy,
    run: () =>
      runAction({
        perform: () =>
          setAvailability.mutateAsync({
            unitId: unit.id,
            dateFrom: dates.from,
            dateTo: dates.to,
            ...fields,
          }),
        successMessage: t(`${PREFIX}.${done}`),
        errorMessage: t(`${PREFIX}.applyError`),
      }),
  });
  const openForm = (id, kind) => ({
    id,
    label: t(`${PREFIX}.actions.${id}`),
    isDisabled: isBusy,
    run: () => onOpenDialog(kind),
  });

  const actions = [
    canManageDates &&
      days.some((day) => !day.isClosed) &&
      change('close', { status: 'BLOCKED' }, 'closeSuccess'),
    canManageDates &&
      !closure &&
      days.some((day) => day.isClosed) &&
      change('open', { status: 'AVAILABLE' }, 'openSuccess'),
    canManageDates &&
      !closure &&
      unitCount > 1 && {
        id: 'closeListing',
        label: t(`${PREFIX}.actions.closeListing`),
        isDisabled: isBusy,
        run: async () => {
          const isDone = await runAction({
            confirmation: {
              title: t(`${PREFIX}.closures.confirmTitle`),
              description: t(`${PREFIX}.closures.confirmDescription`),
              confirmLabel: t(`${PREFIX}.actions.closeListing`),
            },
            perform: () =>
              closeListing.mutateAsync({
                listingId,
                dateFrom: dates.from,
                dateTo: dates.to,
              }),
            successMessage: t(`${PREFIX}.closures.createSuccess`),
            errorMessage: t(`${PREFIX}.applyError`),
          });
          if (isDone) onChanged();
        },
      },
    isPriced && openForm('price', CALENDAR_DIALOGS.PRICE),
    isPriced &&
      days.some((day) => hasOwnPrice(day, usualPrice)) &&
      change(
        'usualPrice',
        { priceOverrideAmount: null, priceOverrideCurrency: null },
        'price.clearSuccess',
      ),
    canBlock && openForm('block', CALENDAR_DIALOGS.BLOCK),
    canRecord && openForm('external', CALENDAR_DIALOGS.EXTERNAL),
  ].filter(Boolean);

  return { actions, closure };
}
