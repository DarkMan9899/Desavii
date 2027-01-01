/**
 * One unit's calendar: the board, the panel of the chosen dates beside it,
 * the lists of what was taken out by hand, and the forms they open.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import {
  PARTNER_CAPABILITIES,
  usePartnerCapability,
} from '../../../availability/index.js';
import { useListingQuery } from '../../../listings/index.js';
import CalendarBoard from './CalendarBoard.jsx';
import { CALENDAR_DIALOGS } from './calendarDialogs.js';
import CsvImportWizard from './CsvImportWizard/CsvImportWizard.jsx';
import BlockDialog from './dialogs/BlockDialog.jsx';
import ExternalReservationDialog from './dialogs/ExternalReservationDialog.jsx';
import PriceDialog from './dialogs/PriceDialog.jsx';
import InventoryLists from './InventoryLists.jsx';
import SelectedDatesPanel from './SelectedDatesPanel.jsx';
import useCalendarInventory from './useCalendarInventory.js';

const PREFIX = 'partner.calendar';
const DIALOGS = {
  [CALENDAR_DIALOGS.PRICE]: PriceDialog,
  [CALENDAR_DIALOGS.BLOCK]: BlockDialog,
  [CALENDAR_DIALOGS.EXTERNAL]: ExternalReservationDialog,
};
const ICON_SIZE = 16;

/** A day costs the unit's own price, or else the listing's. */
function useUsualPrice(listingId, unit) {
  const { data: listing } = useListingQuery(listingId);
  return unit.base_price_amount
    ? { amount: unit.base_price_amount, currency: unit.base_price_currency }
    : {
        amount: listing?.pricing?.amount,
        currency: listing?.pricing?.currency,
      };
}

export default function UnitCalendar({ listingId, units, unit, calendar }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [selection, setSelection] = useState(null);
  const [dialog, setDialog] = useState(null);
  const canImport = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_EXTERNAL_RESERVATIONS,
  );
  const canSetPrices = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_PRICING,
  );
  const usualPrice = useUsualPrice(listingId, unit);
  const { range, view } = calendar;
  const inventory = useCalendarInventory({ listingId, unit, range });

  // The day view is about its one day, without a click.
  const chosen = view === 'day' ? { start: range.from } : selection;
  const dates = chosen?.start && {
    from: chosen.start,
    to: chosen.end ?? chosen.start,
  };
  const areEventsLoaded = Boolean(
    dates && dates.from >= range.from && dates.to <= range.to,
  );

  const select = (next, unitId = unit.id) => {
    setSelection(next);
    if (unitId !== unit.id) calendar.showUnit(unitId);
  };
  const closeDialog = () => setDialog(null);
  const finish = (message) => {
    closeDialog();
    showToast(message, { variant: 'success' });
  };
  const Dialog = DIALOGS[dialog?.kind];

  return (
    <>
      <DetailColumns
        aside={
          dates && !inventory.isError ? (
            <SelectedDatesPanel
              listingId={listingId}
              unit={unit}
              unitCount={units.length}
              usualPrice={usualPrice}
              dates={dates}
              inventory={inventory}
              areEventsShown={view !== 'day' && areEventsLoaded}
              onOpenDialog={(kind) => setDialog({ kind, dates })}
            />
          ) : (
            <Panel
              title={t(`${PREFIX}.choose.title`)}
              emptyText={t(
                canSetPrices
                  ? `${PREFIX}.choose.description`
                  : `${PREFIX}.choose.descriptionWithoutPrices`,
              )}
            />
          )
        }
      >
        <CalendarBoard
          calendar={calendar}
          listingId={listingId}
          units={units}
          unit={unit}
          inventory={inventory}
          selection={chosen}
          onSelect={select}
        />
      </DetailColumns>

      <InventoryLists
        listingId={listingId}
        unit={unit}
        blocks={inventory.blocks}
        externals={inventory.externals}
        closures={inventory.closures}
        onEditBlock={(block) =>
          setDialog({ kind: CALENDAR_DIALOGS.BLOCK, block })
        }
        onDaysChanged={inventory.refetchDays}
        action={
          canImport ? (
            <Button
              variant="secondary"
              size="sm"
              iconLeft={<Upload size={ICON_SIZE} aria-hidden="true" />}
              onClick={() => setDialog({ kind: CALENDAR_DIALOGS.IMPORT })}
            >
              {t(`${PREFIX}.csvImport.openAction`)}
            </Button>
          ) : undefined
        }
      />

      {Dialog && (
        <Dialog
          listingId={listingId}
          unit={unit}
          usualPrice={usualPrice}
          dates={dialog.dates}
          block={dialog.block}
          onClose={closeDialog}
          onSaved={finish}
        />
      )}
      {dialog?.kind === CALENDAR_DIALOGS.IMPORT && (
        <CsvImportWizard
          unitId={unit.id}
          listingId={listingId}
          onClose={closeDialog}
        />
      )}
    </>
  );
}

const unitShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  bookable_unit_type: PropTypes.string.isRequired,
  base_price_amount: PropTypes.string,
  base_price_currency: PropTypes.string,
});

UnitCalendar.propTypes = {
  listingId: PropTypes.number.isRequired,
  units: PropTypes.arrayOf(unitShape).isRequired,
  unit: unitShape.isRequired,
  // What `useCalendarView` returns.
  calendar: PropTypes.shape({
    view: PropTypes.string.isRequired,
    range: PropTypes.shape({
      from: PropTypes.string.isRequired,
      to: PropTypes.string.isRequired,
    }).isRequired,
    showUnit: PropTypes.func.isRequired,
  }).isRequired,
};
