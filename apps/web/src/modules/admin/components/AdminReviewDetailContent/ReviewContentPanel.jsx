/** What a guest wrote, about which listing, and when. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Stack } from '@desavii/ui/components/layout';
import { RatingStars } from '@desavii/ui/components/data-display';
import { ratingLabel } from '../../../../utils/formatRating.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import DetailList from '../shared/DetailList.jsx';
import RecordLink from '../shared/RecordLink.jsx';

export default function ReviewContentPanel({ review, hasCompany = false }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDateTime } = useAdminFormat();

  return (
    <AdminPanel title={t('admin.reviewModeration.table.content')}>
      <Stack gap="4">
        <RatingStars
          value={review.rating}
          locale={locale}
          label={ratingLabel(t, locale, review.rating)}
        />
        <DetailList
          items={[
            {
              label: t('admin.reviewDetail.text'),
              value: review.content || t('admin.reviewModeration.noContent'),
              isWide: true,
            },
            {
              label: t('admin.reviewDetail.author'),
              value: (
                <RecordLink kind="user" id={review.customer_user_id}>
                  {review.customer_display_name ??
                    t('admin.reviewDetail.userLink', {
                      id: review.customer_user_id,
                    })}
                </RecordLink>
              ),
            },
            {
              label: t('admin.reviewDetail.listing'),
              value: (
                <RecordLink kind="listing" id={review.listing_id}>
                  {review.listing_title ?? EMPTY_VALUE}
                </RecordLink>
              ),
            },
            ...(hasCompany
              ? [
                  {
                    label: t('admin.listingDetail.partner.heading'),
                    value: (
                      <RecordLink kind="partner" id={review.partner_id}>
                        {review.partner_name}
                      </RecordLink>
                    ),
                  },
                ]
              : []),
            {
              label: t('admin.reviewModeration.table.written'),
              value: formatDateTime(review.created_at),
            },
          ]}
        />
      </Stack>
    </AdminPanel>
  );
}

ReviewContentPanel.propTypes = {
  review: PropTypes.shape({
    rating: PropTypes.number.isRequired,
    content: PropTypes.string,
    customer_user_id: PropTypes.number,
    customer_display_name: PropTypes.string,
    listing_id: PropTypes.number,
    listing_title: PropTypes.string,
    partner_id: PropTypes.number,
    partner_name: PropTypes.string,
    created_at: PropTypes.string,
  }).isRequired,
  hasCompany: PropTypes.bool,
};
