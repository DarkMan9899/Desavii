/** Says that the list holds one company's listings, and opens it to all. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Inline } from '@desavii/ui/components/layout';
import { Button } from '@desavii/ui/components/primitives';
import { useAdminPartnerDetailQuery } from '../../queries/useAdminPartnerDetailQuery.js';

const PREFIX = 'moderator.listings.company';

export default function CompanyScope({ partnerId, onClear }) {
  const { t } = useTranslation();
  const { data: company } = useAdminPartnerDetailQuery(partnerId);

  return (
    <Inline gap="2" wrap>
      <span>
        {t(`${PREFIX}.chosen`, {
          name:
            company?.display_name ??
            t('workspace.common.recordNumber', { id: partnerId }),
        })}
      </span>
      <Button variant="ghost" size="sm" onClick={onClear}>
        {t(`${PREFIX}.clear`)}
      </Button>
    </Inline>
  );
}

CompanyScope.propTypes = {
  // As the address holds it.
  partnerId: PropTypes.string.isRequired,
  onClear: PropTypes.func.isRequired,
};
