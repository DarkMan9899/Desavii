/**
 * CatalogSectionForm — Phase B5. A catalog section's title in each language
 * the partner writes (HY/EN/RU — at least one), and whether the section is
 * shown to the public.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input, Switch } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack, Inline } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import apiErrorPropType from '../../../../components/ApiErrorAlert/apiErrorPropType.js';
import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';
import { MENU_SECTION_TITLE_MAX_LENGTH } from '../../constants/textLimits.js';
import {
  hasAnyTitle,
  toTranslationFormState,
  toTranslationsPayload,
} from '../../utils/catalogTranslations.js';

export default function CatalogSectionForm({
  initialTranslations = {},
  initialIsActive = true,
  isEditing = false,
  isSubmitting = false,
  submitLabel,
  onSubmit,
  onCancel,
  serverError = null,
}) {
  const { t } = useTranslation();
  const [texts, setTexts] = useState(() =>
    toTranslationFormState(initialTranslations, false),
  );
  const [isActive, setIsActive] = useState(initialIsActive);

  function handleSubmit() {
    onSubmit({
      translations: toTranslationsPayload(texts, {
        existing: isEditing ? initialTranslations : {},
        withDescription: false,
      }),
      isActive,
    });
  }

  return (
    <Stack gap="3">
      {SUPPORTED_LOCALES.map((code) => (
        <Input
          key={code}
          label={t('partner.catalog.sectionTitleIn', {
            language: t(`partner.listingWizard.contentLocale.${code}`),
          })}
          value={texts[code].title}
          maxLength={MENU_SECTION_TITLE_MAX_LENGTH}
          onChange={(event) =>
            setTexts((current) => ({
              ...current,
              [code]: { title: event.target.value },
            }))
          }
        />
      ))}
      <p>{t('partner.catalog.translationHint')}</p>
      <Switch
        checked={isActive}
        onChange={(event) => setIsActive(event.target.checked)}
        label={t('partner.catalog.sectionVisible')}
      />
      <ApiErrorAlert error={serverError} />
      <Inline gap="2">
        <Button
          variant="primary"
          size="sm"
          loading={isSubmitting}
          disabled={!hasAnyTitle(texts)}
          onClick={() => handleSubmit()}
        >
          {submitLabel}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('partner.listingWizard.cancel')}
        </Button>
      </Inline>
    </Stack>
  );
}

CatalogSectionForm.propTypes = {
  initialTranslations: PropTypes.objectOf(
    PropTypes.shape({ title: PropTypes.string }),
  ),
  initialIsActive: PropTypes.bool,
  isEditing: PropTypes.bool,
  isSubmitting: PropTypes.bool,
  submitLabel: PropTypes.string.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  serverError: apiErrorPropType,
};
