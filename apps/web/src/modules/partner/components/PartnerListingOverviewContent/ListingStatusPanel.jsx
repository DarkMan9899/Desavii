/** Whether guests can see the listing, until when, and what can be done. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Stack } from '@desavii/ui/components/layout';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import {
  PARTNER_CAPABILITIES,
  usePartnerCapability,
} from '../../../availability/index.js';
import {
  ListingLifecycleStatus,
  ListingSubmissionStatus,
} from '../../../listings/index.js';
import useCompanyListingActions from '../../hooks/useCompanyListingActions.jsx';
import usePartnerHref from '../../hooks/usePartnerHref.js';

const PREFIX = 'partner.listingPages.status';
// `ListingSubmissionStatus` explains the other statuses.
const EXPLAINED_HERE = ['DRAFT', 'UNPUBLISHED', 'ARCHIVED'];

export default function ListingStatusPanel({ listing }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();
  const canUnpublish = usePartnerCapability(
    PARTNER_CAPABILITIES.ARCHIVE_LISTINGS,
  );
  const { next, withdraw, dialog } = useCompanyListingActions(listing, {
    onDeleted: () => navigate(partnerHref('listings'), { replace: true }),
  });
  const isPublic = listing.status === 'PUBLISHED';

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      description={
        EXPLAINED_HERE.includes(listing.status)
          ? t(`${PREFIX}.${listing.status}`)
          : undefined
      }
      actions={
        <TextLink href={`/${locale}/listings/${listing.slug ?? listing.id}`}>
          {t(`${PREFIX}.${isPublic ? 'openPublic' : 'preview'}`)}
        </TextLink>
      }
    >
      <Stack gap="4">
        <ListingSubmissionStatus
          listing={listing}
          canUnpublish={canUnpublish}
        />
        <ListingLifecycleStatus listing={listing} locale={locale} />
        <ActionButtons actions={[...next, ...withdraw]} />
      </Stack>
      {dialog}
    </Panel>
  );
}

ListingStatusPanel.propTypes = {
  listing: PropTypes.shape({
    id: PropTypes.number.isRequired,
    slug: PropTypes.string,
    status: PropTypes.string.isRequired,
  }).isRequired,
};
