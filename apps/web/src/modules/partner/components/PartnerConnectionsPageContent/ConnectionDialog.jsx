/**
 * Adds a connection or changes one. What it does and its listing are chosen
 * once; its name, its unit and the other calendar's address can change.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input } from '@desavii/ui/components/form-controls';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import DescribedChoice from '../../../../components/workspace/DescribedChoice.jsx';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import FormDialog from '../../../../components/workspace/FormDialog.jsx';
import { useBookableUnitsQuery } from '../../../availability/index.js';
import unitName from '../../utils/unitName.js';
import { findMistakes, NAME_LIMIT, toFormValues } from './connectionForm.js';
import { isReading, PURPOSES } from './connectionPurpose.js';

const PREFIX = 'partner.connections';

export default function ConnectionDialog({
  connection = undefined,
  listings,
  onClose,
  onSave,
  isSending,
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState(() => toFormValues(connection));
  const [mistakes, setMistakes] = useState({});
  const unitsQuery = useBookableUnitsQuery(
    values.listingId ? Number(values.listingId) : undefined,
  );
  const units = unitsQuery.data ?? [];
  const isRead = isReading(values.purpose);
  const hasNoUnits =
    Boolean(values.listingId) && unitsQuery.isSuccess && units.length === 0;

  const change = (fields) => {
    setValues((current) => ({ ...current, ...fields }));
    setMistakes({});
  };
  const mistakeIn = (field) =>
    mistakes[field] &&
    t(`${PREFIX}.form.mistakes.${mistakes[field]}`, { max: NAME_LIMIT });

  function submit() {
    const found = findMistakes(values, {
      hasSavedAddress: connection?.has_feed_url,
    });
    if (Object.keys(found).length > 0) setMistakes(found);
    else onSave(values);
  }

  return (
    <FormDialog
      title={t(`${PREFIX}.form.${connection ? 'editTitle' : 'title'}`)}
      submitLabel={t(
        `${PREFIX}.form.${connection ? 'saveChangesAction' : 'saveAction'}`,
      )}
      onClose={onClose}
      onSubmit={() => submit()}
      isSending={isSending}
    >
      {!connection && (
        <>
          <DescribedChoice
            label={t(`${PREFIX}.form.purposeLabel`)}
            options={Object.values(PURPOSES).map((purpose) => ({
              value: purpose,
              label: t(`${PREFIX}.purposes.${purpose}`),
              summary: t(`${PREFIX}.purposeSummaries.${purpose}`),
            }))}
            value={values.purpose}
            onChange={(purpose) => change({ purpose })}
          />
          <FilterSelect
            label={t(`${PREFIX}.form.listingLabel`)}
            options={listings.map((listing) => ({
              value: String(listing.id),
              label: listing.title ?? listing.slug,
            }))}
            value={values.listingId}
            onChange={(listingId) => change({ listingId, unitId: '' })}
            error={mistakeIn('listingId')}
          />
        </>
      )}
      {units.length > 0 && (
        <FilterSelect
          label={t(`${PREFIX}.form.unitLabel`)}
          // Only a shared calendar can stand for the whole listing, and a
          // unit once chosen is changed, not removed.
          allLabel={
            isRead || connection?.bookable_unit_id
              ? undefined
              : t(`${PREFIX}.wholeListing`)
          }
          options={units.map((unit) => ({
            value: String(unit.id),
            label: unitName(unit, t),
          }))}
          value={values.unitId}
          onChange={(unitId) => change({ unitId })}
          error={mistakeIn('unitId')}
        />
      )}
      {hasNoUnits && (
        <Alert variant="warning">{t(`${PREFIX}.form.noUnits`)}</Alert>
      )}
      {unitsQuery.isError && (
        <Alert variant="danger">{t('workspace.common.loadError')}</Alert>
      )}
      {isRead && (
        <Input
          type="url"
          label={t(`${PREFIX}.form.feedUrlLabel`)}
          helperText={t(
            `${PREFIX}.form.${connection?.has_feed_url ? 'feedUrlKeepHint' : 'feedUrlHint'}`,
          )}
          value={values.feedUrl}
          onChange={(event) => change({ feedUrl: event.target.value })}
          error={mistakeIn('feedUrl')}
        />
      )}
      <Input
        label={t(`${PREFIX}.form.nameLabel`)}
        helperText={t(`${PREFIX}.form.nameHint`)}
        value={values.name}
        onChange={(event) => change({ name: event.target.value })}
        error={mistakeIn('name')}
      />
    </FormDialog>
  );
}

ConnectionDialog.propTypes = {
  // The one to change; without it, a new one is added.
  connection: PropTypes.shape({
    bookable_unit_id: PropTypes.number,
    has_feed_url: PropTypes.bool,
  }),
  listings: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      title: PropTypes.string,
      slug: PropTypes.string,
    }),
  ).isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  isSending: PropTypes.bool.isRequired,
};
