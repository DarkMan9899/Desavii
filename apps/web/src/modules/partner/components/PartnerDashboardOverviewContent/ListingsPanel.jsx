/**
 * The company's listings by status, and those that need somebody: sent back
 * by moderation, expired or about to, or published with nothing to book.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordRows from '../../../../components/workspace/RecordRows.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { statusOptions } from '../../../../utils/recordStatus.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import styles from './ListingsPanel.module.scss';

const PREFIX = 'partner.dashboard.listings';
const STATUSES = [
  'PUBLISHED',
  'PENDING_REVIEW',
  'DRAFT',
  'UNPUBLISHED',
  'ARCHIVED',
];
const REASON_VARIANTS = {
  NEEDS_CHANGES: 'danger',
  EXPIRED: 'danger',
  EXPIRING_SOON: 'warning',
  NO_UNITS: 'warning',
};
const ALWAYS_SHOWN = 'PUBLISHED';

export default function ListingsPanel({ listings }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { by_status: byStatus, attention } = listings;
  const statuses = statusOptions(t, 'listing', STATUSES).filter(
    ({ value }) => value === ALWAYS_SHOWN || byStatus[value],
  );
  const isEmpty = Object.keys(byStatus).length === 0;

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      actions={
        <TextLink href={partnerHref('listings')}>
          {t(`${PREFIX}.viewAll`)}
        </TextLink>
      }
      emptyText={isEmpty ? t(`${PREFIX}.emptyDescription`) : undefined}
    >
      <RecordRows
        rows={statuses.map(({ value, label }) => ({
          key: value,
          name: (
            <TextLink href={partnerHref('listings', { status: value })}>
              {label}
            </TextLink>
          ),
          detail: <strong>{formatNumber(byStatus[value] ?? 0)}</strong>,
        }))}
      />
      {attention.total > 0 && (
        <div className={styles.attention}>
          <h3 className={styles.title}>{t(`${PREFIX}.attention`)}</h3>
          <RecordRows
            rows={attention.items.map(({ id, title, reason }) => ({
              key: id,
              name: (
                <TextLink href={partnerHref(`listings/${id}`)}>
                  {title ?? t('workspace.common.recordNumber', { id })}
                </TextLink>
              ),
              detail: (
                <Badge
                  size="sm"
                  variant={REASON_VARIANTS[reason]}
                  label={t(`${PREFIX}.reasons.${reason}`)}
                />
              ),
            }))}
          />
        </div>
      )}
    </Panel>
  );
}

ListingsPanel.propTypes = {
  listings: PropTypes.shape({
    by_status: PropTypes.objectOf(PropTypes.number).isRequired,
    attention: PropTypes.shape({
      total: PropTypes.number.isRequired,
      items: PropTypes.arrayOf(
        PropTypes.shape({
          id: PropTypes.number.isRequired,
          title: PropTypes.string,
          reason: PropTypes.oneOf(Object.keys(REASON_VARIANTS)).isRequired,
        }),
      ).isRequired,
    }).isRequired,
  }).isRequired,
};
