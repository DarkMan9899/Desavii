/**
 * A content page's title and text in each language. Every language is
 * saved on its own; what is typed in one stays while another is open.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Input, Textarea } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import useLocaleDrafts from '../../../../hooks/useLocaleDrafts.js';
import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';
import useAdminAction from '../../hooks/useAdminAction.js';
import { useUpsertCmsTranslationMutation } from '../../mutations/useUpsertCmsTranslationMutation.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminTabs from '../shared/AdminTabs.jsx';
import styles from './AdminCmsDetailContent.module.scss';

const TEXT_ROWS = 16;
const TITLE_MAX_LENGTH = 255;
const FIELDS = ['title', 'content'];
const EMPTY_TEXT = { title: '', content: '' };

export default function CmsTextPanel({ page, onSaved, canWrite }) {
  const { t } = useTranslation();
  const runAction = useAdminAction();
  const upsertMutation = useUpsertCmsTranslationMutation();
  const { drafts, changeDraft, clearDraft } = useLocaleDrafts();
  const [activeLocale, setActiveLocale] = useState(SUPPORTED_LOCALES[0]);
  // The languages someone tried to save with a field left empty.
  const [checkedLocales, setCheckedLocales] = useState([]);

  const savedText = (code) =>
    page.translations.find((entry) => entry.language_code === code);
  const text = {
    ...EMPTY_TEXT,
    ...savedText(activeLocale),
    ...drafts[activeLocale],
  };
  const problemOf = (field) =>
    checkedLocales.includes(activeLocale) && !text[field].trim()
      ? t('apiErrors.issues.required')
      : undefined;

  const tabLabel = (code) => {
    const language = t(`partner.listingWizard.contentLocale.${code}`);
    if (drafts[code]) return t('admin.cms.localeTabUnsavedLabel', { language });
    return savedText(code)
      ? language
      : t('admin.cms.localeTabMissingLabel', { language });
  };

  async function handleSubmit(event) {
    event.preventDefault();
    const code = activeLocale;
    if (FIELDS.some((field) => !text[field].trim())) {
      setCheckedLocales((current) => [...current, code]);
      return;
    }
    const isSaved = await runAction({
      perform: async () => {
        await upsertMutation.mutateAsync({
          id: page.id,
          languageCode: code,
          title: text.title,
          content: text.content,
        });
        await onSaved();
      },
      successMessage: t('admin.cms.translationSaveSuccess'),
      errorMessage: t('admin.cms.saveError'),
    });
    if (isSaved) clearDraft(code);
  }

  const editor = (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="4">
        {!savedText(activeLocale) && (
          <Alert variant="info" title={t('admin.cms.localeMissing.title')}>
            {t('admin.cms.localeMissing.description')}
          </Alert>
        )}
        <Input
          label={t('admin.cms.titleLabel')}
          value={text.title}
          error={problemOf('title')}
          maxLength={TITLE_MAX_LENGTH}
          onChange={(event) =>
            changeDraft(activeLocale, { title: event.target.value })
          }
          required
          disabled={!canWrite}
        />
        <Textarea
          label={t('admin.cms.contentLabel')}
          value={text.content}
          error={problemOf('content')}
          rows={TEXT_ROWS}
          onChange={(event) =>
            changeDraft(activeLocale, { content: event.target.value })
          }
          required
          disabled={!canWrite}
        />
        {canWrite && (
          <div className={styles.submit}>
            <Button type="submit" loading={upsertMutation.isPending}>
              {t('common.save')}
            </Button>
          </div>
        )}
      </Stack>
    </form>
  );

  return (
    <AdminPanel title={t('admin.cms.translationsHeading')}>
      <AdminTabs
        label={t('admin.cms.translationsHeading')}
        tabs={SUPPORTED_LOCALES.map((code) => ({
          id: code,
          label: tabLabel(code),
          panel: code === activeLocale ? editor : null,
        }))}
        activeTab={activeLocale}
        onChange={setActiveLocale}
      />
    </AdminPanel>
  );
}

CmsTextPanel.propTypes = {
  page: PropTypes.shape({
    id: PropTypes.number.isRequired,
    translations: PropTypes.arrayOf(
      PropTypes.shape({
        language_code: PropTypes.string.isRequired,
        title: PropTypes.string,
        content: PropTypes.string,
      }),
    ).isRequired,
  }).isRequired,
  // Asks for the page again; what was typed is forgotten only after that.
  onSaved: PropTypes.func.isRequired,
  canWrite: PropTypes.bool.isRequired,
};
