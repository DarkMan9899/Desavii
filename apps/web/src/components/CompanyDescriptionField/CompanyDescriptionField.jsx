/**
 * A company's description in a form (`descriptions.<language>`), written separately for each language. A
 * language without a text says what its readers see instead. Texts saved
 * before languages were kept apart can stand under the wrong one (TD-154), so
 * whoever edits saved texts is asked to check; nothing is moved for them.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Textarea } from '@desavii/ui/components/form-controls';
import { Stack } from '@desavii/ui/components/layout';
import ScrollTabs from '../workspace/ScrollTabs.jsx';
import { SUPPORTED_LOCALES } from '../../translations/i18n.js';
import {
  DESCRIPTION_MAX_LENGTH,
  shownDescriptionLanguage,
} from '../../utils/companyDescription.js';
import styles from './CompanyDescriptionField.module.scss';

const ROWS = 6;

export default function CompanyDescriptionField({ control }) {
  const { t, i18n } = useTranslation();
  const [language, setLanguage] = useState(i18n.language);
  const descriptions = useWatch({ control, name: 'descriptions' });
  // What was there when the form opened, not what is being typed.
  const [hasSavedText] = useState(() =>
    Object.values(descriptions).some(Boolean),
  );

  const nameOf = (code) => t(`partner.listingWizard.contentLocale.${code}`);
  function helperFor(code) {
    const shown = shownDescriptionLanguage(descriptions, code);
    return shown && shown !== code
      ? t('partner.profile.fields.descriptionMissing', {
          language: nameOf(code),
          shown: nameOf(shown),
        })
      : t('partner.profile.fields.descriptionHelper', {
          language: nameOf(code),
        });
  }

  return (
    <Stack gap="3">
      {hasSavedText && (
        <p className={styles.notice}>
          {t('partner.profile.fields.descriptionLanguageCheck')}
        </p>
      )}
      <ScrollTabs
        label={t('partner.profile.descriptionLanguages')}
        activeTab={language}
        onChange={setLanguage}
        tabs={SUPPORTED_LOCALES.map((code) => ({
          id: code,
          label: nameOf(code),
          panel: (
            <Controller
              name={`descriptions.${code}`}
              control={control}
              render={({ field }) => (
                <Textarea
                  label={t('partner.profile.fields.descriptionLabel')}
                  helperText={helperFor(code)}
                  rows={ROWS}
                  maxLength={DESCRIPTION_MAX_LENGTH}
                  // eslint-disable-next-line react/jsx-props-no-spreading -- react-hook-form's field
                  {...field}
                />
              )}
            />
          ),
        }))}
      />
    </Stack>
  );
}

CompanyDescriptionField.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types -- react-hook-form's own object
  control: PropTypes.object.isRequired,
};
