/** A content page's address and whether visitors see it. */

import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Stack } from '@desavii/ui/components/layout';
import { Input, Switch } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import useAdminAction from '../../hooks/useAdminAction.js';
import { useUpdateCmsPageMutation } from '../../mutations/useUpdateCmsPageMutation.js';
import { cmsPublicHref } from '../../utils/cmsPages.js';
import SLUG_PATTERN from '../../utils/slugPattern.js';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
  getApiErrorSummary,
} from '../../../../utils/apiErrorFeedback.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import styles from './AdminCmsDetailContent.module.scss';

export default function CmsSettingsPanel({ page, canWrite }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const runAction = useAdminAction();
  const updateMutation = useUpdateCmsPageMutation();
  const [slug, setSlug] = useState(page.slug);
  const [isPublished, setIsPublished] = useState(page.is_published);
  const [error, setError] = useState(undefined);

  useEffect(() => {
    setSlug(page.slug);
    setIsPublished(page.is_published);
  }, [page.slug, page.is_published]);

  // The site looks its pages up by slug: with another one it loses this page.
  const isLeavingSite =
    slug.trim() !== page.slug && cmsPublicHref(locale, page.slug) !== null;

  function handleSubmit(event) {
    event.preventDefault();
    const nextSlug = slug.trim();
    if (!SLUG_PATTERN.test(nextSlug)) {
      setError(t('admin.cms.slugInvalid'));
      return;
    }
    runAction({
      perform: () =>
        updateMutation.mutateAsync({
          id: page.id,
          slug: nextSlug,
          isPublished,
        }),
      successMessage: t('admin.cms.settingsSaveSuccess'),
      errorMessage: (failure) =>
        getApiErrorKind(failure) === API_ERROR_KINDS.CONFLICT
          ? t('admin.cms.slugTaken')
          : getApiErrorSummary(t, failure),
    });
  }

  return (
    <AdminPanel title={t('admin.cms.settingsHeading')}>
      <form onSubmit={handleSubmit} noValidate>
        <Stack gap="4">
          <Input
            label={t('admin.cms.table.slug')}
            helperText={t(
              isLeavingSite ? 'admin.cms.slugWarning' : 'admin.cms.slugHint',
            )}
            value={slug}
            error={error}
            onChange={(event) => {
              setSlug(event.target.value);
              setError(undefined);
            }}
            required
            disabled={!canWrite}
          />
          <Switch
            label={t('admin.cms.published')}
            checked={isPublished}
            onChange={(event) => setIsPublished(event.target.checked)}
            disabled={!canWrite}
          />
          {canWrite && (
            <div className={styles.submit}>
              <Button type="submit" loading={updateMutation.isPending}>
                {t('common.save')}
              </Button>
            </div>
          )}
        </Stack>
      </form>
    </AdminPanel>
  );
}

CmsSettingsPanel.propTypes = {
  page: PropTypes.shape({
    id: PropTypes.number.isRequired,
    slug: PropTypes.string.isRequired,
    is_published: PropTypes.bool.isRequired,
  }).isRequired,
  canWrite: PropTypes.bool.isRequired,
};
