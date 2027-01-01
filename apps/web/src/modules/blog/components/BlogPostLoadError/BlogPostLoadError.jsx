/**
 * What the editor and the preview of a post show instead of it: the post
 * does not exist, with the way back to the list, or the request failed,
 * with another try. It is all the page has, so its title is the page's h1.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Section } from '@desavii/ui/components/layout';
import { ErrorState } from '@desavii/ui/components/feedback-overlays';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
} from '../../../../utils/apiErrorFeedback.js';

export default function BlogPostLoadError({
  error = undefined,
  onRetry,
  basePath,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();

  if (getApiErrorKind(error) === API_ERROR_KINDS.NOT_FOUND) {
    return (
      <Section>
        <ErrorState
          headingLevel={1}
          title={t('errors.notFound.title')}
          description={t('errors.notFound.description')}
          retryLabel={t('marketing.editor.backAction')}
          onRetry={() => navigate(`/${locale}${basePath}`)}
        />
      </Section>
    );
  }
  return (
    <Section>
      <ErrorState
        headingLevel={1}
        title={t('marketing.posts.error.title')}
        retryLabel={t('marketing.posts.error.retry')}
        onRetry={onRetry}
      />
    </Section>
  );
}

BlogPostLoadError.propTypes = {
  error: PropTypes.shape({ status: PropTypes.number }),
  onRetry: PropTypes.func.isRequired,
  // `/admin/blog` or `/marketing/posts`: the list the post belongs to.
  basePath: PropTypes.string.isRequired,
};
